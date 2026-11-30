import React, { useEffect, useState } from 'react';
import {
  Monitor,
  Maximize2,
  Minimize2,
  Power,
  RefreshCw,
  Globe,
  HardDrive,
  Tv,
  Presentation,
  ArrowLeftRight,
} from 'lucide-react';

// Electron 데스크톱 앱 환경에서만 부조정실 최상단에 노출되는 듀얼 모니터 송출 제어 바
export default function DesktopStageBar() {
  const bridge = typeof window !== 'undefined' ? window.electronStage : null;
  const [desktopState, setDesktopState] = useState(null);
  const [busyAction, setBusyAction] = useState('');

  useEffect(() => {
    if (!bridge) return;
    let mounted = true;
    bridge
      .getState()
      .then((st) => {
        if (mounted && st) setDesktopState(st);
      })
      .catch(() => {});

    const unsubscribe = bridge.onStateChange((nextState) => {
      if (mounted && nextState) setDesktopState(nextState);
    });

    return () => {
      mounted = false;
      unsubscribe?.();
    };
  }, [bridge]);

  if (!bridge || !desktopState) return null;

  const {
    displays = [],
    adminDisplayId,
    stageDisplayId,
    stageOpen,
    stageFullscreen,
    pptAltTabSync,
    hasSecondaryDisplay,
    connectionMode,
    activeBaseUrl,
    platform,
  } = desktopState;

  const shortcutLabel = platform === 'darwin' ? 'Cmd+Shift+F' : 'Ctrl+Shift+F';
  const swapShortcutLabel = platform === 'darwin' ? 'Cmd+Shift+S' : 'Ctrl+Shift+S';
  const adminDispInfo = displays.find((d) => d.id === adminDisplayId);
  const stageDispInfo = displays.find((d) => d.id === stageDisplayId);

  const runAction = async (key, fn) => {
    setBusyAction(key);
    try {
      const next = await fn();
      if (next) setDesktopState(next);
    } finally {
      setBusyAction('');
    }
  };

  return (
    <section className="rounded-2xl bg-[#161514] text-[#FAF6EE] border-[3px] border-[#161514] shadow-[6px_6px_0_#2563EB] px-4 sm:px-5 py-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* 좌측: 앱 배지 + 보조 모니터 감지 상태 */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FACC15] text-[#161514] text-xs font-black">
            <Tv className="w-3.5 h-3.5" />
            <span>듀얼 모니터 송출 앱</span>
          </span>

          <span
            className={`px-2.5 py-1 rounded-lg text-xs font-black border ${
              hasSecondaryDisplay
                ? 'bg-[#0F9D58]/20 border-[#0F9D58] text-[#86EFAC]'
                : 'bg-[#FACC15]/15 border-[#FACC15]/60 text-[#FDE047]'
            }`}
          >
            {hasSecondaryDisplay
              ? `보조 모니터 감지됨 (총 ${displays.length}대)`
              : '모니터 1대만 연결됨 (보조 모니터 연결 시 자동 배치)'}
          </span>

          <span className="text-xs font-bold text-[#D6D3CE] hidden md:inline">
            전체화면: <strong className="text-[#FACC15]">{shortcutLabel}</strong> · 모니터 맞바꾸기:{' '}
            <strong className="text-[#FCA5A5]">{swapShortcutLabel}</strong>
          </span>
        </div>

        {/* 우측: 온라인 클라우드 ↔ 로컬 오프라인 전환 */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-[#272522] p-1 border border-[#FAF6EE]/20">
            <button
              type="button"
              disabled={busyAction === 'mode'}
              onClick={() => runAction('mode', () => bridge.setConnectionMode('cloud'))}
              className={`px-2.5 py-1 rounded-lg text-xs font-black flex items-center gap-1 cursor-pointer transition ${
                connectionMode === 'cloud'
                  ? 'bg-[#2563EB] text-[#FFFFFF]'
                  : 'text-[#D6D3CE] hover:text-[#FFFFFF]'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>온라인 QR 모드</span>
            </button>
            <button
              type="button"
              disabled={busyAction === 'mode'}
              onClick={() => runAction('mode', () => bridge.setConnectionMode('local'))}
              className={`px-2.5 py-1 rounded-lg text-xs font-black flex items-center gap-1 cursor-pointer transition ${
                connectionMode === 'local'
                  ? 'bg-[#0F9D58] text-[#FFFFFF]'
                  : 'text-[#D6D3CE] hover:text-[#FFFFFF]'
              }`}
            >
              <HardDrive className="w-3.5 h-3.5" />
              <span>로컬 오프라인</span>
            </button>
          </div>
          <span className="text-[11px] font-mono font-bold text-[#A8A29E] hidden xl:inline">
            {activeBaseUrl}
          </span>
        </div>
      </div>

      {/* 하단 핵심 조작 바: 메인↔보조 모니터 맞바꾸기 + 송출 모니터 선택 + 전체화면 토글 + 송출 창 열기/닫기 */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-[#FAF6EE]/15">
        <div className="flex flex-wrap items-center gap-2">
          {/* ★ 핵심: 부조정실 ↔ 송출 화면 모니터 원클릭 맞바꾸기 (Swap) ★ */}
          {typeof bridge.swapDisplays === 'function' && (
            <button
              type="button"
              disabled={busyAction === 'swap' || displays.length < 2}
              onClick={() => runAction('swap', () => bridge.swapDisplays())}
              title={`부조정실과 송출 화면이 서로 반대 모니터에 있을 때 한 번에 맞바꿉니다 (${swapShortcutLabel})`}
              className="px-4 py-2 rounded-xl bg-[#EA4335] hover:bg-[#DC2626] disabled:bg-[#3A3733] disabled:text-[#A8A29E] border-2 border-[#FAF6EE] text-xs sm:text-sm font-black text-[#FFFFFF] flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed transition shadow-[3px_3px_0_#FACC15] disabled:shadow-none"
            >
              <ArrowLeftRight className="w-4 h-4 text-[#FACC15]" />
              <span>메인 ↔ 보조 모니터 맞바꾸기</span>
            </button>
          )}

          <div className="flex items-center gap-2 bg-[#272522] border border-[#FAF6EE]/25 rounded-xl px-3 py-1.5">
            <Monitor className="w-4 h-4 text-[#FACC15] shrink-0" />
            <label htmlFor="desktop-stage-display-select" className="text-xs font-black text-[#D6D3CE]">
              송출 모니터
            </label>
            <select
              id="desktop-stage-display-select"
              value={stageDisplayId ?? ''}
              disabled={busyAction === 'move'}
              onChange={(e) => {
                const nextId = Number(e.target.value);
                runAction('move', () => bridge.moveStageToDisplay(nextId));
              }}
              className="bg-[#161514] text-[#FFFFFF] text-xs sm:text-sm font-black rounded-lg px-2.5 py-1 border border-[#FAF6EE]/30 focus:outline-none focus:ring-2 focus:ring-[#FACC15]"
            >
              {displays.map((d) => (
                <option key={d.id} value={d.id}>
                  모니터 {d.index} · {d.isPrimary ? '주 모니터' : '보조 모니터'} ({d.bounds.width}×{d.bounds.height})
                </option>
              ))}
            </select>
          </div>

          {adminDispInfo && stageDispInfo && (
            <span className="text-[11px] font-bold text-[#D6D3CE] hidden 2xl:inline">
              현재: 부조정실=모니터 {adminDispInfo.index} / 송출=모니터 {stageDispInfo.index}
            </span>
          )}

          <button
            type="button"
            disabled={busyAction === 'refresh'}
            onClick={() => runAction('refresh', () => bridge.refreshDisplays())}
            title="연결된 모니터 목록 다시 스캔"
            className="px-3 py-2 rounded-xl bg-[#272522] hover:bg-[#3A3733] border border-[#FAF6EE]/25 text-xs font-black text-[#FAF6EE] flex items-center gap-1.5 cursor-pointer transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busyAction === 'refresh' ? 'animate-spin' : ''}`} />
            <span>재스캔</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* PPT 발표자 도구 ↔ 럭키드로우 Alt+Tab 동시 전환 스위치 */}
          {typeof bridge.setPptAltTabSync === 'function' && (
            <button
              type="button"
              disabled={busyAction === 'ppt-sync'}
              onClick={() => runAction('ppt-sync', () => bridge.setPptAltTabSync(!pptAltTabSync))}
              title="켜짐: Alt+Tab으로 PowerPoint와 전환 시 보조 모니터도 슬라이드쇼 ↔ 럭키드로우 자동 교차"
              className={`px-3.5 py-2.5 rounded-xl border-2 text-xs sm:text-sm font-black flex items-center gap-1.5 cursor-pointer transition ${
                pptAltTabSync
                  ? 'bg-[#2563EB] hover:bg-[#1D4ED8] border-[#FAF6EE] text-[#FFFFFF]'
                  : 'bg-[#272522] hover:bg-[#3A3733] border-[#FAF6EE]/40 text-[#D6D3CE]'
              }`}
            >
              <Presentation className="w-4 h-4 text-[#FACC15]" />
              <span>{pptAltTabSync ? 'PPT Alt+Tab 연동 ON' : 'PPT 연동 OFF (송출 고정)'}</span>
            </button>
          )}

          {/* 핵심: 보조 모니터 송출 창 전체화면 원클릭 토글 */}
          <button
            type="button"
            disabled={busyAction === 'fs'}
            onClick={() => runAction('fs', () => bridge.toggleStageFullscreen())}
            className={`px-4 py-2.5 rounded-xl border-2 border-[#FAF6EE] text-xs sm:text-sm font-black flex items-center gap-2 cursor-pointer transition shadow-[3px_3px_0_#FACC15] ${
              stageOpen && stageFullscreen
                ? 'bg-[#0F9D58] hover:bg-[#15803D] text-[#FFFFFF]'
                : 'bg-[#FACC15] hover:bg-[#FDE047] text-[#161514]'
            }`}
          >
            {stageOpen && stageFullscreen ? (
              <>
                <Minimize2 className="w-4 h-4" />
                <span>보조 모니터 전체화면 해제</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-4 h-4" />
                <span>보조 모니터 전체화면 송출</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={busyAction === 'toggle-win'}
            onClick={() =>
              runAction('toggle-win', () => (stageOpen ? bridge.closeStage() : bridge.openStage()))
            }
            className={`px-3.5 py-2.5 rounded-xl border-2 text-xs sm:text-sm font-black flex items-center gap-1.5 cursor-pointer transition ${
              stageOpen
                ? 'bg-[#272522] hover:bg-[#EA4335] border-[#FAF6EE]/40 text-[#FAF6EE]'
                : 'bg-[#2563EB] hover:bg-[#1D4ED8] border-[#FAF6EE] text-[#FFFFFF]'
            }`}
          >
            <Power className="w-4 h-4" />
            <span>{stageOpen ? '송출 창 닫기' : '송출 창 열기'}</span>
          </button>
        </div>
      </div>
    </section>
  );
}
