// 主题管理：从 localStorage 读取，支持 4 种主题 + 自定义颜色
const THEME_KEY = 'study-assistant-theme';

export const THEMES = [
  { id: 'light', name: '浅色' },
  { id: 'dark', name: '深色' },
  { id: 'eye', name: '护眼绿' },
  { id: 'custom', name: '自定义' }
];

export function getTheme() {
  try { return localStorage.getItem(THEME_KEY) || 'light'; } catch { return 'light'; }
}

export function setTheme(id) {
  try { localStorage.setItem(THEME_KEY, id); } catch {}
  applyTheme(id);
}

export function setCustomColors({ bg, text, accent }) {
  try {
    localStorage.setItem('study-assistant-custom', JSON.stringify({ bg, text, accent }));
  } catch {}
  applyCustom();
}

export function getCustomColors() {
  try { return JSON.parse(localStorage.getItem('study-assistant-custom') || '{}'); } catch { return {}; }
}

export function applyTheme(id) {
  if (id === 'custom') { applyCustom(); return; }
  document.documentElement.setAttribute('data-theme', id);
  // 清掉自定义内联变量
  document.documentElement.style.removeProperty('--bg');
  document.documentElement.style.removeProperty('--text');
  document.documentElement.style.removeProperty('--accent');
}

export function applyCustom() {
  document.documentElement.setAttribute('data-theme', 'custom');
  const c = getCustomColors();
  if (c.bg) document.documentElement.style.setProperty('--bg', c.bg);
  if (c.text) document.documentElement.style.setProperty('--text', c.text);
  if (c.accent) document.documentElement.style.setProperty('--accent', c.accent);
}

// 初始化（模块加载时调用）
export function initTheme() {
  const t = getTheme();
  if (t === 'custom') applyCustom();
  else document.documentElement.setAttribute('data-theme', t);
}
