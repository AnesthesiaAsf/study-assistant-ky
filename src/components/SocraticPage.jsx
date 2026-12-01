import React, { useEffect, useState } from 'react';
import { apiGet, apiPost } from '../lib/api.js';
import ChatBox from './ChatBox.jsx';

export default function SocraticPage() {
  const [goals, setGoals] = useState([]);
  const [modules, setModules] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [curSession, setCurSession] = useState(null);
  const [messages, setMessages] = useState([]);
  const [form, setForm] = useState({ goalId: '', moduleId: '', topic: '' });
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const loadGoals = () => apiGet('/goals').then(d => setGoals(d.goals));
  const loadSessions = () => apiGet('/chat-sessions').then(d => setSessions(d.sessions.filter(s => s.session_type === 'socratic')));
  useEffect(() => { loadGoals().catch(() => {}); loadSessions().catch(() => {}); }, []);

  const loadModules = async (goalId) => {
    const d = await apiGet('/goals/' + goalId + '/modules');
    setModules(d.modules);
  };

  const startSession = async () => {
    try {
      setMsg('开始教学...'); setBusy(true);
      const module = modules.find(m => m.id === Number(form.moduleId));
      const d = await apiPost('/chat-sessions', { sessionType: 'socratic', goalId: Number(form.goalId), moduleId: Number(form.moduleId), title: form.topic || module?.title || '新对话', role: '导师', domain: '', level: '入门' });
      setCurSession(d.id);
      // 首条消息
      const r = await apiPost('/chat-sessions/' + d.id + '/message', { message: '' });
      setMessages([{ sender: 'ai', content: r.reply }]);
      setMsg('');
      await loadSessions();
    } catch (e) { setMsg(e.message); } finally { setBusy(false); }
  };

  const openSession = async (id) => {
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
          <h2>苏格拉底式教学</h2>
          <p className="muted">AI 导师不直接给答案，通过提问引导你自己想明白。</p>
          <div className="field"><label>选择目标</label>
            <select value={form.goalId} onChange={e => { setForm({ ...form, goalId: e.target.value, moduleId: '' }); loadModules(e.target.value); }} style={{ width: '100%' }}>
              <option value="">请选择</option>
              {goals.map(g => <option key={g.id} value={g.id}>{g.title}</option>)}
            </select>
          </div>
          <div className="field"><label>选择知识点（模块）</label>
            <select value={form.moduleId} onChange={e => setForm({ ...form, moduleId: e.target.value })} style={{ width: '100%' }}>
              <option value="">请选择</option>
              {modules.map(m => <option key={m.id} value={m.id}>{m.title}</option>)}
            </select>
          </div>
          <div className="field"><label>或自定义话题</label>
            <input value={form.topic} onChange={e => setForm({ ...form, topic: e.target.value })} placeholder="例如：梯度下降" style={{ width: '100%' }} />
          </div>
          <button className="btn" onClick={startSession} disabled={busy || (!form.moduleId && !form.topic)}>{busy ? '开始中...' : '开始对话学习'}</button>
          {msg && <div className="err">{msg}</div>}
        </div>

        <div className="card">
          <h2>历史对话</h2>
          <ul className="list">
            {sessions.map(s => (
              <li key={s.id} className="row" style={{ justifyContent: 'space-between', cursor: 'pointer' }} onClick={() => openSession(s.id)}>
                <span>{s.title}</span>
                {curSession === s.id && <span className="tag">当前</span>}
              </li>
            ))}
            {!sessions.length && <li className="muted">暂无对话</li>}
          </ul>
        </div>
      </div>

      <div className="card">
        <h2>对话</h2>
        <ChatBox messages={messages} onSend={send} placeholder="回答导师的问题，或输入你的想法..." disabled={busy || !curSession} />
      </div>
    </div>
  );
}
