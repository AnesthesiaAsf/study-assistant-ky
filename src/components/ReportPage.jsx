import React, { useState } from 'react';
import { apiGet } from '../lib/api.js';

export default function ReportPage() {
  const [md, setMd] = useState('');
  const [msg, setMsg] = useState('');

  const gen = async () => {
    try {
      const d = await apiGet('/report');
      setMd(d.markdown);
    } catch (e) { setMsg(e.message); }
  };

  const download = () => {
    const blob = new Blob([md], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = '学习报告.md'; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="card">
      <h2>学习报告</h2>
      <div className="row">
        <button className="btn" onClick={gen}>生成报告</button>
        {md && <button className="btn secondary" onClick={download}>下载 Markdown</button>}
      </div>
      {msg && <div className="err">{msg}</div>}
      {md && <pre style={{ whiteSpace: 'pre-wrap', background: '#fafafa', padding: 14, borderRadius: 8, marginTop: 10 }}>{md}</pre>}
    </div>
  );
}
