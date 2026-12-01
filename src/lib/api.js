export async function api(path, options = {}) {
  const headers = options.body ? { 'Content-Type': 'application/json' } : undefined;
  const res = await fetch('/api' + path, {
    headers,
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined
  });
  const json = await res.json().catch(() => ({ ok: false, error: '响应解析失败' }));
  if (!json.ok) throw new Error(json.error || '请求失败');
  return json.data;
}

export const apiGet = (p) => api(p);
export const apiPost = (p, body) => api(p, { method: 'POST', body });
export const apiDelete = (p) => api(p, { method: 'DELETE' });
