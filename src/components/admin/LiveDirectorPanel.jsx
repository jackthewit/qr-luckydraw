import React, { useMemo, useState, useEffect, useRef } from 'react';
import {
  Columns3,
  CircleDot,
  LayoutGrid,
  Play,
  Square,
  RotateCcw,
  CheckCircle2,
  FastForward,
  Minus,
  Plus,
  ExternalLink,
  Trophy,
  Radio,
  Flame,
  Crosshair,
  Crown,
  UserX,
  Users,
  Presentation,
  StickyNote,
  AlertCircle,
  Flag,
  Volume2,
  Pause,
  Gamepad2,
} from 'lucide-react';
import { isParticipantEligible } from '../../utils/eligibility.js';
import {
  clampDrawCount,
  getDrawTempoProfile,
  MAX_DRAW_COUNT_PER_TERM,
} from '../../utils/stagePerformance.js';
import { CEREMONY_TRACKS, taegeukgiUrl } from '../../utils/ceremonyAssets.js';
import SlideDirectorPanel from './SlideDirectorPanel.jsx';

function formatAudioTime(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export const REGULAR_STAGE_MODES = [
  { id: 'spotlight', label: '선물상자 서바이벌', icon: LayoutGrid },
  { id: 'lantern', label: '최후의 등불', icon: Flame },
  { id: 'pinspot', label: '스타라이트 볼', icon: Crosshair },
  { id: 'slot', label: '럭키 777 슬롯', icon: Columns3 },
  { id: 'lotto', label: '팝 캡슐 가챠', icon: CircleDot },
];

export const GRAND_STAGE_MODE = {
  id: 'grand',
  label: '대상 피날레 · 전원 포함 추첨',
  badge: '제일 큰 상 전용 · 기당첨자 전원 포함',
  description:
    '이미 당첨되었던 사람도 모두 다시 포함해 현장의 모든 출석 인원(불참 제외) 중 최고의 주인공을 뽑습니다.',
  icon: Crown,
};

export const STAGE_MODES = [...REGULAR_STAGE_MODES, GRAND_STAGE_MODE];
const ALLOWED_STAGE_MODE_IDS = new Set(STAGE_MODES.map((m) => m.id));

const QUICK_COUNTS = [1, 2, 3, 5, 10, 15, 20];

export default function LiveDirectorPanel({
  event,
  liveStageStatus,
  updateEvent,
  sendStageCommand,
  saveDrawMemo,
  markWinnerAbsent,
  resetDraws,
}) {
  const stageCfg = event?.stageConfig || {};
  const rawDrawMode = stageCfg.drawMode || 'spotlight';
  const drawMode = ALLOWED_STAGE_MODE_IDS.has(rawDrawMode) ? rawDrawMode : 'spotlight';
  const showStandbyCover = Boolean(stageCfg.showStandbyCover);
  const showCeremonyFlag = Boolean(stageCfg.showCeremonyFlag);
  const isGrandMode = drawMode === 'grand';
  const drawCount = clampDrawCount(stageCfg.drawCount || 1);
  const tempoProfile = getDrawTempoProfile(drawCount);

  const [termMemo, setTermMemo] = useState('');
  const [memoError, setMemoError] = useState('');
  const [isSavingMemo, setIsSavingMemo] = useState(false);
  const [closingBatchId, setClosingBatchId] = useState('');
  const memoInputRef = useRef(null);
  const lastBatchIdRef = useRef('');

  // 국민의례 공식 음원 재생기 상태 (부조정실에서 0ms 지연 제어 + 송출 화면 태극기 자동 연동)
  const ceremonyAudioRef = useRef(null);
  const [activeCeremonyTrackId, setActiveCeremonyTrackId] = useState('');
  const [isCeremonyPlaying, setIsCeremonyPlaying] = useState(false);
  const [ceremonyTime, setCeremonyTime] = useState({ current: 0, duration: 0 });
  const [ceremonyPanelOpen, setCeremonyPanelOpen] = useState(false);

  const stopCeremonyAudio = () => {
    const audio = ceremonyAudioRef.current;
    if (audio) {
      audio.pause();
      try {
        audio.currentTime = 0;
      } catch {}
    }
    setIsCeremonyPlaying(false);
    setActiveCeremonyTrackId('');
    setCeremonyTime({ current: 0, duration: 0 });
  };

  useEffect(() => {
    return () => {
      if (ceremonyAudioRef.current) {
        ceremonyAudioRef.current.pause();
        ceremonyAudioRef.current = null;
      }
    };
  }, []);

  const handlePlayCeremonyTrack = (track) => {
    if (isGameRunning || needsMemoToProceed) return;
    if (isCelebrationOpen) sendStageCommand(event.id, 'close-celebration');

    // 보조 모니터에 태극기가 아직 안 떠 있으면 즉시 태극기 전체화면 송출!
    if (!showCeremonyFlag || showStandbyCover) {
      patchStage({ showCeremonyFlag: true, showStandbyCover: false });
      if (typeof window !== 'undefined' && window.electronStage?.setStageFullscreen) {
        window.electronStage.setStageFullscreen(true).catch(() => {});
      }
    }
    setCeremonyPanelOpen(true);

    // 같은 트랙을 다시 클릭하면 일시정지 / 재개 토글
    if (activeCeremonyTrackId === track.id && ceremonyAudioRef.current) {
      if (ceremonyAudioRef.current.paused) {
        ceremonyAudioRef.current.play().catch(() => {});
        setIsCeremonyPlaying(true);
      } else {
        ceremonyAudioRef.current.pause();
        setIsCeremonyPlaying(false);
      }
      return;
    }

    if (ceremonyAudioRef.current) {
      ceremonyAudioRef.current.pause();
    }

    const audio = new Audio(track.url);
    audio.preload = 'auto';
    audio.volume = Math.max(0.1, Math.min(1, Number(event?.soundConfig?.volume ?? 85) / 100));
    audio.onloadedmetadata = () => {
      setCeremonyTime({ current: 0, duration: audio.duration || 0 });
    };
    audio.ontimeupdate = () => {
      setCeremonyTime({ current: audio.currentTime || 0, duration: audio.duration || 0 });
    };
    audio.onended = () => {
      setIsCeremonyPlaying(false);
    };
    ceremonyAudioRef.current = audio;
    setActiveCeremonyTrackId(track.id);
    setIsCeremonyPlaying(true);
    audio.play().catch(() => {
      setIsCeremonyPlaying(false);
    });
  };

  const handleToggleCeremonyMode = () => {
    if (isGameRunning || needsMemoToProceed) {
      if (needsMemoToProceed) {
        setMemoError('먼저 이번 당첨 메모를 남기고 확정해 주세요.');
        memoInputRef.current?.focus();
      }
      return;
    }
    if (isCelebrationOpen) sendStageCommand(event.id, 'close-celebration');
    if (showCeremonyFlag) {
      stopCeremonyAudio();
      setCeremonyPanelOpen(false);
      patchStage({ showCeremonyFlag: false });
    } else {
      setCeremonyPanelOpen(true);
      patchStage({ showCeremonyFlag: true, showStandbyCover: false });
      // 태극기 송출 시 자동으로 보조 모니터 전체화면 전환
      if (typeof window !== 'undefined' && window.electronStage?.setStageFullscreen) {
        window.electronStage.setStageFullscreen(true).catch(() => {});
      }
    }
  };

  const isCelebrationOpen = liveStageStatus?.phase === 'celebration' && liveStageStatus?.celebration;
  const isGameRunning = liveStageStatus?.phase === 'running';
  const celebrationRecords = liveStageStatus?.celebration?.records || [];
  const celebrationAbsentRecords = liveStageStatus?.celebration?.absentRecords || [];
  const celebrationBatchId = liveStageStatus?.celebration?.batchId || '';
  const isClosingCurrent = Boolean(
    isCelebrationOpen && closingBatchId && closingBatchId === (celebrationBatchId || '__closing__')
  );
  const needsMemoToProceed = Boolean(
    isCelebrationOpen && celebrationRecords.length > 0 && !isClosingCurrent
  );
  const canConfirmCelebration = !needsMemoToProceed || termMemo.trim().length > 0;

  useEffect(() => {
    if (!isCelebrationOpen) {
      setClosingBatchId('');
      return;
    }
    if (celebrationBatchId && lastBatchIdRef.current !== celebrationBatchId) {
      lastBatchIdRef.current = celebrationBatchId;
      setTermMemo('');
      setMemoError('');
      setClosingBatchId('');
    }
    const timer = setTimeout(() => {
      memoInputRef.current?.focus();
    }, 120);
    return () => clearTimeout(timer);
  }, [isCelebrationOpen, celebrationBatchId]);

  const regularCandidates = useMemo(
    () => (event?.participants || []).filter((p) => isParticipantEligible(event, p)),
    [event]
  );

  const grandCandidates = useMemo(
    () =>
      (event?.participants || []).filter((p) =>
        isParticipantEligible(event, p, { includePreviousWinners: true })
      ),
    [event]
  );

  const prevWinnersIncludedCount = useMemo(
    () => grandCandidates.filter((p) => (p.winCount || 0) > 0 || p.isWinner).length,
    [grandCandidates]
  );

  const candidates = isGrandMode ? grandCandidates : regularCandidates;
  const absentCountTotal = useMemo(
    () => (event?.participants || []).filter((p) => p.isAbsent).length,
    [event?.participants]
  );

  const patchStage = (partial) => {
    updateEvent(event.id, {
      stageConfig: {
        ...stageCfg,
        ...partial,
      },
    });
  };

  const handleSelectMode = (modeId) => {
    if (needsMemoToProceed) {
      setMemoError('먼저 이번 당첨 메모를 남기고 확정해야 다른 게임으로 전환할 수 있습니다.');
      memoInputRef.current?.focus();
      return;
    }
    if (isCelebrationOpen) sendStageCommand(event.id, 'close-celebration');
    // 대기 장표를 띄워둔 상태에서 다음 게임을 미리 준비해도 장표가 풀리지 않도록 drawMode만 변경
    patchStage({ drawMode: modeId });
  };

  const handleSwitchToGameMode = () => {
    if (isGameRunning || needsMemoToProceed) return;
    stopCeremonyAudio();
    setCeremonyPanelOpen(false);
    patchStage({ showStandbyCover: false, showCeremonyFlag: false });
  };

  const handleSwitchToSlideMode = (e) => {
    e?.currentTarget?.blur?.();
    if (isGameRunning || needsMemoToProceed) {
      if (needsMemoToProceed) {
        setMemoError('먼저 이번 당첨 메모를 남기고 확정해 주세요.');
        memoInputRef.current?.focus();
      }
      return;
    }
    if (isCelebrationOpen) sendStageCommand(event.id, 'close-celebration');
    stopCeremonyAudio();
    setCeremonyPanelOpen(false);
    // 장표 송출 모드 버튼은 항상 켜기 전용 (실수로 두 번 클릭하거나 Space 키로 꺼지는 현상 방지)
    patchStage({
      showStandbyCover: true,
      showCeremonyFlag: false,
    });
  };

  const handleNextRegularMode = () => {
    const curIdx = REGULAR_STAGE_MODES.findIndex((m) => m.id === drawMode);
    const nextMode = REGULAR_STAGE_MODES[(curIdx + 1) % REGULAR_STAGE_MODES.length];
    handleSelectMode(nextMode.id);
  };

  const handleFinishCelebration = async () => {
    if (isSavingMemo) return;
    const trimmed = termMemo.trim();
    if (needsMemoToProceed && !trimmed) {
      setMemoError('당첨 메모를 입력해야 확정 후 다음 추첨으로 넘어갈 수 있습니다.');
      memoInputRef.current?.focus();
      return;
    }

    if (needsMemoToProceed && saveDrawMemo) {
      setIsSavingMemo(true);
      setMemoError('');
      try {
        await saveDrawMemo(event.id, {
          historyIds: celebrationRecords.map((r) => r.id).filter(Boolean),
          batchId: celebrationBatchId,
          memo: trimmed,
        });
      } catch (err) {
        setMemoError(err.message || '메모 저장에 실패했습니다. 다시 시도해 주세요.');
        setIsSavingMemo(false);
        return;
      } finally {
        setIsSavingMemo(false);
      }
    }

    setClosingBatchId(celebrationBatchId || '__closing__');
    setMemoError('');
    lastBatchIdRef.current = '';
    sendStageCommand(event.id, 'close-celebration');
  };

  // 한 텀 완료 후 안 온 사람 1명 제외(불참 마킹 + 당첨 취소 + 무대 축하창 즉시 반영)
  const handleMarkAbsent = async (rec) => {
    sendStageCommand(event.id, 'mark-absent-in-celebration', {
      historyId: rec.id,
      participantId: rec.participantId || rec.id,
    });
    await markWinnerAbsent(event.id, {
      historyId: rec.id,
      participantId: rec.participantId || rec.id,
      markAbsent: true,
    });
  };

  // 안 온 사람 수만큼만 즉시 보충 재추첨 (출석 확인된 사람은 그대로 유지!)
  const handleRedrawAbsentOnly = () => {
    sendStageCommand(event.id, 'redraw-absent-only');
  };

  const openGamePopupWindow = () => {
    if (typeof window !== 'undefined' && window.electronStage) {
      window.electronStage.openStage();
      return;
    }
    window.open('/draw', 'luckydraw_stage_window', 'noopener');
  };

  return (
    <section className="rounded-2xl bg-[#FFFFFF] border-[3px] border-[#161514] shadow-[6px_6px_0_#161514] p-5 sm:p-6 space-y-5">
      {/* 상단 라이브 상태 헤더 */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#161514]/15 pb-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EA4335] text-[#FFFFFF] border-2 border-[#161514] text-xs font-black">
            <Radio className="w-3.5 h-3.5 animate-pulse" />
            <span>LIVE 무대 송출 조종석</span>
          </span>

          <span className="text-sm font-black text-[#161514] tabular-nums">
            무대 상태:{' '}
            <strong
              className={
                isCelebrationOpen
                  ? 'text-[#EA4335]'
                  : isGameRunning
                  ? 'text-[#2563EB]'
                  : 'text-[#0F9D58]'
              }
            >
              {isCelebrationOpen
                ? '🎉 한 텀 결과 확인 · 출석 체크 중'
                : isGameRunning
                ? '⚡ 추첨 순차 진행 중'
                : showCeremonyFlag
                ? '🇰🇷 국민의례 (태극기 전체화면 송출 중)'
                : showStandbyCover
                ? '📊 장표 슬라이드쇼 송출 중'
                : '🎮 게임 모드 (추첨 준비 완료)'}
            </strong>
          </span>

          <span className="px-2.5 py-0.5 rounded-lg bg-[#FAF6EE] border-2 border-[#161514] text-xs font-black text-[#161514] tabular-nums inline-flex items-center gap-1">
            <Users className="w-3.5 h-3.5 text-[#2563EB]" />
            {isGrandMode
              ? `대상 풀 ${candidates.length}명 (기당첨자 ${prevWinnersIncludedCount}명 포함)`
              : `남은 후보 ${candidates.length}명`}
          </span>

          {absentCountTotal > 0 && (
            <span className="px-2.5 py-0.5 rounded-lg bg-[#FEE2E2] border-2 border-[#EA4335] text-xs font-black text-[#991B1B] tabular-nums">
              불참 제외 {absentCountTotal}명
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* 3단 송출 화면 전환: 장표 송출 모드 ↔ 게임 모드 ↔ 국민의례(태극기) */}
          <div className="inline-flex rounded-xl bg-[#FAF6EE] p-1 border-2 border-[#161514] shadow-[2px_2px_0_#161514] gap-1">
            <button
              type="button"
              disabled={isGameRunning || needsMemoToProceed}
              onClick={handleSwitchToSlideMode}
              className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition ${
                showStandbyCover && !showCeremonyFlag
                  ? 'bg-[#2563EB] text-[#FFFFFF]'
                  : 'text-[#161514] hover:bg-[#FEF9C3]'
              }`}
            >
              <Presentation className={`w-4 h-4 ${showStandbyCover && !showCeremonyFlag ? 'text-[#FACC15]' : 'text-[#EA4335]'}`} />
              <span>장표 송출 모드</span>
            </button>

            <button
              type="button"
              disabled={isGameRunning || needsMemoToProceed}
              onClick={(e) => {
                e.currentTarget.blur();
                handleSwitchToGameMode();
              }}
              className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition ${
                !showStandbyCover && !showCeremonyFlag
                  ? 'bg-[#161514] text-[#FACC15]'
                  : 'text-[#161514] hover:bg-[#E5E0D5]'
              }`}
            >
              <Gamepad2 className="w-4 h-4" />
              <span>게임 모드</span>
            </button>

            <button
              type="button"
              disabled={isGameRunning || needsMemoToProceed}
              onClick={handleToggleCeremonyMode}
              className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition ${
                showCeremonyFlag
                  ? 'bg-[#1E3A8A] text-[#FFFFFF]'
                  : 'text-[#161514] hover:bg-[#DBEAFE]'
              }`}
            >
              <Flag className={`w-4 h-4 ${showCeremonyFlag ? 'text-[#FACC15]' : 'text-[#2563EB]'}`} />
              <span>국민의례 · 태극기</span>
            </button>
          </div>

          <button
            type="button"
            onClick={openGamePopupWindow}
            className="px-3.5 py-2 rounded-xl bg-[#FAF6EE] hover:bg-[#FACC15] border-2 border-[#161514] shadow-[2px_2px_0_#161514] text-xs sm:text-sm font-black text-[#161514] flex items-center gap-1.5 cursor-pointer transition"
          >
            <span>송출 화면 열기</span>
            <ExternalLink className="w-4 h-4 text-[#2563EB]" />
          </button>
        </div>
      </div>

      {/* ★ 장표 송출 모드(PDF · PPTX 슬라이드쇼) 전용 조종석 (기존 대기 장표 기능 대체!) ★ */}
      {showStandbyCover && !showCeremonyFlag && !isGameRunning && !isCelebrationOpen && (
        <SlideDirectorPanel
          stageCfg={stageCfg}
          patchStage={patchStage}
          onSwitchToGame={handleSwitchToGameMode}
        />
      )}

      {/* ★ 국민의례 전용 태극기 & 행정안전부 공식 음원 4종 재생 콘솔 ★ */}
      {(showCeremonyFlag || ceremonyPanelOpen || isCeremonyPlaying) && (
        <div className="animate-stage-in rounded-2xl bg-[#EFF6FF] border-[3px] border-[#161514] shadow-[5px_5px_0_#1E3A8A] p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#161514]/15 pb-3">
            <div className="flex items-center gap-3">
              <img
                src={taegeukgiUrl}
                alt="태극기"
                className="w-14 h-9 object-contain bg-white border-2 border-[#161514] rounded shrink-0"
              />
              <div>
                <div className="text-sm sm:text-base font-black text-[#161514] flex items-center gap-2">
                  <span>국민의례 음악 재생 · 태극기 송출</span>
                  {showCeremonyFlag && (
                    <span className="px-2 py-0.5 rounded bg-[#1E3A8A] text-[#FACC15] text-[11px] font-black">
                      보조 모니터 태극기 송출 중
                    </span>
                  )}
                </div>
                <p className="text-xs font-bold text-[#4A4845]">
                  행정안전부 공식 KBS교향악단 음원 · 아래 버튼을 누르면 태극기 송출과 동시에 음악이 바로 재생됩니다
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleToggleCeremonyMode}
              className="px-3.5 py-2 rounded-xl bg-[#161514] hover:bg-[#EA4335] text-[#FFFFFF] border-2 border-[#161514] text-xs font-black cursor-pointer transition"
            >
              국민의례 종료 · 게임 복귀
            </button>
          </div>

          {/* 공식 음원 4종 원클릭 재생 버튼 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {CEREMONY_TRACKS.map((track) => {
              const isCurrent = activeCeremonyTrackId === track.id;
              const playingThis = isCurrent && isCeremonyPlaying;
              return (
                <button
                  key={track.id}
                  type="button"
                  onClick={() => handlePlayCeremonyTrack(track)}
                  className={`px-3.5 py-3 rounded-xl border-2 border-[#161514] text-left font-black text-xs sm:text-sm flex items-center justify-between gap-2 cursor-pointer transition ${
                    playingThis
                      ? 'bg-[#EA4335] text-[#FFFFFF] shadow-[3px_3px_0_#161514]'
                      : isCurrent
                      ? 'bg-[#FACC15] text-[#161514] shadow-[3px_3px_0_#161514]'
                      : 'bg-[#FFFFFF] hover:bg-[#DBEAFE] text-[#161514] shadow-[2px_2px_0_#161514]'
                  }`}
                >
                  <span className="leading-snug">{track.label}</span>
                  <span
                    className={`w-8 h-8 rounded-full border-2 border-[#161514] flex items-center justify-center shrink-0 ${
                      playingThis ? 'bg-[#FACC15] text-[#161514]' : 'bg-[#1E3A8A] text-[#FFFFFF]'
                    }`}
                  >
                    {playingThis ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                  </span>
                </button>
              );
            })}
          </div>

          {/* 실시간 재생 진행 바 & 정지 버튼 */}
          {activeCeremonyTrackId && (
            <div className="flex flex-wrap items-center gap-3 bg-[#FFFFFF] border-2 border-[#161514] rounded-xl px-4 py-2.5">
              <Volume2 className={`w-4 h-4 shrink-0 ${isCeremonyPlaying ? 'text-[#EA4335] animate-pulse' : 'text-[#4A4845]'}`} />
              <span className="text-xs sm:text-sm font-black text-[#161514] shrink-0">
                {CEREMONY_TRACKS.find((t) => t.id === activeCeremonyTrackId)?.shortLabel}
              </span>
              <input
                type="range"
                min={0}
                max={ceremonyTime.duration || 100}
                step={0.1}
                value={ceremonyTime.current}
                onChange={(e) => {
                  const nextSec = Number(e.target.value);
                  if (ceremonyAudioRef.current) {
                    ceremonyAudioRef.current.currentTime = nextSec;
                  }
                  setCeremonyTime((prev) => ({ ...prev, current: nextSec }));
                }}
                aria-label="국민의례 음원 재생 위치"
                className="flex-1 min-w-[140px] accent-[#1E3A8A] cursor-pointer"
              />
              <span className="text-xs font-mono font-black text-[#4A4845] tabular-nums shrink-0">
                {formatAudioTime(ceremonyTime.current)} / {formatAudioTime(ceremonyTime.duration)}
              </span>
              <button
                type="button"
                onClick={stopCeremonyAudio}
                className="px-3 py-1.5 rounded-lg bg-[#FEE2E2] hover:bg-[#EA4335] text-[#991B1B] hover:text-[#FFFFFF] border-2 border-[#161514] text-xs font-black flex items-center gap-1 cursor-pointer transition"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>음악 정지</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* ★ 한 텀 종료 후 활성화: 안 온 사람 제외 -> 뺀 만큼만 다시 뽑기 제어판 ★ */}
      {isCelebrationOpen && (
        <div className="animate-stage-in rounded-2xl bg-[#FEF9C3] border-[3px] border-[#161514] shadow-[5px_5px_0_#EA4335] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#161514]/15 pb-3">
            <div className="flex items-center gap-2">
              <Trophy className="w-5 h-5 text-[#EA4335]" />
              <h3 className="text-base sm:text-lg font-black text-[#161514]">
                {liveStageStatus.celebration.isGrandPrize
                  ? '🏆 대상 피날레 텀 완료 — 출석 확인 및 결원 보충'
                  : `한 텀 추첨 완료 (${celebrationRecords.length}명 출석 대기 중)`}
              </h3>
            </div>
            <span className="text-xs sm:text-sm font-extrabold text-[#4A4845]">
              안 온 사람만 [안 옴 · 제외]를 누른 뒤 뺀 인원만큼만 다시 뽑으세요
            </span>
          </div>

          {/* 출석 인정 당첨자 카드 리스트 */}
          {celebrationRecords.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              {celebrationRecords.map((rec, idx) => (
                <div
                  key={rec.id || rec.participantId}
                  className="rounded-xl bg-[#FFFFFF] border-2 border-[#161514] p-3.5 flex items-center justify-between gap-3 shadow-[3px_3px_0_#161514]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-black text-[#2563EB] tabular-nums">
                        #{String(idx + 1).padStart(2, '0')} · {rec.code}
                      </span>
                      {rec.isNewlyReplaced && (
                        <span className="px-1.5 py-0.5 bg-[#0F9D58] text-[#FFFFFF] text-[10px] font-black rounded">
                          보충 NEW
                        </span>
                      )}
                    </div>
                    <div className="text-base font-black text-[#161514] truncate mt-0.5">
                      {rec.name}
                    </div>
                    <div className="text-xs font-bold text-[#4A4845] truncate">
                      {rec.org || '참가자'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleMarkAbsent(rec)}
                    className="px-3 py-2 rounded-lg bg-[#FEE2E2] hover:bg-[#EA4335] text-[#991B1B] hover:text-[#FFFFFF] border-2 border-[#161514] text-xs font-black flex items-center gap-1 cursor-pointer shrink-0 transition"
                  >
                    <UserX className="w-3.5 h-3.5" />
                    <span>안 옴 · 제외</span>
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-[#FFFFFF] border-2 border-dashed border-[#161514] text-center text-sm font-black text-[#991B1B]">
              이번 텀 당첨자가 모두 부재 제외되었습니다. 아래 버튼으로 제외한 {celebrationAbsentRecords.length}명을 다시 뽑으세요!
            </div>
          )}

          {/* 부재 제외된 인원 표시 */}
          {celebrationAbsentRecords.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#FFFFFF] border-2 border-[#EA4335]">
              <span className="text-xs sm:text-sm font-black text-[#991B1B]">
                안 온 사람 ({celebrationAbsentRecords.length}명 제외됨 · 재추첨 풀에서도 자동 제외):
              </span>
              {celebrationAbsentRecords.map((ab) => (
                <span
                  key={ab.id || ab.participantId}
                  className="px-2.5 py-0.5 rounded-md bg-[#FEE2E2] border border-[#EA4335] text-xs font-black text-[#991B1B] line-through"
                >
                  {ab.name} ({ab.org || '-'})
                </span>
              ))}
            </div>
          )}

          {/* ★ 필수 당첨 메모 입력칸 (입력해야 확정 후 다음 추첨 진행 가능!) ★ */}
          {celebrationRecords.length > 0 && (
            <div className="rounded-xl bg-[#FFFFFF] border-[3px] border-[#161514] p-4 space-y-2 shadow-[3px_3px_0_#2563EB]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="celebration-draw-memo"
                  className="text-sm sm:text-base font-black text-[#161514] flex items-center gap-1.5"
                >
                  <StickyNote className="w-4 h-4 text-[#2563EB]" />
                  <span>이번 당첨 메모 (경품명 · 비고 등)</span>
                  <span className="px-2 py-0.5 rounded bg-[#EA4335] text-[#FFFFFF] text-[11px] font-black">
                    필수 입력
                  </span>
                </label>
                <span className="text-xs font-bold text-[#4A4845]">
                  입력한 메모는 위 {celebrationRecords.length}명의 당첨 기록 옆에 자동 저장됩니다
                </span>
              </div>

              <input
                id="celebration-draw-memo"
                ref={memoInputRef}
                type="text"
                maxLength={200}
                value={termMemo}
                onChange={(e) => {
                  setTermMemo(e.target.value);
                  if (memoError) setMemoError('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing && termMemo.trim()) {
                    e.preventDefault();
                    handleFinishCelebration();
                  }
                }}
                placeholder="예: 한우 선물세트, 온누리상품권 5만원, 1라운드 행운상 등 (입력 후 Enter 가능)"
                className={`w-full px-4 py-3 rounded-xl border-2 text-sm sm:text-base font-black text-[#161514] placeholder-[#6B665F] focus:outline-none focus:ring-2 transition ${
                  memoError || !termMemo.trim()
                    ? 'bg-[#FFFBEB] border-[#EA4335] focus:ring-[#EA4335]'
                    : 'bg-[#FAF6EE] border-[#0F9D58] focus:ring-[#2563EB]'
                }`}
              />

              {memoError ? (
                <p className="text-xs sm:text-sm font-black text-[#DC2626] flex items-center gap-1">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{memoError}</span>
                </p>
              ) : !termMemo.trim() ? (
                <p className="text-xs font-extrabold text-[#991B1B] flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>메모를 남겨야 당첨 확정 후 다음 게임으로 넘어갈 수 있습니다.</span>
                </p>
              ) : (
                <p className="text-xs font-black text-[#0F9D58]">
                  ✓ 메모 입력 완료 — 아래 확정 버튼을 누르면 당첨 기록 옆에 저장되고 다음 추첨으로 넘어갑니다.
                </p>
              )}
            </div>
          )}

          {/* 핵심 액션 버튼: 제외한 K명만 보충 재추첨 / 메모 저장 후 이번 텀 확정 닫기 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              disabled={celebrationAbsentRecords.length === 0 || candidates.length === 0}
              onClick={handleRedrawAbsentOnly}
              className="py-3.5 px-5 rounded-xl bg-[#EA4335] hover:bg-[#DC2626] disabled:bg-[#E5E0D5] disabled:text-[#6B665F] text-[#FFFFFF] border-2 border-[#161514] shadow-[4px_4px_0_#161514] disabled:shadow-none font-black text-sm sm:text-base flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed transition"
            >
              <RotateCcw className="w-5 h-5" />
              <span>
                {celebrationAbsentRecords.length > 0
                  ? `제외한 ${celebrationAbsentRecords.length}명만 다시 뽑기 (보충 추첨)`
                  : '안 온 사람을 먼저 [안 옴 · 제외]로 체크하세요'}
              </span>
            </button>

            <button
              type="button"
              disabled={!canConfirmCelebration || isSavingMemo || isClosingCurrent}
              onClick={handleFinishCelebration}
              className="py-3.5 px-5 rounded-xl bg-[#161514] hover:bg-[#2563EB] disabled:bg-[#D6D3CE] disabled:text-[#57534E] text-[#FACC15] hover:text-[#FFFFFF] border-2 border-[#161514] shadow-[4px_4px_0_#FACC15] disabled:shadow-none font-black text-sm sm:text-base flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed transition"
            >
              <CheckCircle2 className="w-5 h-5" />
              <span>
                {isSavingMemo
                  ? '메모 저장 중...'
                  : isClosingCurrent
                  ? '저장 완료 · 다음 추첨 준비 중...'
                  : !canConfirmCelebration
                  ? '위 당첨 메모 입력 후 확정 가능'
                  : celebrationAbsentRecords.length > 0
                  ? `메모 저장 · ${celebrationRecords.length}명 확정 후 다음으로`
                  : '메모 저장 · 이번 텀 확정 후 다음으로'}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* 메인 컨트롤 그리드: 1) 게임 선택 (일반 5종 + 대상 전용 분리) | 2) 1~20명 인원 & 원격 실행 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* 좌측 (7칸): 송출할 게임 선택 */}
        <div className="lg:col-span-7 space-y-3 flex flex-col justify-between">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-black text-[#161514]">
                일반 추첨 게임 (5종 · 미당첨자 대상)
              </span>
              <button
                type="button"
                disabled={needsMemoToProceed}
                onClick={handleNextRegularMode}
                className="text-xs font-black text-[#2563EB] hover:underline disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 cursor-pointer"
              >
                <span>다음 일반 게임으로 전환</span>
                <FastForward className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
              {REGULAR_STAGE_MODES.map((m) => {
                const Icon = m.icon;
                const active = drawMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    disabled={needsMemoToProceed}
                    onClick={() => handleSelectMode(m.id)}
                    className={`px-3 py-2.5 rounded-xl border-2 text-xs sm:text-sm font-black flex items-center gap-1.5 transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                      active
                        ? 'bg-[#2563EB] text-[#FFFFFF] border-[#161514] shadow-[3px_3px_0_#161514]'
                        : 'bg-[#FAF6EE] border-[#161514]/35 text-[#161514] hover:border-[#161514] hover:bg-[#FFFFFF]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{m.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* ★ 별도 구분 표기: 대상 전용 피날레 게임 (기당첨자 전원 포함!) ★ */}
          <button
            type="button"
            disabled={needsMemoToProceed}
            onClick={() => handleSelectMode(GRAND_STAGE_MODE.id)}
            className={`w-full text-left p-4 rounded-2xl border-[3px] transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              isGrandMode
                ? 'bg-[#EA4335] text-[#FFFFFF] border-[#161514] shadow-[5px_5px_0_#FACC15]'
                : 'bg-[#FEF9C3] text-[#161514] border-[#161514] shadow-[4px_4px_0_#161514] hover:bg-[#FDE047]'
            }`}
          >
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md border-2 border-[#161514] text-[11px] font-black ${
                    isGrandMode
                      ? 'bg-[#FACC15] text-[#161514]'
                      : 'bg-[#EA4335] text-[#FFFFFF]'
                  }`}
                >
                  <Crown className="w-3.5 h-3.5" />
                  <span>{GRAND_STAGE_MODE.badge}</span>
                </span>
                {isGrandMode && (
                  <span className="px-2 py-0.5 bg-[#161514] text-[#FACC15] text-[11px] font-black rounded">
                    현재 무대 선택됨
                  </span>
                )}
              </div>
              <div className="text-base sm:text-lg font-black leading-snug">
                🏆 {GRAND_STAGE_MODE.label}
              </div>
              <p
                className={`text-xs font-bold leading-snug ${
                  isGrandMode ? 'text-[#FFF7ED]' : 'text-[#4A4845]'
                }`}
              >
                {GRAND_STAGE_MODE.description}
              </p>
            </div>

            <div
              className={`shrink-0 px-3.5 py-2 rounded-xl border-2 border-[#161514] text-center tabular-nums ${
                isGrandMode ? 'bg-[#161514] text-[#FACC15]' : 'bg-[#FFFFFF] text-[#161514]'
              }`}
            >
              <div className="text-[11px] font-black opacity-85">대상 참여 풀</div>
              <div className="text-lg font-black leading-tight">{grandCandidates.length}명</div>
              <div className="text-[10px] font-extrabold">기당첨 {prevWinnersIncludedCount}명 포함</div>
            </div>
          </button>
        </div>

        {/* 우측 (5칸): 한 텀 추첨 인원 (1~20명) & 원격 시작 */}
        <div className="lg:col-span-5 rounded-2xl bg-[#FAF6EE] border-2 border-[#161514] p-4 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-black text-[#161514]">
                한 텀 추첨 인원 (1~{MAX_DRAW_COUNT_PER_TERM}명)
              </span>
              <span className="px-2.5 py-0.5 rounded-lg bg-[#DCFCE7] border border-[#0F9D58] text-xs font-black text-[#14532D]">
                {tempoProfile.label}
              </span>
            </div>

            {/* 원클릭 퀵 인원 버튼 (1~20명) */}
            <div className="grid grid-cols-7 gap-1.5">
              {QUICK_COUNTS.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => patchStage({ drawCount: n })}
                  className={`py-2 rounded-lg text-xs sm:text-sm font-black tabular-nums border-2 cursor-pointer transition ${
                    drawCount === n
                      ? 'bg-[#161514] text-[#FACC15] border-[#161514]'
                      : 'bg-[#FFFFFF] text-[#161514] border-[#161514]/35 hover:border-[#161514]'
                  }`}
                >
                  {n}명
                </button>
              ))}
            </div>

            {/* 미세 조절 슬라이더 + +/- 스텝퍼 */}
            <div className="flex items-center gap-3 bg-[#FFFFFF] border-2 border-[#161514] rounded-xl px-3 py-2">
              <button
                type="button"
                disabled={drawCount <= 1}
                onClick={() => patchStage({ drawCount: clampDrawCount(drawCount - 1) })}
                aria-label="인원 1명 줄이기"
                className="w-8 h-8 rounded-lg bg-[#FAF6EE] hover:bg-[#FACC15] border-2 border-[#161514] disabled:opacity-35 flex items-center justify-center cursor-pointer"
              >
                <Minus className="w-4 h-4 text-[#161514]" />
              </button>

              <input
                type="range"
                min={1}
                max={MAX_DRAW_COUNT_PER_TERM}
                value={drawCount}
                onChange={(e) => patchStage({ drawCount: clampDrawCount(e.target.value) })}
                aria-label="한 텀 추첨 인원 조절"
                className="flex-1 accent-[#2563EB] cursor-pointer"
              />

              <span className="w-12 text-center text-lg font-black text-[#2563EB] tabular-nums">
                {drawCount}명
              </span>

              <button
                type="button"
                disabled={drawCount >= MAX_DRAW_COUNT_PER_TERM}
                onClick={() => patchStage({ drawCount: clampDrawCount(drawCount + 1) })}
                aria-label="인원 1명 늘리기"
                className="w-8 h-8 rounded-lg bg-[#FAF6EE] hover:bg-[#FACC15] border-2 border-[#161514] disabled:opacity-35 flex items-center justify-center cursor-pointer"
              >
                <Plus className="w-4 h-4 text-[#161514]" />
              </button>
            </div>

            <p className="text-xs font-bold text-[#4A4845] leading-relaxed">
              시작 버튼을 <strong>한 번</strong> 누르면 서스펜스 연출과 짧은 여운을 두고{' '}
              <strong className="text-[#161514]">{drawCount}명</strong>이 자동으로 순차 선발됩니다.
            </p>

            {candidates.length > 0 && candidates.length < drawCount && (
              <div className="px-3 py-2 rounded-xl bg-[#FEF3C7] border-2 border-[#D97706] text-xs font-black text-[#92400E]">
                추첨 가능 인원이 {candidates.length}명뿐이어서 이번 텀은 {candidates.length}명 전원 선발됩니다.
              </div>
            )}
          </div>

          {/* 원격 실행 버튼 그룹 */}
          <div className="space-y-2">
            <button
              type="button"
              disabled={candidates.length === 0 || isGameRunning || needsMemoToProceed}
              onClick={() => {
                if (needsMemoToProceed) {
                  setMemoError('먼저 이번 당첨 메모를 남기고 확정해 주세요.');
                  memoInputRef.current?.focus();
                  return;
                }
                if (isCeremonyPlaying) stopCeremonyAudio();
                if (showStandbyCover || showCeremonyFlag) {
                  setCeremonyPanelOpen(false);
                  patchStage({ showStandbyCover: false, showCeremonyFlag: false });
                }
                sendStageCommand(event.id, 'start');
              }}
              className={`w-full py-4 px-5 rounded-xl border-[3px] border-[#161514] shadow-[4px_4px_0_#161514] font-black text-base flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition ${
                isGrandMode
                  ? 'bg-[#EA4335] hover:bg-[#DC2626] text-[#FFFFFF]'
                  : 'bg-[#2563EB] hover:bg-[#1D4ED8] text-[#FFFFFF]'
              }`}
            >
              <Play className="w-5 h-5 fill-[#FACC15] text-[#FACC15]" />
              <span>
                {isGameRunning
                  ? '무대에서 추첨 진행 중...'
                  : needsMemoToProceed
                  ? '위 당첨 메모 확정 후 다음 추첨 가능'
                  : isGrandMode
                  ? `대상 피날레 시작 (${Math.min(drawCount, candidates.length)}명)`
                  : `원격 추첨 시작 (${Math.min(drawCount, candidates.length)}명 1텀)`}
              </span>
            </button>

            {drawMode === 'slot' && isGameRunning && (
              <button
                type="button"
                onClick={() => sendStageCommand(event.id, 'stop')}
                className="w-full py-2.5 px-4 rounded-xl bg-[#EA4335] hover:bg-[#DC2626] text-[#FFFFFF] border-2 border-[#161514] font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Square className="w-4 h-4 fill-current" />
                <span>슬롯 즉시 브레이크 정지</span>
              </button>
            )}

            {candidates.length === 0 && (event?.participants?.length || 0) > 0 && resetDraws && (
              <button
                type="button"
                onClick={() => {
                  if (window.confirm('전원의 당첨·불참 기록을 초기화하시겠습니까?')) {
                    resetDraws(event.id);
                  }
                }}
                className="w-full py-2.5 px-3 rounded-xl bg-[#FEE2E2] hover:bg-[#EA4335] text-[#991B1B] hover:text-[#FFFFFF] border-2 border-[#161514] text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 cursor-pointer transition"
              >
                <RotateCcw className="w-4 h-4" />
                <span>후보 소진 · 당첨/불참 기록 초기화</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
