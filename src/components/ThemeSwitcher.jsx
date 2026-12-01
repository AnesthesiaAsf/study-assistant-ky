import React, { useEffect, useState } from 'react';
import { THEMES, getTheme, setTheme, setCustomColors, getCustomColors } from '../lib/theme.js';

export default function ThemeSwitcher() {
  const [theme, setThemeState] = useState(getTheme());
  const [showCustom, setShowCustom] = useState(false);
  const [custom, setCustom] = useState(getCustomColors());

  useEffect(() => { initThemeFromState(); }, []);

  const initThemeFromState = () => {
    // 已在 theme.js 的 initTheme 处理，这里同步 UI 状态
  };

  const change = (id) => {
    setThemeState(id);
    setTheme(id);
    setShowCustom(id === 'custom');
  };

  const applyCustomColors = () => {
    setCustomColors(custom);
  };

  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      <select
        value={theme}
        onChange={(e) => change(e.target.value)}
        style={{ padding: '4px 8px', fontSize: 12, borderRadius: 6 }}
        title="切换主题"
      >
        {THEMES.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
      </select>
      {showCustom && (
        <span className="row" style={{ gap: 4 }}>
          <input type="color" value={custom.bg || '#f6f7f9'} onChange={(e) => setCustom({ ...custom, bg: e.target.value })} title="背景色" style={{ width: 30, height: 24, padding: 0 }} />
          <input type="color" value={custom.text || '#1f2329'} onChange={(e) => setCustom({ ...custom, text: e.target.value })} title="文字色" style={{ width: 30, height: 24, padding: 0 }} />
          <input type="color" value={custom.accent || '#4f6ef7'} onChange={(e) => setCustom({ ...custom, accent: e.target.value })} title="强调色" style={{ width: 30, height: 24, padding: 0 }} />
          <button className="btn secondary" onClick={applyCustomColors} style={{ padding: '3px 8px', fontSize: 12 }}>应用</button>
        </span>
      )}
    </div>
  );
}
