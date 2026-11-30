import React, { useEffect, useRef, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import confetti from 'canvas-confetti';
import { Play, Square, Loader2 } from 'lucide-react';
import { sound } from '../../utils/sound.js';
import { RISO_CONFETTI_COLORS } from '../../utils/stagePerformance.js';

// 리소그래프 스튜디오 상단 4원색 인쇄 등록 바 (산타·전구 갈란드 대체, 프로젝터 초고대비)
export function HolidayGarlandLights() {
  return (
    <div
      className="w-full h-2.5 grid grid-cols-4 border-b-2 border-[#161514] pointer-events-none select-none z-10 relative shrink-0"
      aria-hidden="true"
    >
      <div className="bg-[#EA4335] border-r-2 border-[#161514]" />
      <div className="bg-[#FACC15] border-r-2 border-[#161514]" />
      <div className="bg-[#2563EB] border-r-2 border-[#161514]" />
      <div className="bg-[#0F9D58]" />
    </div>
  );
}

// 기존 호환 export: 프로젝터 투사 시 시선을 방해하지 않도록 불필요한 배경 워터마크 없이 깔끔하게 유지
export function FestiveSnowCanvas() {
  return null;
}

const SPARK_ANGLES = Array.from({ length: 12 }, (_, i) => i * 30);

// 현장 프로젝터·LED 송출 무대용 1/5 크기 원형 리소그래프 물리 시작 버튼
// 직접 클릭·스페이스바·원격 시작 명령 모두 동일한 충격파·리소 잉크 스파크 폭발 발동
export function GrandStartButton({
  onClick,
  disabled = false,
  variant = 'start', // start | stop | busy
  label = '추첨 시작',
  stepBadge = '', // 예: '3 / 10'
  isNextStep = false, // true이면 '다음', false이면 '시작'
  isGrandPrize = false, // 대상 전용 게임 강조
}) {
  const btnRef = useRef(null);
  const lastBurstAtRef = useRef(0);
  const [burstKey, setBurstKey] = useState(0);
  const [burstTone, setBurstTone] = useState('cobalt'); // cobalt | vermilion

  const firePressSpectacle = useCallback((tone = 'cobalt') => {
    const now = Date.now();
    if (now - lastBurstAtRef.current < 160) return;
    lastBurstAtRef.current = now;

    setBurstTone(tone);
    setBurstKey((k) => k + 1);
    sound.playOrbPress(tone === 'vermilion' ? 'ruby' : 'gold');

    if (typeof window === 'undefined') return;
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (prefersReduced || !btnRef.current) return;

    const rect = btnRef.current.getBoundingClientRect();
    const originX = (rect.left + rect.width / 2) / window.innerWidth;
    const originY = (rect.top + rect.height / 2) / window.innerHeight;

    confetti({
      particleCount: 44,
      spread: 360,
      startVelocity: 26,
      decay: 0.88,
      gravity: 0.72,
      ticks: 90,
      scalar: 0.95,
      shapes: ['square', 'circle'],
      colors: RISO_CONFETTI_COLORS,
      origin: { x: originX, y: originY },
    });
  }, []);

  const handleActivate = useCallback(() => {
    if (variant === 'busy' || disabled || !onClick) return;
    firePressSpectacle(variant === 'stop' ? 'vermilion' : 'cobalt');
    onClick();
  }, [variant, disabled, onClick, firePressSpectacle]);

  // 스페이스바 단축키로 누를 때도 원형 버튼 폭발 액션 동일 발동
  useEffect(() => {
    if (variant === 'busy' || disabled || !onClick) return;
    const onKeyDown = (e) => {
      if (e.code !== 'Space') return;
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') return;
      if (document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      handleActivate();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [variant, disabled, onClick, handleActivate]);

  // 관리자가 원격 시작/정지를 눌렀을 때도 무대 원형 버튼이 동일하게 눌리며 폭발
  useEffect(() => {
    const onRemoteAction = (evt) => {
      const action = evt.detail?.action;
      if (action === 'start') {
        firePressSpectacle('cobalt');
      } else if (action === 'stop') {
        firePressSpectacle('vermilion');
      }
    };
    window.addEventListener('luckydraw-game-action', onRemoteAction);
    return () => window.removeEventListener('luckydraw-game-action', onRemoteAction);
  }, [firePressSpectacle]);

  const [portalTarget, setPortalTarget] = useState(null);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      setPortalTarget(document.getElementById('stage-orb-portal-root'));
    }
  }, []);

  const isInteractive = variant !== 'busy' && !disabled;
  const domeClass =
    variant === 'stop'
      ? 'stage-riso-orb-stop'
      : variant === 'busy'
      ? 'stage-riso-orb-busy'
      : 'stage-riso-orb-start';

  const orbNode = (
    <div className="flex flex-col items-center justify-center gap-3 select-none">
      {/* 순번 뱃지 (다수 인원 자동 순차 추첨 시 진행 현황 실시간 스탬프) */}
      {stepBadge && (
        <div
          className={`px-3 py-1 text-xs sm:text-sm font-black tabular-nums tracking-wide border-2 border-[#161514] ${
            isGrandPrize
              ? 'bg-[#EA4335] text-[#FACC15] shadow-[3px_3px_0_#161514]'
              : 'bg-[#161514] text-[#FACC15] shadow-[3px_3px_0_#EA4335]'
          }`}
        >
          {stepBadge}
        </div>
      )}

      <div className="relative flex flex-col items-center justify-center">
        {/* 대기 상태일 때 바깥 펄스 링 (프로젝터에서도 뚜렷한 솔리드 점선 링) */}
        {isInteractive && (
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute -inset-3 rounded-full border-[3px] border-dashed animate-orb-halo ${
              variant === 'stop' ? 'border-[#EA4335]' : 'border-[#2563EB]'
            }`}
          />
        )}

        {/* 눌림 순간 터지는 리소그래프 잉크 충격파·스파크 레이어 */}
        {burstKey > 0 && (
          <div
            key={burstKey}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center justify-center z-30"
          >
            <span
              className={`absolute w-24 h-24 sm:w-28 sm:h-28 rounded-full border-4 animate-orb-wave-1 ${
                burstTone === 'vermilion' ? 'border-[#EA4335]' : 'border-[#2563EB]'
              }`}
            />
            <span className="absolute w-24 h-24 sm:w-28 sm:h-28 rounded-full border-[3px] border-[#FACC15] animate-orb-wave-2" />

            <svg
              viewBox="-100 -100 200 200"
              className="absolute w-40 h-40 sm:w-44 sm:h-44 animate-orb-sparks"
            >
              {SPARK_ANGLES.map((deg, idx) => (
                <g key={deg} transform={`rotate(${deg})`}>
                  <line
                    x1="0"
                    y1="-48"
                    x2="0"
                    y2={idx % 2 === 0 ? '-84' : '-70'}
                    stroke={idx % 3 === 0 ? '#161514' : idx % 3 === 1 ? '#EA4335' : '#2563EB'}
                    strokeWidth={idx % 2 === 0 ? '4' : '2.5'}
                    strokeLinecap="round"
                  />
                  {idx % 2 === 0 && (
                    <rect x="-3.5" y="-93" width="7" height="7" fill="#FACC15" stroke="#161514" strokeWidth="1.5" />
                  )}
                </g>
              ))}
            </svg>
          </div>
        )}

        {/* 본체 원형 물리 푸시 버튼 */}
        <button
          ref={btnRef}
          type="button"
          onClick={handleActivate}
          disabled={!isInteractive}
          aria-label={label}
          title={label}
          className={`stage-orb-btn stage-riso-orb-housing relative z-20 w-24 h-24 sm:w-28 sm:h-28 rounded-full p-2 flex items-center justify-center cursor-pointer disabled:cursor-default transition-opacity ${
            disabled && variant !== 'busy' ? 'opacity-40' : 'opacity-100'
          }`}
        >
          <span
            key={burstKey > 0 ? `strike-${burstKey}` : 'idle'}
            className={`relative w-full h-full rounded-full flex flex-col items-center justify-center gap-0.5 overflow-hidden ${domeClass} ${
              burstKey > 0 ? 'animate-orb-strike' : ''
            }`}
          >
            {variant === 'busy' ? (
              <>
                <Loader2 className="w-6 h-6 sm:w-7 sm:h-7 text-[#2563EB] animate-spin" />
                <span className="text-[11px] sm:text-xs font-black tracking-tight text-[#161514]">
                  추첨중
                </span>
              </>
            ) : variant === 'stop' ? (
              <>
                <Square className="w-5 h-5 sm:w-6 sm:h-6 fill-current" />
                <span className="text-base sm:text-lg font-black tracking-tight leading-none mt-0.5">
                  정지
                </span>
              </>
            ) : (
              <>
                <Play className="w-5 h-5 sm:w-6 sm:h-6 fill-[#FACC15] text-[#FACC15]" />
                <span className="stage-riso-display text-xl sm:text-2xl tracking-tight leading-none mt-0.5">
                  {isNextStep ? '다음' : '시작'}
                </span>
              </>
            )}
          </span>
        </button>
      </div>
    </div>
  );

  if (portalTarget) {
    return createPortal(orbNode, portalTarget);
  }
  return orbNode;
}
