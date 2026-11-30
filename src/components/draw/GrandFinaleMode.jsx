import React, { useState, useEffect, useRef } from 'react';
import confetti from 'canvas-confetti';
import { Crown, Sparkles, CheckCircle2, Star, Trophy, Users, Flame } from 'lucide-react';
import { pickRandomWinners } from '../../utils/eligibility.js';
import { sound } from '../../utils/sound.js';
import { useRemoteStageCommand } from '../../utils/useRemoteStageCommand.js';
import { getDrawTempoProfile } from '../../utils/stagePerformance.js';
import { GrandStartButton } from '../common/FestiveDecor.jsx';
import { RisoTrophyBadge, GoldCoinFountain } from '../common/HolidayCharacters.jsx';

// 9번째 전용 게임: 대상 피날레 (기당첨자 전원 포함 · 초긴장 5단계 서스펜스 아레나!)
// 1) 전원 고속 스캔 -> 2) TOP 5 서바이벌 1명씩 탈락 -> 3) 최후의 2인 밀당 페이크 대결
// -> 4) 3·2·1 봉인 해제 카운트다운 + 소속 선공개 -> 5) 최종 대상 성함 폭발 공개!
export default function GrandFinaleMode({
  candidates,
  drawCount,
  tempoProfile,
  onComplete,
  isBusy,
  setIsBusy,
}) {
  // idle | scanning | top5 | duel | countdown | orgReveal | reveal | complete
  const [phase, setPhase] = useState('idle');
  const [spotlightPerson, setSpotlightPerson] = useState(null);
  const [topFiveList, setTopFiveList] = useState([]);
  const [eliminatedIds, setEliminatedIds] = useState([]);
  const [topFiveActiveId, setTopFiveActiveId] = useState(null);
  const [duelPair, setDuelPair] = useState([]);
  const [duelActiveIdx, setDuelActiveIdx] = useState(0);
  const [countdownNum, setCountdownNum] = useState(3);
  const [pickedWinners, setPickedWinners] = useState([]);
  const [headline, setHeadline] = useState('');
  const [shaking, setShaking] = useState(false);

  const timersRef = useRef([]);
  const cancelledRef = useRef(false);
  const sessionRef = useRef({ targetTotal: 1, picked: [] });

  const targetCount = Math.max(1, Math.min(drawCount, Math.max(1, candidates.length)));
  const tempo = tempoProfile || getDrawTempoProfile(targetCount);
  const prevWinnersCount = candidates.filter((c) => (c.winCount || 0) > 0 || c.isWinner).length;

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
      sessionRef.current = { targetTotal: targetCount, picked: [] };
      setPickedWinners([]);
      setSpotlightPerson(null);
      setTopFiveList([]);
      setEliminatedIds([]);
      setTopFiveActiveId(null);
      setDuelPair([]);
      setHeadline('');
    }
  }, [targetCount, candidates.length, isBusy, phase]);

  const runSingleGrandStep = (stepIndex, totalGoal) => {
    if (cancelledRef.current) return;
    const pickedIds = new Set(sessionRef.current.picked.map((w) => w.id));
    const availablePool = candidates.filter((c) => !pickedIds.has(c.id));
    if (availablePool.length === 0) {
      setIsBusy(false);
      setPhase('idle');
      return;
    }

    const stepWinner = pickRandomWinners(availablePool, 1)[0];
    const otherPool = availablePool.filter((c) => c.id !== stepWinner.id);
    const decoys = pickRandomWinners(otherPool, Math.min(4, otherPool.length));

    // TOP 5 구성 (참가자가 5명 미만이면 가능한 인원으로 구성)
    const runnerUp = decoys[0] || null;
    const earlyElims = decoys.slice(1); // TOP 5에서 먼저 탈락할 최대 3명
    const top5 = [stepWinner, ...decoys].sort(() => Math.random() - 0.5);
    const pair = runnerUp ? [runnerUp, stepWinner].sort(() => Math.random() - 0.5) : [stepWinner];
    const winnerPairIdx = pair.findIndex((p) => p.id === stepWinner.id);
    const runnerUpPairIdx = pair.length > 1 ? 1 - winnerPairIdx : 0;

    // 1명 단독 대상일 때 시네마틱 점점 짧아지는 피라미드 서스펜스(약 21초: 8.0s -> 5.4s -> 3.9s -> 2.5s -> 1.4s -> 폭발!)
    const scale = totalGoal === 1 ? 1.0 : Math.max(0.42, tempo.scale * 0.85);
    const useTop5Stage = top5.length >= 3 && totalGoal <= 5;

    sound.playArcadeStart();
    setPhase('scanning');
    setTopFiveList([]);
    setEliminatedIds([]);
    setTopFiveActiveId(null);
    setDuelPair([]);
    setHeadline(
      totalGoal > 1
        ? `[대상 ${stepIndex + 1}/${totalGoal}] 기당첨자 포함 전원 ${availablePool.length}명 초고속 스캔!!`
        : `★ GRAND PRIZE · 기당첨자 포함 전원 ${availablePool.length}명 전체 스캔 시작!! ★`
    );

    let timeline = 0;
    let lastId = null;

    // 1단계: 전체 출석 인원(기당첨자 포함) 8.0초 풀 스캔 (초고속 -> 드럼롤 감속 -> 심장박동 빌드업)
    const scanTargetMs = Math.round(8000 * scale);
    const scanIntervals = [];
    let accScan = 0;
    let stepNum = 0;
    while (accScan < scanTargetMs) {
      const progress = accScan / Math.max(1, scanTargetMs);
      let gap;
      if (progress < 0.52) {
        // 0 ~ 4.2초: 폭포수처럼 빠르게 전원 스캔
        gap = Math.round((56 + progress * 46) * scale);
      } else if (progress < 0.8) {
        // 4.2 ~ 6.4초: 드럼롤과 함께 점차 감속
        const sub = (progress - 0.52) / 0.28;
        gap = Math.round((95 + Math.pow(sub, 1.8) * 125) * scale);
      } else {
        // 6.4 ~ 8.0초: 심장박동 쿵·쿵·쿵 쫀쫀한 압축 직전
        const sub = (progress - 0.8) / 0.2;
        gap = Math.round((230 + Math.pow(sub, 1.5) * 150) * scale);
      }
      gap = Math.max(36, gap);
      if (accScan + gap > scanTargetMs && scanIntervals.length > 0) {
        gap = Math.max(40, scanTargetMs - accScan);
      }
      accScan += gap;
      scanIntervals.push({ at: accScan, progress: accScan / scanTargetMs, idx: stepNum++ });
      if (accScan >= scanTargetMs) break;
    }

    let drumTriggered = false;
    let lateHeadlineTriggered = false;
    for (const item of scanIntervals) {
      const fireAt = item.at;
      const isMid = item.progress >= 0.52 && !drumTriggered;
      if (isMid) drumTriggered = true;
      const isLateHeadline = item.progress >= 0.8 && !lateHeadlineTriggered;
      if (isLateHeadline) lateHeadlineTriggered = true;
      const isHeartbeat = item.progress >= 0.8;

      timersRef.current.push(
        setTimeout(() => {
          if (cancelledRef.current) return;
          const filtered =
            availablePool.length > 1 ? availablePool.filter((p) => p.id !== lastId) : availablePool;
          const pick = filtered[Math.floor(Math.random() * filtered.length)] || stepWinner;
          lastId = pick.id;
          setSpotlightPerson(pick);
          if (isMid) {
            sound.playDrumroll(Math.max(1.5, 3.6 * scale));
            setHeadline(`열기가 달아오릅니다!! 전원 ${availablePool.length}명 중 최종 후보 압축 중...`);
          }
          if (isLateHeadline) {
            setHeadline(`잠시 후 최종 후보 TOP ${top5.length}가 공개됩니다!! 두근두근...`);
          }
          if (isHeartbeat) sound.playHeartbeat();
          else sound.playSparkleHop(item.idx);
        }, fireAt)
      );
    }
    timeline = scanTargetMs;

    // 2단계: TOP 5 서바이벌 탈락전 — 약 5.4초 (8초보다 짧아지고, 탈락 간격도 갈수록 쫀쫀하게 압축!)
    if (useTop5Stage) {
      timeline += Math.round(180 * scale);
      timersRef.current.push(
        setTimeout(() => {
          if (cancelledRef.current) return;
          setPhase('top5');
          setTopFiveList(top5);
          setEliminatedIds([]);
          sound.playTargetLockBeep(false);
          setHeadline(`최종 후보 ${top5.length}인 압축!! 최후의 2인이 남을 때까지 서바이벌 탈락전!!`);
        }, timeline)
      );

      // 탈락 라운드별 템포가 점점 짧고 쫀쫀하게 (1차 탈락 2.0초 -> 2차 탈락 1.65초 -> 3차 탈락 1.35초)
      const roundMultipliers = [1.0, 0.82, 0.68];
      let aliveNow = [...top5];
      for (let eIdx = 0; eIdx < earlyElims.length; eIdx++) {
        const toDrop = earlyElims[eIdx];
        const rMul = roundMultipliers[eIdx] ?? 0.65;
        const hops = eIdx === 0 ? 6 : eIdx === 1 ? 5 : 4;
        const aliveSnapshot = [...aliveNow];
        for (let h = 0; h < hops; h++) {
          timeline += Math.round((130 + h * 36) * rMul * scale);
          const hopTarget = aliveSnapshot[h % aliveSnapshot.length];
          timersRef.current.push(
            setTimeout(() => {
              if (cancelledRef.current) return;
              setTopFiveActiveId(hopTarget.id);
              sound.playTick(0.95 + h * 0.1 + eIdx * 0.12);
            }, timeline)
          );
        }

        timeline += Math.round(250 * rMul * scale);
        const remainAfter = aliveNow.length - 1;
        timersRef.current.push(
          setTimeout(() => {
            if (cancelledRef.current) return;
            setTopFiveActiveId(toDrop.id);
            setEliminatedIds((prev) => (prev.includes(toDrop.id) ? prev : [...prev, toDrop.id]));
            sound.playHeartbeat();
            setHeadline(
              remainAfter === 2
                ? `최후의 2인 확정!! [${pair[0].name}] vs [${pair[1].name}]!!`
                : `후보 압축! 생존 ${remainAfter}명 남았습니다!!`
            );
          }, timeline)
        );
        aliveNow = aliveNow.filter((x) => x.id !== toDrop.id);
        timeline += Math.round(360 * rMul * scale);
      }
    }

    // 3단계: 최후의 2인 초대형 핑퐁 밀당 + 페이크 역전 — 약 3.9초 (5.4초보다 더 짧고 쫀쫀!)
    if (pair.length === 2) {
      timeline += Math.round(220 * scale);
      timersRef.current.push(
        setTimeout(() => {
          if (cancelledRef.current) return;
          setPhase('duel');
          setDuelPair(pair);
          sound.playDrumroll(Math.max(1.5, 3.2 * scale));
          setHeadline(`최후의 2인 결승전!! [${pair[0].name}] vs [${pair[1].name}]`);
        }, timeline)
      );

      // 쫀쫀한 핑퐁 교차 (약 2.0초)
      const pingPongSteps = totalGoal === 1 ? 10 : 7;
      for (let s = 0; s < pingPongSteps; s++) {
        const p = s / Math.max(1, pingPongSteps - 1);
        timeline += Math.round((95 + Math.pow(p, 2.2) * 280) * scale);
        const idx = s % 2;
        const isLate = s >= pingPongSteps - 3;
        timersRef.current.push(
          setTimeout(() => {
            if (cancelledRef.current) return;
            setDuelActiveIdx(idx);
            setSpotlightPerson(pair[idx]);
            if (isLate) sound.playHeartbeat();
            else sound.playTargetLockBeep(false);
          }, timeline)
        );
      }

      // 쫄깃한 페이크 멈춤: 준우승자 쪽에 0.72초 딱 멈췄다가...
      timeline += Math.round(480 * scale);
      timersRef.current.push(
        setTimeout(() => {
          if (cancelledRef.current) return;
          setDuelActiveIdx(runnerUpPairIdx);
          setSpotlightPerson(pair[runnerUpPairIdx]);
          sound.playHeartbeat();
          setHeadline(`잠깐... [${pair[runnerUpPairIdx].name}] 님 쪽에서 멈췄나요...?!`);
        }, timeline)
      );

      // ...마지막 순간 극적 역전 점프!
      timeline += Math.round(760 * scale);
      timersRef.current.push(
        setTimeout(() => {
          if (cancelledRef.current) return;
          setDuelActiveIdx(winnerPairIdx);
          setSpotlightPerson(stepWinner);
          sound.playSuspenseSlide();
          sound.playHeartbeat();
          setHeadline(`앗!! 반대편으로 빛이 넘어갔습니다!! 과연 최종 주인공은?!`);
        }, timeline)
      );
    }

    // 4단계: 3 · 2 · 1 황금 볼트 봉인 해제 카운트다운 — 약 2.4초 (3.9초보다 더 짧아지며 3->2->1도 점점 쫀쫀!)
    const countDurations = [
      Math.round((totalGoal === 1 ? 880 : 520) * scale),
      Math.round((totalGoal === 1 ? 780 : 460) * scale),
      Math.round((totalGoal === 1 ? 680 : 420) * scale),
    ];
    timeline += Math.round(520 * scale);
    [3, 2, 1].forEach((num, idx) => {
      const fireAt = timeline;
      const curDur = countDurations[idx];
      timersRef.current.push(
        setTimeout(() => {
          if (cancelledRef.current) return;
          setPhase('countdown');
          setCountdownNum(num);
          setSpotlightPerson(stepWinner);
          sound.playRaceBeep(false);
          if (num === 1) {
            sound.playBoxCharge(Math.max(0.55, curDur / 1000));
          }
          setHeadline(`대상 주인공 공개 ${num}초 전!! 숨을 죽여주세요...`);
        }, fireAt)
      );
      timeline += curDur;
    });

    // 4.5단계: 소속(시·군) 1.35초 선공개 서스펜스!! (가장 짧고 강렬한 마지막 숨 멈춤!)
    const hasOrg = Boolean(String(stepWinner.org || '').trim());
    if (hasOrg && totalGoal <= 3) {
      timersRef.current.push(
        setTimeout(() => {
          if (cancelledRef.current) return;
          setPhase('orgReveal');
          setSpotlightPerson(stepWinner);
          sound.playDrumroll(1.1);
          sound.playSlotStop(3);
          setHeadline(`대상 주인공의 소속은... [${stepWinner.org}]!! 과연 누구일까요?!`);
        }, timeline)
      );
      timeline += Math.round(1350 * scale);
    }

    // 5단계: 최종 대상 주인공 성함 초대형 폭발 공개!!
    timersRef.current.push(
      setTimeout(() => {
        if (cancelledRef.current) return;
        const updatedWinners = [...sessionRef.current.picked, stepWinner];
        sessionRef.current.picked = updatedWinners;
        const isAllDone = updatedWinners.length >= totalGoal || availablePool.length <= 1;

        setPickedWinners(updatedWinners);
        setSpotlightPerson(stepWinner);
        setPhase(isAllDone ? 'complete' : 'reveal');
        setShaking(true);
        timersRef.current.push(setTimeout(() => setShaking(false), 550));

        sound.playTargetLockBeep(true);
        sound.playMagicReveal();
        confetti({
          particleCount: isAllDone ? 180 : 90,
          spread: isAllDone ? 120 : 82,
          colors: ['#FACC15', '#EA4335', '#2563EB', '#0F9D58', '#FFFFFF'],
          origin: { y: 0.48 },
        });

        if (isAllDone) {
          setHeadline(`🏆 GRAND PRIZE 확정!! [${stepWinner.name}] 님 진심으로 축하합니다!!`);
          sound.playCoinShower();
          timersRef.current.push(
            setTimeout(() => {
              if (cancelledRef.current) return;
              const finalResult = [...updatedWinners];
              sessionRef.current = { targetTotal: targetCount, picked: [] };
              setPhase('idle');
              setPickedWinners([]);
              setSpotlightPerson(null);
              setTopFiveList([]);
              setEliminatedIds([]);
              setDuelPair([]);
              setIsBusy(false);
              onComplete(finalResult, 'grand');
            }, tempo.finishHoldMs)
          );
        } else {
          setHeadline(
            `🏆 ${updatedWinners.length}번째 대상 [${stepWinner.name}] 님 확정! 잠시 후 ${
              updatedWinners.length + 1
            }번째 추첨을 이어갑니다...`
          );
          timersRef.current.push(
            setTimeout(() => {
              runSingleGrandStep(stepIndex + 1, totalGoal);
            }, tempo.interStepHoldMs)
          );
        }
      }, timeline)
    );
  };

  const startGrandTerm = () => {
    if (isBusy || candidates.length === 0) return;
    clearTimers();
    cancelledRef.current = false;
    const goal = Math.max(1, Math.min(drawCount, candidates.length));
    sessionRef.current = { targetTotal: goal, picked: [] };
    setPickedWinners([]);
    setIsBusy(true);
    runSingleGrandStep(0, goal);
  };

  useRemoteStageCommand({
    onStart: () => {
      if (!isBusy) startGrandTerm();
    },
  });

  const displayTotal = phase === 'idle' ? targetCount : sessionRef.current.targetTotal;
  const pickedSet = new Set(pickedWinners.map((w) => w.id));
  const wallPreview = candidates.slice(0, 32);

  return (
    <div
      className={`flex flex-col items-center justify-between w-full h-full flex-1 min-h-0 gap-2.5 py-0.5 relative overflow-hidden ${
        shaking ? 'animate-impact-shake' : ''
      }`}
    >
      <GoldCoinFountain active={phase === 'complete' || phase === 'reveal'} />

      {/* 상단: 대상 전용 · 기당첨자 전원 포함 명시 배너 */}
      <div className="shrink-0 w-full flex flex-wrap items-center justify-between gap-2 px-4 py-2 bg-[#161514] text-[#FACC15] border-[3px] border-[#161514] shadow-[5px_5px_0_#EA4335]">
        <div className="flex items-center gap-2 min-w-0">
          <span className="px-2.5 py-0.5 bg-[#EA4335] text-[#FFFFFF] text-xs sm:text-sm font-black shrink-0">
            대상 전용
          </span>
          <span className="text-xs sm:text-base font-black truncate">
            {headline || '제일 큰 상 · 기존 당첨자도 모두 포함된 전원 대상 추첨!'}
          </span>
        </div>
        <div className="flex items-center gap-2 text-xs sm:text-sm font-black text-[#FAF6EE] tabular-nums shrink-0">
          <Users className="w-4 h-4 text-[#FACC15]" />
          <span>전원 {candidates.length}명</span>
          {prevWinnersCount > 0 && (
            <span className="px-2 py-0.5 bg-[#FACC15] text-[#161514] text-[11px] font-black">
              기당첨자 {prevWinnersCount}명 재참전!
            </span>
          )}
        </div>
      </div>

      {/* 중앙: 황금 리소 트로피 스타디움 볼트 */}
      <div className="w-full flex-1 min-h-0 flex flex-col items-center justify-center my-auto">
        <div
          className={`w-full max-w-4xl bg-[#FAF6EE] border-4 border-[#161514] p-4 sm:p-6 relative overflow-hidden transition-all ${
            phase === 'countdown' || phase === 'orgReveal'
              ? 'shadow-[12px_12px_0_#EA4335] scale-[1.01]'
              : phase === 'reveal' || phase === 'complete'
              ? 'bg-[#FACC15] shadow-[12px_12px_0_#EA4335]'
              : 'shadow-[10px_10px_0_#FACC15]'
          }`}
        >
          {/* 상단 스탬프 바 */}
          <div className="flex items-center justify-between mb-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#EA4335] text-[#FFFFFF] border-2 border-[#161514] text-xs font-black tracking-wider">
              <Crown className="w-4 h-4 text-[#FACC15]" />
              GRAND PRIZE ARENA
            </span>
            <span className="px-3 py-1 bg-[#FFFFFF] text-[#161514] border-2 border-[#161514] text-xs font-black tabular-nums">
              {phase === 'top5'
                ? `TOP ${topFiveList.length} 서바이벌`
                : phase === 'duel'
                ? '최후의 2인 결승!!'
                : phase === 'countdown'
                ? `봉인 해제 ${countdownNum}초 전`
                : phase === 'orgReveal'
                ? '소속 선공개!!'
                : displayTotal > 1
                ? `${Math.min(pickedWinners.length + (isBusy ? 1 : 0), displayTotal)} / ${displayTotal}명 선발`
                : '최고의 주인공 1명'}
            </span>
          </div>

          {/* 2단계: TOP 5 서바이벌 탈락전 */}
          {phase === 'top5' && topFiveList.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 py-4">
              {topFiveList.map((person, idx) => {
                const isDropped = eliminatedIds.includes(person.id);
                const isLit = !isDropped && topFiveActiveId === person.id;
                return (
                  <div
                    key={person.id}
                    className={`p-4 border-[3px] border-[#161514] text-center transition-all duration-150 ${
                      isDropped
                        ? 'riso-hatch-done opacity-55 scale-90 border-dashed'
                        : isLit
                        ? 'bg-[#FACC15] scale-108 shadow-[5px_5px_0_#EA4335] z-20'
                        : 'bg-[#FFFFFF] shadow-[4px_4px_0_#161514]'
                    }`}
                  >
                    <div
                      className={`inline-block px-2 py-0.5 text-[10px] font-black mb-2 border border-[#161514] ${
                        isDropped
                          ? 'bg-[#161514] text-[#FCA5A5]'
                          : 'bg-[#2563EB] text-[#FFFFFF]'
                      }`}
                    >
                      {isDropped ? '탈락' : `TOP ${idx + 1}`}
                    </div>
                    <div
                      className={`text-xl sm:text-2xl font-black truncate ${
                        isDropped ? 'text-[#4A4845] line-through decoration-[#EA4335] decoration-2' : 'text-[#161514]'
                      }`}
                    >
                      {person.name}
                    </div>
                    <div className="text-xs font-extrabold text-[#2563EB] truncate mt-1">
                      {person.org || '참가자'}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : phase === 'duel' && duelPair.length === 2 ? (
            /* 3단계: 최후의 2인 결승 밀당 대결 */
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 py-4 relative">
              <div className="hidden sm:flex absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-30 w-14 h-14 rounded-full bg-[#EA4335] text-[#FACC15] border-4 border-[#161514] shadow-[4px_4px_0_#161514] items-center justify-center text-xl font-black">
                VS
              </div>
              {duelPair.map((person, idx) => {
                const isLit = duelActiveIdx === idx;
                return (
                  <div
                    key={person.id}
                    className={`p-7 border-4 border-[#161514] text-center transition-all duration-120 ${
                      isLit
                        ? 'bg-[#FACC15] scale-105 shadow-[8px_8px_0_#EA4335] z-20'
                        : 'bg-[#FFFFFF] opacity-55 scale-95'
                    }`}
                  >
                    <div className="inline-flex items-center gap-1 px-3 py-0.5 bg-[#161514] text-[#FACC15] text-xs font-black mb-2.5">
                      <Star className="w-3.5 h-3.5 fill-current" />
                      FINALIST {idx + 1}
                    </div>
                    <div className="text-4xl sm:text-6xl font-black text-[#161514] leading-tight truncate">
                      {person.name}
                    </div>
                    <div className="text-base sm:text-xl font-extrabold text-[#2563EB] mt-2 truncate">
                      {person.org || '참가자'}
                    </div>
                    {((person.winCount || 0) > 0 || person.isWinner) && (
                      <span className="inline-block mt-2.5 px-2.5 py-0.5 bg-[#0F9D58] text-[#FFFFFF] border border-[#161514] text-xs font-black">
                        ★ 기당첨 재참전
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          ) : phase === 'countdown' ? (
            /* 4단계: 3 · 2 · 1 황금 볼트 봉인 해제 카운트다운! */
            <div className="min-h-[240px] sm:min-h-[270px] border-4 border-[#161514] bg-[#EA4335] text-[#FFFFFF] animate-box-charge flex flex-col items-center justify-center text-center p-6 space-y-2">
              <div className="inline-flex items-center gap-1.5 px-4 py-1 bg-[#161514] text-[#FACC15] border-2 border-[#FACC15] text-sm font-black">
                <Flame className="w-4 h-4 fill-[#FACC15]" />
                <span>대상 봉인 해제 카운트다운</span>
              </div>
              <div className="stage-riso-display text-8xl sm:text-9xl text-[#FACC15] leading-none drop-shadow-[6px_6px_0_#161514]">
                {countdownNum}
              </div>
              <div className="text-base sm:text-xl font-black text-[#FFFFFF] tracking-widest">
                ? ? ? · 과연 최고의 행운 주인공은?!
              </div>
            </div>
          ) : phase === 'orgReveal' ? (
            /* 4.5단계: 소속(지역) 선공개 서스펜스!! */
            <div className="min-h-[240px] sm:min-h-[270px] border-4 border-[#161514] bg-[#2563EB] text-[#FFFFFF] shadow-[8px_8px_0_#161514] flex flex-col items-center justify-center text-center p-6 space-y-3 animate-stage-in">
              <span className="px-4 py-1 bg-[#FACC15] text-[#161514] border-2 border-[#161514] text-sm font-black">
                대상 주인공 소속 선공개!!
              </span>
              <div className="text-4xl sm:text-6xl font-black text-[#FACC15] leading-tight drop-shadow-[4px_4px_0_#161514] break-keep">
                {spotlightPerson?.org}
              </div>
              <div className="text-3xl sm:text-5xl font-black text-[#FFFFFF] tracking-[0.35em] pt-1">
                ? ? ? 님
              </div>
            </div>
          ) : (
            /* 대기 / 고속 스캔 / 최종 대상 폭발 공개 */
            <div
              className={`min-h-[230px] sm:min-h-[270px] border-4 border-[#161514] flex flex-col items-center justify-center text-center p-5 relative ${
                phase === 'reveal' || phase === 'complete'
                  ? 'bg-[#FFFFFF] shadow-[8px_8px_0_#161514] animate-stage-in'
                  : 'bg-[#FFFFFF]'
              }`}
            >
              {phase === 'idle' ? (
                <div className="space-y-3">
                  <RisoTrophyBadge className="w-18 h-18 sm:w-22 sm:h-22 mx-auto" />
                  <div className="stage-riso-display text-3xl sm:text-5xl text-[#161514]">
                    GRAND PRIZE
                  </div>
                  <p className="text-sm sm:text-lg font-extrabold text-[#4A4845]">
                    기존 당첨자({prevWinnersCount}명)까지 모두 포함된{' '}
                    <strong className="text-[#EA4335] underline decoration-2">
                      전원 {candidates.length}명
                    </strong>
                    이 대상에 도전합니다!
                  </p>
                </div>
              ) : (
                <div className="space-y-2 w-full">
                  <div className="flex items-center justify-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1 border-2 border-[#161514] text-xs sm:text-sm font-black ${
                        phase === 'reveal' || phase === 'complete'
                          ? 'bg-[#EA4335] text-[#FFFFFF]'
                          : 'bg-[#2563EB] text-[#FFFFFF]'
                      }`}
                    >
                      <Trophy className="w-4 h-4" />
                      {phase === 'reveal' || phase === 'complete'
                        ? `GRAND WINNER ${String(pickedWinners.length).padStart(2, '0')}`
                        : 'ALL-STAR SCANNING'}
                    </span>
                    {spotlightPerson && ((spotlightPerson.winCount || 0) > 0 || spotlightPerson.isWinner) && (
                      <span className="px-2.5 py-1 bg-[#0F9D58] text-[#FFFFFF] border-2 border-[#161514] text-xs font-black">
                        ★ 기당첨자 재참전!
                      </span>
                    )}
                  </div>

                  <div className="text-5xl sm:text-7xl lg:text-8xl font-black tracking-tight leading-none py-2 truncate text-[#161514]">
                    {spotlightPerson?.name || '...'}
                  </div>
                  <div className="text-lg sm:text-2xl font-extrabold truncate text-[#2563EB]">
                    {spotlightPerson?.org || '참가자'}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 하단: 전원 포함 증명 티켓 월 */}
          <div className="mt-3 pt-2.5 border-t-[3px] border-[#161514]">
            <div className="flex items-center justify-between text-xs font-black text-[#4A4845] mb-1.5">
              <span className="inline-flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-[#EA4335]" />
                참여 명단 (기당첨자 ★ 표기 포함 전원 공정 추첨)
              </span>
              <span className="tabular-nums">총 {candidates.length}명</span>
            </div>
            <div className="flex flex-wrap gap-1.5 max-h-16 overflow-hidden">
              {wallPreview.map((p) => {
                const isPrevWin = (p.winCount || 0) > 0 || p.isWinner;
                const isNowPicked = pickedSet.has(p.id);
                const isCurrentSpot = spotlightPerson?.id === p.id;
                return (
                  <span
                    key={p.id}
                    className={`px-2 py-0.5 border-2 border-[#161514] text-xs font-black transition-colors ${
                      isNowPicked
                        ? 'bg-[#EA4335] text-[#FFFFFF]'
                        : isCurrentSpot
                        ? 'bg-[#FACC15] text-[#161514]'
                        : isPrevWin
                        ? 'bg-[#DCFCE7] text-[#166534]'
                        : 'bg-[#FFFFFF] text-[#161514]'
                    }`}
                  >
                    {isPrevWin ? '★ ' : ''}
                    {p.name}
                  </span>
                );
              })}
              {candidates.length > wallPreview.length && (
                <span className="px-2 py-0.5 bg-[#161514] text-[#FACC15] text-xs font-black tabular-nums">
                  +{candidates.length - wallPreview.length}명 전원 포함
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 하단 순번 진행 칩 바 (다수 대상 선발 시) */}
      {displayTotal > 1 && (
        <div className="shrink-0 w-full flex flex-wrap items-center justify-between gap-2 pt-2 border-t-[3px] border-[#161514]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="px-3 py-1 bg-[#EA4335] text-[#FFFFFF] border-2 border-[#161514] text-xs sm:text-sm font-black tabular-nums">
              대상 확정 {pickedWinners.length} / {displayTotal}명
            </span>
            {pickedWinners.slice(-6).map((w, i) => {
              const realIdx = Math.max(0, pickedWinners.length - 6) + i;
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
          </div>
          <span className="hidden sm:inline text-xs font-black text-[#4A4845]">
            {tempo.label} · 1회 클릭 자동 순차 선발
          </span>
        </div>
      )}

      <GrandStartButton
        disabled={candidates.length === 0}
        onClick={startGrandTerm}
        variant={isBusy ? 'busy' : 'start'}
        isGrandPrize={true}
        stepBadge={
          displayTotal > 1
            ? isBusy
              ? `${Math.min(pickedWinners.length + 1, displayTotal)} / ${displayTotal}`
              : `${displayTotal}명 1텀`
            : 'GRAND'
        }
        label={
          !isBusy
            ? `대상 피날레 시작 (전원 포함 · ${displayTotal}명)`
            : `대상 주인공 순차 추첨 중 (${pickedWinners.length}/${displayTotal})`
        }
      />
    </div>
  );
}
