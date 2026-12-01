// GitHub 仓库检索：REST search API。可选 personal token 解除限流。
export async function search(query, { token } = {}) {
  const q = encodeURIComponent(query + ' in:name,description,readme');
  const url = 'https://api.github.com/search/repositories?q=' + q + '&sort=stars&order=desc&per_page=10';
  const headers = { 'Accept': 'application/vnd.github+json', 'User-Agent': 'study-assistant' };
  if (token) headers['Authorization'] = 'Bearer ' + token;
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error('github ' + res.status + ' ' + (await res.text().catch(() => '')).slice(0, 200));
  const data = await res.json();
  return (data.items || []).map(r => {
    const days = r.pushed_at ? Math.round((Date.now() - new Date(r.pushed_at).getTime()) / 86400000) : null;
    return {
      title: r.full_name,
      url: r.html_url,
      summary: (r.description || '').slice(0, 160),
      source: 'github',
      score: Math.round(Math.min(100, (Math.log10((r.stargazers_count || 0) + 1) * 18) + Math.min(15, (r.forks_count || 0) / 1000) - Math.min(20, (days ?? 999) / 90))),
      signals: { stars: r.stargazers_count, forks: r.forks_count, language: r.language, pushed_at: r.pushed_at, topics: (r.topics || []).slice(0, 5) },
      need_login: false
    };
  });
}
