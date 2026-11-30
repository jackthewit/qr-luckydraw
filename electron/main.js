import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { app, BrowserWindow, screen, ipcMain, globalShortcut, shell, Menu } from 'electron';
import { ensureLocalServer, stopLocalServer } from './localServer.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_CLOUD_URL = 'https://qr-luckydraw.vercel.app';

// 보조 모니터 송출 화면을 직접 클릭하지 않아도 팡파레·효과음이 즉시 재생되도록 허용
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

let adminWindow = null;
let stageWindow = null;
let localServerInfo = null;
let isQuitting = false;

let appSettings = {
  connectionMode: 'cloud', // 'cloud' | 'local'
  cloudUrl: DEFAULT_CLOUD_URL,
  stageDisplayId: null,
  autoFullscreenOnSecondary: true,
};

function getSettingsPath() {
  return path.join(app.getPath('userData'), 'electron-stage-settings.json');
}

function loadSettings() {
  try {
    const filePath = getSettingsPath();
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      appSettings = {
        ...appSettings,
        ...(parsed && typeof parsed === 'object' ? parsed : {}),
      };
    }
  } catch {
    // 설정 파일 손상 시 기본값 사용
  }
}

function saveSettings() {
  try {
    const filePath = getSettingsPath();
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(appSettings, null, 2), 'utf-8');
  } catch {
    // 저장 실패 시 무시
  }
}

function getDisplayList() {
  const primary = screen.getPrimaryDisplay();
  const displays = screen.getAllDisplays();
  return displays.map((d, idx) => ({
    id: d.id,
    index: idx + 1,
    label: d.label || (d.id === primary.id ? '노트북 주 모니터' : `보조 모니터 ${idx}`),
    isPrimary: d.id === primary.id,
    bounds: d.bounds,
    workArea: d.workArea,
    scaleFactor: d.scaleFactor || 1,
  }));
}

function resolveStageDisplay(preferredId = appSettings.stageDisplayId) {
  const displays = screen.getAllDisplays();
  const primary = screen.getPrimaryDisplay();
  if (preferredId !== null && preferredId !== undefined) {
    const matched = displays.find((d) => d.id === preferredId);
    if (matched) return matched;
  }
  const secondary = displays.find((d) => d.id !== primary.id);
  return secondary || primary;
}

function getActiveBaseUrl() {
  if (appSettings.connectionMode === 'local' && localServerInfo?.baseUrl) {
    return localServerInfo.baseUrl;
  }
  return String(appSettings.cloudUrl || DEFAULT_CLOUD_URL).replace(/\/+$/, '');
}

function buildDesktopState() {
  const displays = getDisplayList();
  const primary = screen.getPrimaryDisplay();
  const targetDisplay = resolveStageDisplay();
  const hasSecondaryDisplay = displays.some((d) => !d.isPrimary);
  const stageAlive = Boolean(stageWindow && !stageWindow.isDestroyed());

  return {
    isElectron: true,
    platform: process.platform,
    displays,
    primaryDisplayId: primary.id,
    hasSecondaryDisplay,
    stageDisplayId: targetDisplay?.id ?? primary.id,
    stageOpen: stageAlive,
    stageFullscreen: stageAlive ? Boolean(stageWindow.isFullScreen()) : false,
    connectionMode: appSettings.connectionMode,
    cloudUrl: appSettings.cloudUrl || DEFAULT_CLOUD_URL,
    activeBaseUrl: getActiveBaseUrl(),
    localBaseUrl: localServerInfo?.baseUrl || '',
  };
}

function broadcastDesktopState() {
  const payload = buildDesktopState();
  for (const win of [adminWindow, stageWindow]) {
    if (win && !win.isDestroyed()) {
      try {
        win.webContents.send('stage:state-changed', payload);
      } catch {
        // 창 종료 중 전송 오류 무시
      }
    }
  }
  return payload;
}

function positionStageWindowOnDisplay(win, targetDisplay, wantFullscreen) {
  if (!win || win.isDestroyed() || !targetDisplay) return;
  const { bounds, workArea } = targetDisplay;

  const applyTargetBounds = () => {
    if (!win || win.isDestroyed()) return;
    if (wantFullscreen) {
      // Windows 10/11에서 보조 모니터에 정확히 전체화면이 걸리도록 대상 모니터 좌표로 이동 후 전체화면 적용
      win.setBounds(
        {
          x: Math.round(bounds.x),
          y: Math.round(bounds.y),
          width: Math.round(bounds.width),
          height: Math.round(bounds.height),
        },
        false
      );
      win.setFullScreen(true);
    } else {
      const margin = 24;
      const w = Math.max(960, Math.min(1440, workArea.width - margin * 2));
      const h = Math.max(600, Math.min(900, workArea.height - margin * 2));
      const x = Math.round(workArea.x + Math.max(0, (workArea.width - w) / 2));
      const y = Math.round(workArea.y + Math.max(0, (workArea.height - h) / 2));
      win.setBounds({ x, y, width: w, height: h }, false);
    }
    broadcastDesktopState();
  };

  if (win.isFullScreen()) {
    win.setFullScreen(false);
    setTimeout(applyTargetBounds, 90);
  } else {
    applyTargetBounds();
  }
}

async function createOrShowStageWindow({ displayId = null, fullscreen = null } = {}) {
  const targetDisplay = resolveStageDisplay(displayId ?? appSettings.stageDisplayId);
  appSettings.stageDisplayId = targetDisplay.id;
  saveSettings();

  const isSecondary = targetDisplay.id !== screen.getPrimaryDisplay().id;
  const wantFullscreen =
    fullscreen !== null ? Boolean(fullscreen) : Boolean(isSecondary && appSettings.autoFullscreenOnSecondary);

  if (stageWindow && !stageWindow.isDestroyed()) {
    positionStageWindowOnDisplay(stageWindow, targetDisplay, wantFullscreen);
    stageWindow.show();
    if (!wantFullscreen) stageWindow.focus();
    return broadcastDesktopState();
  }

  const { bounds, workArea } = targetDisplay;
  const initW = wantFullscreen ? bounds.width : Math.min(1360, Math.max(960, workArea.width - 48));
  const initH = wantFullscreen ? bounds.height : Math.min(820, Math.max(600, workArea.height - 48));
  const initX = wantFullscreen
    ? bounds.x
    : Math.round(workArea.x + Math.max(0, (workArea.width - initW) / 2));
  const initY = wantFullscreen
    ? bounds.y
    : Math.round(workArea.y + Math.max(0, (workArea.height - initH) / 2));

  stageWindow = new BrowserWindow({
    title: '럭키드로우 송출 무대',
    x: initX,
    y: initY,
    width: initW,
    height: initH,
    backgroundColor: '#0c1638',
    autoHideMenuBar: true,
    fullscreenable: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  stageWindow.setMenuBarVisibility(false);

  // 송출 창에서 F11 / ESC로도 즉시 전체화면 토글·해제 가능
  stageWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') {
      event.preventDefault();
      if (stageWindow && !stageWindow.isDestroyed()) {
        stageWindow.setFullScreen(!stageWindow.isFullScreen());
      }
    } else if (input.key === 'Escape' && stageWindow?.isFullScreen()) {
      event.preventDefault();
      stageWindow.setFullScreen(false);
    }
  });

  stageWindow.once('ready-to-show', () => {
    if (!stageWindow || stageWindow.isDestroyed()) return;
    stageWindow.show();
    if (wantFullscreen) {
      stageWindow.setBounds(
        {
          x: Math.round(bounds.x),
          y: Math.round(bounds.y),
          width: Math.round(bounds.width),
          height: Math.round(bounds.height),
        },
        false
      );
      stageWindow.setFullScreen(true);
    }
    // 송출 창을 띄운 뒤 부조정실 포커스를 유지해 운영자가 바로 조작할 수 있게 배려
    if (adminWindow && !adminWindow.isDestroyed()) {
      adminWindow.focus();
    }
    broadcastDesktopState();
  });

  stageWindow.on('enter-full-screen', () => broadcastDesktopState());
  stageWindow.on('leave-full-screen', () => broadcastDesktopState());
  stageWindow.on('closed', () => {
    stageWindow = null;
    broadcastDesktopState();
  });

  const stageUrl = `${getActiveBaseUrl()}/draw`;
  await stageWindow.loadURL(stageUrl).catch(async () => {
    // 온라인 접속 불가 시 내장 로컬 서버로 자동 폴백
    await switchToLocalFallback();
  });

  return broadcastDesktopState();
}

async function createAdminWindow() {
  const primary = screen.getPrimaryDisplay();
  const { workArea } = primary;

  adminWindow = new BrowserWindow({
    title: '럭키드로우 부조정실',
    x: workArea.x + 20,
    y: workArea.y + 20,
    width: Math.min(1440, Math.max(1080, workArea.width - 40)),
    height: Math.min(960, Math.max(720, workArea.height - 40)),
    backgroundColor: '#FAF6EE',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  adminWindow.setMenuBarVisibility(false);

  // 외부 링크(모바일 참가 페이지 열기 등)는 기본 브라우저로 열거나 송출창으로 유도
  adminWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.endsWith('/draw') || url.includes('/draw?')) {
      createOrShowStageWindow();
      return { action: 'deny' };
    }
    shell.openExternal(url);
    return { action: 'deny' };
  });

  adminWindow.once('ready-to-show', () => {
    if (!adminWindow || adminWindow.isDestroyed()) return;
    adminWindow.maximize();
    adminWindow.show();
    broadcastDesktopState();
  });

  adminWindow.on('closed', () => {
    adminWindow = null;
    if (stageWindow && !stageWindow.isDestroyed()) {
      stageWindow.close();
    }
    if (!isQuitting) {
      app.quit();
    }
  });

  const adminUrl = `${getActiveBaseUrl()}/admin`;
  await adminWindow.loadURL(adminUrl).catch(async () => {
    await switchToLocalFallback();
  });
}

async function switchToLocalFallback() {
  const dataDir = path.join(app.getPath('userData'), 'data');
  localServerInfo = await ensureLocalServer({ dataDir });
  appSettings.connectionMode = 'local';
  saveSettings();
  await reloadAllWindowsToCurrentMode();
}

async function reloadAllWindowsToCurrentMode() {
  const baseUrl = getActiveBaseUrl();
  if (adminWindow && !adminWindow.isDestroyed()) {
    await adminWindow.loadURL(`${baseUrl}/admin`).catch(() => {});
  }
  if (stageWindow && !stageWindow.isDestroyed()) {
    await stageWindow.loadURL(`${baseUrl}/draw`).catch(() => {});
  }
  return broadcastDesktopState();
}

function registerIpcHandlers() {
  ipcMain.handle('stage:get-state', () => buildDesktopState());

  ipcMain.handle('stage:refresh-displays', () => broadcastDesktopState());

  ipcMain.handle('stage:open', async (_event, options = {}) => {
    return createOrShowStageWindow(options);
  });

  ipcMain.handle('stage:close', () => {
    if (stageWindow && !stageWindow.isDestroyed()) {
      stageWindow.close();
    }
    return broadcastDesktopState();
  });

  ipcMain.handle('stage:move-display', async (_event, { displayId, keepFullscreen = null } = {}) => {
    const targetDisplay = resolveStageDisplay(displayId);
    appSettings.stageDisplayId = targetDisplay.id;
    saveSettings();

    if (!stageWindow || stageWindow.isDestroyed()) {
      const isSecondary = targetDisplay.id !== screen.getPrimaryDisplay().id;
      const wantFs = keepFullscreen !== null ? Boolean(keepFullscreen) : isSecondary;
      return createOrShowStageWindow({ displayId: targetDisplay.id, fullscreen: wantFs });
    }

    const wantFs = keepFullscreen !== null ? Boolean(keepFullscreen) : stageWindow.isFullScreen();
    positionStageWindowOnDisplay(stageWindow, targetDisplay, wantFs);
    return broadcastDesktopState();
  });

  ipcMain.handle('stage:set-fullscreen', async (_event, fullscreen) => {
    const wantFs = Boolean(fullscreen);
    if (!stageWindow || stageWindow.isDestroyed()) {
      return createOrShowStageWindow({ fullscreen: wantFs });
    }
    const targetDisplay = resolveStageDisplay();
    positionStageWindowOnDisplay(stageWindow, targetDisplay, wantFs);
    return broadcastDesktopState();
  });

  ipcMain.handle('stage:toggle-fullscreen', async () => {
    if (!stageWindow || stageWindow.isDestroyed()) {
      return createOrShowStageWindow({ fullscreen: true });
    }
    const nextFs = !stageWindow.isFullScreen();
    const targetDisplay = resolveStageDisplay();
    positionStageWindowOnDisplay(stageWindow, targetDisplay, nextFs);
    return broadcastDesktopState();
  });

  ipcMain.handle('stage:set-connection-mode', async (_event, { mode, customUrl } = {}) => {
    if (mode === 'local') {
      const dataDir = path.join(app.getPath('userData'), 'data');
      localServerInfo = await ensureLocalServer({ dataDir });
      appSettings.connectionMode = 'local';
    } else {
      appSettings.connectionMode = 'cloud';
      if (customUrl && /^https?:\/\//i.test(String(customUrl).trim())) {
        appSettings.cloudUrl = String(customUrl).trim().replace(/\/+$/, '');
      }
    }
    saveSettings();
    return reloadAllWindowsToCurrentMode();
  });

  ipcMain.handle('stage:open-external', (_event, url) => {
    if (url && /^https?:\/\//i.test(String(url))) {
      shell.openExternal(String(url));
    }
  });
}

function registerDisplayWatchers() {
  screen.on('display-added', (_event, newDisplay) => {
    // 보조 모니터(프로젝터)가 새로 꽂히면 자동으로 보조 모니터를 송출 대상으로 전환
    if (newDisplay && newDisplay.id !== screen.getPrimaryDisplay().id) {
      appSettings.stageDisplayId = newDisplay.id;
      saveSettings();
      if (stageWindow && !stageWindow.isDestroyed()) {
        positionStageWindowOnDisplay(stageWindow, newDisplay, true);
      }
    }
    broadcastDesktopState();
  });

  screen.on('display-removed', () => {
    const fallback = resolveStageDisplay(null);
    appSettings.stageDisplayId = fallback.id;
    saveSettings();
    if (stageWindow && !stageWindow.isDestroyed()) {
      const isSecondary = fallback.id !== screen.getPrimaryDisplay().id;
      positionStageWindowOnDisplay(stageWindow, fallback, isSecondary && stageWindow.isFullScreen());
    }
    broadcastDesktopState();
  });

  screen.on('display-metrics-changed', () => {
    broadcastDesktopState();
  });
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (adminWindow && !adminWindow.isDestroyed()) {
      if (adminWindow.isMinimized()) adminWindow.restore();
      adminWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    Menu.setApplicationMenu(null);
    loadSettings();
    registerIpcHandlers();
    registerDisplayWatchers();

    // 로컬 모드 설정으로 시작하거나 오프라인 실행 시 즉시 내장 서버 기동
    if (appSettings.connectionMode === 'local') {
      const dataDir = path.join(app.getPath('userData'), 'data');
      localServerInfo = await ensureLocalServer({ dataDir });
    }

    // 전역 단축키: 어느 창에 포커스가 있든 Ctrl+Shift+F (macOS: Cmd+Shift+F)로 보조 모니터 전체화면 즉시 토글!
    globalShortcut.register('CommandOrControl+Shift+F', () => {
      if (!stageWindow || stageWindow.isDestroyed()) {
        createOrShowStageWindow({ fullscreen: true });
      } else {
        const nextFs = !stageWindow.isFullScreen();
        positionStageWindowOnDisplay(stageWindow, resolveStageDisplay(), nextFs);
      }
    });

    await createAdminWindow();

    // 보조 모니터가 연결되어 있으면 즉시 보조 모니터에 전체화면 송출 창 자동 오픈!
    // 노트북 단독 환경이라도 송출 창을 일반 창으로 함께 띄워 바로 리허설 가능!
    const hasSecondary = screen.getAllDisplays().some((d) => d.id !== screen.getPrimaryDisplay().id);
    await createOrShowStageWindow({ fullscreen: hasSecondary });
  });

  app.on('will-quit', async () => {
    isQuitting = true;
    globalShortcut.unregisterAll();
    await stopLocalServer();
  });

  app.on('window-all-closed', () => {
    app.quit();
  });
}
