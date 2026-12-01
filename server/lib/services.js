import { chat, chatJSON } from '../llm/client.js';
import { domainAnalysisPrompt, planGenPrompt, resourceRankPrompt, weeklyTestPrompt, gradeTestPrompt, noteSummaryPrompt, socraticSystemPrompt, socraticStartPrompt, interviewSystemPrompt, interviewStartPrompt } from '../llm/prompts.js';
import { searchBySource } from '../adapters/index.js';
import { todayStr, timeStr, addDays } from './time.js';
import { review, isDue } from './fsrs.js';

function providerOf(store) {
  const p = store.activeProvider();
  if (!p) throw new Error('未配置有效的 LLM Provider，请先在"模型配置"页填写 base_url / 模型 / 密钥');
  return p;
}

// ---- M1: 领域分析 ----
export async function analyzeDomain(store, { domain, requirements, level }) {
  const p = providerOf(store);
  const result = await chatJSON({
    base_url: p.base_url, api_key: p.api_key, model: p.model,
    messages: [{ role: 'user', content: domainAnalysisPrompt({ domain, requirements, level }) }],
    temperature: 0.5, maxTokens: 6000
  });
  if (result.error) throw new Error(result.error);
  return result.modules || [];
}

// ---- M2: 生成计划 ----
export async function generatePlan(store, { goalId, periodDays, dailyMinutes, sources }) {
  const modules = flattenModules(store.all('SELECT id, title FROM modules WHERE goal_id=?', goalId));
  const p = providerOf(store);
  const result = await chatJSON({
    base_url: p.base_url, api_key: p.api_key, model: p.model,
    messages: [{ role: 'user', content: planGenPrompt({ modules, periodDays, dailyMinutes, sources }) }],
    temperature: 0.4, maxTokens: 8000
  });
  if (result.error) throw new Error(result.error);
  return result.items || [];
}

// ---- M3: 资源检索 ----
export async function searchResources(store, item, sources, opts) {
  const all = [];
  for (const s of (sources || [])) {
    try {
      const list = await searchBySource(s, item.title + ' ' + item.detail, opts, store);
      all.push(...list.slice(0, 10));
    } catch (e) {
      all.push({ source: s, title: '[检索失败] ' + s, url: '', summary: String(e.message || e).slice(0, 120), score: 0, signals: { error: true }, need_login: false });
    }
  }
  // 无 LLM 时直接按 score 排序；有 LLM 时用 LLM 精选并附理由
  const ranked = all.sort((a, b) => b.score - a.score).slice(0, 8);
  try {
    const p = providerOf(store);
    const res = await chatJSON({
      base_url: p.base_url, api_key: p.api_key, model: p.model,
      messages: [{ role: 'user', content: resourceRankPrompt({ item, candidates: ranked }) }],
      temperature: 0.3, maxTokens: 3000
    });
    if (res.picks?.length) {
      const byUrl = new Map(ranked.map(r => [r.url, r]));
      return res.picks.map(pk => {
        const orig = byUrl.get(pk.url) || {};
        return { ...orig, ...pk, reason: pk.reason || '', summary: pk.summary || orig.summary };
      });
    }
  } catch {}
  return ranked.slice(0, 3).map(r => ({ ...r, reason: r.signals && Object.keys(r.signals).length ? '按质量信号排序：' + JSON.stringify(r.signals) : '' }));
}

// ---- M4: 打卡 ----
export async function checkin(store, { planId, note }) {
  const date = todayStr();
  const t = timeStr();
  try {
    store.run('INSERT INTO checkins(plan_id, date, time, note, created_at) VALUES(?,?,?,?,?)', planId, date, t, note || '', Date.now());
  } catch {}
  return { date, time: t, note };
}

export function calendarStats(store, planId) {
  const rows = store.all('SELECT date FROM checkins WHERE plan_id=? ORDER BY date', planId).map(r => r.date);
  const set = new Set(rows);
  const sorted = [...set].sort();
  // 连续天数
  let streak = 0;
  let cursor = todayStr();
  while (set.has(cursor)) { streak++; cursor = addDays(cursor, -1); }
  let longest = 0, cur = 0, prev = null;
  for (const d of sorted) {
    cur = (prev && addDays(prev, 1) === d) ? cur + 1 : 1;
    longest = Math.max(longest, cur);
    prev = d;
  }
  return { dates: sorted, streak, longest, total: sorted.length };
}

// ---- M5: 周测 ----
export async function generateTest(store, { planId, weekIndex }) {
  const plan = store.get('SELECT goal_id FROM study_plans WHERE id=?', planId);
  const learned = store.all('SELECT m.title, i.title AS item_title, i.detail FROM plan_items i LEFT JOIN modules m ON m.id=i.module_id WHERE i.plan_id=? AND i.status=?', planId, 'done');
  if (!learned.length) throw new Error('本周还没有完成的学习内容');
  const p = providerOf(store);
  const result = await chatJSON({
    base_url: p.base_url, api_key: p.api_key, model: p.model,
    messages: [{ role: 'user', content: weeklyTestPrompt({ learned, weekIndex }) }],
    temperature: 0.6, maxTokens: 6000
  });
  if (result.error) throw new Error(result.error);
  const qs = result.questions || [];
  const info = store.run('INSERT INTO weekly_tests(plan_id, week_index, title, status, created_at) VALUES(?,?,?,?,?)',
    planId, weekIndex, '第' + weekIndex + '周测试', 'draft', Date.now());
  const testId = Number(info.lastInsertRowid);
  qs.forEach((q, i) => {
    store.run('INSERT INTO test_questions(test_id, qtype, stem, options, answer, analysis, sort_order) VALUES(?,?,?,?,?,?,?)',
      testId, q.qtype || 'short', q.stem, JSON.stringify(q.options || []), q.answer || '', q.analysis || '', i);
  });
  return { testId, questions: qs };
}

export async function gradeTest(store, { testId, answers }) {
  const qs = store.all('SELECT id, qtype, stem, options, answer FROM test_questions WHERE test_id=? ORDER BY sort_order', testId);
  const p = providerOf(store);
  const result = await chatJSON({
    base_url: p.base_url, api_key: p.api_key, model: p.model,
    messages: [{ role: 'user', content: gradeTestPrompt({ questions: qs, answers }) }],
    temperature: 0.2, maxTokens: 4000
  });
  const score = Number(result.score) || 0;
  const fb = result.feedback || '';
  store.run('INSERT INTO test_attempts(test_id, answers, score, feedback, created_at) VALUES(?,?,?,?,?)',
    testId, JSON.stringify(answers), score, fb, Date.now());
  // 错题沉淀
  (result.perQuestion || []).forEach((pq, i) => {
    if (pq && pq.correct === false && qs[i]) {
      store.run('INSERT INTO mistakes(question_id, user_answer, reviewed, created_at) VALUES(?,?,?,?)',
        qs[i].id, JSON.stringify(answers[String(qs[i].id)] || ''), 0, Date.now());
    }
  });
  return { score, feedback: fb, perQuestion: result.perQuestion || [] };
}

// ---- 笔记 ----
export async function summarizeNote(store, { title, content }) {
  const p = providerOf(store);
  const s = await chat({
    base_url: p.base_url, api_key: p.api_key, model: p.model,
    messages: [{ role: 'user', content: noteSummaryPrompt({ title, content }) }],
    temperature: 0.3, maxTokens: 500, jsonMode: false
  });
  return s.trim();
}

// ---- 复习：FSRS 调度 ----
export function scheduleReview(store, moduleId, grade = 3) {
  return fsrsSchedule(store, { moduleId, itemType: 'module', grade });
}

// 错题进入复习队列（question_id 关联）
export function scheduleMistakeReview(store, questionId, grade = 1) {
  return fsrsSchedule(store, { questionId, itemType: 'question', grade });
}

function fsrsSchedule(store, { moduleId, questionId, itemType, grade }) {
  const where = itemType === 'question'
    ? 'SELECT * FROM review_queue WHERE question_id=? ORDER BY id DESC LIMIT 1'
    : 'SELECT * FROM review_queue WHERE module_id=? ORDER BY id DESC LIMIT 1';
  const existing = store.get(where, questionId || moduleId);
  const old = existing || { stability: 0, difficulty: 0, due_date: null, reps: 0 };
  const next = review(old, grade);
  store.run(
    'INSERT INTO review_queue(module_id, question_id, item_type, due_date, stability, difficulty, reps, last_grade) VALUES(?,?,?,?,?,?,?,?)',
    moduleId || null, questionId || null, itemType, next.due, next.stability, next.difficulty, next.reps, grade
  );
  return { ...next, itemType };
}

export function dueReviews(store) {
  return store.all('SELECT * FROM review_queue WHERE due_date<=? ORDER BY due_date', todayStr());
}

// ---- 苏格拉底式对话教学 ----
export async function socraticChat(store, { sessionId, moduleId, topic, message, history }) {
  const p = providerOf(store);
  const messages = [
    { role: 'system', content: socraticSystemPrompt() }
  ];
  if (history && history.length === 0) {
    messages.push({ role: 'user', content: socraticStartPrompt({ topic }) });
  }
  // 拼接历史
  for (const m of (history || [])) {
    messages.push({ role: m.sender === 'user' ? 'user' : 'assistant', content: m.content });
  }
  if (message) messages.push({ role: 'user', content: message });
  const reply = await chat({
    base_url: p.base_url, api_key: p.api_key, model: p.model,
    messages, temperature: 0.6, maxTokens: 2000, jsonMode: false
  });
  return reply.trim();
}

// ---- 模拟面试 ----
export async function interviewChat(store, { sessionId, goalId, domain, level, role, message, history }) {
  const p = providerOf(store);
  const messages = [
    { role: 'system', content: interviewSystemPrompt({ role, domain, level }) }
  ];
  if (history && history.length === 0) {
    messages.push({ role: 'user', content: interviewStartPrompt() });
  }
  for (const m of (history || [])) {
    messages.push({ role: m.sender === 'user' ? 'user' : 'assistant', content: m.content });
  }
  if (message) messages.push({ role: 'user', content: message });
  const reply = await chat({
    base_url: p.base_url, api_key: p.api_key, model: p.model,
    messages, temperature: 0.5, maxTokens: 2500, jsonMode: false
  });
  return reply.trim();
}

function flattenModules(rows) {
  return rows.map(r => ({ id: r.id, title: r.title }));
}
