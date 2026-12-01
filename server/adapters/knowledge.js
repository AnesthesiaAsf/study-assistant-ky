// 自定义知识库检索：SQLite LIKE 全文粗排 + 信号（可选）。
export async function search(query, store) {
  const like = '%' + String(query).replace(/[%_]/g, '') + '%';
  const rows = store.all(
    'SELECT id, title, source_url, file_path, substr(content,1,200) AS excerpt FROM knowledge_docs WHERE title LIKE ? OR content LIKE ? LIMIT 20',
    like, like
  );
  return rows.map(r => ({
    title: r.title,
    url: r.source_url || ('file://' + (r.file_path || '')),
    summary: r.excerpt,
    source: 'knowledge',
    score: 60,
    signals: { kind: '本地知识库', doc_id: r.id },
    need_login: false
  }));
}
