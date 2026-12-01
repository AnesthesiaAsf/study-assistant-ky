import React, { useEffect, useState } from 'react';
import { apiGet, apiPost, apiDelete } from '../lib/api.js';

export default function KnowledgePage() {
  const [docs, setDocs] = useState([]);
  const [form, setForm] = useState({ title: '', sourceUrl: '', content: '' });
  const [notes, setNotes] = useState([]);
  const [noteForm, setNoteForm] = useState({ content: '' });
  const [msg, setMsg] = useState('');

  const load = async () => {
    const [k, n] = await Promise.all([apiGet('/knowledge'), apiGet('/notes')]);
    setDocs(k.docs); setNotes(n.notes);
  };
  useEffect(() => { load().catch(e => setMsg(e.message)); }, []);

  const addDoc = async () => {
    try {
      await apiPost('/knowledge', form);
      setForm({ title: '', sourceUrl: '', content: '' });
      setMsg('已加入知识库');
      load();
    } catch (e) { setMsg(e.message); }
  };
  const delDoc = async (id) => { await apiDelete('/knowledge/' + id); load(); };

  const addNote = async () => {
    await apiPost('/notes', { content: noteForm.content });
    setNoteForm({ content: '' });
    setMsg('笔记已保存');
    load();
  };
  const summarize = async (id) => {
    try {
      setMsg('生成摘要中...');
      const d = await apiPost('/notes/' + id + '/summarize', {});
      setMsg('摘要：' + d.summary);
      load();
    } catch (e) { setMsg(e.message); }
  };

  return (
    <div>
      <div className="card">
        <h2>自定义知识库（粘贴链接或粘贴文本）</h2>
        <p className="muted">加入的内容会参与"内容检索"，与 B站/GitHub 结果一起推荐。</p>
        <div className="field"><label>标题</label><input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} style={{ width: '100%' }} placeholder="例如：李宏毅机器学习笔记" /></div>
        <div className="field"><label>来源链接（可选）</label><input value={form.sourceUrl} onChange={e => setForm({ ...form, sourceUrl: e.target.value })} style={{ width: '100%' }} placeholder="https://..." /></div>
        <div className="field"><label>正文内容</label><textarea value={form.content} onChange={e => setForm({ ...form, content: e.target.value })} placeholder="粘贴文章全文 / 笔记内容" style={{ minHeight: 100 }} /></div>
        <button className="btn" onClick={addDoc}>加入知识库</button>
        {msg && <div className="muted">{msg}</div>}
        <ul className="list" style={{ marginTop: 10 }}>
          {docs.map(d => <li key={d.id} className="row" style={{ justifyContent: 'space-between' }}><span><strong>{d.title}</strong> <span className="muted">约 {d.size} 字</span></span><button className="btn danger" onClick={() => delDoc(d.id)}>删除</button></li>)}
          {!docs.length && <li className="muted">知识库为空</li>}
        </ul>
      </div>

      <div className="card">
        <h2>学习笔记</h2>
        <div className="field"><label>写笔记</label><textarea value={noteForm.content} onChange={e => setNoteForm({ ...noteForm, content: e.target.value })} placeholder="记录今天学到的内容..." /></div>
        <button className="btn" onClick={addNote}>保存笔记</button>
        <ul className="list" style={{ marginTop: 10 }}>
          {notes.map(n => (
            <li key={n.id}>
              <div>{n.content.slice(0, 120)}{n.content.length > 120 ? '...' : ''}</div>
              {n.summary && <div className="muted">摘要：{n.summary}</div>}
              <button className="btn secondary" onClick={() => summarize(n.id)}>AI 摘要</button>
            </li>
          ))}
          {!notes.length && <li className="muted">暂无笔记</li>}
        </ul>
      </div>
    </div>
  );
}
