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
let blurSyncTimer = null;

// 송출 창 논리 상태 (PPT 동시 운용 Alt+Tab으로 일시 숨김 상태여도 원하는 열림/전체화면 상태를 기억)
let stageDesiredOpen = true;
let stageDesiredFullscreen = true;
let stageHiddenByAppSwitch = false;

let appSettings = {
  connectionMode: 'cloud', // 'cloud' | 'local'
  cloudUrl: DEFAULT_CLOUD_URL,
  adminDisplayId: null,
  stageDisplayId: null,
  autoFullscreenOnSecondary: true,
  pptAltTabSync: true, // PPT 발표자 도구 ↔ 럭키드로우 부조정실 Alt+Tab 동시 전환 모드 (기본 ON)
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

function resolveAdminDisplay(preferredId = appSettings.adminDisplayId) {
  const displays = screen.getAllDisplays();
  const primary = screen.getPrimaryDisplay();
  if (preferredId !== null && preferredId !== undefined) {
    const matched = displays.find((d) => d.id === preferredId);
    if (matched) return matched;
  }
  return primary;
}

function resolveStageDisplay(preferredId = appSettings.stageDisplayId) {
  const displays = screen.getAllDisplays();
  const primary = screen.getPrimaryDisplay();
  if (preferredId !== null && preferredId !== undefined) {
    const matched = displays.find((d) => d.id === preferredId);
    if (matched) return matched;
  }
  const adminDisp = resolveAdminDisplay();
  const other = displays.find((d) => d.id !== adminDisp.id);
  return other || primary;
}

function getActiveBaseUrl() {
  if (appSettings.connectionMode === 'local' && localServerInfo?.baseUrl) {
    return localServerInfo.baseUrl;
  }
  return String(appSettings.cloudUrl || DEFAULT_CLOUD_URL).replace(/\/+$/, '');
}

function isOurAppFocused() {
  const adminFocused = Boolean(adminWindow && !adminWindow.isDestroyed() && adminWindow.isFocused());
  const stageFocused = Boolean(stageWindow && !stageWindow.isDestroyed() && stageWindow.isFocused());
  return adminFocused || stageFocused;
}

function buildDesktopState() {
  const displays = getDisplayList();
  const primary = screen.getPrimaryDisplay();
  const adminDisplay = resolveAdminDisplay();
  const targetDisplay = resolveStageDisplay();
  const hasSecondaryDisplay = displays.length >= 2;
  const stageAlive = Boolean(stageWindow && !stageWindow.isDestroyed());

  return {
    isElectron: true,
    platform: process.platform,
    displays,
    primaryDisplayId: primary.id,
    hasSecondaryDisplay,
    adminDisplayId: adminDisplay?.id ?? primary.id,
    stageDisplayId: targetDisplay?.id ?? primary.id,
    stageOpen: stageAlive && stageDesiredOpen,
    stageVisibleNow: stageAlive ? stageWindow.isVisible() : false,
    stageFullscreen: stageAlive ? stageDesiredFullscreen : false,
    pptAltTabSync: Boolean(appSettings.pptAltTabSync),
    stageHiddenByAppSwitch: Boolean(stageHiddenByAppSwitch),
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

// Windows에서 PPT 슬라이드쇼와 깜빡임 없이 0ms 컷 전환되도록 테두리 없는 전체화면 좌표 적용
function applyStageGeometry(win, targetDisplay, wantFullscreen, { bringToFront = true } = {}) {
  if (!win || win.isDestroyed() || !targetDisplay) return;
  const { bounds, workArea } = targetDisplay;

  if (wantFullscreen) {
    // 네이티브 Fullscreen 대신 대상 모니터 전체 bounds + 최상위 레벨(screen-saver)로 작업표시줄·PPT 슬라이드쇼 위로 완벽 덮기
    if (win.isFullScreen()) {
      win.setFullScreen(false);
    }
    win.setResizable(true);
    win.setBounds(
      {
        x: Math.round(bounds.x),
        y: Math.round(bounds.y),
        width: Math.round(bounds.width),
        height: Math.round(bounds.height),
      },
      false
    );
    if (bringToFront) {
      // Windows에서 PowerPoint 슬라이드쇼(TOPMOST) 위로 매번 확실히 z-order 상승하도록 TOPMOST 재적용
      win.setAlwaysOnTop(false);
      win.setAlwaysOnTop(true, 'screen-saver');
      win.showInactive();
      win.moveTop();
    }
  } else {
    if (win.isFullScreen()) {
      win.setFullScreen(false);
    }
    win.setAlwaysOnTop(false);
    const margin = 36;
    const w = Math.max(960, Math.min(1360, workArea.width - margin * 2));
    const h = Math.max(580, Math.min(820, workArea.height - margin * 2));
    const x = Math.round(workArea.x + Math.max(0, (workArea.width - w) / 2));
    const y = Math.round(workArea.y + Math.max(0, (workArea.height - h) / 2));
    win.setBounds({ x, y, width: w, height: h }, false);
    if (bringToFront) {
      win.showInactive();
      win.moveTop();
    }
  }
}

// Alt+Tab으로 부조정실 복귀 시 → 보조 모니터 송출 창을 PPT 슬라이드쇼 위로 즉시 복귀
function showStageForActiveApp() {
  if (blurSyncTimer) {
    clearTimeout(blurSyncTimer);
    blurSyncTimer = null;
  }
  if (!stageDesiredOpen || !stageWindow || stageWindow.isDestroyed()) return;

  stageHiddenByAppSwitch = false;
  const targetDisplay = resolveStageDisplay();
  applyStageGeometry(stageWindow, targetDisplay, stageDesiredFullscreen, { bringToFront: true });

  // 부조정실 포커스 유지
  if (adminWindow && !adminWindow.isDestroyed() && adminWindow.isFocused()) {
    adminWindow.focus();
  }
  broadcastDesktopState();
}

// Alt+Tab으로 PowerPoint 발표자 도구 등 다른 앱으로 전환 시 → 보조 모니터 송출 창을 즉시 내려 PPT 슬라이드쇼 노출
function scheduleHideStageOnAppBlur() {
  if (!appSettings.pptAltTabSync) return;
  if (!stageWindow || stageWindow.isDestroyed()) return;

  if (blurSyncTimer) clearTimeout(blurSyncTimer);
  blurSyncTimer = setTimeout(() => {
    blurSyncTimer = null;
    if (!appSettings.pptAltTabSync || isQuitting) return;
    if (!stageWindow || stageWindow.isDestroyed()) return;
    // 부조정실 ↔ 송출 창 내부 포커스 이동이라면 숨기지 않음
    if (isOurAppFocused()) return;

    stageHiddenByAppSwitch = true;
    stageWindow.setAlwaysOnTop(false);
    stageWindow.hide();
    broadcastDesktopState();
  }, 110);
}

async function createOrShowStageWindow({ displayId = null, fullscreen = null } = {}) {
  const targetDisplay = resolveStageDisplay(displayId ?? appSettings.stageDisplayId);
  appSettings.stageDisplayId = targetDisplay.id;
  saveSettings();

  const isSecondary = targetDisplay.id !== screen.getPrimaryDisplay().id;
  const wantFullscreen =
    fullscreen !== null ? Boolean(fullscreen) : Boolean(isSecondary && appSettings.autoFullscreenOnSecondary);

  stageDesiredOpen = true;
  stageDesiredFullscreen = wantFullscreen;
  stageHiddenByAppSwitch = false;

  if (stageWindow && !stageWindow.isDestroyed()) {
    applyStageGeometry(stageWindow, targetDisplay, wantFullscreen, { bringToFront: true });
    return broadcastDesktopState();
  }

  const { bounds, workArea } = targetDisplay;
  const initW = wantFullscreen ? bounds.width : Math.min(1360, Math.max(960, workArea.width - 72));
  const initH = wantFullscreen ? bounds.height : Math.min(820, Math.max(580, workArea.height - 72));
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
    frame: false, // PPT 슬라이드쇼와 동일한 순수 테두리 없는 0ms 컷 전환 전체화면!
    skipTaskbar: Boolean(appSettings.pptAltTabSync), // Alt+Tab 목록에 부조정실 1개만 뜨게 해 PPT ↔ 럭키드로우 1:1 왕복 전환!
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

  // 송출 창 내부에서 F11 / ESC로도 즉시 전체화면 토글·해제 가능
  stageWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') {
      event.preventDefault();
      toggleStageFullscreenInternal();
    } else if (input.key === 'Escape' && stageDesiredFullscreen) {
      event.preventDefault();
      setStageFullscreenInternal(false);
    }
  });

  stageWindow.once('ready-to-show', () => {
    if (!stageWindow || stageWindow.isDestroyed()) return;
    if (!appSettings.pptAltTabSync || isOurAppFocused() || !adminWindow?.isMinimized()) {
      applyStageGeometry(stageWindow, targetDisplay, stageDesiredFullscreen, { bringToFront: true });
    }
    // 송출 창을 띄운 뒤 부조정실 포커스를 유지해 운영자가 바로 조작할 수 있게 배려
    if (adminWindow && !adminWindow.isDestroyed()) {
      adminWindow.focus();
    }
    broadcastDesktopState();
  });

  stageWindow.on('focus', () => {
    if (blurSyncTimer) {
      clearTimeout(blurSyncTimer);
      blurSyncTimer = null;
    }
  });

  stageWindow.on('blur', () => {
    scheduleHideStageOnAppBlur();
  });

  stageWindow.on('closed', () => {
    stageWindow = null;
    stageDesiredOpen = false;
    stageHiddenByAppSwitch = false;
    broadcastDesktopState();
  });

  const stageUrl = `${getActiveBaseUrl()}/draw`;
  await stageWindow.loadURL(stageUrl).catch(async () => {
    await switchToLocalFallback();
  });

  return broadcastDesktopState();
}

function setStageFullscreenInternal(wantFs) {
  stageDesiredFullscreen = Boolean(wantFs);
  if (!stageWindow || stageWindow.isDestroyed()) {
    return createOrShowStageWindow({ fullscreen: stageDesiredFullscreen });
  }
  const targetDisplay = resolveStageDisplay();
  stageHiddenByAppSwitch = false;
  applyStageGeometry(stageWindow, targetDisplay, stageDesiredFullscreen, { bringToFront: true });
  return broadcastDesktopState();
}

function toggleStageFullscreenInternal() {
  if (!stageWindow || stageWindow.isDestroyed()) {
    return createOrShowStageWindow({ fullscreen: true });
  }
  return setStageFullscreenInternal(!stageDesiredFullscreen);
}

// Windows에서 최대화 상태인 부조정실 창도 다른 모니터로 확실히 이동·재최대화하는 헬퍼
function moveAdminWindowToDisplay(targetDisplay) {
  if (!adminWindow || adminWindow.isDestroyed() || !targetDisplay) return;
  const { workArea } = targetDisplay;
  const wasMaximized = adminWindow.isMaximized();
  if (wasMaximized) {
    adminWindow.unmaximize();
  }

  const w = Math.min(1400, Math.max(960, workArea.width - 40));
  const h = Math.min(900, Math.max(660, workArea.height - 40));
  const x = Math.round(workArea.x + Math.max(0, (workArea.width - w) / 2));
  const y = Math.round(workArea.y + Math.max(0, (workArea.height - h) / 2));

  adminWindow.setBounds({ x, y, width: w, height: h }, false);
  setTimeout(() => {
    if (!adminWindow || adminWindow.isDestroyed()) return;
    adminWindow.setBounds({ x, y, width: w, height: h }, false);
    if (wasMaximized) {
      adminWindow.maximize();
    }
    adminWindow.focus();
    broadcastDesktopState();
  }, 80);
}

// 부조정실(컨트롤러) ↔ 송출 화면 두 창의 모니터를 원클릭으로 통째로 맞바꾸기 (Swap!)
async function swapAdminAndStageDisplays() {
  const displays = screen.getAllDisplays();
  if (displays.length < 2) {
    return broadcastDesktopState();
  }

  // 실제 현재 각 창이 놓인 디스플레이 기준으로 정확히 맞바꾸기
  const curAdminDisp =
    adminWindow && !adminWindow.isDestroyed()
      ? screen.getDisplayMatching(adminWindow.getBounds())
      : resolveAdminDisplay();

  const curStageDisp =
    stageWindow && !stageWindow.isDestroyed()
      ? screen.getDisplayMatching(stageWindow.getBounds())
      : resolveStageDisplay();

  let nextAdminDisp;
  let nextStageDisp;

  if (curAdminDisp.id !== curStageDisp.id) {
    nextAdminDisp = curStageDisp;
    nextStageDisp = curAdminDisp;
  } else {
    const otherDisp = displays.find((d) => d.id !== curAdminDisp.id) || displays[0];
    nextAdminDisp = curAdminDisp;
    nextStageDisp = otherDisp;
  }

  appSettings.adminDisplayId = nextAdminDisp.id;
  appSettings.stageDisplayId = nextStageDisp.id;
  saveSettings();

  // 1) 부조정실을 반대쪽 모니터로 이동
  moveAdminWindowToDisplay(nextAdminDisp);

  // 2) 송출 창도 반대쪽 모니터로 이동 (열려있지 않으면 새로 열기)
  if (!stageWindow || stageWindow.isDestroyed()) {
    await createOrShowStageWindow({
      displayId: nextStageDisp.id,
      fullscreen: stageDesiredFullscreen,
    });
  } else {
    stageDesiredOpen = true;
    stageHiddenByAppSwitch = false;
    applyStageGeometry(stageWindow, nextStageDisp, stageDesiredFullscreen, {
      bringToFront: true,
    });
  }

  return broadcastDesktopState();
}

async function createAdminWindow() {
  const adminDisp = resolveAdminDisplay();
  appSettings.adminDisplayId = adminDisp.id;
  const { workArea } = adminDisp;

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

  // ★ 핵심: Alt+Tab으로 부조정실 활성화 ↔ PowerPoint 발표자 도구 전환 시 보조 모니터 송출 창 동시 연동! ★
  adminWindow.on('focus', () => {
    if (appSettings.pptAltTabSync) {
      showStageForActiveApp();
    }
  });

  adminWindow.on('restore', () => {
    if (appSettings.pptAltTabSync) {
      showStageForActiveApp();
    }
  });

  adminWindow.on('blur', () => {
    scheduleHideStageOnAppBlur();
  });

  adminWindow.on('minimize', () => {
    if (appSettings.pptAltTabSync && stageWindow && !stageWindow.isDestroyed()) {
      stageHiddenByAppSwitch = true;
      stageWindow.setAlwaysOnTop(false);
      stageWindow.hide();
      broadcastDesktopState();
    }
  });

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
    stageDesiredOpen = false;
    stageHiddenByAppSwitch = false;
    if (stageWindow && !stageWindow.isDestroyed()) {
      stageWindow.setAlwaysOnTop(false);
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

    const wantFs = keepFullscreen !== null ? Boolean(keepFullscreen) : stageDesiredFullscreen;
    stageDesiredFullscreen = wantFs;
    stageDesiredOpen = true;
    stageHiddenByAppSwitch = false;
    applyStageGeometry(stageWindow, targetDisplay, wantFs, { bringToFront: true });
    return broadcastDesktopState();
  });

  ipcMain.handle('stage:swap-displays', async () => {
    return swapAdminAndStageDisplays();
  });

  ipcMain.handle('stage:move-admin-display', (_event, { displayId } = {}) => {
    const targetDisplay = resolveAdminDisplay(displayId);
    appSettings.adminDisplayId = targetDisplay.id;
    saveSettings();
    moveAdminWindowToDisplay(targetDisplay);
    return broadcastDesktopState();
  });

  ipcMain.handle('stage:set-fullscreen', async (_event, fullscreen) => {
    return setStageFullscreenInternal(Boolean(fullscreen));
  });

  ipcMain.handle('stage:toggle-fullscreen', async () => {
    return toggleStageFullscreenInternal();
  });

  ipcMain.handle('stage:set-ppt-sync', (_event, enabled) => {
    appSettings.pptAltTabSync = Boolean(enabled);
    saveSettings();

    if (stageWindow && !stageWindow.isDestroyed()) {
      stageWindow.setSkipTaskbar(Boolean(appSettings.pptAltTabSync));
      if (!appSettings.pptAltTabSync && stageDesiredOpen) {
        // PPT 연동 OFF(항상 고정)로 전환하면 숨겨져 있던 송출 창을 즉시 다시 표시
        showStageForActiveApp();
      }
    }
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
    if (newDisplay && newDisplay.id !== screen.getPrimaryDisplay().id) {
      appSettings.stageDisplayId = newDisplay.id;
      saveSettings();
      if (stageWindow && !stageWindow.isDestroyed() && stageDesiredOpen) {
        stageDesiredFullscreen = true;
        if (!stageHiddenByAppSwitch) {
          applyStageGeometry(stageWindow, newDisplay, true, { bringToFront: true });
        }
      }
    }
    broadcastDesktopState();
  });

  screen.on('display-removed', () => {
    const fallback = resolveStageDisplay(null);
    appSettings.stageDisplayId = fallback.id;
    saveSettings();
    if (stageWindow && !stageWindow.isDestroyed() && stageDesiredOpen && !stageHiddenByAppSwitch) {
      const isSecondary = fallback.id !== screen.getPrimaryDisplay().id;
      stageDesiredFullscreen = Boolean(isSecondary && stageDesiredFullscreen);
      applyStageGeometry(stageWindow, fallback, stageDesiredFullscreen, { bringToFront: true });
    }
    broadcastDesktopState();
  });

  screen.on('display-metrics-changed', () => {
    if (stageWindow && !stageWindow.isDestroyed() && stageDesiredOpen && !stageHiddenByAppSwitch) {
      applyStageGeometry(stageWindow, resolveStageDisplay(), stageDesiredFullscreen, {
        bringToFront: true,
      });
    }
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

    if (appSettings.connectionMode === 'local') {
      const dataDir = path.join(app.getPath('userData'), 'data');
      localServerInfo = await ensureLocalServer({ dataDir });
    }

    // 전역 단축키:
    // 1) Ctrl+Shift+F (macOS: Cmd+Shift+F) -> 보조 모니터 송출 창 전체화면 토글
    // 2) Ctrl+Shift+S (macOS: Cmd+Shift+S) -> 부조정실 ↔ 송출 화면 모니터 맞바꾸기 (Swap!)
    globalShortcut.register('CommandOrControl+Shift+F', () => {
      toggleStageFullscreenInternal();
    });
    globalShortcut.register('CommandOrControl+Shift+S', () => {
      swapAdminAndStageDisplays();
    });

    await createAdminWindow();

    const hasSecondary = screen.getAllDisplays().some((d) => d.id !== screen.getPrimaryDisplay().id);
    await createOrShowStageWindow({ fullscreen: hasSecondary });
  });

  app.on('will-quit', async () => {
    isQuitting = true;
    if (blurSyncTimer) clearTimeout(blurSyncTimer);
    globalShortcut.unregisterAll();
    await stopLocalServer();
  });

  app.on('window-all-closed', () => {
    app.quit();
  });
}
