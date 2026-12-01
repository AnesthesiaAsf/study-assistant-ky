async function normalizeBaseUrl(baseUrl) {
  let u = String(baseUrl || '').trim().replace(/\/+$/, '');
  if (!u) throw new Error('未配置 base_url');
  if (!/^https?:\/\//.test(u)) u = 'http://' + u;
  if (!/\/v\d+$/.test(u)) u = u.replace(/\/+$/, '') + '/v1';
  return u;
}

export async function listModels({ base_url, api_key }) {
  const base = await normalizeBaseUrl(base_url);
  const url = base.replace(/\/+$/, '') + '/models';
  const headers = { 'Content-Type': 'application/json' };
  if (api_key) headers['Authorization'] = 'Bearer ' + api_key;
  const res = await fetch(url, { method: 'GET', headers });
  if (!res.ok) throw new Error('list models ' + res.status + ': ' + (await res.text().catch(() => '')).slice(0, 300));
  const data = await res.json();
  const arr = data.data || data.models || [];
  return arr.map(m => m.id || m.name).filter(Boolean);
}

export async function chat({ base_url, api_key, model, messages, temperature = 0.4, maxTokens = 4096, jsonMode = false, timeoutMs = 120000 }) {
  if (!model) {
    const models = await listModels({ base_url, api_key }).catch(() => []);
    model = models[0];
  }
  if (!model) throw new Error('未选择模型');
  const base = await normalizeBaseUrl(base_url);
  const url = base.replace(/\/+$/, '') + '/chat/completions';
  const headers = { 'Content-Type': 'application/json' };
  if (api_key) headers['Authorization'] = 'Bearer ' + api_key;
  const body = { model, messages, temperature, max_tokens: maxTokens, stream: false };
  if (jsonMode) body.response_format = { type: 'json_object' };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let res;
  try {
    res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
  const text = await res.text();
  if (!res.ok) throw new Error('chat ' + res.status + ': ' + text.slice(0, 500));
  let data;
  try { data = JSON.parse(text); } catch { data = { raw: text }; }
  const content = data?.choices?.[0]?.message?.content ?? data?.output_text ?? data?.message?.content ?? text;
  if (typeof content !== 'string') throw new Error('LLM 返回格式异常');
  return content;
}

export async function chatJSON(opts) {
  const raw = await chat({ ...opts, jsonMode: true });
  return parseJSONLoose(raw);
}

export function parseJSONLoose(text) {
  let t = String(text).trim();
  const fence = String.fromCharCode(96).repeat(3);
  t = t.replace(new RegExp('^' + fence + '(?:json)?\\s*', 'i'), '')
       .replace(new RegExp(fence + '\\s*$'), '').trim();
  const start = t.indexOf('{');
  const end = t.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) throw new Error('无法从 LLM 输出解析 JSON');
  return JSON.parse(t.slice(start, end + 1));
}
