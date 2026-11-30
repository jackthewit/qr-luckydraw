import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createApp, getLocalNetworkUrls } from './app.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const isProd = process.env.NODE_ENV === 'production';
const PORT = Number(process.env.PORT || 3000);

async function startServer() {
  const app = createApp({ port: PORT });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      root: ROOT_DIR,
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(ROOT_DIR, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    const netUrls = getLocalNetworkUrls(PORT);
    console.log(`\n🎉 럭키드로우 서버가 실행되었습니다!`);
    console.log(`   - 로컬 접속: http://localhost:${PORT}`);
    if (netUrls.length > 0) {
      console.log(`   - 현장 네트워크 접속: ${netUrls.join(', ')}`);
    }
  });
}

startServer().catch((err) => {
  console.error('서버 시작 실패:', err);
  process.exit(1);
});
