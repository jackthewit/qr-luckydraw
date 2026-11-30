import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import confetti from 'canvas-confetti';
import {
  Trophy,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  Sparkles,
  Users,
  Zap,
  Crown,
  RotateCcw,
  Presentation,
  Flag,
} from 'lucide-react';
import standbyCoverUrl from '../assets/standby-cover.jpg';
import { taegeukgiUrl } from '../utils/ceremonyAssets.js';
import { useEventStore } from '../context/EventContext.jsx';
import { getTheme } from '../utils/themes.js';
import { isParticipantEligible } from '../utils/eligibility.js';
import { sound } from '../utils/sound.js';
import {
  clampDrawCount,
  getDrawTempoProfile,
  RISO_CONFETTI_COLORS,
} from '../utils/stagePerformance.js';
import { FestiveSnowCanvas, HolidayGarlandLights } from '../components/common/FestiveDecor.jsx';
import { RisoTrophyBadge, GoldCoinFountain } from '../components/common/HolidayCharacters.jsx';

import SlotMachineMode from '../components/draw/SlotMachineMode.jsx';
import CapsuleLottoMode from '../components/draw/CapsuleLottoMode.jsx';
import SpotlightGridMode from '../components/draw/SpotlightGridMode.jsx';
import GoldenLanternMode from '../components/draw/GoldenLanternMode.jsx';
import StarlightPinspotMode from '../components/draw/StarlightPinspotMode.jsx';
import GrandFinaleMode from '../components/draw/GrandFinaleMode.jsx';

const MODE_LABELS = {
  spotlight: '선물상자 서바이벌',
  lantern: '최후의 등불',
  pinspot: '스타라이트 볼',
  slot: '럭키 777 슬롯',
  lotto: '팝 캡슐 가챠',
  grand: '대상 피날레 · 전원 포함 추첨',
};

const ALLOWED_DRAW_MODES = new Set(Object.keys(MODE_LABELS));

export default function DrawPage() {
  const {
    activeEvent,
    recentJoin,
    updateEvent,
    commitDraw,
    reportStageStatus,
  } = useEventStore();

  const [isBusy, setIsBusy] = useState(false);
  const [localMuted, setLocalMuted] = useState(false);
  const [isGameOnlyFullscreen, setIsGameOnlyFullscreen] = useState(false);
  const [celebrationWinners, setCelebrationWinners] = useState(null);
  const [replacementSession, setReplacementSession] = useState(null);
  const [quickToast, setQuickToast] = useState('');

  const activeEventIdRef = useRef(null);
  const committingRef = useRef(false);
  const quickToastTimerRef = useRef(null);
  const celebrationRef = useRef(null);
  const replacementSessionRef = useRef(null);

  activeEventIdRef.current = activeEvent?.id;
  celebrationRef.current = celebrationWinners;
  replacementSessionRef.current = replacementSession;

  const theme = useMemo(() => getTheme(activeEvent?.theme), [activeEvent?.theme]);

  const stageCfg = activeEvent?.stageConfig || {};
  const rawDrawMode = stageCfg.drawMode || 'spotlight';
  const drawMode = ALLOWED_DRAW_MODES.has(rawDrawMode) ? rawDrawMode : 'spotlight';
  const isCeremonyFlagOn = Boolean(stageCfg.showCeremonyFlag) && !isBusy && !celebrationWinners;
  const isStandbyCoverOn =
    !isCeremonyFlagOn && Boolean(stageCfg.showStandbyCover) && !isBusy && !celebrationWinners;
  const isPureOverlayOn = isCeremonyFlagOn || isStandbyCoverOn;
  const [renderedMode, setRenderedMode] = useState(drawMode);
  const [isModeFading, setIsModeFading] = useState(false);
  const fadeTimerRef = useRef(null);

  const isGrandMode = renderedMode === 'grand';

  const participants = activeEvent?.participants || [];
  const keptParticipantIdSet = useMemo(
    () =>
      new Set(
        (replacementSession?.keptRecords || []).map((r) => r.participantId || r.id)
      ),
    [replacementSession]
  );

  // 대상 전용 게임('grand')은 기존 당첨자 전원 포함! (단, 부재 제외 인원 및 같은 텀 출석 확정자 제외)
  const candidates = useMemo(
    () =>
      participants.filter(
        (p) =>
          isParticipantEligible(activeEvent, p, { includePreviousWinners: isGrandMode }) &&
          !keptParticipantIdSet.has(p.id)
      ),
    [participants, activeEvent, isGrandMode, keptParticipantIdSet]
  );

  const prevWinnersIncludedCount = useMemo(() => {
    if (!isGrandMode) return 0;
    return candidates.filter((p) => (p.winCount || 0) > 0 || p.isWinner).length;
  }, [candidates, isGrandMode]);

  const configuredDrawCount = clampDrawCount(stageCfg.drawCount || 1);
  const requestedDrawCount = replacementSession
    ? Math.max(1, replacementSession.neededCount)
    : configuredDrawCount;
  const drawCount = Math.max(1, Math.min(requestedDrawCount, Math.max(1, candidates.length)));
  const tempoProfile = useMemo(() => getDrawTempoProfile(drawCount), [drawCount]);

  useEffect(() => {
    setIsBusy(false);
  }, [drawMode, activeEvent?.id]);

  // 게임 모드 전환 시 부드러운 크로스 페이드 (새 게임 전환 시 보충 세션도 정리)
  useEffect(() => {
    if (drawMode === renderedMode) return;
    if (fadeTimerRef.current) clearTimeout(fadeTimerRef.current);

    setReplacementSession(null);
    setIsModeFading(true);
    fadeTimerRef.current = setTimeout(() => {
      setRenderedMode(drawMode);
      requestAnimationFrame(() => {
        setIsModeFading(false);
      });
    }, 180);

    return () => {
      if (fadeTimerRef.current) clearTimeout(fadeTimerRef.current);
    };
  }, [drawMode, renderedMode]);

  useEffect(() => {
    const unlockAudio = () => sound.unlock();
    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
  }, []);

  useEffect(() => {
    if (!activeEvent?.soundConfig) return;
    sound.configure({
      ...activeEvent.soundConfig,
      muted: localMuted || Boolean(activeEvent.soundConfig.muted),
    });
  }, [activeEvent?.soundConfig, localMuted]);

  const syncCurrentStatusToAdmin = useCallback(() => {
    if (!activeEvent?.id) return;
    if (celebrationWinners) {
      reportStageStatus(activeEvent.id, {
        phase: 'celebration',
        celebration: celebrationWinners,
        replacementSession: null,
      });
    } else if (isBusy) {
      reportStageStatus(activeEvent.id, {
        phase: 'running',
        celebration: null,
        replacementSession,
      });
    } else {
      reportStageStatus(activeEvent.id, {
        phase: 'idle',
        celebration: null,
        replacementSession,
      });
    }
  }, [activeEvent?.id, isBusy, celebrationWinners, replacementSession, reportStageStatus]);

  useEffect(() => {
    syncCurrentStatusToAdmin();
  }, [syncCurrentStatusToAdmin]);

  useEffect(() => {
    const onPing = () => syncCurrentStatusToAdmin();
    window.addEventListener('luckydraw-ping-stage', onPing);
    return () => window.removeEventListener('luckydraw-ping-stage', onPing);
  }, [syncCurrentStatusToAdmin]);

  // 축하 모달에서 특정 당첨자를 '부재(안 옴)'로 제외 이동 (무대 내부 조작 & 원격 명령 공용)
  const moveWinnerToAbsentInModal = useCallback((targetHistId, targetParticipantId) => {
    setCelebrationWinners((prev) => {
      if (!prev) return null;
      const targetRec = prev.records.find(
        (r) =>
          (targetHistId && r.id === targetHistId) ||
          (targetParticipantId && (r.participantId === targetParticipantId || r.id === targetParticipantId))
      );
      if (!targetRec) return prev;
      const nextRecords = prev.records.filter((r) => r !== targetRec);
      const nextAbsent = [...(prev.absentRecords || []), targetRec];
      return {
        ...prev,
        records: nextRecords,
        absentRecords: nextAbsent,
      };
    });
  }, []);

  // 제외한 인원만큼만 보충 재추첨 시작! (부조정실 원격 명령으로만 호출, 기존 출석 확정자 유지)
  const triggerAbsentReplacementDraw = useCallback(() => {
    const cur = celebrationRef.current;
    if (!cur) return;
    const absentCount = (cur.absentRecords || []).length;
    if (absentCount <= 0) return;

    sound.stopCustomAudio();
    const nextSession = {
      batchId: cur.batchId,
      originalTargetCount: cur.originalTargetCount || cur.records.length + absentCount,
      neededCount: absentCount,
      keptRecords: [...cur.records],
      totalAbsentSoFar: (cur.totalAbsentSoFar || 0) + absentCount,
      isGrandPrize: Boolean(cur.isGrandPrize),
    };
    replacementSessionRef.current = nextSession;
    setReplacementSession(nextSession);
    setCelebrationWinners(null);

    setTimeout(() => {
      window.dispatchEvent(
        new CustomEvent('luckydraw-game-action', { detail: { action: 'start' } })
      );
    }, 120);
  }, []);

  const handleCloseCelebration = useCallback(() => {
    sound.stopCustomAudio();
    setCelebrationWinners(null);
    setReplacementSession(null);
  }, []);

  // 관리자 콘솔 원격 명령 수신
  useEffect(() => {
    const onRawStageCmd = (evt) => {
      const cmd = evt.detail;
      if (!cmd || (cmd.eventId && activeEventIdRef.current && cmd.eventId !== activeEventIdRef.current)) {
        return;
      }

      const { action, payload } = cmd;

      if (action === 'close-celebration') {
        handleCloseCelebration();
        return;
      }

      if (action === 'mark-absent-in-celebration' || action === 'remove-winner-from-celebration') {
        moveWinnerToAbsentInModal(payload?.historyId, payload?.participantId);
        return;
      }

      if (action === 'redraw-absent-only') {
        triggerAbsentReplacementDraw();
        return;
      }

      if (action === 'redraw-now') {
        sound.stopCustomAudio();
        setCelebrationWinners(null);
        setReplacementSession(null);
        setTimeout(() => {
          window.dispatchEvent(
            new CustomEvent('luckydraw-game-action', { detail: { action: 'start' } })
          );
        }, 80);
        return;
      }

      if (['start', 'stop'].includes(action)) {
        sound.stopCustomAudio();
        setCelebrationWinners(null);
        requestAnimationFrame(() => {
          window.dispatchEvent(new CustomEvent('luckydraw-game-action', { detail: cmd }));
        });
      }
    };

    window.addEventListener('luckydraw-raw-stage-cmd', onRawStageCmd);
    return () => window.removeEventListener('luckydraw-raw-stage-cmd', onRawStageCmd);
  }, [handleCloseCelebration, moveWinnerToAbsentInModal, triggerAbsentReplacementDraw]);

  useEffect(() => {
    if (recentJoin && !isBusy && !celebrationWinners) {
      sound.playJoinChime();
    }
  }, [recentJoin, isBusy, celebrationWinners]);

  const toggleGameFullscreen = useCallback(() => {
    if (typeof window !== 'undefined' && window.electronStage) {
      window.electronStage
        .toggleStageFullscreen()
        .then((st) => {
          if (st) setIsGameOnlyFullscreen(Boolean(st.stageFullscreen));
        })
        .catch(() => {});
      return;
    }
    setIsGameOnlyFullscreen((prev) => {
      const next = !prev;
      if (next) {
        if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen?.().catch(() => {});
        }
      } else if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const bridge = typeof window !== 'undefined' ? window.electronStage : null;
    if (bridge) {
      let mounted = true;
      bridge
        .getState()
        .then((st) => {
          if (mounted && st) setIsGameOnlyFullscreen(Boolean(st.stageFullscreen));
        })
        .catch(() => {});
      const unsub = bridge.onStateChange((st) => {
        if (mounted && st) setIsGameOnlyFullscreen(Boolean(st.stageFullscreen));
      });
      return () => {
        mounted = false;
        unsub?.();
      };
    }

    const onFsChange = () => {
      setIsGameOnlyFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleStandbyCover = useCallback(() => {
    if (!activeEvent?.id || isBusy || celebrationWinners) return;
    const next = !Boolean(stageCfg.showStandbyCover);
    updateEvent(activeEvent.id, {
      stageConfig: {
        ...stageCfg,
        showStandbyCover: next,
        ...(next ? { showCeremonyFlag: false } : {}),
      },
    });
  }, [activeEvent?.id, isBusy, celebrationWinners, stageCfg, updateEvent]);

  const toggleCeremonyFlag = useCallback(() => {
    if (!activeEvent?.id || isBusy || celebrationWinners) return;
    const next = !Boolean(stageCfg.showCeremonyFlag);
    updateEvent(activeEvent.id, {
      stageConfig: {
        ...stageCfg,
        showCeremonyFlag: next,
        ...(next ? { showStandbyCover: false } : {}),
      },
    });
  }, [activeEvent?.id, isBusy, celebrationWinners, stageCfg, updateEvent]);

  // F키 전체화면 + B키 대기 장표 토글 + 대기 중 숫자 단축키(1~9, 0=10명)로 현장 즉석 인원 조절
  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.code === 'KeyF' || e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        toggleGameFullscreen();
        return;
      }

      if ((e.code === 'KeyB' || e.key === 'b' || e.key === 'B') && !isBusy && !celebrationWinners) {
        e.preventDefault();
        toggleStandbyCover();
        return;
      }

      if (e.key === 'Escape' && isGameOnlyFullscreen && !document.fullscreenElement) {
        setIsGameOnlyFullscreen(false);
        return;
      }

      if (
        !isBusy &&
        !celebrationWinners &&
        !replacementSession &&
        activeEvent?.id &&
        /^[0-9]$/.test(e.key)
      ) {
        const nextCount = e.key === '0' ? 10 : Number(e.key);
        const profile = getDrawTempoProfile(nextCount);
        updateEvent(activeEvent.id, {
          stageConfig: {
            ...stageCfg,
            drawCount: nextCount,
          },
        });
        setQuickToast(`한 텀 추첨 인원 ${nextCount}명 (${profile.shortLabel})`);
        if (quickToastTimerRef.current) clearTimeout(quickToastTimerRef.current);
        quickToastTimerRef.current = setTimeout(() => setQuickToast(''), 1800);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    toggleGameFullscreen,
    toggleStandbyCover,
    isGameOnlyFullscreen,
    isBusy,
    celebrationWinners,
    replacementSession,
    activeEvent,
    stageCfg,
    updateEvent,
  ]);

  const fireGrandConfetti = (isGrand = false) => {
    const end = Date.now() + (isGrand ? 3600 : 2600);
    const frame = () => {
      confetti({
        particleCount: isGrand ? 9 : 6,
        angle: 60,
        spread: isGrand ? 80 : 68,
        colors: RISO_CONFETTI_COLORS,
        origin: { x: 0, y: 0.68 },
      });
      confetti({
        particleCount: isGrand ? 9 : 6,
        angle: 120,
        spread: isGrand ? 80 : 68,
        colors: RISO_CONFETTI_COLORS,
        origin: { x: 1, y: 0.68 },
      });
      if (Date.now() < end) requestAnimationFrame(frame);
    };
    frame();
  };

  const handleDrawComplete = async (winners, usedMode) => {
    if (!activeEvent || !winners?.length || committingRef.current) return;
    committingRef.current = true;

    const uniqueWinners = [];
    const seenIds = new Set();
    for (const w of winners) {
      if (w?.id && !seenIds.has(w.id)) {
        seenIds.add(w.id);
        uniqueWinners.push(w);
      }
    }
    if (uniqueWinners.length === 0) {
      committingRef.current = false;
      return;
    }

    const isGrand = usedMode === 'grand';
    const activeRep = replacementSessionRef.current;

    sound.playFanfare();
    fireGrandConfetti(isGrand);

    try {
      const res = await commitDraw(activeEvent.id, {
        winnerIds: uniqueWinners.map((w) => w.id),
        prizeId: null,
        prizeRank: isGrand ? '대상 (전원 포함)' : '현장 추첨',
        prizeName: isGrand ? '그랜드 피날레 대상' : '럭키드로우',
        drawMode: usedMode,
        includePreviousWinners: isGrand,
        isGrandPrize: isGrand,
        batchId: activeRep?.batchId || '',
        isReplacement: Boolean(activeRep),
      });

      const committedList = (res.winners?.length ? res.winners : uniqueWinners).map((r) => ({
        ...r,
        isNewlyReplaced: Boolean(activeRep),
      }));

      const prevKept = (activeRep?.keptRecords || []).map((r) => ({
        ...r,
        isNewlyReplaced: false,
      }));
      const mergedRecords = [...prevKept, ...committedList];

      setReplacementSession(null);
      setCelebrationWinners({
        batchId: res.batchId || activeRep?.batchId || `batch_${Date.now()}`,
        originalTargetCount: activeRep?.originalTargetCount || mergedRecords.length,
        drawMode: usedMode,
        isGrandPrize: isGrand,
        records: mergedRecords,
        absentRecords: [],
        totalAbsentSoFar: activeRep?.totalAbsentSoFar || 0,
      });
    } catch {
      const prevKept = (activeRep?.keptRecords || []).map((r) => ({
        ...r,
        isNewlyReplaced: false,
      }));
      const fallbackNew = uniqueWinners.map((r) => ({
        ...r,
        participantId: r.id,
        isNewlyReplaced: Boolean(activeRep),
      }));
      const mergedRecords = [...prevKept, ...fallbackNew];
      setReplacementSession(null);
      setCelebrationWinners({
        batchId: activeRep?.batchId || `batch_${Date.now()}`,
        originalTargetCount: activeRep?.originalTargetCount || mergedRecords.length,
        drawMode: usedMode,
        isGrandPrize: isGrand,
        records: mergedRecords,
        absentRecords: [],
        totalAbsentSoFar: activeRep?.totalAbsentSoFar || 0,
      });
    } finally {
      committingRef.current = false;
    }
  };

  if (!activeEvent) {
    return (
      <div className="min-h-screen stage-riso-page flex items-center justify-center">
        <span className="px-6 py-3 bg-[#FFFFFF] border-[3px] border-[#161514] font-black text-[#161514] stage-riso-shadow-ink">
          럭키드로우 무대를 연결하고 있습니다...
        </span>
      </div>
    );
  }

  const isEffectiveMuted = localMuted || Boolean(activeEvent.soundConfig?.muted);

  return (
    <div className="min-h-screen sm:h-screen stage-riso-page flex flex-col justify-between relative overflow-x-hidden sm:overflow-hidden select-none">
      <FestiveSnowCanvas />
      <HolidayGarlandLights />

      {/* 우측 상단 태극기 · 대기 장표 · 전체화면 · 음소거 버튼 (오버레이 송출 중에는 호버 시에만 노출) */}
      <div
        className={`flex fixed top-3.5 right-3 z-50 items-center gap-1.5 transition-opacity duration-200 ${
          isPureOverlayOn
            ? 'opacity-0 hover:opacity-100 focus-within:opacity-100'
            : isGameOnlyFullscreen
            ? 'opacity-35 hover:opacity-100 focus-within:opacity-100'
            : 'opacity-95 hover:opacity-100'
        }`}
      >
        {!isBusy && !celebrationWinners && (
          <>
            <button
              type="button"
              onClick={toggleCeremonyFlag}
              title="국민의례 태극기 화면 전환"
              className={`px-3 py-2 border-2 border-[#161514] text-xs font-black shadow-[3px_3px_0_#161514] flex items-center gap-1.5 cursor-pointer transition ${
                isCeremonyFlagOn
                  ? 'bg-[#2563EB] text-[#FFFFFF]'
                  : 'bg-[#FFFFFF] hover:bg-[#DBEAFE] text-[#161514]'
              }`}
            >
              <Flag className={`w-3.5 h-3.5 ${isCeremonyFlagOn ? 'text-[#FACC15]' : 'text-[#2563EB]'}`} />
              <span>{isCeremonyFlagOn ? '태극기 해제' : '태극기'}</span>
            </button>
            <button
              type="button"
              onClick={toggleStandbyCover}
              title="게임 대기 중 행사 첫 장표 표시 전환 (단축키 B)"
              className={`px-3 py-2 border-2 border-[#161514] text-xs font-black shadow-[3px_3px_0_#161514] flex items-center gap-1.5 cursor-pointer transition ${
                isStandbyCoverOn
                  ? 'bg-[#FACC15] text-[#161514]'
                  : 'bg-[#FFFFFF] hover:bg-[#FEF9C3] text-[#161514]'
              }`}
            >
              <Presentation className="w-3.5 h-3.5 text-[#EA4335]" />
              <span>{isStandbyCoverOn ? '게임 화면으로' : '대기 장표'}</span>
            </button>
          </>
        )}
        <button
          type="button"
          onClick={() => setLocalMuted((m) => !m)}
          title={isEffectiveMuted ? '사운드 켜기' : '사운드 음소거'}
          className="p-2 bg-[#FFFFFF] hover:bg-[#FEF9C3] border-2 border-[#161514] text-[#161514] shadow-[3px_3px_0_#161514] cursor-pointer"
        >
          {isEffectiveMuted ? <VolumeX className="w-4 h-4 text-[#EA4335]" /> : <Volume2 className="w-4 h-4" />}
        </button>
        <button
          type="button"
          onClick={toggleGameFullscreen}
          title="전체화면 전환 (단축키 F)"
          className="px-3 py-2 bg-[#FFFFFF] hover:bg-[#FACC15] border-2 border-[#161514] text-xs font-black text-[#161514] shadow-[3px_3px_0_#161514] flex items-center gap-1.5 cursor-pointer"
        >
          {isGameOnlyFullscreen ? (
            <>
              <Minimize2 className="w-3.5 h-3.5 text-[#2563EB]" />
              <span>전체화면 해제</span>
            </>
          ) : (
            <>
              <Maximize2 className="w-3.5 h-3.5 text-[#2563EB]" />
              <span>전체화면</span>
            </>
          )}
        </button>
      </div>

      {/* 국민의례 풀스크린 대한민국 표준 태극기 송출 레이어 */}
      {isCeremonyFlagOn && (
        <div
          className="fixed inset-0 z-45 flex items-center justify-center p-[4.5vh] animate-stage-in"
          style={{
            background: 'radial-gradient(circle at 50% 45%, #162447 0%, #091024 72%, #050914 100%)',
          }}
        >
          <div className="w-full h-full max-w-[1520px] flex items-center justify-center">
            <img
              src={taegeukgiUrl}
              alt="대한민국 국기 (태극기)"
              className="max-w-full max-h-full aspect-[3/2] object-contain shadow-[0_24px_80px_rgba(0,0,0,0.65)] border border-white/15 select-none pointer-events-none"
            />
          </div>
        </div>
      )}

      {/* 게임 대기 중 행사 표지 첫 장표 풀스크린 송출 레이어 (오작동 방지를 위해 본문 클릭 해제 차단, 우측 상단 버튼·단축키 B·부조정실로만 해제) */}
      {isStandbyCoverOn && (
        <div
          className="fixed inset-0 z-45 bg-[#0c1638] flex items-center justify-center animate-stage-in"
        >
          <img
            src={standbyCoverUrl}
            alt={activeEvent.title}
            className="w-full h-full object-contain select-none pointer-events-none"
          />
        </div>
      )}

      {/* 단축키 인원 변경 시 조용한 1.8초 확인 토스트 */}
      {quickToast && (
        <div className="animate-stage-in fixed bottom-6 right-6 z-50 px-5 py-2.5 bg-[#161514] text-[#FACC15] border-[3px] border-[#161514] shadow-[5px_5px_0_#2563EB] text-sm font-black flex items-center gap-2">
          <Zap className="w-4 h-4 fill-[#FACC15]" />
          <span>{quickToast}</span>
        </div>
      )}

      {/* 실시간 신규 입장 토스트 */}
      {recentJoin && !quickToast && !isGameOnlyFullscreen && !isBusy && !celebrationWinners && (
        <div className="animate-stage-in fixed bottom-6 right-6 z-40 max-w-sm bg-[#FFFFFF] px-5 py-3 border-[3px] border-[#161514] shadow-[6px_6px_0_#0F9D58] flex items-center gap-3">
          <Sparkles className="w-5 h-5 text-[#0F9D58] shrink-0" />
          <div className="text-sm leading-snug">
            <div className="font-black text-[#161514]">{recentJoin.name} 님 입장 완료!</div>
            <div className="text-xs font-bold text-[#4A4845]">{recentJoin.org || '참가자'}</div>
          </div>
        </div>
      )}

      {/* 순수 게임 무대 (화면 80% 좌측 사이드 배치 + 우측 원형 시작 버튼 도킹, 데스크톱 100vh 절대 초과 방지) */}
      <main
        className={`relative z-10 flex-1 min-h-0 flex flex-col justify-center gap-2 mx-auto sm:ml-[4.5vw] sm:mr-auto ${
          isGameOnlyFullscreen
            ? 'w-[94vw] sm:w-[81vw] max-w-[1920px] py-2'
            : 'w-[92vw] sm:w-[80vw] max-w-[1840px] py-3'
        }`}
      >
        <div
          className={`flex-1 min-h-0 min-w-0 w-full flex flex-col justify-between relative overflow-hidden ${
            isGameOnlyFullscreen
              ? 'p-3 sm:p-5 stage-riso-frame-full'
              : 'p-3 sm:p-5 stage-riso-frame'
          }`}
        >
          {/* 상단 리소그래프 통합 헤더 (긴 행사명도 절대 위로 밀리지 않게 컴팩트 균형 배치) */}
          <header className="shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 mb-2 border-b-4 border-[#161514]">
            <div className="min-w-0 sm:flex-1">
              <h1 className="stage-riso-display text-lg sm:text-2xl lg:text-[30px] leading-snug text-[#161514] truncate">
                {activeEvent.title}
              </h1>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm font-black mt-0.5 sm:mt-1">
                <span className={isGrandMode ? 'px-2 py-0.5 bg-[#EA4335] text-[#FFFFFF] border border-[#161514]' : 'text-[#EA4335]'}>
                  {MODE_LABELS[renderedMode] || '추첨 무대'}
                </span>
                {candidates.length > 0 && (
                  <>
                    <span className="text-[#161514]/40">/</span>
                    <span className="text-[#0F9D58] inline-flex items-center gap-1 tabular-nums">
                      <Users className="w-3.5 h-3.5" />
                      {isGrandMode
                        ? `전원 참여 ${candidates.length}명 (기당첨자 ${prevWinnersIncludedCount}명 포함)`
                        : `전체 참가 가능 ${candidates.length}명`}
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* 우측 명판: 상품 기재 없이 깔끔한 추첨 성격 + 1텀 선발 인원 표시! */}
            <div
              className={`self-start sm:self-auto flex items-center gap-2 sm:gap-2.5 px-3 sm:px-5 py-1.5 sm:py-2.5 border-2 border-[#161514] shrink-0 max-w-full ${
                isGrandMode
                  ? 'bg-[#EA4335] text-[#FFFFFF] shadow-[4px_4px_0_#161514]'
                  : replacementSession
                  ? 'bg-[#2563EB] text-[#FFFFFF] shadow-[4px_4px_0_#FACC15]'
                  : 'bg-[#161514] text-[#FFFFFF] shadow-[4px_4px_0_#FACC15]'
              }`}
            >
              {isGrandMode ? (
                <span className="inline-flex items-center gap-1.5 text-sm sm:text-xl font-black tracking-tight text-[#FFFFFF]">
                  <Crown className="w-4 h-4 sm:w-5 sm:h-5 text-[#FACC15] fill-[#FACC15]" />
                  <span>대상 추첨 · 전원 포함</span>
                </span>
              ) : replacementSession ? (
                <span className="inline-flex items-center gap-1.5 text-sm sm:text-xl font-black tracking-tight text-[#FFFFFF]">
                  <RotateCcw className="w-4 h-4 text-[#FACC15]" />
                  <span>결원 보충 추첨</span>
                </span>
              ) : (
                <span className="text-sm sm:text-xl font-black tracking-tight text-[#FAF6EE]">
                  현장 럭키드로우
                </span>
              )}
              {candidates.length > 0 && (
                <span className="px-2 sm:px-2.5 py-0.5 bg-[#FACC15] text-[#161514] text-xs sm:text-sm font-black tabular-nums border border-[#161514]">
                  {replacementSession
                    ? `${drawCount}명 보충`
                    : `${drawCount}명 선발`}
                </span>
              )}
              {drawCount >= 6 && candidates.length > 0 && !replacementSession && (
                <span className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 bg-[#0F9D58] text-[#FFFFFF] text-[11px] font-black">
                  <Zap className="w-3 h-3" />
                  {tempoProfile.shortLabel}
                </span>
              )}
            </div>
          </header>

          {/* 보충 추첨 진행 중 안내 바 */}
          {replacementSession && (
            <div className="mb-2 px-4 py-2 bg-[#DBEAFE] border-2 border-[#161514] flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-black text-[#161514]">
              <span className="inline-flex items-center gap-1.5">
                <RotateCcw className="w-4 h-4 text-[#2563EB]" />
                <span>
                  추가 보충 추첨 · {replacementSession.neededCount}명 선발 (확정 {replacementSession.keptRecords.length}명 유지)
                </span>
              </span>
              <div className="flex flex-wrap items-center gap-1">
                {replacementSession.keptRecords.slice(0, 6).map((k) => (
                  <span
                    key={k.id || k.participantId}
                    className="px-2 py-0.5 bg-[#FFFFFF] border border-[#161514] text-[11px] font-black"
                  >
                    ✓ {k.name}
                  </span>
                ))}
                {replacementSession.keptRecords.length > 6 && (
                  <span className="px-2 py-0.5 bg-[#161514] text-[#FACC15] text-[11px] font-black">
                    +{replacementSession.keptRecords.length - 6}명
                  </span>
                )}
              </div>
            </div>
          )}

          {candidates.length === 0 ? (
            <div className="text-center my-auto py-16 space-y-4">
              <div className="w-20 h-20 mx-auto bg-[#FACC15] border-4 border-[#161514] shadow-[6px_6px_0_#161514] flex items-center justify-center">
                <Trophy className="w-10 h-10 text-[#161514]" />
              </div>
              <h2 className="text-2xl sm:text-4xl font-black text-[#161514]">
                다음 추첨 라운드를 준비 중입니다
              </h2>
              <p className="text-sm sm:text-base font-bold text-[#4A4845] max-w-md mx-auto">
                추첨 가능한 인원이 모두 선발되었습니다. 부조정실에서 대상 피날레(전원 포함)로 전환하거나 초기화할 수 있습니다.
              </p>
            </div>
          ) : (
            <div
              key={`${renderedMode}_${requestedDrawCount}_${replacementSession?.batchId || 'main'}`}
              className={`flex-1 flex flex-col justify-between w-full min-h-0 stage-game-transition ${
                isModeFading ? 'stage-game-fade-out' : 'stage-game-fade-in'
              }`}
            >
              {renderedMode === 'grand' && (
                <GrandFinaleMode
                  candidates={candidates}
                  drawCount={drawCount}
                  tempoProfile={tempoProfile}
                  onComplete={handleDrawComplete}
                  isBusy={isBusy}
                  setIsBusy={setIsBusy}
                />
              )}
              {renderedMode === 'slot' && (
                <SlotMachineMode
                  candidates={candidates}
                  drawCount={drawCount}
                  tempoProfile={tempoProfile}
                  theme={theme}
                  onComplete={handleDrawComplete}
                  isBusy={isBusy}
                  setIsBusy={setIsBusy}
                />
              )}
              {renderedMode === 'lotto' && (
                <CapsuleLottoMode
                  candidates={candidates}
                  drawCount={drawCount}
                  tempoProfile={tempoProfile}
                  theme={theme}
                  onComplete={handleDrawComplete}
                  isBusy={isBusy}
                  setIsBusy={setIsBusy}
                />
              )}
              {renderedMode === 'spotlight' && (
                <SpotlightGridMode
                  event={activeEvent}
                  participants={participants}
                  candidates={candidates}
                  drawCount={drawCount}
                  tempoProfile={tempoProfile}
                  theme={theme}
                  onComplete={handleDrawComplete}
                  isBusy={isBusy}
                  setIsBusy={setIsBusy}
                />
              )}
              {renderedMode === 'lantern' && (
                <GoldenLanternMode
                  event={activeEvent}
                  participants={participants}
                  candidates={candidates}
                  drawCount={drawCount}
                  tempoProfile={tempoProfile}
                  theme={theme}
                  onComplete={handleDrawComplete}
                  isBusy={isBusy}
                  setIsBusy={setIsBusy}
                />
              )}
              {renderedMode === 'pinspot' && (
                <StarlightPinspotMode
                  event={activeEvent}
                  participants={participants}
                  candidates={candidates}
                  drawCount={drawCount}
                  tempoProfile={tempoProfile}
                  theme={theme}
                  onComplete={handleDrawComplete}
                  isBusy={isBusy}
                  setIsBusy={setIsBusy}
                />
              )}
            </div>
          )}
        </div>

        {/* 우측 여유 공간 정중앙에 원형 버튼 도킹 */}
        {candidates.length > 0 && (
          <div
            id="stage-orb-portal-root"
            style={{
              '--orb-right': isGameOnlyFullscreen
                ? 'calc((100vw - 4.5vw - min(81vw, 1920px)) / 2)'
                : 'calc((100vw - 4.5vw - min(80vw, 1840px)) / 2)',
            }}
            className="shrink-0 flex items-center justify-center py-1 sm:py-0 sm:fixed sm:top-1/2 sm:right-[var(--orb-right)] sm:-translate-y-1/2 sm:translate-x-1/2 z-30"
          />
        )}
      </main>

      {!isGameOnlyFullscreen && activeEvent.drawNotice && (
        <footer className="relative z-10 w-[92vw] sm:w-[80vw] max-w-[1840px] mx-auto sm:ml-[4.5vw] sm:mr-auto px-2 pb-3 text-center">
          <p className="text-xs sm:text-sm font-bold text-[#4A4845]">{activeEvent.drawNotice}</p>
        </footer>
      )}

      {/* 프로젝터 초고대비 리소그래프 한 텀 당첨 결과 & 결원 보충 모달 */}
      {celebrationWinners && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-[#161514]/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-hidden"
        >
          <GoldCoinFountain active={true} />

          <div
            className={`animate-stage-in relative z-10 w-[92vw] sm:w-[84vw] max-w-[1780px] bg-[#FAF6EE] border-4 border-[#161514] text-[#161514] p-6 sm:p-10 max-h-[92vh] overflow-y-auto overflow-x-hidden stage-no-scrollbar ${
              celebrationWinners.isGrandPrize
                ? 'shadow-[14px_14px_0_#FACC15]'
                : 'shadow-[14px_14px_0_#EA4335]'
            }`}
          >
            {/* 상단 4색 리소 띠 */}
            <div className="grid grid-cols-4 h-3 -mx-6 sm:-mx-10 -mt-6 sm:-mt-10 mb-6 border-b-4 border-[#161514]">
              <div className="bg-[#EA4335] border-r-[3px] border-[#161514]" />
              <div className="bg-[#FACC15] border-r-[3px] border-[#161514]" />
              <div className="bg-[#2563EB] border-r-[3px] border-[#161514]" />
              <div className="bg-[#0F9D58]" />
            </div>

            <div className="text-center mb-6">
              <RisoTrophyBadge className="w-16 h-16 sm:w-20 sm:h-20 mx-auto mb-2.5" />
              {celebrationWinners.isGrandPrize && (
                <div className="inline-flex items-center gap-1.5 px-4 py-1 bg-[#EA4335] text-[#FFFFFF] border-2 border-[#161514] text-sm sm:text-base font-black mb-2">
                  <Crown className="w-4 h-4 text-[#FACC15] fill-[#FACC15]" />
                  <span>GRAND PRIZE · 기당첨자 포함 전원 추첨</span>
                </div>
              )}
              <h2 className="text-3xl sm:text-5xl font-black text-[#161514] leading-tight">
                {celebrationWinners.isGrandPrize
                  ? `최종 대상 주인공 ${celebrationWinners.records.length}명 확정!`
                  : `행운의 당첨자 ${celebrationWinners.records.length}명 확정!`}
              </h2>
              <p className="text-base sm:text-xl text-[#4A4845] font-extrabold mt-2">
                진심으로 축하합니다!
              </p>
            </div>

            {/* 순수 송출용 당첨자 결과 카드 (1~20명 어떤 인원수든 마지막 줄까지 완벽한 중앙 대칭 정렬!) */}
            {celebrationWinners.records.length > 0 ? (() => {
              const cnt = celebrationWinners.records.length;
              const isDense = cnt > 10;
              // 인원수에 맞춰 가장 균형 잡힌 1행 카드 개수(최대 5열) 및 카드 폭 계산
              const cardWidthClass =
                cnt === 1
                  ? 'w-full max-w-xl'
                  : cnt === 2
                  ? 'w-full sm:w-[calc(50%-12px)] max-w-lg'
                  : cnt === 3
                  ? 'w-full sm:w-[calc(33.333%-16px)] max-w-md'
                  : cnt === 4
                  ? 'w-full sm:w-[calc(50%-12px)] lg:w-[calc(25%-18px)]'
                  : cnt <= 6
                  ? 'w-[calc(50%-10px)] sm:w-[calc(33.333%-16px)]'
                  : cnt <= 8
                  ? 'w-[calc(50%-10px)] sm:w-[calc(25%-18px)]'
                  : 'w-[calc(50%-10px)] sm:w-[calc(33.333%-16px)] lg:w-[calc(20%-18px)]';

              return (
                <div className="flex flex-wrap justify-center items-stretch gap-5">
                  {celebrationWinners.records.map((rec, idx) => {
                    const accentColors = ['#EA4335', '#2563EB', '#0F9D58', '#FACC15'];
                    const accent = celebrationWinners.isGrandPrize
                      ? '#EA4335'
                      : accentColors[idx % accentColors.length];
                    return (
                      <div
                        key={rec.id || rec.participantId}
                        style={{ boxShadow: `6px 6px 0 ${accent}, 9px 9px 0 #161514` }}
                        className={`${cardWidthClass} bg-[#FFFFFF] border-4 border-[#161514] text-center flex flex-col items-center justify-center relative ${
                          isDense ? 'px-4 py-5' : 'px-6 py-8'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 mb-2.5">
                          <span
                            style={{
                              backgroundColor: accent,
                              color: accent === '#FACC15' ? '#161514' : '#FFFFFF',
                            }}
                            className="px-3 py-0.5 border-2 border-[#161514] text-xs font-black tabular-nums"
                          >
                            {celebrationWinners.isGrandPrize ? 'GRAND' : 'WINNER'}{' '}
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          {rec.isNewlyReplaced && (
                            <span className="px-2 py-0.5 bg-[#0F9D58] text-[#FFFFFF] border-2 border-[#161514] text-[10px] font-black">
                              NEW
                            </span>
                          )}
                        </div>

                        <div
                          className={`font-black tracking-tight text-[#161514] leading-tight ${
                            isDense
                              ? 'text-2xl sm:text-3xl'
                              : cnt <= 2
                              ? 'text-5xl sm:text-6xl'
                              : 'text-3xl sm:text-5xl'
                          }`}
                        >
                          {rec.name}
                        </div>
                        <div
                          className={`font-extrabold text-[#2563EB] mt-2 leading-snug ${
                            isDense ? 'text-sm sm:text-base' : 'text-lg sm:text-2xl'
                          }`}
                        >
                          {rec.org || '참가자'}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })() : (
              <div className="py-12 text-center bg-[#FFFFFF] border-4 border-[#161514] shadow-[6px_6px_0_#2563EB] text-xl sm:text-2xl font-black text-[#161514]">
                보충 추첨을 준비하고 있습니다!
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
