import React, { useEffect, useState } from 'react';
import { apiGet, apiPost, apiDelete } from '../lib/api.js';

export default function GoalPage() {
  const [goals, setGoals] = useState([]);
  const [form, setForm] = useState({ title: '', domain: '', requirements: '', level: '入门' });
  const [cur, setCur] = useState(null);
  const [modules, setModules] = useState([]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => apiGet('/goals').then(d => setGoals(d.goals));
  useEffect(() => { load().catch(e => setMsg(e.message)); }, []);

  const create = async () => {
    try {
      setBusy(true); setMsg('');
      const d = await apiPost('/goals', form);
      setCur(d.id);
      await load();
      await analyze(d.id, form);
    } catch (e) { setMsg(e.message); } finally { setBusy(false); }
  };

  const analyze = async (goalId, f) => {
    setMsg('正在生成学习模块...');
    try {
      await apiPost('/analyze', { goalId, ...f });
      await loadModules(goalId);
      setMsg('模块已生成，可在下方编辑后生成计划');
    } catch (e) { setMsg(e.message); }
  };

  const loadModules = async (goalId) => {
    const d = await apiGet('/goals/' + goalId + '/modules');
    setModules(d.modules);
  };

  const select = async (g) => { setCur(g.id); setForm({ title: g.title, domain: g.domain, requirements: g.requirements, level: g.level || '入门' }); loadModules(g.id); };

  const delModule = async (id) => { await apiDelete('/modules/' + id); if (cur) loadModules(cur); };
  const delGoal = async (id) => {
    if (!window.confirm('确定删除该学习目标及其全部计划、打卡、测试数据吗？此操作不可恢复。')) return;
    await apiDelete('/goals/' + id);
    if (cur === id) { setCur(null); setModules([]); }
    await load();
  };
  const toggleModule = async (id, done) => { await apiPost('/modules/' + id + '/done', { done }); if (cur) loadModules(cur); };

  const roots = modules.filter(m => !m.parent_id);
  const children = (pid) => modules.filter(m => m.parent_id === pid);

  return (
    <div>
      <div className="card">
        <h2>创建学习目标</h2>
        <div className="field"><label>学习方向 / 领域（例如：机器学习、日语、前端开发）</label><input value={form.domain} onChange={e => setForm({ ...form, domain: e.target.value })} style={{ width: '100%' }} placeholder="机器学习" /></div>
        <div className="field"><label>具体要求（可选）</label><textarea value={form.requirements} onChange={e => setForm({ ...form, requirements: e.target.value })} placeholder="偏工程实践，3 个月入门，希望达到能独立做项目的水平" /></div>
        <div className="field"><label>当前水平</label>
          <select value={form.level} onChange={e => setForm({ ...form, level: e.target.value })}>
            <option>入门</option><option>初级</option><option>中级</option><option>高级</option>
          </select>
        </div>
        <button className="btn" onClick={create} disabled={busy || !form.domain}>{busy ? '生成中...' : '生成学习模块'}</button>
        {msg && <div className="err">{msg}</div>}
      </div>

      <div className="card">
        <h2>已有目标</h2>
        <ul className="list">
          {goals.map(g => (
            <li key={g.id} className="row" style={{ justifyContent: 'space-between', cursor: 'pointer' }} onClick={() => select(g)}>
              <span><strong>{g.title}</strong> <span className="muted">{g.domain} · {g.level}</span></span>
              <span className="row">
                {cur === g.id && <span className="tag">当前查看</span>}
                <button className="btn danger" onClick={(e) => { e.stopPropagation(); delGoal(g.id); }}>删除</button>
              </span>
            </li>
          ))}
          {!goals.length && <li className="muted">还没有目标</li>}
        </ul>
      </div>

      {cur && (
        <div className="card">
          <h2>学习模块树（目标 #{cur}）</h2>
          <button className="btn secondary" onClick={() => analyze(cur, form)}>重新生成模块</button>
          <ul className="list" style={{ marginTop: 10 }}>
            {roots.map(m => (
              <li key={m.id}>
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <span><strong>{m.title}</strong> <span className="tag">{m.difficulty}</span> {m.done ? <span className="ok-text">✓已掌握</span> : null}</span>
                  <span className="row">
                    <button className="btn secondary" onClick={() => toggleModule(m.id, !m.done)}>{m.done ? '取消' : '标记完成'}</button>
                    <button className="btn danger" onClick={() => delModule(m.id)}>删</button>
                  </span>
                </div>
                {m.description && <div className="muted">{m.description}</div>}
                {children(m.id).length > 0 && (
                  <ul className="list" style={{ marginLeft: 20 }}>
                    {children(m.id).map(c => (
                      <li key={c.id} className="row" style={{ justifyContent: 'space-between' }}>
                        <span>- {c.title} <span className="tag">{c.difficulty}</span></span>
                        <span className="row">
                          <button className="btn secondary" onClick={() => toggleModule(c.id, !c.done)}>{c.done ? '取消' : '完成'}</button>
                          <button className="btn danger" onClick={() => delModule(c.id)}>删</button>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
            {!roots.length && <li className="muted">暂无模块</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
