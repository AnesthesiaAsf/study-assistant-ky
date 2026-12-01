import React, { useEffect, useState } from 'react';
import { apiGet, apiPost, apiDelete } from './lib/api.js';
import ConfigPage from './components/ConfigPage.jsx';
import GoalPage from './components/GoalPage.jsx';
import PlanPage from './components/PlanPage.jsx';
import CalendarPage from './components/CalendarPage.jsx';
import TestPage from './components/TestPage.jsx';
import KnowledgePage from './components/KnowledgePage.jsx';
import ReportPage from './components/ReportPage.jsx';
import SocraticPage from './components/SocraticPage.jsx';
import InterviewPage from './components/InterviewPage.jsx';
import ThemeSwitcher from './components/ThemeSwitcher.jsx';
import { initTheme } from './lib/theme.js';

const TABS = [
  { id: 'config', label: '模型配置' },
  { id: 'goal', label: '学习目标' },
  { id: 'plan', label: '学习计划' },
  { id: 'calendar', label: '打卡日历' },
  { id: 'test', label: '周测' },
  { id: 'knowledge', label: '知识库' },
  { id: 'socratic', label: '对话学习' },
  { id: 'interview', label: '模拟面试' },
  { id: 'report', label: '报告' }
];

export default function App() {
  const [tab, setTab] = useState('config');
  const [state, setState] = useState(null);

  useEffect(() => { apiGet('/state').then(setState).catch(() => setState({ dataDir: '未知' })); }, []);
  useEffect(() => { initTheme(); }, []);

  return (
    <div className="app">
      <header className="top">
        <h1>学习助手.ky.1.1.0</h1>
        <span className="badge">本机运行 · 数据本地保存</span>
        <span className="muted" style={{ marginLeft: 'auto' }}>{state?.dataDir || ''}</span>
        <ThemeSwitcher />
      </header>
      <nav className="tabs">
        {TABS.map(t => (
          <button key={t.id} className={tab === t.id ? 'active' : ''} onClick={() => setTab(t.id)}>{t.label}</button>
        ))}
      </nav>
      {tab === 'config' && <ConfigPage />}
      {tab === 'goal' && <GoalPage />}
      {tab === 'plan' && <PlanPage />}
      {tab === 'calendar' && <CalendarPage />}
      {tab === 'test' && <TestPage />}
      {tab === 'knowledge' && <KnowledgePage />}
      {tab === 'socratic' && <SocraticPage />}
      {tab === 'interview' && <InterviewPage />}
      {tab === 'report' && <ReportPage />}
    </div>
  );
}
