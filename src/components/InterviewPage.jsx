import React, { useEffect, useState } from 'react';
import { apiGet, apiPost } from '../lib/api.js';
import ChatBox from './ChatBox.jsx';

export default function InterviewPage() {
  const [goals, setGoals] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [curSession, setCurSession] = useState(null);
  const [messages, setMessages] = useState([]);
  const [form, setForm] = useState({ goalId: '', role: '技术', level: '初级' });
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    apiGet('/goals').then(d => setGoals(d.goals)).catch(() => {});
    apiGet('/chat-sessions').then(d => setSessions(d.sessions.filter(s => s.session_type === 'interview'))).catch(() => {});
  }, []);

  const start = async () => {
    try {
      setBusy(true); setMsg('面试开始...');
      const goal = goals.find(g => g.id === Number(form.goalId));
      const d = await apiPost('/chat-sessions', { sessionType: 'interview', goalId: Number(form.goalId), moduleId: null, title: goal?.domain || goal?.title || '模拟面试', role: form.role, domain: goal?.domain || goal?.title || '', level: form.level });
      setCurSession(d.id);
      const r = await apiPost('/chat-sessions/' + d.id + '/message', { message: '' });
      setMessages([{ sender: 'ai', content: r.reply }]);
      setMsg('');
      setSessions(await apiGet('/chat-sessions').then(x => x.sessions.filter(s => s.session_type === 'interview')));
    } catch (e) { setMsg(e.message); } finally { setBusy(false); }
  };

  const open = async (id) => {
    setCurSession(id);
    const d = await apiGet('/chat-sessions/' + id + '/messages');
    setMessages(d.messages);
  };

  const send = async (text) => {
    if (!curSession) return;
    setBusy(true);
    setMessages(prev => [...prev, { sender: 'user', content: text }]);
    try {
      const r = await apiPost('/chat-sessions/' + curSession + '/message', { message: text });
      setMessages(prev => [...prev, { sender: 'ai', content: r.reply }]);
    } catch (e) { setMsg(e.message); } finally { setBusy(false); }
  };

  return (
    <div className="grid2">
      <div>
        <div className="card">
          <h2>模拟面试</h2>
          <p className="muted">AI 面试官根据你的学习内容出题，检验真实掌握程度。</p>
          <div className="field"><label>选择目标</label>
            <select value={form.goalId} onChange={e => setForm({ ...form, goalId: e.target.value })} style={{ width: '100%' }}>
              <option value="">请选择</option>
              {goals.map(g => <option key={g.id} value={g.id}>{g.title}</option>)}
            </select>
          </div>
          <div className="row">
            <div className="field" style={{ flex: 1 }}><label>面试角色</label>
              <select value={form.role} onChange={e => setForm({ ...form, role: e.target.value })} style={{ width: '100%' }}>
                <option>技术面试官</option><option>HR 面试官</option><option>资深专家</option>
              </select>
            </div>
            <div className="field" style={{ flex: 1 }}><label>目标水平</label>
              <select value={form.level} onChange={e => setForm({ ...form, level: e.target.value })} style={{ width: '100%' }}>
                <option>初级</option><option>中级</option><option>高级</option>
              </select>
            </div>
          </div>
          <button className="btn" onClick={start} disabled={busy || !form.goalId}>{busy ? '面试中...' : '开始面试'}</button>
          {msg && <div className="err">{msg}</div>}
        </div>

        <div className="card">
          <h2>历史面试</h2>
          <ul className="list">
            {sessions.map(s => (
              <li key={s.id} className="row" style={{ justifyContent: 'space-between', cursor: 'pointer' }} onClick={() => open(s.id)}>
                <span>{s.title} <span className="muted">{s.role} · {s.level}</span></span>
                {curSession === s.id && <span className="tag">当前</span>}
              </li>
            ))}
            {!sessions.length && <li className="muted">暂无面试记录</li>}
          </ul>
        </div>
      </div>

      <div className="card">
        <h2>面试对话</h2>
        <ChatBox messages={messages} onSend={send} placeholder="回答面试官的问题..." disabled={busy || !curSession} />
      </div>
    </div>
  );
}
