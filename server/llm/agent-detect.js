// Agent 自动检测：识别本机已登录的 Agent 接入点，供"一键接入"。
// 关键事实（实测验证）：
// - WorkBuddy/Qoder 等 desktop 客户端【不】直接暴露 OpenAI 兼容端口（用命名管道+内部RPC）。
// - 真正可用的入口是 dsh-our-free-model 的 magpie 引擎网关（默认 127.0.0.1:8326），
//   它已聚合 WorkBuddy/DeepSeek/Qwen 等账号渠道，凭据在 ~/.dsh/openai-gateway/api-key。
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';

const HOME = os.homedir();

function expandHome(p) {
  if (!p) return null;
  if (p.startsWith('~/')) return path.join(HOME, p.slice(2));
  return p;
}

function readFileText(p) {
  const fp = expandHome(p);
  if (!fp) return null;
  try { return fs.readFileSync(fp, 'utf8').trim(); } catch { return null; }
}

function readJson(p) {
  const t = readFileText(p);
  if (!t) return null;
  try { return JSON.parse(t); } catch { return null; }
}

function getByPath(obj, dotPath) {
  if (!obj || !dotPath) return undefined;
  return dotPath.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
}

function exists(p) {
  const fp = expandHome(p);
  return !!fp && fs.existsSync(fp);
}

// 读取某个 Agent 的真实凭据（仅供服务端内部使用，绝不下发前端）
export function getAgentCredential(agentId) {
  if (agentId === 'ofm') {
    const key = readFileText('~/.dsh/openai-gateway/api-key');
    if (key) return { apiKey: key };
    const magpie = readJson('~/.dsh/our-free-model/magpie/config/magpie/caller-keys.json');
    const entry = Array.isArray(magpie) ? magpie.find(k => k.secret) : null;
    if (entry?.secret) return { apiKey: entry.secret };
  }
  return { apiKey: '' };
}

// 探测端口是否暴露 OpenAI 兼容 /v1/models（支持带 key）
async function probePort(port, apiKey = '') {
  const base = 'http://127.0.0.1:' + port;
  for (const url of [base + '/v1/models', base + '/models']) {
    try {
      const headers = { 'Content-Type': 'application/json' };
      if (apiKey) headers['Authorization'] = 'Bearer ' + apiKey;
      const res = await fetch(url, { signal: AbortSignal.timeout(2500), headers });
      if (!res.ok) continue;
      const data = await res.json().catch(() => null);
      const arr = data?.data || data?.models || [];
      const models = arr.map(m => m.id || m.name).filter(Boolean);
      if (models.length) return { port, baseUrl: base + '/v1', models: models.slice(0, 40) };
    } catch {}
  }
  return null;
}

function portOf(preset) {
  const ports = [];
  if (preset.fixedPort) ports.push(preset.fixedPort);
  if (preset.portFile) {
    const j = readJson(preset.portFile.path);
    const v = getByPath(j, preset.portFile.jsonPath);
    if (v && Number(v) > 0) ports.push(Number(v));
  }
  for (const p of (preset.portScan || [])) ports.push(p);
  return [...new Set(ports)];
}

function loginState(preset) {
  if (!preset.loginStateFile) return 'unknown';
  if (!exists(preset.loginStateFile)) return 'no';
  if (preset.loginField) {
    const j = readJson(preset.loginStateFile);
    const v = getByPath(j, preset.loginField);
    if (preset.loginWhen) return preset.loginWhen(v) ? 'yes' : 'no';
    if (typeof v === 'boolean') return v ? 'yes' : 'no';
    if (v === undefined || v === null) return 'unknown';
    return String(v) === preset.loginEquals ? 'yes' : 'no';
  }
  return 'yes';
}

// 各 Agent 预设。loginUrl 全部指向国内官网。
export const AGENT_PRESETS = [
  {
    id: 'ofm',
    name: 'OFM 聚合网关（含 WorkBuddy/DeepSeek/Qwen 账号）',
    fixedPort: 8326,
    portFile: { path: '~/.dsh/our-free-model/magpie/owner.lock', jsonPath: 'port' },
    portScan: [8326, 18899, 53635, 53636],
    // 登录态 = 网关凭据文件存在
    loginStateFile: '~/.dsh/openai-gateway/api-key',
    loginUrl: '',
    hint: '已聚合本机 WorkBuddy 等账号的模型，一键接入即可使用',
    needsLogin: false,
    credential: 'ofm'
  },
  {
    id: 'workbuddy',
    name: 'WorkBuddy',
    portScan: [],
    loginStateFile: '~/.workbuddy/keyblob',
    loginUrl: 'https://www.workbuddy.cn',
    hint: 'WorkBuddy 桌面端不直接暴露接口，请通过上方「OFM 聚合网关」接入',
    needsLogin: true,
    credential: ''
  },
  {
    id: 'qoder',
    name: 'Qoder',
    portScan: [37234, 52310, 32100],
    loginStateFile: '~/.qoder/.qoder-app-status.json',
    loginField: 'logged_in',
    loginUrl: 'https://qoder.com',
    hint: 'Qoder 桌面端不直接暴露接口，请通过「OFM 聚合网关」接入',
    needsLogin: true,
    credential: ''
  },
  {
    id: 'kimi',
    name: 'Kimi',
    portScan: [36789],
    loginStateFile: '~/.kimi-webbridge/identity.json',
    loginUrl: 'https://kimi.moonshot.cn',
    hint: '通过 Kimi WebBridge 接入',
    needsLogin: true,
    credential: ''
  },
  {
    id: 'doubao',
    name: '豆包',
    portScan: [39000],
    loginStateFile: null,
    loginUrl: 'https://www.doubao.com',
    hint: '打开豆包网页端扫码登录',
    needsLogin: true,
    credential: ''
  },
  {
    id: 'trae',
    name: 'Trae',
    portScan: [39088],
    loginStateFile: null,
    loginUrl: 'https://www.trae.com.cn',
    hint: '打开 Trae 国内版登录',
    needsLogin: true,
    credential: ''
  },
  {
    id: 'codex',
    name: 'Codex / ChatGPT',
    portScan: [39086],
    loginStateFile: '~/.codex/.codex-global-state.json',
    loginField: 'electron-renderer-content-owner',
    loginWhen: (v) => v && v !== 'signed-out',
    loginUrl: 'https://chatgpt.com/codex',
    hint: '打开 Codex 网页端登录',
    needsLogin: true,
    credential: ''
  }
];

// 主检测
export async function detectAgents() {
  const results = [];
  for (const preset of AGENT_PRESETS) {
    const state = loginState(preset);
    const ports = portOf(preset);
    // 只有带 credential 的预设才读取真实 key 做探测
    const cred = preset.credential ? getAgentCredential(preset.credential) : { apiKey: '' };
    let endpoint = null;
    for (const p of ports) {
      endpoint = await probePort(p, cred.apiKey);
      if (endpoint) break;
    }
    results.push({
      id: preset.id,
      name: preset.name,
      loggedIn: state,
      running: !!endpoint,
      port: endpoint ? endpoint.port : (ports[0] || null),
      baseUrl: endpoint ? endpoint.baseUrl : null,
      models: endpoint ? endpoint.models : [],
      loginUrl: preset.loginUrl || '',
      hint: preset.hint || '',
      needsLogin: preset.needsLogin,
      hasKey: !!cred.apiKey,
      keyHint: cred.apiKey ? '…' + cred.apiKey.slice(-4) : '',
      credential: preset.credential || ''
    });
  }
  return results;
}

// 扫描常见端口（兜底）
export async function scanCommonPorts() {
  const ports = [8326, 18899, 53635, 53636, 11434, 1234, 8080, 8000, 3000, 4000, 5173, 3020];
  const found = [];
  for (const p of ports) {
    // 8326 需要 key
    const key = p === 8326 ? getAgentCredential('ofm').apiKey : '';
    const e = await probePort(p, key);
    if (e) found.push(e);
  }
  return found;
}
