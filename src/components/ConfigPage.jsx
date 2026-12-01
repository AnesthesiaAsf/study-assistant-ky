import React, { useEffect, useState } from 'react';
import { apiGet, apiPost, apiDelete } from '../lib/api.js';

export default function ConfigPage() {
  const [mode, setMode] = useState('key'); // 'key' | 'agent'
  const [providers, setProviders] = useState([]);
  const [agents, setAgents] = useState([]);
  const [ports, setPorts] = useState([]);
  const [detecting, setDetecting] = useState(false);
  const [msg, setMsg] = useState('');
  const [models, setModels] = useState([]);
  const [cnkiCfg, setCnkiCfg] = useState({ mode: 'public', mcpCommand: '', mcpCwd: '' });

  // API Key 表单
  const [keyForm, setKeyForm] = useState({ name: '', baseUrl: '', apiKey: '' });

  const load = () => apiGet('/providers').then(d => setProviders(d.providers));
  useEffect(() => {
    load().catch(e => setMsg(e.message));
    apiGet('/cnki-config').then(d => setCnkiCfg(d.config || { mode: 'public', mcpCommand: '', mcpCwd: '' })).catch(() => {});
  }, []);

  const detect = async () => {
    setDetecting(true); setMsg('正在检测本机 Agent...');
    try {
      const d = await apiGet('/agents/detect');
      setAgents(d.agents); setPorts(d.ports);
      const running = d.agents.filter(a => a.running).length;
      setMsg(running ? '检测到 ' + running + ' 个运行中的 Agent' : '未检测到运行中的 Agent，可尝试登录或手动选择');
    } catch (e) { setMsg(e.message); } finally { setDetecting(false); }
  };

  // API Key 保存
  const saveKey = async () => {
    try {
      setMsg('');
      const id = 'key_' + Date.now();
      await apiPost('/providers', { id, name: keyForm.name || 'API Key', baseUrl: keyForm.baseUrl, apiKey: keyForm.apiKey, model: '', isActive: 1 });
      setMsg('已保存并启用');
      setKeyForm({ name: '', baseUrl: '', apiKey: '' });
      await load();
    } catch (e) { setMsg(e.message); }
  };

  // 一键接入 Agent
  const connectAgent = async (agent) => {
    try {
      setMsg('正在连接 ' + agent.name + '...');
      if (!agent.running) {
        // 未运行：提示去登录，同时尝试连接（若端口存在）
      }
      const d = await apiPost('/providers/connect-agent', { name: agent.name, baseUrl: agent.baseUrl, model: agent.models?.[0] || '', credential: agent.credential || '' });
      setModels(d.models || []);
      setMsg('已接入 ' + agent.name + (d.models?.length ? '，发现 ' + d.models.length + ' 个模型' : ''));
      await load();
    } catch (e) { setMsg(e.message); }
  };

  const del = async (id) => { await apiDelete('/providers/' + id); load(); };

  const saveCnki = async () => {
    try {
      await apiPost('/cnki-config', { config: cnkiCfg });
      setMsg('知网配置已保存');
    } catch (e) { setMsg(e.message); }
  };

  const stateLabel = { yes: '已登录', no: '未登录', unknown: '未知' };
  const stateColor = { yes: '#16a34a', no: '#d97706', unknown: '#6b7280' };

  return (
    <div>
      {/* 顶部分两种模式 */}
      <div className="card" style={{ textAlign: 'center' }}>
        <h2>接入 AI 模型</h2>
        <p className="muted">二选一即可，小白也能一步搞定</p>
        <div className="row" style={{ justifyContent: 'center', marginTop: 10 }}>
          <button className={'btn ' + (mode === 'key' ? '' : 'secondary')} style={{ minWidth: 160 }} onClick={() => { setMode('key'); setMsg(''); }}>
            🔑 我有 API Key
          </button>
          <button className={'btn ' + (mode === 'agent' ? '' : 'secondary')} style={{ minWidth: 160 }} onClick={() => { setMode('agent'); setMsg(''); detect(); }}>
            🤖 用已登录的 Agent
          </button>
        </div>
      </div>

      {/* 模式一：API Key */}
      {mode === 'key' && (
        <div className="card">
          <h2>填入 API Key</h2>
          <div className="field"><label>名称（助记，随便起）</label><input value={keyForm.name} onChange={e => setKeyForm({ ...keyForm, name: e.target.value })} placeholder="例如：DeepSeek 官方" style={{ width: '100%' }} /></div>
          <div className="field"><label>接口地址 URL</label><input value={keyForm.baseUrl} onChange={e => setKeyForm({ ...keyForm, baseUrl: e.target.value })} placeholder="https://api.deepseek.com （会自动补 /v1）" style={{ width: '100%' }} /></div>
          <div className="field"><label>API Key</label><input type="password" value={keyForm.apiKey} onChange={e => setKeyForm({ ...keyForm, apiKey: e.target.value })} placeholder="sk-..." style={{ width: '100%' }} /></div>
          <button className="btn" onClick={saveKey} disabled={!keyForm.baseUrl || !keyForm.apiKey}>保存并启用</button>
          <p className="muted" style={{ marginTop: 8 }}>模型会自动从接口读取，无需手动填。密钥加密保存在本机。</p>
        </div>
      )}

      {/* 模式二：Agent */}
      {mode === 'agent' && (
        <div className="card">
          <h2>本机已登录的 Agent</h2>
          <div className="row" style={{ marginBottom: 12 }}>
            <button className="btn secondary" onClick={detect} disabled={detecting}>{detecting ? '检测中...' : '重新检测'}</button>
          </div>
          {msg && <div className="err">{msg}</div>}

          <ul className="list">
            {agents.map(a => (
              <li key={a.id} className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ flex: 1 }}>
                  <div className="row" style={{ alignItems: 'center' }}>
                    <strong>{a.name}</strong>
                    <span className="tag" style={{ color: stateColor[a.loggedIn] || '#6b7280' }}>{stateLabel[a.loggedIn] || '未知'}</span>
                    {a.running && <span className="tag">可用 · 端口 {a.port}</span>}
                    {a.hasKey && <span className="muted">（凭据 …{a.keyHint}）</span>}
                    {a.models?.length > 0 && <span className="muted">（{a.models.length} 个模型）</span>}
                  </div>
                  {a.hint && <div className="muted">{a.hint}</div>}
                </div>
                <div className="row">
                  {!a.running && a.loginUrl && (
                    <button className="btn secondary" onClick={() => window.open(a.loginUrl, '_blank')}>去登录</button>
                  )}
                  <button className="btn" onClick={() => connectAgent(a)} disabled={!a.baseUrl}>
                    {a.running ? '一键接入' : '尝试接入'}
                  </button>
                </div>
              </li>
            ))}
            {!agents.length && <li className="muted">点击"重新检测"开始扫描本机 Agent</li>}
          </ul>

          {ports.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <h3>其他检测到的本地接口</h3>
              <div className="row">
                {ports.map(p => <span key={p.port} className="tag">{p.port} · {p.models.length} 模型</span>)}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 知网接入配置 */}
      <div className="card">
        <h2>知网接入</h2>
        <p className="muted">知网论文检索有两种模式：公开检索（零配置，详情需登录）或连接外部 cnki-mcp（完整能力）。</p>
        <div className="field"><label>接入模式</label>
          <select value={cnkiCfg.mode} onChange={e => setCnkiCfg({ ...cnkiCfg, mode: e.target.value })} style={{ width: '100%' }}>
            <option value="public">公开检索（推荐，零配置）</option>
            <option value="mcp">连接 cnki-mcp（完整能力）</option>
          </select>
        </div>
        {cnkiCfg.mode === 'mcp' && (
          <>
            <div className="field"><label>cnki-mcp 启动命令</label>
              <input value={cnkiCfg.mcpCommand || ''} onChange={e => setCnkiCfg({ ...cnkiCfg, mcpCommand: e.target.value })} placeholder="例如：python -m cnki_mcp_ky" style={{ width: '100%' }} />
            </div>
            <div className="field"><label>工作目录（可选）</label>
              <input value={cnkiCfg.mcpCwd || ''} onChange={e => setCnkiCfg({ ...cnkiCfg, mcpCwd: e.target.value })} placeholder="留空使用默认" style={{ width: '100%' }} />
            </div>
            <p className="muted">需要先安装：<code>pip install cnki-mcp</code>，首次使用需完成机构/学校认证。</p>
          </>
        )}
        {cnkiCfg.mode === 'public' && (
          <p className="muted">公开检索无需配置；查看论文详情/全文时需登录知网或机构授权。</p>
        )}
        <button className="btn" onClick={saveCnki}>保存知网配置</button>
      </div>

      {/* 当前已接入 */}
      <div className="card">
        <h2>当前已接入的模型</h2>
        <ul className="list">
          {providers.map(p => (
            <li key={p.id} className="row" style={{ justifyContent: 'space-between' }}>
              <span>
                <strong>{p.name}</strong> <span className="muted">{p.base_url}</span>
                {p.model && <span className="tag">{p.model}</span>}
                {p.is_active ? <span className="tag">使用中</span> : null}
              </span>
              <button className="btn danger" onClick={() => del(p.id)}>删除</button>
            </li>
          ))}
          {!providers.length && <li className="muted">尚未接入任何模型</li>}
        </ul>
        {models.length > 0 && (
          <div style={{ marginTop: 10 }}>
            <div className="muted">该接口可用模型：</div>
            <div className="row">{models.map(m => <span key={m} className="tag">{m}</span>)}</div>
          </div>
        )}
      </div>
    </div>
  );
}
