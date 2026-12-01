import React, { useEffect, useState } from 'react';
import { apiGet, apiPost } from '../lib/api.js';

export default function CalendarPage() {
  const [plans, setPlans] = useState([]);
  const [curPlan, setCurPlan] = useState(null);
  const [stats, setStats] = useState(null);
  const [msg, setMsg] = useState('');

  useEffect(() => { apiGet('/plans').then(d => setPlans(d.plans)).catch(e => setMsg(e.message)); }, []);

  const select = async (id) => {
    setCurPlan(id);
    const d = await apiGet('/plans/' + id + '/calendar');
    setStats(d);
  };

  const checkin = async () => {
    if (!curPlan) return;
    await apiPost('/checkin', { planId: curPlan, note: '' });
    setMsg('打卡成功！');
    select(curPlan);
  };

  const days = [];
  if (stats) {
    const now = new Date();
    const y = now.getFullYear(), m = now.getMonth();
    const first = new Date(y, m, 1);
    const startDow = (first.getDay() + 6) % 7;
    const total = new Date(y, m + 1, 0).getDate();
    for (let i = 0; i < startDow; i++) days.push(null);
    for (let d = 1; d <= total; d++) days.push(String(m + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0'));
  }

  return (
    <div>
      <div className="card">
        <h2>选择计划</h2>
        <div className="row">
          <select value={curPlan || ''} onChange={e => select(Number(e.target.value))}>
            <option value="">请选择</option>
            {plans.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <button className="btn" onClick={checkin} disabled={!curPlan}>今日打卡</button>
        </div>
        {msg && <div className="ok-text">{msg}</div>}
      </div>

      {stats && (
        <div className="card">
          <h2>学习统计</h2>
          <div className="row">
            <div className="card" style={{ flex: 1, textAlign: 'center' }}><h2>{stats.total}</h2><span className="muted">累计打卡</span></div>
            <div className="card" style={{ flex: 1, textAlign: 'center' }}><h2>{stats.streak}</h2><span className="muted">连续天数</span></div>
            <div className="card" style={{ flex: 1, textAlign: 'center' }}><h2>{stats.longest}</h2><span className="muted">最长连续</span></div>
          </div>
          <h3>本月日历（{new Date().getFullYear()}年{new Date().getMonth() + 1}月）</h3>
          <div className="calendar">
            {['一', '二', '三', '四', '五', '六', '日'].map(d => <div key={d} className="cell muted">{d}</div>)}
            {days.map((d, i) => d === null
              ? <div key={'e' + i} className="cell" />
              : <div key={d} className={'cell ' + ((stats.dates || []).includes(d) ? 'done' : '')}>{Number(d.split('-')[1])}</div>
            )}
          </div>
          <p className="muted">月份日期为 MM-DD（当月）。绿色块表示已打卡。</p>
        </div>
      )}
    </div>
  );
}
