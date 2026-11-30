import React, { useState, useEffect, useRef } from 'react';
import confetti from 'canvas-confetti';
import { Flame, CheckCircle2, Trophy } from 'lucide-react';
import { pickRandomWinners, isParticipantEligible } from '../../utils/eligibility.js';
import { sound } from '../../utils/sound.js';
import { useRemoteStageCommand } from '../../utils/useRemoteStageCommand.js';
import { getDrawTempoProfile, RISO_CONFETTI_COLORS } from '../../utils/stagePerformance.js';
import { useAutoFitGrid } from '../../utils/useAutoFitGrid.js';
import { GrandStartButton } from '../common/FestiveDecor.jsx';
import { GoldCoinFountain } from '../common/HolidayCharacters.jsx';

// 한지·테라코타·머스타드 종이 공예 아치 초롱 팔레트 (선물상자와 완전히 다른 따뜻한 공예 감성!)
const LANTERN_PAPERS = [
  { bg: '#FFF7ED', rib: '#FDBA74', tassel: '#EA4335', cap: '#9A3412' },
  { bg: '#FEF3C7', rib: '#FCD34D', tassel: '#D97706', cap: '#78350F' },
  { bg: '#FFF1F2', rib: '#FDA4AF', tassel: '#E11D48', cap: '#881337' },
  { bg: '#F5EFE6', rib: '#D6C7B2', tassel: '#B45309', cap: '#44403C' },
];

function getDensityProfile(count) {
  if (count <= 20) return 'spacious';
  if (count <= 48) return 'medium';
  if (count <= 96) return 'compact';
  return 'dense';
}

export default function GoldenLanternMode({
  event,
  participants,
  candidates,
  drawCount,
  tempoProfile,
  onComplete,
  isBusy,
  setIsBusy,
}) {
  // idle | rolling | charging | waitingNext | complete
  const [phase, setPhase] = useState('idle');
  const [litId, setLitId] = useState(null);
  const [trailId, setTrailId] = useState(null);
  const [chargingId, setChargingId] = useState(null);
  const [awakenedWinners, setAwakenedWinners] = useState([]);
  const [latestPicked, setLatestPicked] = useState(null);
  const [statusBanner, setStatusBanner] = useState('');
  const [shaking, setShaking] = useState(false);

  const timersRef = useRef([]);
  const boardRef = useRef(null);
  const cancelledRef = useRef(false);
  const prevLitRef = useRef(null);
  const itemRefs = useRef(new Map());
  const sessionRef = useRef({ targetTotal: 1, pickedWinners: [] });

  const targetCount = Math.max(1, Math.min(drawCount, Math.max(1, candidates.length)));
  const tempo = tempoProfile || getDrawTempoProfile(targetCount);
  const fit = useAutoFitGrid(boardRef, participants.length, {
    aspect: 1.15,
    paddingX: 12,
    paddingY: 12,
    maxCols: 24,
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
      setLitId(null);
      setTrailId(null);
      setChargingId(null);
      setAwakenedWinners([]);
      setLatestPicked(null);
      setStatusBanner('');
      prevLitRef.current = null;
    }
  }, [candidates.length, targetCount, isBusy, phase]);

  const igniteLantern = (person, autoScroll = false) => {
    const prev = prevLitRef.current;
    prevLitRef.current = person.id;
    setLitId(person.id);
    if (prev && prev !== person.id) {
      setTrailId(prev);
      const t = setTimeout(() => {
        setTrailId((cur) => (cur === prev ? null : cur));
      }, 250);
      timersRef.current.push(t);
    }
    if (autoScroll) {
      itemRefs.current.get(person.id)?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
    }
  };

  // 버튼 1회 클릭으로 1~20명 종이 초롱을 서스펜스 있게 순차 자동 점화 (1텀)
  const startNextLanternStep = (isAutoChain = false) => {
    if (cancelledRef.current) return;
    if (!isAutoChain && (isBusy || candidates.length === 0)) return;
    clearTimers();

    if (!isAutoChain) {
      sessionRef.current = { targetTotal: targetCount, pickedWinners: [] };
      setAwakenedWinners([]);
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
    setPhase('rolling');
    setLatestPicked(null);
    setChargingId(null);
    setStatusBanner(
      totalGoal > 1
        ? `[${currentOrder}/${totalGoal}번째 등불] 행운의 불씨가 종이 초롱을 하나씩 밝힙니다!`
        : '행운의 불씨가 종이 초롱을 하나씩 밝히며 이동합니다!'
    );

    let timeline = 0;
    let lastId = null;

    for (let i = 0; i < tempo.fastSteps; i++) {
      timeline += Math.round((70 + i * 2.2) * scale);
      const stepIdx = i;
      timersRef.current.push(
        setTimeout(() => {
          const filtered =
            availablePool.length > 1 ? availablePool.filter((p) => p.id !== lastId) : availablePool;
          const pick = filtered[Math.floor(Math.random() * filtered.length)] || stepWinner;
          lastId = pick.id;
          igniteLantern(pick, false);
          sound.playSparkleHop(stepIdx + 2);
          setStatusBanner(
            `${totalGoal > 1 ? `[${currentOrder}/${totalGoal}] ` : ''}불씨 이동 중 · ${pick.name}${
              pick.org ? ` (${pick.org})` : ''
            }`
          );
        }, timeline)
      );
    }

    timersRef.current.push(
      setTimeout(() => {
        sound.playDrumroll(Math.max(0.9, 2.2 * scale));
      }, timeline)
    );

    for (let s = 0; s < tempo.slowSteps; s++) {
      const p = s / Math.max(1, tempo.slowSteps);
      timeline += Math.round((160 + Math.pow(p, 2.15) * 440) * scale);
      const isHeartbeat = s >= tempo.slowSteps - 4;
      timersRef.current.push(
        setTimeout(() => {
          const pool = decoys.length > 0 ? [...decoys, stepWinner] : availablePool;
          const filtered = pool.length > 1 ? pool.filter((x) => x.id !== lastId) : pool;
          const pick = filtered[Math.floor(Math.random() * filtered.length)] || stepWinner;
          lastId = pick.id;
          igniteLantern(pick, true);
          if (isHeartbeat) sound.playHeartbeat();
          else sound.playSparkleHop(s);
          setStatusBanner(`어느 등불에 불꽃이 머물까요... [${pick.name}] 님?!`);
        }, timeline)
      );
    }

    for (let f = 0; f < Math.min(tempo.fakeCount, decoys.length); f++) {
      const fakePerson = decoys[f];
      timeline += Math.round((720 + f * 120) * scale);
      const fakeIdx = f;
      timersRef.current.push(
        setTimeout(() => {
          igniteLantern(fakePerson, true);
          if (fakeIdx > 0) sound.playSuspenseSlide();
          sound.playHeartbeat();
          setStatusBanner(
            fakeIdx === 0
              ? `[${fakePerson.name}] 님의 등불이 환하게 타오릅니다... 과연?!`
              : `바람을 타고 [${fakePerson.name}] 님의 등불로 옮겨갔습니다!!`
          );
        }, timeline)
      );
    }

    timeline += Math.round(740 * scale);
    const chargeMs = tempo.chargeMs;
    timersRef.current.push(
      setTimeout(() => {
        setPhase('charging');
        setChargingId(stepWinner.id);
        igniteLantern(stepWinner, true);
        sound.playSuspenseSlide();
        sound.playBoxCharge(chargeMs / 1000);
        setStatusBanner(`최후의 등불 확정!! [${stepWinner.name}] 님의 등불이 점화됩니다!!`);
      }, timeline)
    );

    timeline += chargeMs;
    timersRef.current.push(
      setTimeout(() => {
        const updatedWinners = [...sessionRef.current.pickedWinners, stepWinner];
        sessionRef.current.pickedWinners = updatedWinners;
        const isAllDone = updatedWinners.length >= totalGoal || availablePool.length <= 1;

        setChargingId(null);
        setAwakenedWinners(updatedWinners);
        setLatestPicked(stepWinner);
        setLitId(stepWinner.id);
        setShaking(true);
        timersRef.current.push(setTimeout(() => setShaking(false), 420));

        sound.playGiftBoxPop(updatedWinners.length - 1);
        confetti({
          particleCount: isAllDone ? 110 : 65,
          spread: isAllDone ? 90 : 70,
          colors: RISO_CONFETTI_COLORS,
          origin: { y: 0.55 },
        });

        if (isAllDone) {
          setPhase('complete');
          setStatusBanner(`전원 선발 완료!! 찬란히 빛난 ${updatedWinners.length}명의 주인공을 축하합니다!!`);
          sound.playCoinShower();
          const endT = setTimeout(() => {
            if (cancelledRef.current) return;
            const finalResult = [...updatedWinners];
            sessionRef.current = { targetTotal: targetCount, pickedWinners: [] };
            setPhase('idle');
            setAwakenedWinners([]);
            setLatestPicked(null);
            setLitId(null);
            setIsBusy(false);
            onComplete(finalResult, 'lantern');
          }, tempo.finishHoldMs);
          timersRef.current.push(endT);
        } else {
          setPhase('waitingNext');
          setStatusBanner(
            `${updatedWinners.length}/${totalGoal}번째 당첨 [${stepWinner.name}] 님 확정! 잠시 후 ${
              updatedWinners.length + 1
            }번째 등불이 켜집니다...`
          );
          const nextT = setTimeout(() => {
            startNextLanternStep(true);
          }, tempo.interStepHoldMs);
          timersRef.current.push(nextT);
        }
      }, timeline)
    );
  };

  useRemoteStageCommand({
    onStart: () => {
      if (!isBusy) startNextLanternStep();
    },
  });

  const displayTotal = phase === 'idle' ? targetCount : sessionRef.current.targetTotal;
  const awakenedMap = new Map(awakenedWinners.map((w, idx) => [w.id, idx + 1]));
  const isFinalRevealState = phase === 'charging' || phase === 'complete' || phase === 'waitingNext';
  const isUltraCompact = fit.isCompact;
  const showCompactSlotBar = displayTotal > 6;

  return (
    <div
      className={`flex flex-col items-center justify-between w-full h-full flex-1 min-h-0 gap-2 py-0.5 relative overflow-hidden ${
        shaking ? 'animate-impact-shake' : ''
      }`}
    >
      <GoldCoinFountain active={phase === 'complete'} />

      {statusBanner && (
        <div className="shrink-0 px-5 py-1 rounded-full bg-[#9A3412] text-[#FEF3C7] border-2 border-[#161514] shadow-[4px_4px_0_#FACC15] text-xs sm:text-sm font-black flex items-center gap-2 max-w-full">
          <Flame className="w-4 h-4 text-[#FACC15] fill-[#FACC15] shrink-0" />
          <span className="truncate">{statusBanner}</span>
        </div>
      )}

      {isUltraCompact && latestPicked && (phase === 'waitingNext' || phase === 'complete') && (
        <div className="pointer-events-none absolute top-11 left-1/2 -translate-x-1/2 z-40 animate-stage-in px-7 py-2.5 rounded-full bg-[#F59E0B] border-[3px] border-[#161514] text-[#161514] shadow-[6px_6px_0_#9A3412] flex items-center gap-3 whitespace-nowrap">
          <Flame className="w-6 h-6 text-[#EA4335] fill-[#FEF08A] shrink-0" />
          <div className="text-xl sm:text-2xl font-black">{latestPicked.name}</div>
          {latestPicked.org && (
            <div className="text-xs sm:text-sm font-extrabold text-[#7C2D12]">{latestPicked.org}</div>
          )}
        </div>
      )}

      {/* 종이 공예 아치형 초롱 정원 보드 (10~300명 어떤 인원도 한 화면 100% 자동 맞춤!) */}
      <div
        ref={boardRef}
        className="flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden p-2"
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${fit.cols}, ${fit.cellW}px)`,
            gridAutoRows: `${fit.cellH}px`,
            gap: `${fit.gap}px`,
          }}
        >
          {participants.map((p, idx) => {
            const eligible = isParticipantEligible(event, p);
            const winOrder = awakenedMap.get(p.id);
            const isAwakened = Boolean(winOrder);
            const isCharging = chargingId === p.id;
            const isCurrentLit = litId === p.id;
            const isDirectLit = isCurrentLit || isAwakened || isCharging;
            const isTrailing = !isDirectLit && trailId === p.id;
            const isAlreadyExcluded = !eligible && !isAwakened;
            const isDimmedByReveal =
              isFinalRevealState && !isAwakened && !isCharging && !isCurrentLit;
            const paper = LANTERN_PAPERS[idx % LANTERN_PAPERS.length];

            return (
              <div
                key={p.id}
                ref={(el) => {
                  if (el) itemRefs.current.set(p.id, el);
                  else itemRefs.current.delete(p.id);
                }}
                className={`relative h-full flex flex-col items-center justify-center transition-transform duration-150 select-none ${
                  isAwakened
                    ? isUltraCompact
                      ? 'scale-120 z-30'
                      : 'scale-110 z-30'
                    : isCharging
                    ? 'animate-box-charge z-30'
                    : isCurrentLit
                    ? isUltraCompact
                      ? 'scale-120 z-20 -translate-y-0.5'
                      : 'scale-108 z-20 -translate-y-1'
                    : isTrailing
                    ? 'scale-103 z-10'
                    : isDimmedByReveal
                    ? 'scale-95'
                    : ''
                }`}
              >
                {(isCharging || isAwakened) && (
                  <div className="pointer-events-none absolute -inset-2 rounded-full winner-riso-aura z-0" />
                )}

                {!isUltraCompact && (
                  <div className="flex flex-col items-center -mb-0.5 z-10 shrink-0">
                    <div className="w-3.5 h-2 rounded-t-full border-2 border-[#161514]" />
                    <div
                      style={{
                        backgroundColor: isDirectLit
                          ? '#EA4335'
                          : isAlreadyExcluded
                          ? '#78716C'
                          : paper.cap,
                      }}
                      className="w-8 h-1.5 border-2 border-[#161514]"
                    />
                  </div>
                )}

                <div
                  style={{
                    backgroundColor: isAwakened
                      ? '#FACC15'
                      : isCharging
                      ? '#FB923C'
                      : isCurrentLit
                      ? '#FDE047'
                      : isTrailing
                      ? '#FED7AA'
                      : isAlreadyExcluded || isDimmedByReveal
                      ? undefined
                      : paper.bg,
                    boxShadow: isDirectLit
                      ? '0 4px 0 #EA4335, 0 7px 0 #161514'
                      : isAlreadyExcluded || isDimmedByReveal
                      ? 'none'
                      : fit.isMicro
                      ? '0 1.5px 0 #161514'
                      : '0 3px 0 #161514',
                  }}
                  className={`relative z-10 w-full flex-1 flex flex-col items-center justify-center ${
                    fit.isMicro
                      ? 'rounded-t-[16px] rounded-b-md px-0.5'
                      : isUltraCompact
                      ? 'rounded-t-[22px] rounded-b-lg px-1'
                      : 'rounded-t-[40px] rounded-b-xl px-2'
                  } text-center overflow-hidden transition-colors duration-100 ${
                    isAlreadyExcluded || isDimmedByReveal
                      ? 'riso-hatch-done border-[1.5px] border-dashed border-[#161514]/75'
                      : fit.isMicro
                      ? 'border-[1.5px] border-[#161514]'
                      : 'border-2 border-[#161514]'
                  }`}
                >
                  {!isUltraCompact && !isAlreadyExcluded && !isDimmedByReveal && (
                    <>
                      <div
                        style={{ backgroundColor: isDirectLit ? '#EA580C' : paper.rib }}
                        className="pointer-events-none absolute inset-y-0 left-[20%] w-[1.5px] opacity-55"
                      />
                      <div
                        style={{ backgroundColor: isDirectLit ? '#EA580C' : paper.rib }}
                        className="pointer-events-none absolute inset-y-0 right-[20%] w-[1.5px] opacity-55"
                      />
                    </>
                  )}

                  <div className="relative z-10 flex flex-col items-center w-full">
                    {isAlreadyExcluded ? (
                      !isUltraCompact && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 bg-[#161514] text-[#FACC15] text-[9px] font-black mb-0.5">
                          <Trophy className="w-2.5 h-2.5" />
                          {p.isAbsent ? '불참' : '완료'}
                        </span>
                      )
                    ) : (
                      !isUltraCompact && (
                        <Flame
                          className={`w-4 h-4 mb-0.5 transition-all ${
                            isDirectLit
                              ? 'text-[#EA4335] fill-[#EA4335] scale-125'
                              : 'text-[#D97706] fill-[#FCD34D]'
                          }`}
                        />
                      )
                    )}

                    <div
                      style={{ fontSize: `${fit.nameFontPx}px` }}
                      className={`font-black leading-none truncate w-full ${
                        isAlreadyExcluded
                          ? 'text-[#2D2A27] line-through decoration-[#EA4335] decoration-2'
                          : 'text-[#161514]'
                      }`}
                    >
                      {p.name}
                    </div>
                    {fit.showOrg && (
                      <div
                        style={{ fontSize: `${fit.orgFontPx}px` }}
                        className={`font-extrabold mt-0.5 truncate w-full leading-tight ${
                          isDirectLit
                            ? 'text-[#9A3412]'
                            : isAlreadyExcluded
                            ? 'text-[#4A4641]'
                            : 'text-[#78350F]/85'
                        }`}
                      >
                        {p.org || '참가자'}
                      </div>
                    )}
                  </div>
                </div>

                {!isUltraCompact && (
                  <div className="flex flex-col items-center -mt-0.5 z-10 shrink-0">
                    <div
                      style={{
                        backgroundColor: isDirectLit
                          ? '#161514'
                          : isAlreadyExcluded
                          ? '#78716C'
                          : paper.cap,
                      }}
                      className="w-8 h-1.5 border-2 border-[#161514]"
                    />
                    <div
                      style={{
                        backgroundColor: isDirectLit
                          ? '#EA4335'
                          : isAlreadyExcluded
                          ? '#A8A29E'
                          : paper.tassel,
                      }}
                      className="w-1 h-2.5 rounded-full border border-[#161514]/60"
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 하단 순번 진행 칩 바 */}
      {displayTotal > 1 && (
        <div className="w-full flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t-[3px] border-[#161514]">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {showCompactSlotBar ? (
              <>
                <span className="px-3 py-1 bg-[#9A3412] text-[#FEF3C7] border-2 border-[#161514] text-xs sm:text-sm font-black tabular-nums">
                  점화 {awakenedWinners.length} / {displayTotal}명
                </span>
                {awakenedWinners.slice(-5).map((w, i) => {
                  const realIdx = Math.max(0, awakenedWinners.length - 5) + i;
                  return (
                    <span
                      key={w.id}
                      className="px-2.5 py-1 bg-[#FACC15] text-[#161514] border-2 border-[#161514] text-xs sm:text-sm font-black flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#EA4335]" />
                      <span>
                        {realIdx + 1}. {w.name}
                      </span>
                    </span>
                  );
                })}
              </>
            ) : (
              Array.from({ length: displayTotal }, (_, idx) => {
                const w = awakenedWinners[idx];
                const isNext = !isBusy && idx === awakenedWinners.length;
                return (
                  <span
                    key={idx}
                    className={`px-3 py-1 border-2 border-[#161514] text-xs sm:text-sm font-black flex items-center gap-1.5 ${
                      w
                        ? 'bg-[#EA580C] text-[#FFFFFF] shadow-[2px_2px_0_#161514]'
                        : isNext
                        ? 'bg-[#FACC15] text-[#161514] shadow-[2px_2px_0_#9A3412]'
                        : 'bg-[#FFF7ED] text-[#57341B]'
                    }`}
                  >
                    {w ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#FEF08A]" />
                        <span>
                          {idx + 1}. {w.name}
                        </span>
                      </>
                    ) : (
                      <>
                        <Flame className="w-3.5 h-3.5 text-[#EA580C]" />
                        <span>{isNext ? `${idx + 1}번째 준비` : `${idx + 1}번째 대기`}</span>
                      </>
                    )}
                  </span>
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
        onClick={() => startNextLanternStep(false)}
        variant={isBusy ? 'busy' : 'start'}
        stepBadge={
          displayTotal > 1
            ? isBusy
              ? `${Math.min(awakenedWinners.length + 1, displayTotal)} / ${displayTotal}`
              : `${displayTotal}명 1텀`
            : ''
        }
        label={
          !isBusy
            ? `최후의 등불 추첨 시작 (${displayTotal}명 1텀)`
            : `종이 등불 순차 추첨 중 (${awakenedWinners.length}/${displayTotal})`
        }
      />
    </div>
  );
}
