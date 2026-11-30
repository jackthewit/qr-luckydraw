import React, { useEffect, useRef } from 'react';

// 사계절 범용 리소그래프 트로피 엠블럼 (기존 산타·리스 대체, 호환 유지)
export function RisoTrophyBadge({ className = 'w-14 h-14' }) {
  return (
    <svg viewBox="0 0 80 80" className={className} aria-hidden="true">
      <circle cx="42" cy="42" r="32" fill="#2563EB" />
      <circle cx="38" cy="38" r="32" fill="#FACC15" stroke="#161514" strokeWidth="3.5" />
      <path
        d="M26 24 H50 V35 C50 43 44.5 48 38 48 C31.5 48 26 43 26 35 Z"
        fill="#EA4335"
        stroke="#161514"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path
        d="M26 28 H19 C19 36 22 40 26 40 M50 28 H57 C57 36 54 40 50 40"
        fill="none"
        stroke="#161514"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <rect x="34" y="48" width="8" height="7" fill="#161514" />
      <rect x="27" y="54" width="22" height="6" rx="2" fill="#FFFFFF" stroke="#161514" strokeWidth="2.8" />
      <polygon
        points="38,29 39.8,33.2 44.4,33.6 40.9,36.6 42,41.1 38,38.7 34,41.1 35.1,36.6 31.6,33.6 36.2,33.2"
        fill="#FFFFFF"
      />
    </svg>
  );
}

// 사계절 범용 리소 스탬프 마스코트 1 (버밀리온 스타 기하학 엠블럼)
export function SantaMascot({ className = 'w-20 h-20' }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      <rect x="14" y="14" width="76" height="76" rx="18" fill="#2563EB" />
      <rect x="8" y="8" width="76" height="76" rx="18" fill="#FAF6EE" stroke="#161514" strokeWidth="4" />
      <polygon
        points="46,19 53,36 72,38 57,50 62,68 46,58 30,68 35,50 20,38 39,36"
        fill="#EA4335"
        stroke="#161514"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      <circle cx="46" cy="47" r="6" fill="#FACC15" stroke="#161514" strokeWidth="2.5" />
    </svg>
  );
}

// 사계절 범용 리소 스탬프 마스코트 2 (에메랄드·옐로 럭키 클로버/티켓 엠블럼)
export function RudolphMascot({ className = 'w-20 h-20' }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      <circle cx="54" cy="54" r="38" fill="#EA4335" />
      <circle cx="48" cy="48" r="38" fill="#0F9D58" stroke="#161514" strokeWidth="4" />
      <rect x="26" y="34" width="44" height="28" rx="6" fill="#FAF6EE" stroke="#161514" strokeWidth="3.2" />
      <circle cx="26" cy="48" r="5" fill="#0F9D58" stroke="#161514" strokeWidth="2.5" />
      <circle cx="70" cy="48" r="5" fill="#0F9D58" stroke="#161514" strokeWidth="2.5" />
      <text
        x="48"
        y="54"
        textAnchor="middle"
        fill="#161514"
        fontSize="16"
        fontWeight="900"
        fontFamily="Pretendard, sans-serif"
      >
        LUCKY
      </text>
    </svg>
  );
}

export function HolidayWreathBadge({ className = 'w-14 h-14' }) {
  return <RisoTrophyBadge className={className} />;
}

// 리소그래프 4원색 팝 슬롯 심볼 아이콘 (7, 벨, 트로피 박스, 별)
export function SlotSymbolBadge({ type = 'seven', className = 'w-11 h-11' }) {
  if (type === 'seven') {
    return (
      <svg viewBox="0 0 56 56" className={className} aria-hidden="true">
        <circle cx="29" cy="29" r="23" fill="#161514" />
        <circle cx="26" cy="26" r="23" fill="#EA4335" stroke="#161514" strokeWidth="3" />
        <text
          x="26"
          y="37"
          textAnchor="middle"
          fill="#FACC15"
          stroke="#161514"
          strokeWidth="1.5"
          fontSize="31"
          fontWeight="900"
          fontFamily="Pretendard, sans-serif"
        >
          7
        </text>
      </svg>
    );
  }
  if (type === 'bell') {
    return (
      <svg viewBox="0 0 56 56" className={className} aria-hidden="true">
        <circle cx="29" cy="29" r="23" fill="#161514" />
        <circle cx="26" cy="26" r="23" fill="#0F9D58" stroke="#161514" strokeWidth="3" />
        <path
          d="M17 33 C17 18, 35 18, 35 33 L39 38 L13 38 Z"
          fill="#FACC15"
          stroke="#161514"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <circle cx="26" cy="40" r="4" fill="#EA4335" stroke="#161514" strokeWidth="2" />
      </svg>
    );
  }
  if (type === 'gift') {
    return (
      <svg viewBox="0 0 56 56" className={className} aria-hidden="true">
        <circle cx="29" cy="29" r="23" fill="#161514" />
        <circle cx="26" cy="26" r="23" fill="#2563EB" stroke="#161514" strokeWidth="3" />
        <rect x="14" y="22" width="24" height="19" rx="2.5" fill="#FAF6EE" stroke="#161514" strokeWidth="2.4" />
        <rect x="12" y="17" width="28" height="6.5" rx="2" fill="#FACC15" stroke="#161514" strokeWidth="2.2" />
        <rect x="23" y="17" width="6" height="24" fill="#EA4335" stroke="#161514" strokeWidth="1.6" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 56 56" className={className} aria-hidden="true">
      <circle cx="29" cy="29" r="23" fill="#161514" />
      <circle cx="26" cy="26" r="23" fill="#FACC15" stroke="#161514" strokeWidth="3" />
      <polygon
        points="26,10 31,20 42,21 34,29 36,40 26,34 16,40 18,29 10,21 21,20"
        fill="#FFFFFF"
        stroke="#161514"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// 60fps 리소그래프 4원색 코인 & 페이퍼 칩 분수 (프로젝터 고대비!)
export function GoldCoinFountain({ active = false }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = (canvas.width = canvas.offsetWidth * 2);
    const h = (canvas.height = canvas.offsetHeight * 2);
    ctx.scale(2, 2);
    const logicalW = w / 2;
    const logicalH = h / 2;

    const palette = ['#FACC15', '#EA4335', '#2563EB', '#0F9D58'];
    const chips = Array.from({ length: 50 }, (_, i) => ({
      x: logicalW * 0.5 + (Math.random() - 0.5) * 180,
      y: logicalH + 10 + (i % 8) * 18,
      vx: (Math.random() - 0.5) * 10,
      vy: -(9.8 + Math.random() * 8.5),
      r: 8 + Math.random() * 6,
      spin: Math.random() * Math.PI * 2,
      vspin: 0.14 + Math.random() * 0.18,
      color: palette[i % palette.length],
      isSquare: i % 3 === 0,
    }));

    let animId;
    const step = () => {
      ctx.clearRect(0, 0, logicalW, logicalH);
      let alive = false;
      for (const c of chips) {
        c.vy += 0.34;
        c.x += c.vx;
        c.y += c.vy;
        c.spin += c.vspin;
        if (c.y < logicalH + 40) alive = true;

        const scaleX = Math.max(0.24, Math.abs(Math.cos(c.spin)));
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(c.spin * 0.5);
        ctx.scale(scaleX, 1);

        ctx.fillStyle = c.color;
        ctx.strokeStyle = '#161514';
        ctx.lineWidth = 2;

        if (c.isSquare) {
          ctx.fillRect(-c.r, -c.r * 0.75, c.r * 2, c.r * 1.5);
          ctx.strokeRect(-c.r, -c.r * 0.75, c.r * 2, c.r * 1.5);
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, c.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }
      if (alive) animId = requestAnimationFrame(step);
    };

    animId = requestAnimationFrame(step);
    return () => {
      if (animId) cancelAnimationFrame(animId);
    };
  }, [active]);

  if (!active) return null;
  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 w-full h-full pointer-events-none z-40"
      aria-hidden="true"
    />
  );
}
