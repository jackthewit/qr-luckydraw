import React, { useState, useEffect, useRef, useMemo } from 'react';
import confetti from 'canvas-confetti';
import { Crown, CheckCircle2 } from 'lucide-react';
import { pickRandomWinners } from '../../utils/eligibility.js';
import { sound } from '../../utils/sound.js';
import { useRemoteStageCommand } from '../../utils/useRemoteStageCommand.js';
import { getDrawTempoProfile, RISO_CONFETTI_COLORS } from '../../utils/stagePerformance.js';
import { GrandStartButton } from '../common/FestiveDecor.jsx';
import {
  RisoTrophyBadge,
  SlotSymbolBadge,
  GoldCoinFountain,
} from '../common/HolidayCharacters.jsx';

const ITEM_HEIGHT = 112;
const STRIP_LENGTH = 46;
const WINNER_INDEX = 42;
const SYMBOL_TYPES = ['seven', 'bell', 'gift', 'star'];
const MAX_REELS_PER_BATCH = 4;

export default function SlotMachineMode({
  candidates,
  drawCount,
  tempoProfile,
  onComplete,
  isBusy,
  setIsBusy,
}) {
  const totalTarget = Math.max(1, Math.min(drawCount, Math.max(1, candidates.length)));
  const tempo = tempoProfile || getDrawTempoProfile(totalTarget);
  const initialReelCount = Math.min(totalTarget, MAX_REELS_PER_BATCH);

  // idle | spinning | braking | waitingNext | jackpot
  const [phase, setPhase] = useState('idle');
  const [reachActive, setReachActive] = useState(false);
  const [leverPulled, setLeverPulled] = useState(false);
  const [shaking, setShaking] = useState(false);
  const [reels, setReels] = useState([]);
  const [topSymbols, setTopSymbols] = useState(['seven', 'seven', 'seven']);
  const [pickedSoFar, setPickedSoFar] = useState([]);
  const [batchInfo, setBatchInfo] = useState({ current: 1, total: 1 });

  const animRef = useRef(null);
  const symbolTimerRef = useRef(null);
  const autoBrakeTimerRef = useRef(null);
  const timersRef = useRef([]);
  const cancelledRef = useRef(false);

  const stateRef = useRef({
    phase: 'idle',
    sessionActive: false,
    totalGoal: 1,
    pickedAll: [],
    reels: [],
    activeReelIdx: 0,
    poolSnapshot: [],
  });

  const makeIdleReel = (pool, seedIdx = 0) => {
    const safePool = pool.length > 0 ? pool : [{ id: 'none', name: '대기 중', org: '' }];
    const strip = Array.from({ length: 6 }, (_, j) => safePool[(seedIdx * 3 + j) % safePool.length]);
    return {
      strip,
      winner: null,
      offsetPx: ITEM_HEIGHT,
      speed: 0,
      maxSpeed: 33,
      spinning: false,
      locked: false,
      reachTriggered: false,
      brakeStartTime: null,
      brakeDuration: 0,
      startOffset: 0,
      targetOffset: 0,
      lastTickSlot: -1,
    };
  };

  const baseIdleReels = useMemo(
    () => Array.from({ length: initialReelCount }, (_, rIdx) => makeIdleReel(candidates, rIdx)),
    [candidates, initialReelCount]
  );

  useEffect(() => {
    if (phase === 'idle' && !isBusy && !stateRef.current.sessionActive) {
      setReels(baseIdleReels);
      stateRef.current.reels = baseIdleReels.map((r) => ({ ...r }));
      setTopSymbols(['seven', 'seven', 'seven']);
      setPickedSoFar([]);
      setBatchInfo({
        current: 1,
        total: Math.max(1, Math.ceil(totalTarget / MAX_REELS_PER_BATCH)),
      });
    }
  }, [baseIdleReels, phase, isBusy, totalTarget]);

  const clearAllTimers = () => {
    if (animRef.current) cancelAnimationFrame(animRef.current);
    if (symbolTimerRef.current) clearInterval(symbolTimerRef.current);
    if (autoBrakeTimerRef.current) clearTimeout(autoBrakeTimerRef.current);
    timersRef.current.forEach((t) => clearTimeout(t));
    timersRef.current = [];
  };

  useEffect(() => {
    cancelledRef.current = false;
    return () => {
      cancelledRef.current = true;
      clearAllTimers();
    };
  }, []);

  const triggerBrake = () => {
    if (stateRef.current.phase !== 'spinning') return;
    if (autoBrakeTimerRef.current) {
      clearTimeout(autoBrakeTimerRef.current);
      autoBrakeTimerRef.current = null;
    }

    stateRef.current.phase = 'braking';
    setPhase('braking');

    const now = performance.now();
    const rIdx = stateRef.current.activeReelIdx;
    const targetReel = stateRef.current.reels[rIdx];
    if (!targetReel) return;

    const pool = stateRef.current.poolSnapshot.length > 0 ? stateRef.current.poolSnapshot : candidates;
    const otherPool = pool.length > 1 ? pool.filter((c) => c.id !== targetReel.winner.id) : pool;

    const brakeStrip = [];
    for (let i = 0; i < STRIP_LENGTH; i++) {
      if (i === WINNER_INDEX) {
        brakeStrip.push(targetReel.winner);
      } else {
        brakeStrip.push(otherPool[(rIdx * 7 + i) % otherPool.length]);
      }
    }

    const brakeMs = Math.max(1650, Math.round(3400 * tempo.scale));
    targetReel.strip = brakeStrip;
    targetReel.startOffset = 0;
    targetReel.targetOffset = (WINNER_INDEX - 1) * ITEM_HEIGHT;
    targetReel.offsetPx = 0;
    targetReel.lastTickSlot = 0;
    targetReel.reachTriggered = false;
    targetReel.brakeStartTime = now;
    targetReel.brakeDuration = brakeMs;

    sound.playDrumroll(Math.max(1.1, brakeMs / 1300));
  };

  // 버튼 1회 클릭으로 1~20명 드럼을 서스펜스 있게 순차 자동 회전·확정 (1텀)
  const startNextReelSpin = (isAutoChain = false) => {
    if (cancelledRef.current) return;
    if (!isAutoChain && (isBusy || candidates.length === 0)) return;
    clearAllTimers();

    const st = stateRef.current;

    if (!isAutoChain) {
      const goal = Math.max(1, Math.min(drawCount, candidates.length));
      const firstBatchSize = Math.min(goal, MAX_REELS_PER_BATCH);
      st.sessionActive = true;
      st.totalGoal = goal;
      st.pickedAll = [];
      st.poolSnapshot = [...candidates];
      st.reels = Array.from({ length: firstBatchSize }, (_, i) => makeIdleReel(candidates, i));
      setPickedSoFar([]);
    }

    const pickedIds = new Set(st.pickedAll.map((w) => w.id));
    const availablePool = candidates.filter((c) => !pickedIds.has(c.id));
    if (availablePool.length === 0) {
      st.sessionActive = false;
      st.phase = 'idle';
      setPhase('idle');
      setIsBusy(false);
      return;
    }

    const currentGlobalIdx = st.pickedAll.length;
    const batchIdx = Math.floor(currentGlobalIdx / MAX_REELS_PER_BATCH);
    const reelIdxInBatch = currentGlobalIdx % MAX_REELS_PER_BATCH;
    const totalBatches = Math.max(1, Math.ceil(st.totalGoal / MAX_REELS_PER_BATCH));

    if (currentGlobalIdx > 0 && reelIdxInBatch === 0) {
      const remainGoal = st.totalGoal - currentGlobalIdx;
      const nextBatchSize = Math.min(remainGoal, MAX_REELS_PER_BATCH);
      st.reels = Array.from({ length: nextBatchSize }, (_, i) => makeIdleReel(availablePool, i));
    }

    setBatchInfo({ current: batchIdx + 1, total: totalBatches });

    const stepWinner = pickRandomWinners(availablePool, 1)[0];
    const loopLen = Math.max(12, Math.min(availablePool.length, 24));
    const baseLoop = Array.from(
      { length: loopLen },
      (_, j) => availablePool[(reelIdxInBatch * 3 + j) % availablePool.length]
    );
    const spinStrip = [...baseLoop, ...baseLoop.slice(0, 3)];

    st.activeReelIdx = reelIdxInBatch;
    st.reels[reelIdxInBatch] = {
      strip: spinStrip,
      loopLen,
      winner: stepWinner,
      offsetPx: 0,
      speed: 0,
      maxSpeed: 34,
      spinning: true,
      locked: false,
      reachTriggered: false,
      brakeStartTime: null,
      brakeDuration: 0,
      startOffset: 0,
      targetOffset: 0,
      lastTickSlot: -1,
    };

    setLeverPulled(true);
    sound.playLeverPull();
    timersRef.current.push(setTimeout(() => setLeverPulled(false), 480));

    setIsBusy(true);
    setReachActive(false);
    st.phase = 'spinning';
    setPhase('spinning');
    setReels(st.reels.map((x) => ({ ...x })));

    if (symbolTimerRef.current) clearInterval(symbolTimerRef.current);
    symbolTimerRef.current = setInterval(() => {
      setTopSymbols([
        SYMBOL_TYPES[Math.floor(Math.random() * SYMBOL_TYPES.length)],
        SYMBOL_TYPES[Math.floor(Math.random() * SYMBOL_TYPES.length)],
        SYMBOL_TYPES[Math.floor(Math.random() * SYMBOL_TYPES.length)],
      ]);
    }, 90);

    autoBrakeTimerRef.current = setTimeout(() => {
      triggerBrake();
    }, Math.max(950, Math.round(2150 * tempo.scale)));

    let lastGlobalTick = 0;

    const animate = (now) => {
      const r = st.reels[st.activeReelIdx];
      if (!r) return;

      if (!r.brakeStartTime) {
        r.speed = Math.min(r.maxSpeed, r.speed + 1.6);
        const cycleHeight = (r.loopLen || Math.max(1, r.strip.length - 3)) * ITEM_HEIGHT;
        r.offsetPx = (r.offsetPx + r.speed) % cycleHeight;
        const slotIdx = Math.floor(r.offsetPx / ITEM_HEIGHT);
        if (slotIdx !== r.lastTickSlot && now - lastGlobalTick > 52) {
          r.lastTickSlot = slotIdx;
          lastGlobalTick = now;
          sound.playTick(1.05);
        }
      } else {
        const elapsed = now - r.brakeStartTime;
        const t = Math.min(1, elapsed / r.brakeDuration);

        if (t >= 0.54 && !r.reachTriggered) {
          r.reachTriggered = true;
          setReachActive(true);
          sound.playSlotReachAlert();
        }

        const baseDist = r.targetOffset - r.startOffset;
        const overshootPx = ITEM_HEIGHT * 0.42;

        if (t < 0.83) {
          const nt = t / 0.83;
          const curve = 1 - Math.pow(1 - nt, 3.8);
          r.offsetPx = r.startOffset + (baseDist + overshootPx) * curve;
        } else if (t < 0.9) {
          r.offsetPx = r.targetOffset + overshootPx;
        } else {
          const bt = (t - 0.9) / 0.1;
          const snapCurve = 1 - Math.pow(1 - bt, 3);
          r.offsetPx = r.targetOffset + overshootPx * (1 - snapCurve);
        }

        const slotIdx = Math.floor(r.offsetPx / ITEM_HEIGHT);
        if (slotIdx !== r.lastTickSlot) {
          r.lastTickSlot = slotIdx;
          sound.playTick(0.85 + (1 - t) * 0.35);
        }

        if (t >= 1) {
          r.offsetPx = r.targetOffset;
          r.spinning = false;
          r.locked = true;
          setReachActive(false);
          if (symbolTimerRef.current) clearInterval(symbolTimerRef.current);
          setTopSymbols(['seven', 'seven', 'seven']);

          const updatedPicked = [...st.pickedAll, r.winner];
          st.pickedAll = updatedPicked;
          setPickedSoFar(updatedPicked);
          setReels(st.reels.map((x) => ({ ...x })));

          sound.playSlotStop(updatedPicked.length + 1);
          setShaking(true);
          timersRef.current.push(setTimeout(() => setShaking(false), 420));

          const isAllDone = updatedPicked.length >= st.totalGoal || availablePool.length <= 1;

          if (isAllDone) {
            st.phase = 'jackpot';
            setPhase('jackpot');
            sound.playMagicReveal();
            sound.playCoinShower();
            confetti({
              particleCount: 110,
              spread: 92,
              colors: RISO_CONFETTI_COLORS,
              origin: { y: 0.55 },
            });

            const endTimer = setTimeout(() => {
              if (cancelledRef.current) return;
              const finalWinners = [...updatedPicked];
              st.sessionActive = false;
              st.phase = 'idle';
              st.pickedAll = [];
              setPhase('idle');
              setIsBusy(false);
              onComplete(finalWinners, 'slot');
            }, tempo.finishHoldMs);
            timersRef.current.push(endTimer);
          } else {
            confetti({
              particleCount: 50,
              spread: 65,
              colors: RISO_CONFETTI_COLORS,
              origin: { y: 0.58 },
            });
            st.phase = 'waitingNext';
            setPhase('waitingNext');
            const nextReelTimer = setTimeout(() => {
              startNextReelSpin(true);
            }, tempo.interStepHoldMs);
            timersRef.current.push(nextReelTimer);
          }
          return;
        }
      }

      setReels(st.reels.map((x) => ({ ...x })));
      animRef.current = requestAnimationFrame(animate);
    };

    animRef.current = requestAnimationFrame(animate);
  };

  useRemoteStageCommand({
    onStart: () => {
      if (stateRef.current.phase === 'idle' && !isBusy) {
        startNextReelSpin(false);
      } else if (stateRef.current.phase === 'spinning') {
        triggerBrake();
      }
    },
    onStop: () => {
      if (stateRef.current.phase === 'spinning') {
        triggerBrake();
      }
    },
  });

  const displayTotal = stateRef.current.sessionActive ? stateRef.current.totalGoal : totalTarget;
  const activeReelCount = Math.max(1, reels.length);
  const marqueeBulbs = Array.from({ length: 24 }, (_, i) => i);
  const showCompactSlotBar = displayTotal > 6;

  return (
    <div
      className={`flex flex-col items-center justify-between w-full h-full gap-3 py-1 relative ${
        shaking ? 'animate-impact-shake' : ''
      }`}
    >
      <GoldCoinFountain active={phase === 'jackpot'} />

      {displayTotal > 1 && (
        <div className="w-full flex flex-wrap items-center justify-center gap-2 px-1">
          {showCompactSlotBar ? (
            <>
              <div className="px-3.5 py-1 bg-[#161514] text-[#FACC15] border-2 border-[#161514] text-xs sm:text-sm font-black tabular-nums">
                슬롯 확정 {pickedSoFar.length} / {displayTotal}명
              </div>
              {pickedSoFar.slice(-5).map((picked, i) => {
                const realIdx = Math.max(0, pickedSoFar.length - 5) + i;
                return (
                  <div
                    key={picked.id}
                    className="px-3 py-1 bg-[#FACC15] text-[#161514] border-2 border-[#161514] text-xs sm:text-sm font-black flex items-center gap-1"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#EA4335]" />
                    <span>
                      {realIdx + 1}. {picked.name}
                    </span>
                  </div>
                );
              })}
            </>
          ) : (
            Array.from({ length: displayTotal }, (_, idx) => {
              const picked = pickedSoFar[idx];
              const isNext = !isBusy && phase === 'waitingNext' && idx === pickedSoFar.length;
              return (
                <div
                  key={idx}
                  className={`px-3 py-1 border-2 border-[#161514] flex items-center gap-1.5 text-xs sm:text-sm font-black transition-all ${
                    picked
                      ? 'bg-[#EA4335] text-[#FFFFFF] shadow-[3px_3px_0_#161514]'
                      : isNext
                      ? 'bg-[#FACC15] text-[#161514] shadow-[3px_3px_0_#EA4335]'
                      : 'bg-[#FAF6EE] text-[#4A4845]'
                  }`}
                >
                  {picked ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#FACC15] shrink-0" />
                      <span>
                        {idx + 1}. {picked.name}
                      </span>
                    </>
                  ) : (
                    <>
                      <Crown className="w-3.5 h-3.5 shrink-0" />
                      <span>{isNext ? `${idx + 1}번째 레버 준비` : `${idx + 1}번째 대기`}</span>
                    </>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* 레트로 팝 빈티지 아케이드 777 슬롯 캐비닛 (화이트·크림 + 버밀리온·코발트·옐로 고대비!) */}
      <div className="relative flex items-center justify-center w-full max-w-5xl mx-auto my-auto pt-4 pr-0 sm:pr-14">
        <div
          className={`w-full rounded-t-[38px] rounded-b-2xl riso-slot-cabinet p-4 sm:p-6 relative transition-all duration-200 ${
            reachActive ? 'ring-4 ring-[#EA4335]' : ''
          }`}
        >
          {/* 상단 팝 쥬크박스 아치 간판 */}
          <div className="mx-auto w-full max-w-3xl -mt-10 sm:-mt-12 mb-3 rounded-2xl bg-[#EA4335] border-4 border-[#161514] px-5 py-2.5 shadow-[5px_5px_0_#161514] flex items-center justify-between gap-3">
            <RisoTrophyBadge className="w-12 h-12 shrink-0" />

            <div className="text-center flex-1 min-w-0">
              <div className="text-[11px] font-black tracking-[0.2em] text-[#FACC15]">
                {batchInfo.total > 1
                  ? `POP ARCADE 777 · SET ${batchInfo.current}/${batchInfo.total}`
                  : 'POP ARCADE 777 · ALL ELIGIBLE'}
              </div>
              <div className="text-lg sm:text-2xl font-black text-[#FFFFFF] truncate">
                {phase === 'jackpot'
                  ? '★ TRIPLE 777 JACKPOT!! ★'
                  : phase === 'waitingNext'
                  ? `NEXT REEL READY (${pickedSoFar.length}/${displayTotal})`
                  : phase === 'braking'
                  ? `${pickedSoFar.length + 1}번째 드럼 감속 중!!`
                  : 'LUCKY 777 SLOT'}
              </div>
            </div>

            <div className="flex items-center gap-1 bg-[#FAF6EE] px-2.5 py-1.5 rounded-xl border-[3px] border-[#161514]">
              {topSymbols.map((sym, idx) => (
                <SlotSymbolBadge key={idx} type={sym} className="w-8 h-8 sm:w-9 sm:h-9" />
              ))}
            </div>
          </div>

          {/* 4원색 팝 마키 전구 줄 */}
          <div className="flex items-center justify-between px-2 pb-3">
            {marqueeBulbs.map((b) => {
              const colors = ['#EA4335', '#FACC15', '#2563EB', '#0F9D58'];
              return (
                <span
                  key={b}
                  style={{ backgroundColor: colors[b % colors.length] }}
                  className={`w-3 h-3 rounded-full border-2 border-[#161514] ${
                    b % 2 === 0 ? 'bulb-a' : 'bulb-b'
                  }`}
                />
              );
            })}
          </div>

          {/* 메인 드럼 윈도우 박스 */}
          <div className="relative rounded-2xl bg-[#161514] p-3 sm:p-4 border-4 border-[#161514]">
            <div className="absolute left-0 top-1/2 -translate-y-1/2 -translate-x-3 z-30 pointer-events-none">
              <div className="px-2 py-0.5 bg-[#EA4335] border-2 border-[#161514] text-[11px] font-black text-[#FFFFFF] shadow-[2px_2px_0_#FACC15]">
                WIN ▶
              </div>
            </div>
            <div className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-3 z-30 pointer-events-none">
              <div className="px-2 py-0.5 bg-[#EA4335] border-2 border-[#161514] text-[11px] font-black text-[#FFFFFF] shadow-[2px_2px_0_#FACC15]">
                ◀ WIN
              </div>
            </div>

            {/* 중앙 당첨 페이라인 */}
            <div
              style={{ height: `${ITEM_HEIGHT}px` }}
              className={`absolute inset-x-2 top-1/2 -translate-y-1/2 z-20 rounded-xl border-y-4 pointer-events-none transition-all duration-200 ${
                phase === 'jackpot'
                  ? 'border-[#EA4335] bg-[#FACC15]/20'
                  : 'border-[#2563EB]'
              }`}
            />

            <div
              className={`grid gap-3.5 ${
                activeReelCount === 1
                  ? 'w-full max-w-3xl mx-auto grid-cols-1'
                  : activeReelCount === 2
                  ? 'grid-cols-1 sm:grid-cols-2'
                  : activeReelCount === 3
                  ? 'grid-cols-1 sm:grid-cols-3'
                  : 'grid-cols-2 lg:grid-cols-4'
              }`}
            >
              {reels.map((r, rIdx) => (
                <div
                  key={rIdx}
                  style={{ height: `${ITEM_HEIGHT * 3}px` }}
                  className={`relative overflow-hidden rounded-xl riso-slot-drum border-[3px] transition-all ${
                    r.spinning
                      ? 'border-[#EA4335]'
                      : r.locked
                      ? 'border-[#FACC15]'
                      : 'border-[#161514]'
                  }`}
                >
                  <div
                    style={{
                      transform: `translate3d(0, -${r.offsetPx}px, 0)`,
                      willChange: 'transform',
                    }}
                    className="w-full"
                  >
                    {r.strip.map((person, sIdx) => {
                      const isWinningCell = r.locked && sIdx === WINNER_INDEX;
                      const symType = isWinningCell
                        ? 'seven'
                        : SYMBOL_TYPES[(rIdx + sIdx) % SYMBOL_TYPES.length];
                      return (
                        <div
                          key={`${person?.id || 'p'}-${sIdx}`}
                          style={{ height: `${ITEM_HEIGHT}px` }}
                          className={`px-4 flex items-center justify-center gap-3.5 border-b-2 border-[#161514]/15 select-none ${
                            isWinningCell ? 'bg-[#FACC15]' : ''
                          }`}
                        >
                          <SlotSymbolBadge
                            type={symType}
                            className={activeReelCount <= 2 ? 'w-13 h-13 shrink-0' : 'w-10 h-10 shrink-0'}
                          />
                          <div className="text-left min-w-0 flex-1">
                            <div
                              className={`font-black tracking-tight truncate text-[#161514] ${
                                activeReelCount === 1
                                  ? 'text-4xl sm:text-5xl'
                                  : activeReelCount <= 2
                                  ? 'text-2xl sm:text-3xl'
                                  : 'text-xl sm:text-2xl'
                              }`}
                            >
                              {person?.name || '-'}
                            </div>
                            <div className="text-xs sm:text-sm font-extrabold text-[#2563EB] truncate mt-0.5">
                              {person?.org || '참가자'}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between gap-4 px-2">
            <span className="text-xs font-black text-[#4A4845]">
              전체 참가 가능 {candidates.length}명 전원 대상
            </span>
            <div className="px-4 py-1 bg-[#161514] text-[#FACC15] text-[11px] font-black tracking-widest">
              POP ARCADE · 777 JACKPOT MACHINE
            </div>
          </div>
        </div>

        {/* 우측 입체 물리 슬롯 레버 */}
        <button
          type="button"
          onClick={() => {
            if (phase === 'idle' || phase === 'waitingNext') startNextReelSpin();
            else if (phase === 'spinning') triggerBrake();
          }}
          disabled={phase === 'braking' || phase === 'jackpot' || candidates.length === 0}
          title="슬롯 레버 당기기!"
          className="hidden sm:flex flex-col items-center absolute right-0 top-1/2 -translate-y-1/2 cursor-pointer group select-none"
        >
          <div className="w-8 h-24 rounded-r-2xl bg-[#2563EB] border-4 border-[#161514] relative shadow-[4px_4px_0_#161514]">
            <div
              style={{
                transformOrigin: 'bottom center',
                transform: leverPulled ? 'rotateX(145deg) scaleY(0.62)' : 'rotateX(0deg) scaleY(1)',
                transition: leverPulled
                  ? 'transform 180ms ease-in'
                  : 'transform 360ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
              className="absolute bottom-12 left-1/2 -translate-x-1/2 flex flex-col items-center"
            >
              <div className="w-14 h-14 rounded-full bg-[#EA4335] border-4 border-[#161514] shadow-[3px_3px_0_#161514] group-hover:bg-[#FACC15] transition-colors" />
              <div className="w-3.5 h-28 bg-[#FAF6EE] border-x-[3px] border-[#161514] -mt-1" />
            </div>
          </div>
        </button>
      </div>

      <GrandStartButton
        disabled={phase === 'idle' && candidates.length === 0}
        onClick={
          phase === 'idle'
            ? () => startNextReelSpin(false)
            : phase === 'spinning'
            ? triggerBrake
            : undefined
        }
        variant={
          phase === 'idle'
            ? 'start'
            : phase === 'spinning'
            ? 'stop'
            : 'busy'
        }
        stepBadge={
          displayTotal > 1
            ? isBusy
              ? `${Math.min(pickedSoFar.length + 1, displayTotal)} / ${displayTotal}`
              : `${displayTotal}명 1텀`
            : ''
        }
        label={
          phase === 'idle'
            ? `럭키 777 슬롯 시작 (${displayTotal}명 1텀)`
            : phase === 'spinning'
            ? '지금 즉시 브레이크 정지'
            : `드럼 순차 추첨 중 (${pickedSoFar.length}/${displayTotal})`
        }
      />
    </div>
  );
}
