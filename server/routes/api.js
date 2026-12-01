import { analyzeDomain, generatePlan, searchResources, checkin, calendarStats, generateTest, gradeTest, summarizeNote, scheduleReview, dueReviews, socraticChat, interviewChat } from '../lib/services.js';
import { listModels } from '../llm/client.js';
import { detectAgents, scanCommonPorts, getAgentCredential } from '../llm/agent-detect.js';
import { SOURCES } from '../adapters/index.js';
import { todayStr } from '../lib/time.js';

export async function registerRoutes(app, store) {
  const ok = (data) => ({ ok: true, data });
  const fail = (e) => ({ ok: false, error: String(e?.message || e) });

  // ---- 设置 / 数据目录 ----
  app.get('/api/state', async () => ok({ dataDir: store.dataDir, today: todayStr() }));
  app.post('/api/settings', async (req) => {
    const { key, value } = req.body || {};
    store.setSetting(key, value);
    return ok({ key });
  });
  // 知网配置（专用读写）
  app.get('/api/cnki-config', async () => ok({ config: store.getSetting('cnki_config', {}) }));
  app.post('/api/cnki-config', async (req) => {
    const config = req.body?.config || {};
    store.setSetting('cnki_config', config);
    return ok({ config });
  });

  // ---- Provider 管理 ----
  app.get('/api/providers', async () => ok({ providers: store.listProviders(), sources: SOURCES }));
  app.post('/api/providers', async (req) => {
    try {
      const { id, name, baseUrl, apiKey, model, isActive } = req.body || {};
      let finalModel = model || '';
      // 未指定模型时自动探测回填（小白友好）
      if (!finalModel) {
        try { const ms = await listModels({ base_url: baseUrl, api_key: apiKey }); finalModel = ms[0] || ''; } catch {}
      }
      const saved = store.saveProvider({ id, name, baseUrl, apiKey, model: finalModel, isActive });
      return ok({ provider: saved, autoModel: finalModel });
    } catch (e) { return fail(e); }
  });
  app.delete('/api/providers/:id', async (req) => {
    store.deleteProvider(req.params.id);
    return ok({ deleted: req.params.id });
  });
  app.post('/api/providers/test', async (req) => {
    try {
      const { baseUrl, apiKey } = req.body || {};
      const models = await listModels({ base_url: baseUrl, api_key: apiKey });
      return ok({ models: models.slice(0, 50) });
    } catch (e) { return fail(e); }
  });

  // ---- Agent 一键接入 ----
  app.get('/api/agents/detect', async () => {
    try {
      const agents = await detectAgents();
      const ports = await scanCommonPorts();
      return ok({ agents, ports });
    } catch (e) { return fail(e); }
  });
  // 连接某个已检测到的 Agent：用服务端凭据探测并保存 provider
  app.post('/api/providers/connect-agent', async (req) => {
    try {
      const { name, baseUrl, model, credential } = req.body || {};
      if (!baseUrl) throw new Error('未提供 baseUrl');
      // 优先用服务端探测到的凭据（如 OFM 网关 key），不可达则不保存
      const cred = credential ? getAgentCredential(credential) : { apiKey: '' };
      let models = [];
      try { models = await listModels({ base_url: baseUrl, api_key: cred.apiKey }); } catch {}
      if (!models.length) {
        throw new Error('无法连接该 Agent（未登录或接口未开启）。请先登录对应服务，再点击"重新检测"。');
      }
      const finalModel = model || models[0];
      const id = 'agent_' + String(name || '').replace(/[^a-zA-Z0-9_-]/g, '_') + '_' + Date.now();
      const saved = store.saveProvider({ id, name: name || 'Agent', baseUrl, apiKey: cred.apiKey, model: finalModel, isActive: 1 });
      return ok({ provider: saved, models });
    } catch (e) { return fail(e); }
  });

  // ---- 学习目标 ----
  app.get('/api/goals', async () => ok({ goals: store.all('SELECT * FROM study_goals ORDER BY id DESC') }));
  app.post('/api/goals', async (req) => {
    const { title, domain, requirements, level } = req.body || {};
    const info = store.run('INSERT INTO study_goals(title, domain, requirements, level, status, created_at) VALUES(?,?,?,?,?,?)',
      title || domain || '未命名', domain || '', requirements || '', level || '入门', 'active', Date.now());
    return ok({ id: Number(info.lastInsertRowid) });
  });

  app.delete('/api/goals/:id', async (req) => {
    const id = Number(req.params.id);
    // 级联删除：目标 → 模块 → 计划 → 计划条目 → 资源 → 打卡 → 周测
    const planIds = store.all('SELECT id FROM study_plans WHERE goal_id=?', id).map(p => p.id);
    for (const pid of planIds) {
      store.run('DELETE FROM resources WHERE plan_item_id IN (SELECT id FROM plan_items WHERE plan_id=?)', pid);
      store.run('DELETE FROM checkins WHERE plan_id=?', pid);
      store.run('DELETE FROM plan_items WHERE plan_id=?', pid);
      store.run('DELETE FROM weekly_tests WHERE plan_id=?', pid);
    }
    store.run('DELETE FROM study_plans WHERE goal_id=?', id);
    store.run('DELETE FROM modules WHERE goal_id=?', id);
    store.run('DELETE FROM study_goals WHERE id=?', id);
    return ok({ deleted: id });
  });

  // ---- 领域分析 → 模块树 ----
  app.post('/api/analyze', async (req) => {
    try {
      const { goalId, domain, requirements, level } = req.body || {};
      const modules = await analyzeDomain(store, { domain, requirements, level });
      // 清空旧模块
      store.run('DELETE FROM modules WHERE goal_id=?', goalId);
      let order = 0;
      const insert = (m, parentId) => {
        const info = store.run('INSERT INTO modules(goal_id, parent_id, title, description, difficulty, sort_order) VALUES(?,?,?,?,?,?)',
          goalId, parentId, m.title, m.description || '', m.difficulty || '入门', order++);
        const id = Number(info.lastInsertRowid);
        (m.children || []).forEach(c => insert(c, id));
        return id;
      };
      modules.forEach(m => insert(m, null));
      return ok({ modules });
    } catch (e) { return fail(e); }
  });

  app.get('/api/goals/:id/modules', async (req) => ok({
    modules: store.all('SELECT * FROM modules WHERE goal_id=? ORDER BY sort_order', req.params.id)
  }));
  app.post('/api/modules', async (req) => {
    const { goalId, parentId, title, description, difficulty } = req.body || {};
    const info = store.run('INSERT INTO modules(goal_id, parent_id, title, description, difficulty, sort_order) VALUES(?,?,?,?,?,?)',
      goalId, parentId || null, title, description || '', difficulty || '入门', 0);
    return ok({ id: Number(info.lastInsertRowid) });
  });
  app.delete('/api/modules/:id', async (req) => {
    store.run('DELETE FROM modules WHERE id=? OR parent_id=?', req.params.id, req.params.id);
    return ok({ deleted: req.params.id });
  });
  app.post('/api/modules/:id/done', async (req) => {
    const { done } = req.body || {};
    store.run('UPDATE modules SET done=? WHERE id=?', done ? 1 : 0, req.params.id);
    if (done) scheduleReview(store, req.params.id);
    return ok({ id: req.params.id });
  });

  // ---- 计划 ----
  app.get('/api/plans', async () => ok({
    plans: store.all('SELECT p.*, g.title AS goal_title FROM study_plans p LEFT JOIN study_goals g ON g.id=p.goal_id ORDER BY p.id DESC')
  }));
  app.post('/api/plans', async (req) => {
    const { goalId, name, periodDays, dailyMinutes, sources, startDate } = req.body || {};
    const info = store.run('INSERT INTO study_plans(goal_id, name, period_days, daily_minutes, sources, start_date, status, created_at) VALUES(?,?,?,?,?,?,?,?)',
      goalId, name || '学习计划', periodDays || 30, dailyMinutes || 60, JSON.stringify(sources || ['bilibili', 'github']), startDate || todayStr(), 'active', Date.now());
    return ok({ id: Number(info.lastInsertRowid) });
  });
  app.post('/api/plans/generate', async (req) => {
    try {
      const { planId, goalId, periodDays, dailyMinutes, sources, startDate } = req.body || {};
      const items = await generatePlan(store, { goalId, periodDays, dailyMinutes, sources });
      store.run('DELETE FROM plan_items WHERE plan_id=?', planId);
      let order = 0;
      const modByName = new Map(store.all('SELECT id, title FROM modules WHERE goal_id=?', goalId).map(m => [m.title, m.id]));
      items.forEach((it, idx) => {
        const date = addDays(startDate || todayStr(), (it.day || (idx + 1)) - 1);
        store.run('INSERT INTO plan_items(plan_id, module_id, date, title, detail, minutes, status, sort_order) VALUES(?,?,?,?,?,?,?,?)',
          planId, modByName.get(it.moduleTitle) || null, date, it.title || '', it.detail || '', it.minutes || dailyMinutes || 60, 'todo', order++);
      });
      return ok({ items });
    } catch (e) { return fail(e); }
  });
  app.get('/api/plans/:id/items', async (req) => ok({
    items: store.all('SELECT * FROM plan_items WHERE plan_id=? ORDER BY date, sort_order', req.params.id)
  }));
  app.post('/api/plan-items/:id', async (req) => {
    const { title, detail, minutes, date, status } = req.body || {};
    store.run('UPDATE plan_items SET title=COALESCE(?,title), detail=COALESCE(?,detail), minutes=COALESCE(?,minutes), date=COALESCE(?,date), status=COALESCE(?,status) WHERE id=?',
      title, detail, minutes, date, status, req.params.id);
    return ok({ id: req.params.id });
  });
  app.post('/api/plan-items/:id/done', async (req) => {
    store.run('UPDATE plan_items SET status=? WHERE id=?', req.body?.done ? 'done' : 'todo', req.params.id);
    return ok({ id: req.params.id });
  });

  // ---- 资源检索 ----
  app.post('/api/resources/search', async (req) => {
    try {
      const { item, sources, opts } = req.body || {};
      // 自动从设置读取知网配置并注入（小白友好，检索时无需前端传）
      const cnkiCfg = store.getSetting('cnki_config', {});
      const mergedOpts = { ...(opts || {}), cnki: { ...(cnkiCfg || {}), ...((opts || {}).cnki || {}) } };
      const resources = await searchResources(store, item, sources, mergedOpts);
      return ok({ resources });
    } catch (e) { return fail(e); }
  });
  app.get('/api/plan-items/:id/resources', async (req) => ok({
    resources: store.all('SELECT * FROM resources WHERE plan_item_id=? ORDER BY score DESC', req.params.id)
  }));
  app.post('/api/resources', async (req) => {
    const { planItemId, moduleId, source, title, url, summary, score, signals, needLogin, reason } = req.body || {};
    const info = store.run('INSERT INTO resources(plan_item_id, module_id, source, title, url, summary, score, signals, need_login, created_at) VALUES(?,?,?,?,?,?,?,?,?,?)',
      planItemId, moduleId || null, source, title, url, summary || '', score || 0, JSON.stringify(signals || {}), needLogin ? 1 : 0, Date.now());
    return ok({ id: Number(info.lastInsertRowid), reason });
  });

  // ---- 打卡 ----
  app.post('/api/checkin', async (req) => {
    const r = await checkin(store, { planId: req.body?.planId, note: req.body?.note });
    return ok(r);
  });
  app.get('/api/plans/:id/calendar', async (req) => ok(calendarStats(store, req.params.id)));

  // ---- 周测 ----
  app.post('/api/tests/generate', async (req) => {
    try {
      const r = await generateTest(store, { planId: req.body?.planId, weekIndex: req.body?.weekIndex });
      return ok(r);
    } catch (e) { return fail(e); }
  });
  app.get('/api/tests/:id/questions', async (req) => ok({
    questions: store.all('SELECT * FROM test_questions WHERE test_id=? ORDER BY sort_order', req.params.id)
  }));
  app.post('/api/tests/:id/grade', async (req) => {
    try {
      const r = await gradeTest(store, { testId: req.params.id, answers: req.body?.answers || {} });
      return ok(r);
    } catch (e) { return fail(e); }
  });
  app.get('/api/tests', async () => ok({
    tests: store.all('SELECT * FROM weekly_tests ORDER BY id DESC'),
    attempts: store.all('SELECT * FROM test_attempts ORDER BY id DESC'),
    mistakes: store.all('SELECT m.*, q.stem, q.answer FROM mistakes m LEFT JOIN test_questions q ON q.id=m.question_id ORDER BY m.id DESC')
  }));

  // ---- 笔记 ----
  app.get('/api/notes', async () => ok({ notes: store.all('SELECT * FROM notes ORDER BY updated_at DESC') }));
  app.post('/api/notes', async (req) => {
    const { resourceId, moduleId, content } = req.body || {};
    const now = Date.now();
    const info = store.run('INSERT INTO notes(resource_id, module_id, content, summary, created_at, updated_at) VALUES(?,?,?,?,?,?)',
      resourceId || null, moduleId || null, content || '', '', now, now);
    return ok({ id: Number(info.lastInsertRowid) });
  });
  app.post('/api/notes/:id/summarize', async (req) => {
    try {
      const n = store.get('SELECT * FROM notes WHERE id=?', req.params.id);
      if (!n) throw new Error('笔记不存在');
      const summary = await summarizeNote(store, { title: '笔记', content: n.content });
      store.run('UPDATE notes SET summary=?, updated_at=? WHERE id=?', summary, Date.now(), req.params.id);
      return ok({ summary });
    } catch (e) { return fail(e); }
  });

  // ---- 知识库 ----
  app.get('/api/knowledge', async () => ok({ docs: store.all('SELECT id, title, source_url, file_path, length(content) AS size, created_at FROM knowledge_docs ORDER BY id DESC') }));
  app.post('/api/knowledge', async (req) => {
    const { title, sourceUrl, content } = req.body || {};
    const info = store.run('INSERT INTO knowledge_docs(title, source_url, file_path, content, created_at) VALUES(?,?,?,?,?)',
      title || '未命名', sourceUrl || '', '', content || '', Date.now());
    return ok({ id: Number(info.lastInsertRowid) });
  });
  app.delete('/api/knowledge/:id', async (req) => {
    store.run('DELETE FROM knowledge_docs WHERE id=?', req.params.id);
    return ok({ deleted: req.params.id });
  });

  // ---- 复习 ----
  app.get('/api/review', async () => ok({ due: dueReviews(store), queue: store.all('SELECT * FROM review_queue ORDER BY due_date') }));

  // ---- 对话教学 / 面试 ----
  app.post('/api/chat-sessions', async (req) => {
    const { sessionType, goalId, moduleId, title, role, domain, level } = req.body || {};
    const info = store.run('INSERT INTO chat_sessions(session_type, goal_id, module_id, title, role, domain, level, status, created_at) VALUES(?,?,?,?,?,?,?,?,?)',
      sessionType || 'socratic', goalId || null, moduleId || null, title || '', role || '导师', domain || '', level || '入门', 'active', Date.now());
    return ok({ id: Number(info.lastInsertRowid) });
  });
  app.get('/api/chat-sessions', async () => ok({
    sessions: store.all('SELECT * FROM chat_sessions ORDER BY id DESC')
  }));
  app.get('/api/chat-sessions/:id/messages', async (req) => ok({
    messages: store.all('SELECT * FROM chat_messages WHERE session_id=? ORDER BY id', req.params.id)
  }));
  app.post('/api/chat-sessions/:id/message', async (req) => {
    try {
      const { message } = req.body || {};
      const session = store.get('SELECT * FROM chat_sessions WHERE id=?', req.params.id);
      if (!session) throw new Error('会话不存在');
      const history = store.all('SELECT * FROM chat_messages WHERE session_id=? ORDER BY id', req.params.id);
      // 存用户消息
      store.run('INSERT INTO chat_messages(session_id, sender, content, created_at) VALUES(?,?,?,?)', req.params.id, 'user', message || '', Date.now());
      const updatedHistory = store.all('SELECT * FROM chat_messages WHERE session_id=? ORDER BY id', req.params.id);
      let reply;
      if (session.session_type === 'interview') {
        reply = await interviewChat(store, { sessionId: session.id, goalId: session.goal_id, domain: session.domain, level: session.level, role: session.role, message, history: updatedHistory });
      } else {
        reply = await socraticChat(store, { sessionId: session.id, moduleId: session.module_id, topic: session.title, message, history: updatedHistory });
      }
      // 存 AI 回复
      store.run('INSERT INTO chat_messages(session_id, sender, content, created_at) VALUES(?,?,?,?)', req.params.id, 'ai', reply, Date.now());
      return ok({ reply });
    } catch (e) { return fail(e); }
  });

  // ---- 番茄钟 ----
  app.post('/api/pomodoro', async (req) => {
    const { planItemId, minutes, startedAt, endedAt } = req.body || {};
    const info = store.run('INSERT INTO pomodoro_sessions(plan_item_id, minutes, started_at, ended_at) VALUES(?,?,?,?)',
      planItemId || null, minutes || 25, startedAt || Date.now(), endedAt || Date.now());
    return ok({ id: Number(info.lastInsertRowid) });
  });

  // ---- 学习报告导出 ----
  app.get('/api/report', async () => {
    const goals = store.all('SELECT * FROM study_goals');
    const plans = store.all('SELECT * FROM study_plans');
    const checkins = store.all('SELECT * FROM checkins');
    const tests = store.all('SELECT * FROM weekly_tests');
    const attempts = store.all('SELECT * FROM test_attempts');
    const notes = store.all('SELECT * FROM notes');
    const md = buildReport(goals, plans, checkins, tests, attempts, notes);
    return ok({ markdown: md });
  });
}

function addDays(dateStr, n) {
  const d = new Date(dateStr + 'T00:00:00+08:00');
  d.setDate(d.getDate() + n);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

function buildReport(goals, plans, checkins, tests, attempts, notes) {
  const lines = ['# 学习报告', '', '生成时间：' + todayStr(), ''];
  lines.push('## 学习目标', '');
  goals.forEach(g => lines.push('- ' + g.title + (g.domain ? '（' + g.domain + '）' : '')));
  lines.push('', '## 计划与打卡', '');
  plans.forEach(p => {
    const c = checkins.filter(x => x.plan_id === p.id).length;
    lines.push('- ' + p.name + '：' + c + ' 天打卡');
  });
  lines.push('', '## 测试成绩', '');
  attempts.forEach(a => lines.push('- 得分 ' + a.score + '（' + a.feedback + '）'));
  lines.push('', '## 学习笔记', '');
  notes.forEach(n => lines.push('- ' + (n.summary || n.content || '').slice(0, 100)));
  return lines.join('\n');
}
