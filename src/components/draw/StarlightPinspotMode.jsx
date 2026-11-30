import React, { useState, useEffect, useRef } from 'react';
import confetti from 'canvas-confetti';
import { Sparkles, CheckCircle2, Trophy, Crown } from 'lucide-react';
import { pickRandomWinners, isParticipantEligible } from '../../utils/eligibility.js';
import { sound } from '../../utils/sound.js';
import { useRemoteStageCommand } from '../../utils/useRemoteStageCommand.js';
import { getDrawTempoProfile, RISO_CONFETTI_COLORS } from '../../utils/stagePerformance.js';
import { useAutoFitGrid } from '../../utils/useAutoFitGrid.js';
import { GrandStartButton } from '../common/FestiveDecor.jsx';
import { GoldCoinFountain } from '../common/HolidayCharacters.jsx';

// 밝은 프로젝터용 경쾌한 정원형(Circle) 팝 라이트 볼 팔레트
const POP_ORB_PALETTE = [
  { bg: '#E0F2FE', ring: '#0284C7', sub: '#0369A1' },
  { bg: '#DCFCE7', ring: '#0F9D58', sub: '#166534' },
  { bg: '#FFE4E6', ring: '#EA4335', sub: '#9F1239' },
  { bg: '#FEF3C7', ring: '#D97706', sub: '#92400E' },
  { bg: '#EDE9FE', ring: '#4F46E5', sub: '#3730A3' },
];

function getDensityProfile(count) {
  if (count <= 18) return 'spacious';
  if (count <= 45) return 'medium';
  if (count <= 96) return 'compact';
  return 'dense';
}

export default function StarlightPinspotMode({
  event,
  participants,
  candidates,
  drawCount,
  tempoProfile,
  onComplete,
  isBusy,
  setIsBusy,
}) {
  // idle | sweeping | homing | locking | waitingNext | complete
  const [phase, setPhase] = useState('idle');
  const [aimedId, setAimedId] = useState(null);
  const [trailId, setTrailId] = useState(null);
  const [lockingId, setLockingId] = useState(null);
  const [lockedWinners, setLockedWinners] = useState([]);
  const [latestPicked, setLatestPicked] = useState(null);
  const [beamPos, setBeamPos] = useState({ x: 50, y: 50 });
  const [bannerMsg, setBannerMsg] = useState('');
  const [shaking, setShaking] = useState(false);

  const stageAreaRef = useRef(null);
  const boardRef = useRef(null);
  const cardRefs = useRef(new Map());
  const prevAimedRef = useRef(null);
  const timersRef = useRef([]);
  const cancelledRef = useRef(false);
  const sessionRef = useRef({ targetTotal: 1, pickedWinners: [] });

  const targetCount = Math.max(1, Math.min(drawCount, Math.max(1, candidates.length)));
  const tempo = tempoProfile || getDrawTempoProfile(targetCount);
  const density = getDensityProfile(participants.length);
  const fit = useAutoFitGrid(boardRef, participants.length, {
    aspect: 1.0,
    paddingX: 12,
    paddingY: 12,
    maxCols: 26,
  });

  const clearTimers = () => {
    timersRef.current.forEach((t) => clearTimeout(t));
    timersRef.current = [];
  };

  useEffect(() => {
    cancelledRef.current = false;
    return () => {
      cancelledRef.current = true;
      clearTimers();
    };
  }, []);

  useEffect(() => {
    if (!isBusy && phase === 'idle') {
      sessionRef.current = { targetTotal: targetCount, pickedWinners: [] };
      setAimedId(null);
      setTrailId(null);
      setLockingId(null);
      setLockedWinners([]);
      setLatestPicked(null);
      setBannerMsg('');
      setBeamPos({ x: 50, y: 50 });
      prevAimedRef.current = null;
    }
  }, [isBusy, phase, targetCount, candidates.length]);

  const aimBeamAtParticipant = (person, autoScroll = false) => {
    const prev = prevAimedRef.current;
    prevAimedRef.current = person.id;
    setAimedId(person.id);
    if (prev && prev !== person.id) {
      setTrailId(prev);
      const t = setTimeout(() => {
        setTrailId((cur) => (cur === prev ? null : cur));
      }, 240);
      timersRef.current.push(t);
    }

    const container = stageAreaRef.current;
    const targetEl = cardRefs.current.get(person.id);
    if (autoScroll) {
      targetEl?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
    }
    if (!container || !targetEl) return;

    const cRect = container.getBoundingClientRect();
    const tRect = targetEl.getBoundingClientRect();
    if (cRect.width <= 0 || cRect.height <= 0) return;

    const cxPct = ((tRect.left + tRect.width / 2 - cRect.left) / cRect.width) * 100;
    const cyPct = ((tRect.top + tRect.height / 2 - cRect.top) / cRect.height) * 100;
    setBeamPos({
      x: Math.max(5, Math.min(95, cxPct)),
      y: Math.max(12, Math.min(92, cyPct)),
    });
  };

  // 버튼 1회 클릭으로 1~20명 원형 라이트 볼을 서스펜스 있게 순차 자동 점등 (1텀)
  const startNextPinspotStep = (isAutoChain = false) => {
    if (cancelledRef.current) return;
    if (!isAutoChain && (isBusy || candidates.length === 0)) return;
    clearTimers();

    if (!isAutoChain) {
      sessionRef.current = { targetTotal: targetCount, pickedWinners: [] };
      setLockedWinners([]);
    }

    const totalGoal = sessionRef.current.targetTotal;
    const alreadyPicked = sessionRef.current.pickedWinners;
    const alreadyPickedSet = new Set(alreadyPicked.map((w) => w.id));
    const availablePool = candidates.filter((c) => !alreadyPickedSet.has(c.id));
    if (availablePool.length === 0) {
      setIsBusy(false);
      setPhase('idle');
      return;
    }

    const currentOrder = alreadyPicked.length + 1;
    const stepWinner = pickRandomWinners(availablePool, 1)[0];
    const decoys = pickRandomWinners(
      availablePool.filter((c) => c.id !== stepWinner.id),
      Math.min(6, Math.max(0, availablePool.length - 1))
    );

    const scale = tempo.scale;
    sound.playArcadeStart();
    setIsBusy(true);
    setPhase('sweeping');
    setLatestPicked(null);
    setLockingId(null);
    setBannerMsg(
      totalGoal > 1
        ? `[${currentOrder}/${totalGoal}번째 스타라이트] 서치라이트가 원형 볼을 추적합니다!`
        : '천장 듀얼 서치라이트 가동! 행운의 원형 볼을 추적합니다!'
    );

    let timeline = 0;
    let lastId = null;

    for (let i = 0; i < tempo.fastSteps; i++) {
      timeline += Math.round((76 + i * 2.2) * scale);
      const stepIdx = i;
      timersRef.current.push(
        setTimeout(() => {
          const filtered =
            availablePool.length > 1 ? availablePool.filter((p) => p.id !== lastId) : availablePool;
          const rnd = filtered[Math.floor(Math.random() * filtered.length)] || stepWinner;
          lastId = rnd.id;
          aimBeamAtParticipant(rnd, false);
          sound.playSparkleHop(stepIdx);
          setBannerMsg(
            `${totalGoal > 1 ? `[${currentOrder}/${totalGoal}] ` : ''}서치라이트 탐색 · ${rnd.name}${
              rnd.org ? ` (${rnd.org})` : ''
            }`
          );
        }, timeline)
      );
    }

    timersRef.current.push(
      setTimeout(() => {
        sound.playDrumroll(Math.max(0.9, 2.0 * scale));
      }, timeline)
    );

    for (let s = 0; s < tempo.slowSteps; s++) {
      const p = s / Math.max(1, tempo.slowSteps);
      timeline += Math.round((155 + Math.pow(p, 2.15) * 430) * scale);
      const stepNum = s;
      timersRef.current.push(
        setTimeout(() => {
          setPhase('homing');
          const pool = decoys.length > 0 ? [...decoys, stepWinner] : availablePool;
          const filtered = pool.length > 1 ? pool.filter((x) => x.id !== lastId) : pool;
          const pick = filtered[Math.floor(Math.random() * filtered.length)] || stepWinner;
          lastId = pick.id;
          aimBeamAtParticipant(pick, true);
          if (stepNum >= tempo.slowSteps - 4) sound.playHeartbeat();
          else sound.playTargetLockBeep(false);
          setBannerMsg(`정밀 조준 중... [${pick.name}] 님의 라이트 볼?!`);
        }, timeline)
      );
    }

    for (let f = 0; f < Math.min(tempo.fakeCount, decoys.length); f++) {
      const fakePerson = decoys[f];
      timeline += Math.round((720 + f * 120) * scale);
      const fakeIdx = f;
      timersRef.current.push(
        setTimeout(() => {
          aimBeamAtParticipant(fakePerson, true);
          if (fakeIdx > 0) sound.playSuspenseSlide();
          sound.playHeartbeat();
          setBannerMsg(
            fakeIdx === 0
              ? `[${fakePerson.name}] 님의 볼에 멈췄습니다... 그대로 락온될까요?!`
              : `앗!! 옆 라이트 [${fakePerson.name}] 님으로 옮겨갔습니다!!`
          );
        }, timeline)
      );
    }

    timeline += Math.round(740 * scale);
    const lockMs = tempo.chargeMs;
    timersRef.current.push(
      setTimeout(() => {
        setPhase('locking');
        setLockingId(stepWinner.id);
        aimBeamAtParticipant(stepWinner, true);
        sound.playSuspenseSlide();
        sound.playBoxCharge(lockMs / 1000);
        setBannerMsg(`스타라이트 집중!! [${stepWinner.name}] 님의 라이트 볼 확정!!`);
      }, timeline)
    );

    timeline += lockMs;
    timersRef.current.push(
      setTimeout(() => {
        const updatedWinners = [...sessionRef.current.pickedWinners, stepWinner];
        sessionRef.current.pickedWinners = updatedWinners;
        const isAllDone = updatedWinners.length >= totalGoal || availablePool.length <= 1;

        setLockingId(null);
        setLockedWinners(updatedWinners);
        setLatestPicked(stepWinner);
        aimBeamAtParticipant(stepWinner, true);
        setShaking(true);
        timersRef.current.push(setTimeout(() => setShaking(false), 420));

        sound.playTargetLockBeep(true);
        sound.playGiftBoxPop(updatedWinners.length - 1);

        confetti({
          particleCount: isAllDone ? 110 : 65,
          spread: isAllDone ? 90 : 70,
          colors: RISO_CONFETTI_COLORS,
          origin: { y: 0.55 },
        });

        if (isAllDone) {
          setPhase('complete');
          setBannerMsg(`전원 스타라이트 점등 완료!! 행운의 주인공 ${updatedWinners.length}명을 축하합니다!!`);
          sound.playCoinShower();
          const doneT = setTimeout(() => {
            if (cancelledRef.current) return;
            const finalResult = [...updatedWinners];
            sessionRef.current = { targetTotal: targetCount, pickedWinners: [] };
            setPhase('idle');
            setLockedWinners([]);
            setLatestPicked(null);
            setAimedId(null);
            setIsBusy(false);
            onComplete(finalResult, 'pinspot');
          }, tempo.finishHoldMs);
          timersRef.current.push(doneT);
        } else {
          setPhase('waitingNext');
          setBannerMsg(
            `${updatedWinners.length}/${totalGoal}번째 당첨 [${stepWinner.name}] 님 확정! 잠시 후 ${
              updatedWinners.length + 1
            }번째 라이트를 비춥니다...`
          );
          const nextT = setTimeout(() => {
            startNextPinspotStep(true);
          }, tempo.interStepHoldMs);
          timersRef.current.push(nextT);
        }
      }, timeline)
    );
  };

  useRemoteStageCommand({
    onStart: () => {
      if (!isBusy) startNextPinspotStep();
    },
  });

  const displayTotal = phase === 'idle' ? targetCount : sessionRef.current.targetTotal;
  const winnerMap = new Map(lockedWinners.map((w, idx) => [w.id, idx + 1]));
  const showActiveBeams = isBusy || phase === 'complete';
  const isFinalRevealState = phase === 'locking' || phase === 'complete' || phase === 'waitingNext';
  const isUltraCompact = fit.isCompact;
  const showCompactSlotBar = displayTotal > 6;

  return (
    <div
      ref={stageAreaRef}
      className={`flex flex-col items-center justify-between w-full h-full flex-1 min-h-0 gap-2 py-0.5 relative overflow-hidden ${
        shaking ? 'animate-impact-shake' : ''
      }`}
    >
      <GoldCoinFountain active={phase === 'complete'} />

      {/* 프로젝터에서도 또렷한 코발트·옐로 듀얼 서치라이트 빔 */}
      {showActiveBeams && (
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 w-full h-full z-20"
        >
          <defs>
            <linearGradient id="risoBeamGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2563EB" stopOpacity="0.26" />
              <stop offset="68%" stopColor="#FACC15" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#FACC15" stopOpacity="0" />
            </linearGradient>
          </defs>
          <polygon
            points={`12,0 18,0 ${beamPos.x + 5},${beamPos.y} ${beamPos.x - 5},${beamPos.y}`}
            fill="url(#risoBeamGrad)"
          />
          <polygon
            points={`82,0 88,0 ${beamPos.x + 5},${beamPos.y} ${beamPos.x - 5},${beamPos.y}`}
            fill="url(#risoBeamGrad)"
          />
        </svg>
      )}

      {bannerMsg && (
        <div className="shrink-0 relative z-30 px-5 py-1 rounded-full bg-[#2563EB] text-[#FFFFFF] border-2 border-[#161514] shadow-[4px_4px_0_#161514] text-xs sm:text-sm font-black flex items-center gap-2 max-w-full">
          <Sparkles className="w-4 h-4 text-[#FACC15] shrink-0" />
          <span className="truncate">{bannerMsg}</span>
        </div>
      )}

      {isUltraCompact && latestPicked && (phase === 'waitingNext' || phase === 'complete') && (
        <div className="pointer-events-none absolute top-11 left-1/2 -translate-x-1/2 z-40 animate-stage-in px-7 py-2.5 rounded-full bg-[#FACC15] border-[3px] border-[#161514] text-[#161514] shadow-[6px_6px_0_#2563EB] flex items-center gap-3 whitespace-nowrap">
          <Crown className="w-6 h-6 text-[#2563EB] shrink-0" />
          <div className="text-xl sm:text-2xl font-black">{latestPicked.name}</div>
          {latestPicked.org && (
            <div className="text-xs sm:text-sm font-extrabold text-[#1E3A8A]">{latestPicked.org}</div>
          )}
        </div>
      )}

      {/* 정원형(Circle) 팝 라이트 볼 보드 (10~300명 어떤 인원도 한 화면 100% 자동 맞춤!) */}
      <div
        ref={boardRef}
        className="relative z-10 flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden p-2"
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${fit.cols}, ${fit.diameter}px)`,
            gridAutoRows: `${fit.diameter}px`,
            gap: `${fit.gap}px`,
          }}
          className="place-items-center"
        >
          {participants.map((p, idx) => {
            const eligible = isParticipantEligible(event, p);
            const winOrder = winnerMap.get(p.id);
            const isWinnerLocked = Boolean(winOrder);
            const isLockingNow = lockingId === p.id;
            const isAimed = aimedId === p.id;
            const isDirectLit = isAimed || isLockingNow || isWinnerLocked;
            const isTrailing = !isDirectLit && trailId === p.id;
            const isAlreadyExcluded = !eligible && !isWinnerLocked;
            const isDimmedByReveal =
              isFinalRevealState && !isWinnerLocked && !isLockingNow && !isAimed;
            const orbPal = POP_ORB_PALETTE[idx % POP_ORB_PALETTE.length];

            return (
              <div
                key={p.id}
                ref={(el) => {
                  if (el) cardRefs.current.set(p.id, el);
                  else cardRefs.current.delete(p.id);
                }}
                style={{ width: `${fit.diameter}px`, height: `${fit.diameter}px` }}
                className={`relative flex items-center justify-center transition-transform duration-150 select-none ${
                  isWinnerLocked
                    ? isUltraCompact
                      ? 'scale-125 z-30'
                      : 'scale-112 z-30'
                    : isLockingNow
                    ? 'animate-box-charge z-30'
                    : isAimed
                    ? isUltraCompact
                      ? 'scale-125 z-20'
                      : 'scale-110 z-20'
                    : isTrailing
                    ? 'scale-104 z-10'
                    : isDimmedByReveal
                    ? 'scale-95'
                    : ''
                }`}
              >
                {(isLockingNow || isWinnerLocked) && (
                  <div className="pointer-events-none absolute -inset-2 rounded-full winner-riso-aura z-0" />
                )}

                {(isAimed || isLockingNow) && !isWinnerLocked && (
                  <div
                    className={`pointer-events-none absolute -inset-1 rounded-full border-[3px] z-20 ${
                      isLockingNow ? 'border-[#EA4335]' : 'border-[#2563EB]'
                    }`}
                  />
                )}

                <div
                  style={{
                    backgroundColor: isWinnerLocked
                      ? '#FACC15'
                      : isLockingNow
                      ? '#EA4335'
                      : isAimed
                      ? '#2563EB'
                      : isTrailing
                      ? '#DBEAFE'
                      : isAlreadyExcluded || isDimmedByReveal
                      ? undefined
                      : orbPal.bg,
                    boxShadow: isDirectLit
                      ? '3px 3px 0 #161514'
                      : isAlreadyExcluded || isDimmedByReveal
                      ? 'none'
                      : fit.isMicro
                      ? '1.5px 1.5px 0 #161514'
                      : '3px 3px 0 #161514',
                  }}
                  className={`relative z-10 w-full h-full rounded-full flex flex-col items-center justify-center text-center overflow-hidden px-0.5 transition-colors duration-100 ${
                    isAlreadyExcluded || isDimmedByReveal
                      ? 'riso-hatch-done border-[1.5px] border-dashed border-[#161514]/75'
                      : fit.isMicro
                      ? 'border-[2px] border-[#161514]'
                      : 'border-[2.5px] border-[#161514]'
                  }`}
                >
                  {isAlreadyExcluded ? (
                    !isUltraCompact && (
                      <span className="hidden sm:inline-flex items-center gap-0.5 px-1.5 py-0.2 bg-[#161514] text-[#FACC15] text-[9px] font-black mb-0.5">
                        <Trophy className="w-2.5 h-2.5" />
                        {p.isAbsent ? '불참' : '완료'}
                      </span>
                    )
                  ) : (
                    !fit.isMicro && (
                      <span
                        aria-hidden="true"
                        style={{ backgroundColor: isDirectLit ? '#FFFFFF' : orbPal.ring }}
                        className={`pointer-events-none absolute top-[9%] left-1/2 -translate-x-1/2 ${
                          isUltraCompact ? 'w-3 h-1' : 'w-5 sm:w-6 h-1 sm:h-1.5'
                        } rounded-full opacity-80`}
                      />
                    )
                  )}

                  {isWinnerLocked && !isUltraCompact && (
                    <Crown className="w-4 h-4 text-[#EA4335] mb-0.5 shrink-0" />
                  )}

                  <div
                    style={{ fontSize: `${fit.nameFontPx}px` }}
                    className={`font-black leading-none truncate w-full px-0.5 ${
                      isAimed || isLockingNow
                        ? 'text-[#FFFFFF]'
                        : isAlreadyExcluded
                        ? 'text-[#2D2A27] line-through decoration-[#EA4335] decoration-2'
                        : 'text-[#161514]'
                    }`}
                  >
                    {p.name}
                  </div>

                  {fit.showOrg && (
                    <div
                      style={{
                        fontSize: `${fit.orgFontPx}px`,
                        color:
                          isAimed || isLockingNow
                            ? '#FEF08A'
                            : isWinnerLocked
                            ? '#991B1B'
                            : isAlreadyExcluded
                            ? '#4A4641'
                            : orbPal.sub,
                      }}
                      className="hidden sm:block font-extrabold mt-0.5 truncate w-full px-1 leading-tight"
                    >
                      {p.org || '참가자'}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 하단 순번 진행 칩 바 (계약 FIRST VIEWPORT 배치 준수) */}
      {displayTotal > 1 && (
        <div className="relative z-30 w-full flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t-[3px] border-[#161514]">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {showCompactSlotBar ? (
              <>
                <div className="px-3 py-1 bg-[#2563EB] text-[#FFFFFF] border-2 border-[#161514] text-xs sm:text-sm font-black tabular-nums">
                  선발 {lockedWinners.length} / {displayTotal}명
                </div>
                {lockedWinners.slice(-5).map((w, i) => {
                  const realIdx = Math.max(0, lockedWinners.length - 5) + i;
                  return (
                    <div
                      key={w.id}
                      className="px-2.5 py-1 bg-[#FACC15] text-[#161514] border-2 border-[#161514] text-xs sm:text-sm font-black flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#2563EB]" />
                      <span>
                        {realIdx + 1}. {w.name}
                      </span>
                    </div>
                  );
                })}
              </>
            ) : (
              Array.from({ length: displayTotal }, (_, idx) => {
                const w = lockedWinners[idx];
                const isNext = !isBusy && idx === lockedWinners.length;
                return (
                  <div
                    key={idx}
                    className={`px-3 py-1 border-2 border-[#161514] flex items-center gap-1.5 text-xs sm:text-sm font-black transition-all ${
                      w
                        ? 'bg-[#0F9D58] text-[#FFFFFF] shadow-[2px_2px_0_#161514]'
                        : isNext
                        ? 'bg-[#FACC15] text-[#161514] shadow-[2px_2px_0_#2563EB]'
                        : 'bg-[#FAF6EE] text-[#3B3834]'
                    }`}
                  >
                    {w ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#FACC15] shrink-0" />
                        <span>
                          {idx + 1}. {w.name}
                        </span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5 shrink-0" />
                        <span>{isNext ? `${idx + 1}번째 준비` : `${idx + 1}번째 대기`}</span>
                      </>
                    )}
                  </div>
                );
              })
            )}
          </div>
          <span className="hidden sm:inline text-xs font-black text-[#4A4845] tabular-nums">
            {tempo.label} · 1회 클릭 순차 선발
          </span>
        </div>
      )}

      <GrandStartButton
        disabled={candidates.length === 0}
        onClick={() => startNextPinspotStep(false)}
        variant={isBusy ? 'busy' : 'start'}
        stepBadge={
          displayTotal > 1
            ? isBusy
              ? `${Math.min(lockedWinners.length + 1, displayTotal)} / ${displayTotal}`
              : `${displayTotal}명 1텀`
            : ''
        }
        label={
          !isBusy
            ? `스타라이트 볼 추첨 시작 (${displayTotal}명 1텀)`
            : `원형 라이트 볼 순차 추첨 중 (${lockedWinners.length}/${displayTotal})`
        }
      />
    </div>
  );
}
