import React, { useEffect, useState } from 'react';
import { apiGet, apiPost } from '../lib/api.js';

export default function TestPage() {
  const [plans, setPlans] = useState([]);
  const [tests, setTests] = useState([]);
  const [attempts, setAttempts] = useState([]);
  const [mistakes, setMistakes] = useState([]);
  const [form, setForm] = useState({ planId: '', weekIndex: 1 });
  const [curTest, setCurTest] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [msg, setMsg] = useState('');

  const load = async () => {
    const [p, t] = await Promise.all([apiGet('/plans'), apiGet('/tests')]);
    setPlans(p.plans); setTests(t.tests); setAttempts(t.attempts); setMistakes(t.mistakes);
  };
  useEffect(() => { load().catch(e => setMsg(e.message)); }, []);

  const generate = async () => {
    try {
      setMsg('出题中...');
      const d = await apiPost('/tests/generate', form);
      setCurTest(d.testId);
      setQuestions(d.questions);
      setAnswers({});
      setResult(null);
      setMsg('已生成 ' + d.questions.length + ' 题');
      await load();
    } catch (e) { setMsg(e.message); }
  };

  const openTest = async (id) => {
    const d = await apiGet('/tests/' + id + '/questions');
    setCurTest(id); setQuestions(d.questions); setAnswers({}); setResult(null);
  };

  const grade = async () => {
    try {
      setMsg('批改中...');
      const d = await apiPost('/tests/' + curTest + '/grade', { answers });
      setResult(d);
      setMsg('');
      await load();
    } catch (e) { setMsg(e.message); }
  };

  return (
    <div>
      <div className="card">
        <h2>生成周测</h2>
        <div className="row">
          <select value={form.planId} onChange={e => setForm({ ...form, planId: e.target.value })}>
            <option value="">选择计划</option>
            {plans.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <input type="number" value={form.weekIndex} min={1} onChange={e => setForm({ ...form, weekIndex: Number(e.target.value) })} style={{ width: 80 }} />
          <button className="btn" onClick={generate} disabled={!form.planId}>生成测试</button>
        </div>
        {msg && <div className="err">{msg}</div>}
      </div>

      {questions.length > 0 && (
        <div className="card">
          <h2>答题（测试 #{curTest}）</h2>
          {questions.map((q, i) => (
            <div key={q.id} className="resource-item">
              <div><strong>{i + 1}. {q.stem}</strong> <span className="tag">{q.qtype === 'choice' ? '选择' : q.qtype === 'short' ? '简答' : '操作'}</span></div>
              {q.qtype === 'choice' && (JSON.parse(q.options || '[]')).map((o, j) => (
                <label key={j} className="row" style={{ display: 'flex' }}>
                  <input type="radio" name={'q' + q.id} checked={answers[q.id] === o} onChange={() => setAnswers({ ...answers, [q.id]: o })} /> {o}
                </label>
              ))}
              {q.qtype !== 'choice' && <textarea value={answers[q.id] || ''} onChange={e => setAnswers({ ...answers, [q.id]: e.target.value })} placeholder="输入你的答案" />}
              {result && result.perQuestion?.[i] && <div className={result.perQuestion[i].correct ? 'ok-text' : 'err'}>{result.perQuestion[i].correct ? '✓ 正确' : '✗ 错误'} {result.perQuestion[i].comment || ''}</div>}
            </div>
          ))}
          {!result && <button className="btn" onClick={grade}>提交批改</button>}
          {result && (
            <div className="resource-item">
              <h3>得分：<span className="ok-text">{result.score}</span></h3>
              <p>{result.feedback}</p>
            </div>
          )}
        </div>
      )}

      <div className="card">
        <h2>历史测试与错题</h2>
        <ul className="list">
          {tests.map(t => <li key={t.id} className="row" style={{ justifyContent: 'space-between', cursor: 'pointer' }} onClick={() => openTest(t.id)}><span>{t.title}</span><span className="tag">打开</span></li>)}
          {!tests.length && <li className="muted">暂无测试</li>}
        </ul>
        <h3>错题本</h3>
        <ul className="list">
          {mistakes.map(m => <li key={m.id}><div className="muted">{m.stem}</div><div>你的答案：{m.user_answer} | 标准：{m.answer}</div></li>)}
          {!mistakes.length && <li className="muted">暂无错题</li>}
        </ul>
      </div>
    </div>
  );
}
