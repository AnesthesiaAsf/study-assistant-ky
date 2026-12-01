import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import path from 'node:path';
import fs from 'node:fs';
import { Store } from './lib/store.js';
import { setDataDir, ensureDataDirs, DIST_DIR, ROOT } from './lib/paths.js';
import { registerRoutes } from './routes/api.js';
import { syncTime } from './lib/time.js';

const PORT = Number(process.env.PORT || 3760);
const HOST = '127.0.0.1';

const app = Fastify({ logger: { level: 'warn' }, bodyLimit: 5 * 1024 * 1024 });

// 数据目录：可用环境变量或设置覆盖
let dataDir = process.env.STUDY_DATA_DIR || path.join(ROOT, 'data');
setDataDir(dataDir);
ensureDataDirs();
const store = new Store(dataDir);

// 静态前端（构建产物）
if (fs.existsSync(DIST_DIR)) {
  app.register(fastifyStatic, { root: DIST_DIR });
  app.setNotFoundHandler((req, reply) => {
    if (req.raw.url.startsWith('/api/')) return reply.code(404).send({ ok: false, error: 'not found' });
    return reply.sendFile('index.html');
  });
}

await registerRoutes(app, store);

// 启动时同步一次时间（失败回落本机，不阻塞）
syncTime().catch(() => {});

app.listen({ port: PORT, host: HOST }).then(() => {
  console.log('');
  console.log('==============================================');
  console.log('  学习助手.ky.1.1.0 已启动');
  console.log('  访问: http://127.0.0.1:' + PORT);
  console.log('  数据目录: ' + dataDir);
  console.log('  关闭本窗口即停止服务');
  console.log('==============================================');
  console.log('');
}).catch(err => {
  console.error('启动失败：', err.message);
  process.exit(1);
});

// 优雅退出
process.on('SIGINT', () => { store.close(); process.exit(0); });
