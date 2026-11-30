import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { app, BrowserWindow, screen, ipcMain, globalShortcut, shell, Menu, dialog } from 'electron';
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

function getDecksDir() {
  const dir = path.join(app.getPath('userData'), 'slide-decks');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function getDecksMetaPath() {
  return path.join(getDecksDir(), 'decks-meta.json');
}

function loadDecksMeta() {
  try {
    const p = getDecksMetaPath();
    if (!fs.existsSync(p)) return [];
    const arr = JSON.parse(fs.readFileSync(p, 'utf-8'));
    if (!Array.isArray(arr)) return [];
    const dir = getDecksDir();
    return arr.filter((d) => d?.id && d?.fileName && fs.existsSync(path.join(dir, d.fileName)));
  } catch {
    return [];
  }
}

function saveDecksMeta(list) {
  try {
    fs.writeFileSync(getDecksMetaPath(), JSON.stringify(list, null, 2), 'utf-8');
  } catch {
    // 메타 저장 실패 무시
  }
}

function broadcastDecksChanged() {
  const list = loadDecksMeta();
  for (const win of [adminWindow, stageWindow]) {
    if (win && !win.isDestroyed()) {
      try {
        win.webContents.send('stage:decks-changed', list);
      } catch {}
    }
  }
  return list;
}

function runExecFile(cmd, args, timeoutMs = 90000) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { timeout: timeoutMs, windowsHide: true }, (err, stdout, stderr) => {
      if (err) {
        reject(new Error(stderr?.trim() || err.message || '변환 명령 실행 실패'));
      } else {
        resolve({ stdout, stderr });
      }
    });
  });
}

// Windows PowerPoint COM 또는 LibreOffice를 사용해 PPTX/PPT 파일을 원본 그대로 PDF로 자동 변환
async function convertOfficeDeckToPdf(srcPath, destPdfPath) {
  const absSrc = path.resolve(srcPath);
  const absDest = path.resolve(destPdfPath);

  if (process.platform === 'win32') {
    // 1순위: Windows에 설치된 Microsoft PowerPoint COM 자동화 (글꼴·레이아웃 100% 원본 보존)
    const psSrc = absSrc.replace(/'/g, "''");
    const psDest = absDest.replace(/'/g, "''");
    const psScript = `
$ErrorActionPreference = 'Stop'
$ppt = $null
$pres = $null
try {
  $ppt = New-Object -ComObject PowerPoint.Application
  $pres = $ppt.Presentations.Open('${psSrc}', [Microsoft.Office.Core.MsoTriState]::msoTrue, [Microsoft.Office.Core.MsoTriState]::msoFalse, [Microsoft.Office.Core.MsoTriState]::msoFalse)
  $pres.SaveAs('${psDest}', 32)
} finally {
  if ($pres -ne $null) { $pres.Close() }
  if ($ppt -ne $null) {
    if ($ppt.Presentations.Count -eq 0) { $ppt.Quit() }
    [System.Runtime.Interopservices.Marshal]::ReleaseComObject($ppt) | Out-Null
  }
}
`;
    try {
      await runExecFile(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', psScript],
        120000
      );
      if (fs.existsSync(absDest) && fs.statSync(absDest).size > 100) {
        return absDest;
      }
    } catch {
      // PowerPoint가 없거나 실패하면 LibreOffice(soffice) 폴백 시도
    }
  }

  // 2순위: LibreOffice 헤드리스 변환 (Windows/macOS 공용)
  const outDir = path.dirname(absDest);
  const sofficeCandidates =
    process.platform === 'win32'
      ? [
          'soffice',
          'C:\\Program Files\\LibreOffice\\program\\soffice.exe',
          'C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe',
        ]
      : ['soffice', '/Applications/LibreOffice.app/Contents/MacOS/soffice'];

  for (const bin of sofficeCandidates) {
    try {
      await runExecFile(bin, ['--headless', '--convert-to', 'pdf', '--outdir', outDir, absSrc], 120000);
      const generatedName = `${path.basename(absSrc, path.extname(absSrc))}.pdf`;
      const generatedPath = path.join(outDir, generatedName);
      if (fs.existsSync(generatedPath)) {
        if (generatedPath !== absDest) {
          fs.renameSync(generatedPath, absDest);
        }
        return absDest;
      }
    } catch {
      // 다음 후보 시도
    }
  }

  throw new Error(
    'PPT/PPTX 자동 변환을 위해 Microsoft PowerPoint 또는 LibreOffice가 필요합니다. PowerPoint에서 PDF로 저장한 뒤 PDF 파일을 추가해 주세요.'
  );
}

async function importDeckFromLocalPath(filePath, customDisplayName = '') {
  const ext = path.extname(filePath).toLowerCase();
  const baseName = customDisplayName || path.basename(filePath, ext);
  const deckId = `deck_${Date.now()}_${crypto.randomUUID().slice(0, 6)}`;
  const destFileName = `${deckId}.pdf`;
  const destPath = path.join(getDecksDir(), destFileName);

  if (ext === '.pdf') {
    fs.copyFileSync(filePath, destPath);
  } else if (ext === '.pptx' || ext === '.ppt') {
    await convertOfficeDeckToPdf(filePath, destPath);
  } else {
    throw new Error('PDF, PPTX, PPT 파일만 장표로 추가할 수 있습니다.');
  }

  const stat = fs.statSync(destPath);
  const metaItem = {
    id: deckId,
    name: baseName,
    originalName: path.basename(filePath),
    fileName: destFileName,
    size: stat.size,
    sourceExt: ext.replace('.', '').toUpperCase(),
    addedAt: new Date().toISOString(),
  };

  const list = [metaItem, ...loadDecksMeta()];
  saveDecksMeta(list);
  broadcastDecksChanged();
  return { deck: metaItem, decks: list };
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

  // 슬라이드 장표(PDF · PPTX · PPT) 로컬 무제한 용량 관리 IPC
  ipcMain.handle('stage:decks-list', () => loadDecksMeta());

  ipcMain.handle('stage:decks-pick-and-add', async () => {
    const parentWin = adminWindow && !adminWindow.isDestroyed() ? adminWindow : undefined;
    const res = await dialog.showOpenDialog(parentWin, {
      title: '슬라이드쇼 장표 파일 선택 (PDF · PPTX · PPT)',
      properties: ['openFile'],
      filters: [
        { name: '장표 파일 (PDF, PowerPoint)', extensions: ['pdf', 'pptx', 'ppt'] },
        { name: 'PDF 문서', extensions: ['pdf'] },
        { name: 'PowerPoint 문서', extensions: ['pptx', 'ppt'] },
      ],
    });
    if (res.canceled || !res.filePaths?.[0]) {
      return { canceled: true, decks: loadDecksMeta() };
    }
    try {
      const imported = await importDeckFromLocalPath(res.filePaths[0]);
      return { canceled: false, ...imported };
    } catch (err) {
      return { canceled: false, error: err.message || '장표 추가 중 오류가 발생했습니다.', decks: loadDecksMeta() };
    }
  });

  ipcMain.handle('stage:decks-save-bytes', async (_event, { name, bytes } = {}) => {
    if (!name || !bytes) {
      return { error: '파일 데이터가 올바르지 않습니다.', decks: loadDecksMeta() };
    }
    const ext = path.extname(String(name)).toLowerCase() || '.pdf';
    const tmpPath = path.join(app.getPath('temp'), `ld_upload_${Date.now()}${ext}`);
    try {
      const buf = Buffer.from(bytes);
      fs.writeFileSync(tmpPath, buf);
      const imported = await importDeckFromLocalPath(tmpPath, path.basename(String(name), ext));
      return imported;
    } catch (err) {
      return { error: err.message || '장표 저장 중 오류가 발생했습니다.', decks: loadDecksMeta() };
    } finally {
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch {}
    }
  });

  ipcMain.handle('stage:decks-read-bytes', (_event, deckId) => {
    const list = loadDecksMeta();
    const found = list.find((d) => d.id === deckId);
    if (!found) return null;
    const target = path.join(getDecksDir(), found.fileName);
    if (!fs.existsSync(target)) return null;
    const buf = fs.readFileSync(target);
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  });

  ipcMain.handle('stage:decks-delete', (_event, deckId) => {
    const list = loadDecksMeta();
    const target = list.find((d) => d.id === deckId);
    if (target) {
      try {
        const p = path.join(getDecksDir(), target.fileName);
        if (fs.existsSync(p)) fs.unlinkSync(p);
      } catch {}
    }
    const next = list.filter((d) => d.id !== deckId);
    saveDecksMeta(next);
    broadcastDecksChanged();
    return { decks: next };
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
