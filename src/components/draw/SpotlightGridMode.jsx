import React, { useState, useEffect, useRef } from 'react';
import confetti from 'canvas-confetti';
import { Trophy, Sparkles, Crown, CheckCircle2 } from 'lucide-react';
import { pickRandomWinners, isParticipantEligible } from '../../utils/eligibility.js';
import { sound } from '../../utils/sound.js';
import { useRemoteStageCommand } from '../../utils/useRemoteStageCommand.js';
import { getDrawTempoProfile, RISO_CONFETTI_COLORS } from '../../utils/stagePerformance.js';
import { useAutoFitGrid } from '../../utils/useAutoFitGrid.js';
import { GrandStartButton } from '../common/FestiveDecor.jsx';
import { GoldCoinFountain } from '../common/HolidayCharacters.jsx';

// 프로젝터 초고대비 팝 아트 선물상자 팔레트 (크림·화이트 캔버스 위 선명한 원색 리본 상자!)
const POP_BOX_THEMES = [
  { body: '#FFE4E0', lid: '#EA4335', ribbon: '#FACC15', text: '#161514', sub: '#991B1B' },
  { body: '#E0ECFF', lid: '#2563EB', ribbon: '#FACC15', text: '#161514', sub: '#1E40AF' },
  { body: '#DCFCE7', lid: '#0F9D58', ribbon: '#EA4335', text: '#161514', sub: '#166534' },
  { body: '#FEF9C3', lid: '#F59E0B', ribbon: '#2563EB', text: '#161514', sub: '#92400E' },
  { body: '#FCE7F3', lid: '#E11D48', ribbon: '#0F9D58', text: '#161514', sub: '#9F1239' },
];

function FourPointStar({ className = 'w-5 h-5' }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M12 1 L15 9 L23 12 L15 15 L12 23 L9 15 L1 12 L9 9 Z"
        fill="#FACC15"
        stroke="#161514"
        strokeWidth="1.8"
      />
    </svg>
  );
}

function getDensityProfile(count) {
  if (count <= 20) return 'spacious';
  if (count <= 48) return 'medium';
  if (count <= 96) return 'compact';
  return 'dense';
}

export default function SpotlightGridMode({
  event,
  participants,
  candidates,
  drawCount,
  tempoProfile,
  onComplete,
  isBusy,
  setIsBusy,
}) {
  // idle | rolling | charging | waitingNext | locked
  const [phase, setPhase] = useState('idle');
  const [activeId, setActiveId] = useState(null);
  const [trailId, setTrailId] = useState(null);
  const [chargingId, setChargingId] = useState(null);
  const [openedWinners, setOpenedWinners] = useState([]);
  const [latestPicked, setLatestPicked] = useState(null);
  const [bannerText, setBannerText] = useState('');
  const [shaking, setShaking] = useState(false);

  const timersRef = useRef([]);
  const boardRef = useRef(null);
  const cancelledRef = useRef(false);
  const prevActiveRef = useRef(null);
  const itemRefs = useRef(new Map());
  const sessionRef = useRef({ targetTotal: 1, pickedWinners: [] });

  const targetCount = Math.max(1, Math.min(drawCount, Math.max(1, candidates.length)));
  const tempo = tempoProfile || getDrawTempoProfile(targetCount);
  const fit = useAutoFitGrid(boardRef, participants.length, {
    aspect: 1.35,
    paddingX: 12,
    paddingY: 12,
    maxCols: 22,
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
      setOpenedWinners([]);
      setLatestPicked(null);
      setActiveId(null);
      setTrailId(null);
      setChargingId(null);
      setBannerText('');
      prevActiveRef.current = null;
    }
  }, [targetCount, candidates.length, isBusy, phase]);

  const focusSingleBox = (person, autoScroll = false) => {
    const prev = prevActiveRef.current;
    prevActiveRef.current = person.id;
    setActiveId(person.id);
    if (prev && prev !== person.id) {
      setTrailId(prev);
      const t = setTimeout(() => {
        setTrailId((cur) => (cur === prev ? null : cur));
      }, 240);
      timersRef.current.push(t);
    }
    if (autoScroll) {
      itemRefs.current.get(person.id)?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
    }
  };

  // 버튼 1회 클릭으로 전체 참가 가능 인원에서 1~20명 서스펜스 있게 자동 순차 선발 (1텀)
  const startNextBoxStep = (isAutoChain = false) => {
    if (cancelledRef.current) return;
    if (!isAutoChain && (isBusy || candidates.length === 0)) return;
    clearTimers();

    if (!isAutoChain) {
      sessionRef.current = { targetTotal: targetCount, pickedWinners: [] };
      setOpenedWinners([]);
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
    setBannerText(
      totalGoal > 1
        ? `[${currentOrder}/${totalGoal}번째 선물] 팝 선물상자를 하나씩 탐색합니다!`
        : '행운의 선물상자를 하나씩 탐색하고 있습니다!'
    );

    let timeline = 0;
    let lastPickedId = null;

    // 1) 고속 1개씩 롤링
    for (let i = 0; i < tempo.fastSteps; i++) {
      timeline += Math.round((68 + i * 2.2) * scale);
      const stepIdx = i;
      timersRef.current.push(
        setTimeout(() => {
          const filtered =
            availablePool.length > 1
              ? availablePool.filter((p) => p.id !== lastPickedId)
              : availablePool;
          const pick = filtered[Math.floor(Math.random() * filtered.length)] || stepWinner;
          lastPickedId = pick.id;
          focusSingleBox(pick, false);
          sound.playSparkleHop(stepIdx);
          setBannerText(
            `${totalGoal > 1 ? `[${currentOrder}/${totalGoal}] ` : ''}탐색 중 · ${pick.name}${
              pick.org ? ` (${pick.org})` : ''
            }`
          );
        }, timeline)
      );
    }

    // 2) 감속 롤링
    timersRef.current.push(
      setTimeout(() => {
        sound.playDrumroll(Math.max(0.9, 2.2 * scale));
      }, timeline)
    );

    for (let s = 0; s < tempo.slowSteps; s++) {
      const p = s / Math.max(1, tempo.slowSteps);
      timeline += Math.round((155 + Math.pow(p, 2.2) * 440) * scale);
      const isHeartbeat = s >= tempo.slowSteps - 4;
      timersRef.current.push(
        setTimeout(() => {
          const poolForSlow = decoys.length > 0 ? [...decoys, stepWinner] : availablePool;
          const filtered =
            poolForSlow.length > 1
              ? poolForSlow.filter((x) => x.id !== lastPickedId)
              : poolForSlow;
          const pick = filtered[Math.floor(Math.random() * filtered.length)] || stepWinner;
          lastPickedId = pick.id;
          focusSingleBox(pick, true);
          if (isHeartbeat) sound.playHeartbeat();
          else sound.playSparkleHop(s);
          setBannerText(`속도가 줄어듭니다... [${pick.name}] 님의 선물상자?!`);
        }, timeline)
      );
    }

    // 3) 페이크 밀당 (1명=2회, 2~5명=1회, 6명+=생략해 스피디 진행)
    for (let f = 0; f < Math.min(tempo.fakeCount, decoys.length); f++) {
      const fakePerson = decoys[f];
      timeline += Math.round((720 + f * 120) * scale);
      const fakeIdx = f;
      timersRef.current.push(
        setTimeout(() => {
          focusSingleBox(fakePerson, true);
          if (fakeIdx > 0) sound.playSuspenseSlide();
          sound.playHeartbeat();
          setBannerText(
            fakeIdx === 0
              ? `잠깐... [${fakePerson.name}] 님 상자에서 멈추나요...?!`
              : `앗!! 스쳐 지나갔습니다!! [${fakePerson.name}] 님 상자...?!`
          );
        }, timeline)
      );
    }

    // 4) 최후의 1개 상자 락온 차징
    timeline += Math.round(760 * scale);
    const chargeMs = tempo.chargeMs;
    timersRef.current.push(
      setTimeout(() => {
        setPhase('charging');
        setChargingId(stepWinner.id);
        focusSingleBox(stepWinner, true);
        sound.playSuspenseSlide();
        sound.playBoxCharge(chargeMs / 1000);
        setBannerText(`최후의 선물상자 확정!! [${stepWinner.name}] 님의 상자가 열립니다!!`);
      }, timeline)
    );

    // 5) 뚜껑 폭발 오픈
    timeline += chargeMs;
    timersRef.current.push(
      setTimeout(() => {
        const updatedWinners = [...sessionRef.current.pickedWinners, stepWinner];
        sessionRef.current.pickedWinners = updatedWinners;
        const isAllDone = updatedWinners.length >= totalGoal || availablePool.length <= 1;

        setChargingId(null);
        setOpenedWinners(updatedWinners);
        setLatestPicked(stepWinner);
        setActiveId(stepWinner.id);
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
          setPhase('locked');
          setBannerText(`축하합니다!! 총 ${updatedWinners.length}명의 행운 선물상자가 모두 열렸습니다!!`);
          sound.playCoinShower();
          const doneTimer = setTimeout(() => {
            if (cancelledRef.current) return;
            const finalResult = [...updatedWinners];
            sessionRef.current = { targetTotal: targetCount, pickedWinners: [] };
            setPhase('idle');
            setOpenedWinners([]);
            setLatestPicked(null);
            setActiveId(null);
            setChargingId(null);
            setIsBusy(false);
            onComplete(finalResult, 'spotlight');
          }, tempo.finishHoldMs);
          timersRef.current.push(doneTimer);
        } else {
          setPhase('waitingNext');
          setBannerText(
            `${updatedWinners.length}/${totalGoal}번째 당첨 [${stepWinner.name}] 님 확정! 잠시 후 ${
              updatedWinners.length + 1
            }번째 상자가 열립니다...`
          );
          const nextTimer = setTimeout(() => {
            startNextBoxStep(true);
          }, tempo.interStepHoldMs);
          timersRef.current.push(nextTimer);
        }
      }, timeline)
    );
  };

  useRemoteStageCommand({
    onStart: () => {
      if (!isBusy) startNextBoxStep();
    },
  });

  const displayTotal = phase === 'idle' ? targetCount : sessionRef.current.targetTotal;
  const openedMap = new Map(openedWinners.map((w, idx) => [w.id, idx + 1]));
  const isFinalRevealState = phase === 'charging' || phase === 'locked' || phase === 'waitingNext';
  const isUltraCompact = fit.isCompact;
  const showCompactSlotBar = displayTotal > 6;

  return (
    <div
      className={`flex flex-col items-center justify-between w-full h-full flex-1 min-h-0 gap-2 py-0.5 relative overflow-hidden ${
        shaking ? 'animate-impact-shake' : ''
      }`}
    >
      <GoldCoinFountain active={phase === 'locked'} />

      {bannerText && (
        <div className="shrink-0 px-5 py-1 bg-[#161514] text-[#FACC15] border-2 border-[#161514] shadow-[4px_4px_0_#EA4335] text-xs sm:text-sm font-black flex items-center gap-2 max-w-full">
          <Sparkles className="w-4 h-4 text-[#FACC15] shrink-0" />
          <span className="truncate">{bannerText}</span>
        </div>
      )}

      {/* 고밀도(50~300명)일 때 방금 뽑힌 당첨자 대형 스포트라이트 오버레이 */}
      {isUltraCompact && latestPicked && (phase === 'waitingNext' || phase === 'locked') && (
        <div className="pointer-events-none absolute top-11 left-1/2 -translate-x-1/2 z-40 animate-stage-in px-7 py-2.5 bg-[#FACC15] border-[3px] border-[#161514] text-[#161514] shadow-[6px_6px_0_#EA4335] flex items-center gap-3 whitespace-nowrap">
          <Crown className="w-6 h-6 text-[#EA4335] shrink-0" />
          <div className="text-xl sm:text-2xl font-black">{latestPicked.name}</div>
          {latestPicked.org && (
            <div className="text-xs sm:text-sm font-extrabold text-[#161514]/80">{latestPicked.org}</div>
          )}
        </div>
      )}

      {/* 각진 팝 아트 리본 선물상자 그리드 (10~300명 어떤 인원도 한 화면 100% 자동 맞춤!) */}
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
            const openedOrder = openedMap.get(p.id);
            const isOpenedWinner = Boolean(openedOrder);
            const isCharging = chargingId === p.id;
            const isCurrentRoll = activeId === p.id;
            const isDirectLit = isCurrentRoll || isOpenedWinner || isCharging;
            const isTrailing = !isDirectLit && trailId === p.id;
            const isAlreadyExcluded = !eligible && !isOpenedWinner;
            const isDimmedByFinal =
              isFinalRevealState && !isOpenedWinner && !isCharging && !isCurrentRoll;
            const boxStyle = POP_BOX_THEMES[idx % POP_BOX_THEMES.length];

            return (
              <div
                key={p.id}
                ref={(el) => {
                  if (el) itemRefs.current.set(p.id, el);
                  else itemRefs.current.delete(p.id);
                }}
                className={`relative h-full flex flex-col justify-end transition-transform duration-150 select-none ${
                  isOpenedWinner
                    ? isUltraCompact
                      ? 'scale-120 z-30'
                      : 'scale-110 z-30'
                    : isCharging
                    ? 'animate-box-charge z-30'
                    : isCurrentRoll
                    ? isUltraCompact
                      ? 'scale-120 z-20 -translate-y-0.5'
                      : 'scale-108 z-20 -translate-y-1'
                    : isTrailing
                    ? 'scale-103 z-10'
                    : isDimmedByFinal
                    ? 'scale-95'
                    : ''
                }`}
              >
                {(isCharging || isOpenedWinner) && (
                  <div className="pointer-events-none absolute -inset-2 rounded-full winner-riso-aura z-0" />
                )}

                {(isDirectLit || isTrailing) && !isUltraCompact && (
                  <>
                    <FourPointStar className="pointer-events-none absolute -top-1 -left-1.5 w-4 h-4 z-30 animate-twinkle-star" />
                    <FourPointStar className="pointer-events-none absolute top-2 -right-1.5 w-3.5 h-3.5 z-30 animate-twinkle-star" />
                  </>
                )}

                {/* 선물상자 리본 + 뚜껑 */}
                <div
                  className={`relative z-10 shrink-0 transition-transform duration-300 ${
                    isOpenedWinner
                      ? isUltraCompact
                        ? '-translate-y-2 -rotate-12'
                        : '-translate-y-4 -rotate-14'
                      : ''
                  }`}
                >
                  {!isUltraCompact && (
                    <div className="flex items-center justify-center -mb-1">
                      <span
                        style={{
                          backgroundColor: isDirectLit
                            ? '#EA4335'
                            : isAlreadyExcluded
                            ? '#D6D0C4'
                            : boxStyle.ribbon,
                        }}
                        className="w-3.5 h-2 rounded-full -rotate-12 border-2 border-[#161514]"
                      />
                      <span className="w-2.5 h-2.5 rounded-full bg-[#FFFFFF] border-2 border-[#161514] -mx-1 z-10" />
                      <span
                        style={{
                          backgroundColor: isDirectLit
                            ? '#EA4335'
                            : isAlreadyExcluded
                            ? '#D6D0C4'
                            : boxStyle.ribbon,
                        }}
                        className="w-3.5 h-2 rounded-full rotate-12 border-2 border-[#161514]"
                      />
                    </div>
                  )}
                  <div
                    style={{
                      backgroundColor: isDirectLit
                        ? '#EA4335'
                        : isTrailing
                        ? '#2563EB'
                        : isAlreadyExcluded || isDimmedByFinal
                        ? '#D6D0C4'
                        : boxStyle.lid,
                    }}
                    className={`${
                      fit.isMicro ? 'h-1.5' : isUltraCompact ? 'h-2' : 'h-3.5 mx-[-2px]'
                    } border-[1.5px] sm:border-2 border-[#161514] transition-colors duration-100`}
                  />
                </div>

                {/* 각진 팝 선물상자 본체 (글씨 가독성을 방해하는 중앙 십자 리본 제거 · 깨끗한 단색 배경) */}
                <div
                  style={{
                    backgroundColor: isDirectLit
                      ? '#FACC15'
                      : isTrailing
                      ? '#DBEAFE'
                      : isAlreadyExcluded || isDimmedByFinal
                      ? undefined
                      : boxStyle.body,
                    boxShadow: isDirectLit
                      ? '4px 4px 0 #EA4335, 6px 6px 0 #161514'
                      : isAlreadyExcluded || isDimmedByFinal
                      ? 'none'
                      : fit.isMicro
                      ? '1.5px 1.5px 0 #161514'
                      : '3px 3px 0 #161514',
                  }}
                  className={`relative z-10 flex-1 flex flex-col items-center justify-center px-1.5 text-center overflow-hidden transition-colors duration-100 ${
                    isAlreadyExcluded || isDimmedByFinal
                      ? 'riso-hatch-done border-[1.5px] border-dashed border-[#161514]/75'
                      : fit.isMicro
                      ? 'border-[1.5px] border-[#161514]'
                      : 'border-2 border-[#161514]'
                  }`}
                >
                  <div className="relative z-10 w-full">
                    {isAlreadyExcluded && !isUltraCompact && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 bg-[#161514] text-[#FACC15] text-[10px] font-black mb-1">
                        <Trophy className="w-2.5 h-2.5" />
                        {p.isAbsent ? '불참' : '완료'}
                      </span>
                    )}
                    <div
                      style={{ fontSize: `${fit.nameFontPx}px` }}
                      className={`font-black leading-tight truncate w-full ${
                        isAlreadyExcluded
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
                          color: isDirectLit
                            ? '#991B1B'
                            : isAlreadyExcluded
                            ? '#4A4641'
                            : boxStyle.sub,
                        }}
                        className="font-extrabold mt-1 truncate w-full leading-tight"
                      >
                        {p.org || '참가자'}
                      </div>
                    )}
                  </div>
                </div>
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
                <div className="px-3 py-1 bg-[#161514] text-[#FACC15] border-2 border-[#161514] text-xs sm:text-sm font-black tabular-nums">
                  선발 {openedWinners.length} / {displayTotal}명
                </div>
                {openedWinners.slice(-5).map((picked, i) => {
                  const realIdx = Math.max(0, openedWinners.length - 5) + i;
                  return (
                    <div
                      key={picked.id}
                      className="px-2.5 py-1 bg-[#FACC15] text-[#161514] border-2 border-[#161514] text-xs sm:text-sm font-black flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#EA4335] shrink-0" />
                      <span>
                        {realIdx + 1}. {picked.name}
                      </span>
                    </div>
                  );
                })}
              </>
            ) : (
              Array.from({ length: displayTotal }, (_, idx) => {
                const picked = openedWinners[idx];
                const isNextTurn = !isBusy && idx === openedWinners.length;
                return (
                  <div
                    key={idx}
                    className={`px-3 py-1 border-2 border-[#161514] flex items-center gap-1.5 text-xs sm:text-sm font-black transition-all ${
                      picked
                        ? 'bg-[#0F9D58] text-[#FFFFFF] shadow-[2px_2px_0_#161514]'
                        : isNextTurn
                        ? 'bg-[#FACC15] text-[#161514] shadow-[2px_2px_0_#EA4335]'
                        : 'bg-[#FAF6EE] text-[#3B3834]'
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
                        <span>{isNextTurn ? `${idx + 1}번째 준비` : `${idx + 1}번째 대기`}</span>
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
        onClick={() => startNextBoxStep(false)}
        variant={isBusy ? 'busy' : 'start'}
        stepBadge={
          displayTotal > 1
            ? isBusy
              ? `${Math.min(openedWinners.length + 1, displayTotal)} / ${displayTotal}`
              : `${displayTotal}명 1텀`
            : ''
        }
        label={
          !isBusy
            ? `선물상자 서바이벌 시작 (${displayTotal}명 1텀)`
            : `선물상자 순차 추첨 중 (${openedWinners.length}/${displayTotal})`
        }
      />
    </div>
  );
}
