import React, { useEffect, useState } from 'react';
import { apiGet, apiPost } from '../lib/api.js';

export default function PlanPage() {
  const [goals, setGoals] = useState([]);
  const [plans, setPlans] = useState([]);
  const [items, setItems] = useState([]);
  const [curPlan, setCurPlan] = useState(null);
  const [form, setForm] = useState({ goalId: '', periodDays: 30, dailyMinutes: 60, sources: ['bilibili', 'github'] });
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [resources, setResources] = useState({});

  const load = async () => {
    const [g, p] = await Promise.all([apiGet('/goals'), apiGet('/plans')]);
    setGoals(g.goals); setPlans(p.plans);
  };
  useEffect(() => { load().catch(e => setMsg(e.message)); }, []);

  const createAndGenerate = async () => {
    try {
      setBusy(true); setMsg('生成计划中，请稍候...');
      const p = await apiPost('/plans', { ...form, name: '学习计划', startDate: new Date().toISOString().slice(0, 10) });
      const d = await apiPost('/plans/generate', { planId: p.id, ...form });
      setCurPlan(p.id);
      setMsg('已生成 ' + d.items.length + ' 天计划');
      await load();
      await loadItems(p.id);
    } catch (e) { setMsg(e.message); } finally { setBusy(false); }
  };

  const loadItems = async (planId) => {
    const d = await apiGet('/plans/' + planId + '/items');
    setItems(d.items);
  };

  const toggleItem = async (id, done) => {
    await apiPost('/plan-items/' + id + '/done', { done });
    if (curPlan) loadItems(curPlan);
  };

  const searchRes = async (item) => {
    setMsg('检索资源中...');
    try {
      const d = await apiPost('/resources/search', { item, sources: form.sources, opts: {} });
      setResources(prev => ({ ...prev, [item.id]: d.resources }));
      setMsg('');
    } catch (e) { setMsg(e.message); }
  };

  const saveRes = async (r) => {
    await apiPost('/resources', { planItemId: r._itemId, source: r.source, title: r.title, url: r.url, summary: r.summary, score: r.score, signals: r.signals, needLogin: r.need_login, reason: r.reason });
    setMsg('已保存到该任务');
  };

  const sourceLabels = { bilibili: 'B站', github: 'GitHub', cnki: '知网', knowledge: '知识库' };

  return (
    <div>
      <div className="card">
        <h2>生成学习计划</h2>
        <div className="field"><label>选择目标</label>
          <select value={form.goalId} onChange={e => setForm({ ...form, goalId: e.target.value })}>
            <option value="">请选择</option>
            {goals.map(g => <option key={g.id} value={g.id}>{g.title}（{g.domain}）</option>)}
          </select>
        </div>
        <div className="row">
          <div className="field"><label>周期（天）</label><input type="number" value={form.periodDays} onChange={e => setForm({ ...form, periodDays: Number(e.target.value) })} style={{ width: 100 }} /></div>
          <div className="field"><label>每日时长（分钟）</label><input type="number" value={form.dailyMinutes} onChange={e => setForm({ ...form, dailyMinutes: Number(e.target.value) })} style={{ width: 100 }} /></div>
        </div>
        <div className="field"><label>内容来源</label>
          <div className="row">
            {['bilibili', 'github', 'cnki', 'knowledge'].map(s => (
              <label key={s} className="row" style={{ display: 'inline-flex' }}>
                <input type="checkbox" checked={form.sources.includes(s)} onChange={e => {
                  const arr = e.target.checked ? [...form.sources, s] : form.sources.filter(x => x !== s);
                  setForm({ ...form, sources: arr });
                }} /> {sourceLabels[s]}
              </label>
            ))}
          </div>
        </div>
        <button className="btn" onClick={createAndGenerate} disabled={busy || !form.goalId}>{busy ? '生成中...' : '生成计划'}</button>
        {msg && <div className="err">{msg}</div>}
      </div>

      <div className="card">
        <h2>已有计划</h2>
        <ul className="list">
          {plans.map(p => (
            <li key={p.id} className="row" style={{ justifyContent: 'space-between', cursor: 'pointer' }} onClick={() => { setCurPlan(p.id); loadItems(p.id); }}>
              <span><strong>{p.name}</strong> <span className="muted">{p.goal_title} · {p.period_days} 天 · 每天 {p.daily_minutes} 分钟</span></span>
              {curPlan === p.id && <span className="tag">当前</span>}
            </li>
          ))}
          {!plans.length && <li className="muted">还没有计划</li>}
        </ul>
      </div>

      {items.length > 0 && (
        <div className="card">
          <h2>每日任务（点击"检索资源"获取高质量链接）</h2>
          <ul className="list">
            {items.map(it => (
              <li key={it.id}>
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <span>
                    <span className="tag">Day {it.date}</span>
                    <strong>{it.title}</strong> <span className="muted">· {it.minutes} 分钟</span>
                    {it.status === 'done' ? <span className="ok-text"> ✓已完成</span> : null}
                  </span>
                  <span className="row">
                    <button className="btn secondary" onClick={() => toggleItem(it.id, it.status !== 'done')}>{it.status === 'done' ? '标记未完成' : '标记完成'}</button>
                    <button className="btn" onClick={() => searchRes(it)}>检索资源</button>
                  </span>
                </div>
                {it.detail && <div className="muted">{it.detail}</div>}
                {(resources[it.id] || []).map((r, i) => (
                  <div className="resource-item" key={i}>
                    <div><a href={r.url} target="_blank" rel="noreferrer">{r.title}</a> <span className="tag">{sourceLabels[r.source] || r.source}</span> <span className="score">{r.score} 分</span> {r.need_login ? <span className="tag">需登录</span> : null}</div>
                    {r.summary && <div className="muted">{r.summary}</div>}
                    {r.reason && <div className="muted">依据：{r.reason}</div>}
                    <button className="btn secondary" onClick={() => saveRes({ ...r, _itemId: it.id })}>保存</button>
                  </div>
                ))}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
