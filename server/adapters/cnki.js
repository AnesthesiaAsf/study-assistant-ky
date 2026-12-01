// 知网（CNKI）接入：模式A 内置公开检索 + 模式B 连接外部 cnki-mcp
// 参照本会话 cnki-ky MCP (v4.1.8) 的检索接口设计

// 模式A：知网公开检索接口（需登录的接口返回 need_login）
async function searchPublic(query) {
  // 知网公开搜索接口（kns 检索）
  const url = 'https://kns.cnki.net/kns8s/Brief/GetGridTableHtml';
  const params = new URLSearchParams({
    action: 'getGridTable',
    searchType: 'MulityTermsSearch',
    queries: JSON.stringify([{ field: 'KY', value: query, logic: 1, operator: 'AND' }]),
    pageIndex: 1,
    pageSize: 10,
    _type: 'json'
  });
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'User-Agent': 'Mozilla/5.0' },
      body: params.toString(),
      signal: AbortSignal.timeout(8000)
    });
    const data = await res.json();
    const rows = data?.TableFieldType?.DataList || data?.data || [];
    return rows.map((r, i) => ({
      title: String(r?.Title || r?.title || '无标题').replace(/<[^>]+>/g, ''),
      url: r?.DetailUrl || r?.url || ('https://kns.cnki.net/kcms2/article/abstract?v=' + (r?.FileName || i)),
      summary: String(r?.Summary || r?.summary || '').slice(0, 150),
      source: 'cnki',
      score: scoreOf(r),
      signals: {
        cited: r?.CitedCount || r?.cited || 0,
        download: r?.DownloadCount || r?.download || 0,
        source: r?.Source || r?.source || '',
        year: r?.Year || r?.year || '',
        author: r?.Author || r?.author || ''
      },
      need_login: false // 详情/全文需登录时，在 fetch 阶段标记
    }));
  } catch (e) {
    throw new Error('知网检索失败（可能需登录或网络受限）：' + (e.message || '').slice(0, 100));
  }
}

function scoreOf(r) {
  const cited = Number(r?.CitedCount || r?.cited || 0);
  const download = Number(r?.DownloadCount || r?.download || 0);
  const raw = Math.log10(cited + 1) * 12 + Math.log10(download + 1) * 8;
  return Math.round(Math.min(100, raw * 5));
}

// 模式B：连接外部 cnki-mcp（通过 stdio 子进程）
// 用户在设置页配置 cnki-mcp 的启动命令与工作目录
async function searchViaMcp(query, { command, cwd }) {
  const { spawn } = await import('node:child_process');
  const { randomUUID } = await import('node:crypto');
  // 简化 MCP 客户端：发送 initialize + tools/call
  return new Promise((resolve, reject) => {
    const parts = (command || 'python -m cnki_mcp_ky').split(/\s+/).filter(Boolean);
    const child = spawn(parts[0], parts.slice(1), { cwd: cwd || undefined, stdio: ['pipe', 'pipe', 'pipe'] });
    const requestId = randomUUID();
    let buffer = '';
    const timeout = setTimeout(() => { child.kill(); reject(new Error('cnki-mcp 连接超时')); }, 30000);
    child.stdout.on('data', (d) => {
      buffer += d.toString();
      // MCP JSON-RPC 用换行分隔
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const msg = JSON.parse(line);
          if (msg.id === requestId) {
            clearTimeout(timeout);
            const content = msg.result?.content?.[0]?.text;
            child.kill();
            resolve(JSON.parse(content || '[]'));
          }
        } catch {}
      }
    });
    child.stderr.on('data', () => {});
    child.on('error', (e) => { clearTimeout(timeout); reject(e); });
    // 发送 MCP initialize + tools/call (search)
    const initMsg = JSON.stringify({ jsonrpc: '2.0', id: requestId, method: 'initialize', params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'study-assistant', version: '1.1.0' } } });
    child.stdin.write(initMsg + '\n');
    // 延迟发送 tools/call
    setTimeout(() => {
      const callMsg = JSON.stringify({
        jsonrpc: '2.0', id: requestId, method: 'tools/call',
        params: { name: 'search', arguments: { q: query, source: 'cnki_meta', limit: 10 } }
      });
      child.stdin.write(callMsg + '\n');
    }, 500);
  });
}

// 统一入口：按 mode 决定走 MCP 还是公开检索
export async function search(query, opts = {}) {
  if (opts.mode === 'mcp' && opts.mcpCommand) {
    try {
      return await searchViaMcp(query, { command: opts.mcpCommand, cwd: opts.mcpCwd });
    } catch (e) {
      // MCP 失败回落公开检索
      return searchPublic(query);
    }
  }
  return searchPublic(query);
}
