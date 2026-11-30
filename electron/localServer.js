import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

let activeServer = null;
let activeBaseUrl = null;
let activePort = null;

function listenOnAvailablePort(server, startPort = 3000, maxAttempts = 20) {
  return new Promise((resolve, reject) => {
    let port = startPort;
    const tryListen = () => {
      const onError = (err) => {
        server.off('listening', onListening);
        if (err.code === 'EADDRINUSE' && port < startPort + maxAttempts) {
          port += 1;
          tryListen();
        } else if (err.code === 'EADDRINUSE') {
          // 지정 범위가 모두 사용 중이면 OS 자동 포트 할당
          port = 0;
          tryListen();
        } else {
          reject(err);
        }
      };
      const onListening = () => {
        server.off('error', onError);
        const addr = server.address();
        resolve(typeof addr === 'object' && addr ? addr.port : port);
      };
      server.once('error', onError);
      server.once('listening', onListening);
      server.listen(port, '0.0.0.0');
    };
    tryListen();
  });
}

export async function ensureLocalServer({ dataDir, preferredPort = 3000 } = {}) {
  if (activeServer && activeBaseUrl) {
    return { baseUrl: activeBaseUrl, port: activePort };
  }

  if (dataDir) {
    process.env.LUCKYDRAW_DATA_DIR = dataDir;
  }

  // 데이터 경로 환경변수 세팅 이후 동적 임포트하여 저장소 경로를 안전하게 반영
  const { createApp } = await import('../server/app.js');
  const distPath = path.join(ROOT_DIR, 'dist');

  const app = createApp({ port: preferredPort });
  app.use(express.static(distPath));
  app.get('/{*splat}', (req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });

  const server = http.createServer(app);
  const boundPort = await listenOnAvailablePort(server, preferredPort);

  activeServer = server;
  activePort = boundPort;
  activeBaseUrl = `http://127.0.0.1:${boundPort}`;

  return { baseUrl: activeBaseUrl, port: activePort };
}

export async function stopLocalServer() {
  if (!activeServer) return;
  const target = activeServer;
  activeServer = null;
  activeBaseUrl = null;
  activePort = null;
  await new Promise((resolve) => {
    try {
      target.close(() => resolve());
    } catch {
      resolve();
    }
  });
}
