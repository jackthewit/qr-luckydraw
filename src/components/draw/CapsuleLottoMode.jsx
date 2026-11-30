import React, { useEffect, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { Crown, Sparkles } from 'lucide-react';
import { pickRandomWinners } from '../../utils/eligibility.js';
import { sound } from '../../utils/sound.js';
import { useRemoteStageCommand } from '../../utils/useRemoteStageCommand.js';
import { getDrawTempoProfile, RISO_CONFETTI_COLORS } from '../../utils/stagePerformance.js';
import { GrandStartButton } from '../common/FestiveDecor.jsx';
import { GoldCoinFountain } from '../common/HolidayCharacters.jsx';

// 사계절 팝 토이 캡슐 팔레트 (먹색 윤곽선 + 선명한 원색 투톤 캡슐!)
const CAPSULE_PALETTE = [
  { top: '#EA4335', bottom: '#FFFFFF', hex: '#EA4335' },
  { top: '#2563EB', bottom: '#FFFFFF', hex: '#2563EB' },
  { top: '#0F9D58', bottom: '#FFFFFF', hex: '#0F9D58' },
  { top: '#FACC15', bottom: '#FFFFFF', hex: '#FACC15' },
  { top: '#F97316', bottom: '#FFFFFF', hex: '#F97316' },
  { top: '#E11D48', bottom: '#FFFFFF', hex: '#E11D48' },
];

function evalCubicBezier(p0, p1, p2, p3, t) {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;
  return {
    x: uuu * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + ttt * p3.x,
    y: uuu * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + ttt * p3.y,
  };
}

function drawCapsuleBall(ctx, x, y, r, rot, topColor, bottomColor, label = '') {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);

  ctx.beginPath();
  ctx.arc(0, 0, r, Math.PI, 0);
  ctx.closePath();
  ctx.fillStyle = topColor;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(0, 0, Math.max(2, r), 0, Math.PI);
  ctx.closePath();
  ctx.fillStyle = bottomColor;
  ctx.fill();

  // 선명한 먹색 윤곽선 & 중앙 밴드
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = '#161514';
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-r, 0);
  ctx.lineTo(r, 0);
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = '#161514';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = '#FACC15';
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = '#161514';
  ctx.stroke();

  // 팝 하이라이트
  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.3, -r * 0.38, r * 0.24, r * 0.12, -0.45, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  if (label) {
    ctx.fillStyle = '#161514';
    ctx.font = '900 10px Pretendard, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, x, y + r * 0.56);
  }
}

export default function CapsuleLottoMode({
  candidates,
  drawCount,
  tempoProfile,
  onComplete,
  isBusy,
  setIsBusy,
}) {
  const canvasRef = useRef(null);
  const animRef = useRef(null);
  const timersRef = useRef([]);
  const cancelledRef = useRef(false);

  const machineRef = useRef({
    speedMult: 1,
    crankDeg: 0,
    targetCrankDeg: 0,
    shutterOpen: 0,
    flapAngle: 0,
    activeEjectBalls: [],
  });

  // idle | cranking | mixing | dispensing | revealing | waitingNext
  const [stagePhase, setStagePhase] = useState('idle');
  const [capsules, setCapsules] = useState([]);
  const [coinBurst, setCoinBurst] = useState(false);
  const sessionRef = useRef({ active: false, total: 1, picked: [] });

  const totalTarget = sessionRef.current.active
    ? sessionRef.current.total
    : Math.min(drawCount, Math.max(1, candidates.length));
  const tempo = tempoProfile || getDrawTempoProfile(totalTarget);

  useEffect(() => {
    if (!isBusy && stagePhase === 'idle') {
      sessionRef.current = { active: false, total: 1, picked: [] };
      setCapsules([]);
      setCoinBurst(false);
    }
  }, [candidates.length, drawCount, isBusy, stagePhase]);

  useEffect(() => {
    cancelledRef.current = false;
    return () => {
      cancelledRef.current = true;
      timersRef.current.forEach((t) => clearTimeout(t));
      timersRef.current = [];
    };
  }, []);

  useRemoteStageCommand({
    onStart: () => {
      if (!isBusy) handleDrawBalls(false);
    },
  });

  // 도쿄 팝 토이 가챠 머신 60fps 캔버스 (화이트·코발트·버밀리온·옐로 프로젝터 고대비!)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const W = 380;
    const H = 460;
    const dpr = window.devicePixelRatio || 2;
    canvas.width = W * dpr;
    canvas.height = H * dpr;

    const cx = 178;
    const cy = 160;
    const domeR = 132;

    const confettiDots = Array.from({ length: 28 }, (_, i) => ({
      x: cx + (Math.random() - 0.5) * domeR * 1.5,
      y: cy + (Math.random() - 0.5) * domeR * 1.5,
      r: 2.2 + Math.random() * 2.5,
      vx: (Math.random() - 0.5) * 1.5,
      vy: 0.55 + Math.random() * 1.1,
      color: RISO_CONFETTI_COLORS[i % 4],
    }));

    // 시각 캡슐은 최대 26개 표시 (실제 추첨은 candidates 전체 전원 대상!)
    const visualPool =
      candidates.length <= 26 ? candidates : pickRandomWinners(candidates, 26);
    const balls = (visualPool.length > 0 ? visualPool : [{ name: '?' }]).map((p, i) => {
      const angle = Math.random() * Math.PI * 2;
      const dist = Math.random() * (domeR - 34);
      const pal = CAPSULE_PALETTE[i % CAPSULE_PALETTE.length];
      return {
        x: cx + Math.cos(angle) * dist,
        y: cy + Math.sin(angle) * dist,
        vx: (Math.random() - 0.5) * 4.2,
        vy: (Math.random() - 0.5) * 4.2,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.13,
        r: 20,
        topColor: pal.top,
        bottomColor: pal.bottom,
        label: p.name.slice(0, 3),
      };
    });

    const pStart = { x: cx, y: cy + domeR - 14 };
    const pCtrl1 = { x: cx - 34, y: 342 };
    const pCtrl2 = { x: cx + 22, y: 404 };
    const pDoor = { x: 308, y: 404 };

    const render = (now) => {
      const m = machineRef.current;
      m.crankDeg += (m.targetCrankDeg - m.crankDeg) * 0.14;
      m.flapAngle *= 0.88;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, W, H);

      // 1) 상단 팝 토이 캡 (코발트 + 옐로 손잡이)
      ctx.fillStyle = '#2563EB';
      ctx.strokeStyle = '#161514';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.roundRect(cx - 56, 12, 112, 22, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(cx, 11, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 2) 하단 가챠 머신 바디 (선명한 버밀리온 + 먹색 솔리드 윤곽)
      ctx.fillStyle = '#EA4335';
      ctx.strokeStyle = '#161514';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(cx - 116, 280, 236, 158, 26);
      ctx.fill();
      ctx.stroke();

      // 머신 하단 먹색·옐로 받침대
      ctx.fillStyle = '#161514';
      ctx.beginPath();
      ctx.roundRect(cx - 126, 430, 256, 18, 8);
      ctx.fill();

      // 머신 내부 투명 아크릴 쇼윈도우 (S자 배출 파이프)
      ctx.fillStyle = '#FAF6EE';
      ctx.strokeStyle = '#161514';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(cx - 38, 292, 166, 134, 16);
      ctx.fill();
      ctx.stroke();

      // 투명 S자 배출 파이프
      ctx.save();
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pStart.x, pStart.y + 8);
      ctx.bezierCurveTo(pCtrl1.x, pCtrl1.y, pCtrl2.x, pCtrl2.y, pDoor.x, pDoor.y);
      ctx.lineWidth = 52;
      ctx.strokeStyle = '#161514';
      ctx.stroke();

      ctx.lineWidth = 45;
      ctx.strokeStyle = '#E0ECFF';
      ctx.stroke();

      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.stroke();
      ctx.restore();

      // 좌측 기계식 회전 크랭크 핸들 (선샤인 옐로!)
      const handleCx = cx - 76;
      const handleCy = 358;
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#161514';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(handleCx, handleCy, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.save();
      ctx.translate(handleCx, handleCy);
      ctx.rotate((m.crankDeg * Math.PI) / 180);
      ctx.fillStyle = '#FACC15';
      ctx.strokeStyle = '#161514';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#161514';
      ctx.beginPath();
      ctx.roundRect(-18, -5, 36, 10, 5);
      ctx.fill();
      ctx.restore();

      // 3) 맑은 아크릴 캡슐 돔 내부
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, domeR, 0, Math.PI * 2);
      ctx.clip();

      const bgGrad = ctx.createRadialGradient(cx - 20, cy - 30, 20, cx, cy, domeR);
      bgGrad.addColorStop(0, '#FFFFFF');
      bgGrad.addColorStop(0.7, '#F0F6FF');
      bgGrad.addColorStop(1, '#DBEAFE');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(cx - domeR, cy - domeR, domeR * 2, domeR * 2);

      // 하단 크림 트레이 바닥 & 중앙 배출 깔때기 홀
      ctx.fillStyle = '#FAF6EE';
      ctx.beginPath();
      ctx.ellipse(cx, cy + domeR - 14, domeR * 0.95, 34, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#161514';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.fillStyle = '#161514';
      ctx.beginPath();
      ctx.ellipse(cx, cy + domeR - 12, 26, 11, 0, 0, Math.PI * 2);
      ctx.fill();

      if (m.shutterOpen < 0.98) {
        const shutW = 26 * (1 - m.shutterOpen);
        ctx.fillStyle = '#FACC15';
        ctx.fillRect(cx - 26, cy + domeR - 17, shutW, 10);
        ctx.fillRect(cx + 26 - shutW, cy + domeR - 17, shutW, 10);
      }

      const mult = m.speedMult;
      for (const sf of confettiDots) {
        sf.x += sf.vx * mult;
        sf.y += sf.vy * (mult > 1.5 ? -mult * 0.85 : 1);
        const dx = sf.x - cx;
        const dy = sf.y - cy;
        if (dx * dx + dy * dy > domeR * domeR) {
          sf.x = cx + (Math.random() - 0.5) * domeR;
          sf.y = mult > 1.5 ? cy + domeR * 0.6 : cy - domeR * 0.7;
        }
        ctx.fillStyle = sf.color;
        ctx.globalAlpha = 0.55;
        ctx.beginPath();
        ctx.arc(sf.x, sf.y, sf.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      for (const b of balls) {
        b.vy += 0.09 * mult;
        b.x += b.vx * mult;
        b.y += b.vy * mult;
        b.rot += b.vrot * mult;

        const dx = b.x - cx;
        const dy = b.y - cy;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist + b.r > domeR - 4) {
          const nx = dx / dist;
          const ny = dy / dist;
          b.x = cx + nx * (domeR - 4 - b.r);
          b.y = cy + ny * (domeR - 4 - b.r);
          const dot = b.vx * nx + b.vy * ny;
          b.vx = b.vx - 2 * dot * nx + (Math.random() - 0.5) * 1.2;
          b.vy = b.vy - 2 * dot * ny - (ny > 0.45 ? 2.0 : 0);
        }

        const sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
        if (sp > 9) {
          b.vx = (b.vx / sp) * 9;
          b.vy = (b.vy / sp) * 9;
        }

        drawCapsuleBall(ctx, b.x, b.y, b.r, b.rot, b.topColor, b.bottomColor, b.label);
      }

      ctx.restore();

      // 유리돔 먹색 테두리 & 반사광
      ctx.beginPath();
      ctx.arc(cx, cy, domeR, 0, Math.PI * 2);
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#161514';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx - 38, cy - 38, domeR * 0.52, Math.PI * 1.08, Math.PI * 1.54);
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.stroke();

      // 4) 파이프를 타고 굴러 나와 점프하는 당첨 캡슐 볼 애니메이션
      const remainingEjects = [];
      for (const ej of m.activeEjectBalls) {
        const elapsed = now - ej.startAt;
        if (elapsed < 0) {
          remainingEjects.push(ej);
          continue;
        }
        const t = elapsed / ej.duration;
        if (t > 1) continue;
        remainingEjects.push(ej);

        let bx;
        let by;
        let brot;
        let br = 21;

        if (t < 0.18) {
          const lt = t / 0.18;
          bx = cx + Math.sin(lt * Math.PI * 2) * 8 * (1 - lt);
          by = cy + 40 + (pStart.y - (cy + 40)) * lt;
          brot = lt * 2.5;
        } else if (t < 0.72) {
          const pt = (t - 0.18) / 0.54;
          const easedPt = pt * pt * (3 - 2 * pt);
          const pos = evalCubicBezier(pStart, pCtrl1, pCtrl2, pDoor, easedPt);
          bx = pos.x;
          by = pos.y;
          brot = 2.5 + easedPt * 9.5;
          if (pt > 0.78) {
            m.flapAngle = Math.max(m.flapAngle, -1.15);
          }
        } else {
          const jt = (t - 0.72) / 0.28;
          bx = pDoor.x + jt * 68;
          const bounceArc = Math.abs(Math.sin(jt * Math.PI * 1.5)) * 26 * (1 - jt * 0.45);
          by = pDoor.y + 6 - bounceArc;
          brot = 12 + jt * 5;
          br = 21 + jt * 3;
        }

        drawCapsuleBall(ctx, bx, by, br, brot, ej.topColor, ej.bottomColor, '');
      }
      m.activeEjectBalls = remainingEjects;

      // 5) 우측 배출구 프레임 & 금속 도어 플랩
      ctx.save();
      ctx.fillStyle = '#FACC15';
      ctx.strokeStyle = '#161514';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.roundRect(292, 372, 32, 56, 8);
      ctx.fill();
      ctx.stroke();

      ctx.translate(308, 376);
      ctx.rotate(m.flapAngle);
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#161514';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(-8, 0, 16, 46, 5);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.restore();
      animRef.current = requestAnimationFrame(render);
    };

    animRef.current = requestAnimationFrame(render);
    return () => {
      if (animRef.current) cancelAnimationFrame(animRef.current);
      timersRef.current.forEach((t) => clearTimeout(t));
    };
  }, [candidates]);

  const handleDrawBalls = (isAutoChain = false) => {
    if (cancelledRef.current) return;
    if (!isAutoChain && (isBusy || candidates.length === 0)) return;
    timersRef.current.forEach((t) => clearTimeout(t));
    timersRef.current = [];

    if (!isAutoChain) {
      const goal = Math.min(drawCount, candidates.length);
      sessionRef.current = { active: true, total: goal, picked: [] };
      setCapsules([]);
    }

    const totalGoal = sessionRef.current.total;
    const alreadyPicked = sessionRef.current.picked;
    const alreadyPickedIds = new Set(alreadyPicked.map((w) => w.id));
    const availablePool = candidates.filter((c) => !alreadyPickedIds.has(c.id));
    if (availablePool.length === 0) {
      sessionRef.current = { active: false, total: 1, picked: [] };
      setStagePhase('idle');
      setIsBusy(false);
      return;
    }

    const currentIdx = alreadyPicked.length;
    const stepWinner = pickRandomWinners(availablePool, 1)[0];
    const pal = CAPSULE_PALETTE[currentIdx % CAPSULE_PALETTE.length];
    const scale = tempo.scale;

    setIsBusy(true);
    setCoinBurst(false);

    const m = machineRef.current;

    const crankMs = Math.round(1000 * scale);
    const mixMs = Math.round(1600 * scale);
    const ejectDuration = Math.max(520, Math.round(820 * scale));
    const wobbleDur = Math.max(620, Math.round(1450 * scale));

    setStagePhase('cranking');
    sound.playCrankTurn();
    if (scale >= 0.7) {
      timersRef.current.push(setTimeout(() => sound.playCrankTurn(), Math.round(crankMs * 0.45)));
    }
    m.targetCrankDeg += 720;

    timersRef.current.push(
      setTimeout(() => {
        setStagePhase('mixing');
        m.speedMult = 4.6;
        sound.playSnowSwirl(Math.max(0.8, mixMs / 1000));
        const ticks = Math.max(5, Math.round(10 * scale));
        for (let i = 0; i < ticks; i++) {
          timersRef.current.push(
            setTimeout(() => sound.playTick(0.92 + (i % 4) * 0.14), Math.round((mixMs / ticks) * i))
          );
        }
      }, crankMs)
    );

    const launchAt = crankMs + mixMs;
    const landAt = launchAt + ejectDuration;

    timersRef.current.push(
      setTimeout(() => {
        m.speedMult = 1.75;
        m.shutterOpen = 1;
        setStagePhase('dispensing');
        sound.playBallChuteDrop();
        machineRef.current.activeEjectBalls.push({
          startAt: performance.now(),
          duration: ejectDuration,
          topColor: pal.top,
          bottomColor: pal.bottom,
        });
      }, launchAt)
    );

    timersRef.current.push(
      setTimeout(() => {
        m.speedMult = 1;
        m.shutterOpen = 0;
        setStagePhase('revealing');
        setCapsules((prev) => [
          ...prev,
          { person: stepWinner, colorHex: pal.hex, state: 'popped' },
        ]);
      }, landAt)
    );

    const wobbleStart = landAt + Math.round(220 * scale);
    const crackAt = wobbleStart + wobbleDur - 220;
    const openAt = wobbleStart + wobbleDur;

    timersRef.current.push(
      setTimeout(() => {
        sound.playDrumroll(wobbleDur / 1000);
        setCapsules((prev) =>
          prev.map((c, idx) => (idx === currentIdx ? { ...c, state: 'wobbling' } : c))
        );
      }, wobbleStart)
    );

    timersRef.current.push(
      setTimeout(() => {
        setCapsules((prev) =>
          prev.map((c, idx) => (idx === currentIdx ? { ...c, state: 'cracking' } : c))
        );
      }, crackAt)
    );

    timersRef.current.push(
      setTimeout(() => {
        const updatedPicked = [...sessionRef.current.picked, stepWinner];
        sessionRef.current.picked = updatedPicked;
        const isAllDone = updatedPicked.length >= totalGoal || availablePool.length <= 1;

        sound.playCapsulePopOpen();
        setCapsules((prev) =>
          prev.map((c, idx) => (idx === currentIdx ? { ...c, state: 'opened' } : c))
        );

        confetti({
          particleCount: isAllDone ? 110 : 65,
          spread: isAllDone ? 90 : 70,
          colors: RISO_CONFETTI_COLORS,
          origin: { y: 0.55 },
        });

        if (isAllDone) {
          setCoinBurst(true);
          sound.playCoinShower();
          timersRef.current.push(
            setTimeout(() => {
              if (cancelledRef.current) return;
              const finalResult = [...updatedPicked];
              sessionRef.current = { active: false, total: 1, picked: [] };
              setStagePhase('idle');
              setCapsules([]);
              setCoinBurst(false);
              setIsBusy(false);
              onComplete(finalResult, 'lotto');
            }, tempo.finishHoldMs)
          );
        } else {
          setStagePhase('waitingNext');
          timersRef.current.push(
            setTimeout(() => {
              handleDrawBalls(true);
            }, tempo.interStepHoldMs)
          );
        }
      }, openAt)
    );
  };

  const visibleCapsules = capsules.filter((c) => c.state !== 'waiting');
  const openedCount = capsules.filter((c) => c.state === 'opened').length;

  return (
    <div className="flex flex-col items-center justify-between w-full h-full gap-3 py-1 relative">
      <GoldCoinFountain active={coinBurst} />

      <div className="flex flex-col lg:flex-row items-center justify-between gap-4 xl:gap-8 my-auto w-full">
        {/* 좌측 도쿄 팝 토이 가챠 머신 + 투명 S자 배출 파이프 */}
        <div className="flex flex-col items-center shrink-0">
          <canvas
            ref={canvasRef}
            className="w-[290px] h-[350px] sm:w-[355px] sm:h-[430px] block select-none"
          />
        </div>

        {/* 우측 와이드 팝 캡슐 개봉 스테이션 */}
        <div className="flex-1 w-full rounded-2xl bg-[#FAF6EE] border-[3px] border-[#161514] shadow-[6px_6px_0_#2563EB] p-5 sm:p-6 space-y-4 min-h-[340px] flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b-[3px] border-[#161514] pb-3">
            <span className="text-sm sm:text-base font-black text-[#161514] tabular-nums">
              {stagePhase === 'dispensing'
                ? `${openedCount + 1}번째 팝 캡슐 볼이 파이프를 타고 배출됩니다!`
                : stagePhase === 'waitingNext'
                ? `${openedCount}/${totalTarget}명 오픈 완료! 잠시 후 ${openedCount + 1}번째 캡슐이 배출됩니다...`
                : visibleCapsules.length > 0
                ? `배출된 행운 캡슐 (${openedCount} / ${totalTarget}명 공개)`
                : `팝 캡슐 트레이 (전체 ${candidates.length}명 대상 · 총 ${totalTarget}개)`}
            </span>
            <span className="px-3 py-1 bg-[#EA4335] text-[#FFFFFF] border-2 border-[#161514] text-xs font-black">
              GACHA STATION
            </span>
          </div>

          {visibleCapsules.length > 0 ? (
            <div
              className={`grid gap-4 max-h-[42vh] overflow-y-auto overflow-x-hidden stage-no-scrollbar p-1 my-auto ${
                totalTarget === 1
                  ? 'grid-cols-1 max-w-md mx-auto w-full'
                  : totalTarget === 2
                  ? 'grid-cols-1 sm:grid-cols-2'
                  : totalTarget <= 4
                  ? 'grid-cols-2 xl:grid-cols-4'
                  : 'grid-cols-2 sm:grid-cols-3 xl:grid-cols-5'
              }`}
            >
              {capsules.map((cap, idx) => {
                if (cap.state === 'waiting') return null;

                if (cap.state === 'opened') {
                  return (
                    <div
                      key={cap.person.id}
                      className="animate-stage-in rounded-2xl bg-[#FACC15] border-[3px] border-[#161514] shadow-[5px_5px_0_#EA4335] p-5 text-center text-[#161514] flex flex-col items-center justify-center min-h-[148px]"
                    >
                      <Crown className="w-6 h-6 text-[#EA4335] mb-1.5" />
                      <div className="text-2xl sm:text-3xl font-black w-full leading-tight">
                        {cap.person.name}
                      </div>
                      <div className="text-xs sm:text-sm font-extrabold text-[#991B1B] w-full mt-1">
                        {cap.person.org || '참가자'}
                      </div>
                    </div>
                  );
                }

                const isWobbling = cap.state === 'wobbling';
                const isCracking = cap.state === 'cracking';

                return (
                  <div
                    key={cap.person.id}
                    className={`rounded-2xl bg-[#FFFFFF] border-[3px] border-[#161514] p-5 flex flex-col items-center justify-center min-h-[148px] transition-all ${
                      isWobbling || isCracking
                        ? 'shadow-[5px_5px_0_#FACC15]'
                        : 'shadow-[4px_4px_0_#161514] animate-stage-in'
                    }`}
                  >
                    <div
                      className={`relative w-20 h-20 flex flex-col items-center justify-center ${
                        isWobbling ? 'animate-suspense-wobble' : ''
                      }`}
                    >
                      {isCracking && (
                        <Sparkles className="absolute z-20 w-8 h-8 text-[#EA4335] animate-twinkle-star" />
                      )}
                      <div
                        style={{ backgroundColor: cap.colorHex }}
                        className={`w-20 h-10 rounded-t-full border-[3px] border-[#161514] transition-transform duration-200 ${
                          isCracking ? '-translate-y-3 -rotate-12' : ''
                        }`}
                      />
                      <div
                        className={`w-20 h-2 bg-[#FACC15] border-x-[3px] border-[#161514] z-10 -my-0.5 transition-all duration-150 ${
                          isCracking ? 'opacity-0 scale-x-50' : 'opacity-100'
                        }`}
                      />
                      <div
                        className={`w-20 h-10 rounded-b-full bg-[#FFFFFF] border-[3px] border-[#161514] transition-transform duration-200 ${
                          isCracking ? 'translate-y-3 rotate-12' : ''
                        }`}
                      />
                    </div>
                    <span className="text-xs sm:text-sm font-black text-[#161514] mt-2.5 tabular-nums">
                      {isCracking
                        ? `${idx + 1}번 캡슐 오픈!`
                        : isWobbling
                        ? `${idx + 1}번 캡슐 흔들림!`
                        : `${idx + 1}번 캡슐 도착`}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div
              className={`grid gap-4 my-auto ${
                totalTarget === 1
                  ? 'grid-cols-1 max-w-md mx-auto w-full'
                  : totalTarget === 2
                  ? 'grid-cols-1 sm:grid-cols-2'
                  : totalTarget <= 4
                  ? 'grid-cols-2 xl:grid-cols-4'
                  : 'grid-cols-2 sm:grid-cols-3 xl:grid-cols-5'
              }`}
            >
              {Array.from({ length: Math.min(totalTarget, 10) }, (_, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl bg-[#FFFFFF] border-2 border-dashed border-[#161514]/55 p-5 flex flex-col items-center justify-center min-h-[144px] text-center"
                >
                  <div className="w-13 h-13 rounded-full border-[3px] border-[#161514] bg-[#FAF6EE] flex items-center justify-center text-base font-black text-[#2563EB] tabular-nums">
                    {idx + 1}
                  </div>
                  <span className="text-xs font-extrabold text-[#4A4845] mt-2.5">
                    {idx + 1}번째 캡슐 착지 슬롯
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <GrandStartButton
        disabled={candidates.length === 0}
        onClick={() => handleDrawBalls(false)}
        variant={isBusy ? 'busy' : 'start'}
        stepBadge={
          totalTarget > 1
            ? isBusy
              ? `${Math.min(openedCount + 1, totalTarget)} / ${totalTarget}`
              : `${totalTarget}명 1텀`
            : ''
        }
        label={
          !isBusy
            ? `팝 캡슐 가챠 시작 (${totalTarget}명 1텀)`
            : stagePhase === 'cranking'
            ? '가챠 핸들 회전 중'
            : stagePhase === 'mixing'
            ? '캡슐 회오리 믹싱 중'
            : stagePhase === 'dispensing'
            ? '캡슐 볼 배출 중'
            : `캡슐 순차 개봉 중 (${openedCount}/${totalTarget})`
        }
      />
    </div>
  );
}
