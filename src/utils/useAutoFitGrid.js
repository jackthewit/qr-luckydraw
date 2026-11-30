import { useState, useEffect } from 'react';

/**
 * 컨테이너의 실제 가로×세로 픽셀 크기를 ResizeObserver로 측정해
 * 참가자 수(itemCount)가 10명이든 160명이든 300명이든
 * 단 한 명도 스크롤/잘림 없이 한 화면에 가장 크게 채워지는
 * 최적의 (cols, rows, cellW, cellH, gap, fontSize)를 계산한다.
 */
export function useAutoFitGrid(containerRef, itemCount, options = {}) {
  const {
    aspect = 1.0, // cellW / cellH 목표 비율 (정원형 1.0, 선물상자 1.35, 초롱 1.15)
    minGap = 4,
    maxGap = 14,
    maxCols = 28,
    paddingX = 12,
    paddingY = 12,
  } = options;

  const [box, setBox] = useState({ width: 1080, height: 540 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 40 && rect.height > 40) {
        setBox((prev) =>
          Math.abs(prev.width - rect.width) > 2 || Math.abs(prev.height - rect.height) > 2
            ? { width: rect.width, height: rect.height }
            : prev
        );
      }
    };

    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    window.addEventListener('resize', update);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [containerRef]);

  const count = Math.max(1, itemCount || 1);
  const availW = Math.max(200, box.width - paddingX * 2);
  const availH = Math.max(160, box.height - paddingY * 2);

  // 인원이 많을수록 간격을 촘촘히 줄여 셀 면적 최대화
  const gap =
    count <= 20 ? maxGap : count <= 50 ? 10 : count <= 100 ? 7 : count <= 180 ? 5 : minGap;

  let best = {
    cols: 1,
    rows: count,
    cellW: availW,
    cellH: availH / count,
    score: 0,
  };

  const upperCols = Math.min(count, maxCols);
  for (let cols = 1; cols <= upperCols; cols++) {
    const rows = Math.ceil(count / cols);
    const cellW = (availW - gap * (cols - 1)) / cols;
    const cellH = (availH - gap * (rows - 1)) / rows;
    if (cellW <= 12 || cellH <= 12) continue;

    // 목표 종횡비(aspect)를 유지할 때 실제로 쓸 수 있는 유효 높이·너비
    const fitH = Math.min(cellH, cellW / aspect);
    const fitW = fitH * aspect;
    const score = fitW * fitH;

    if (score > best.score) {
      best = { cols, rows, cellW, cellH, fitW, fitH, score };
    }
  }

  const diameter = Math.floor(Math.min(best.cellW, best.cellH));
  const cellW = Math.floor(best.cellW);
  const cellH = Math.floor(best.cellH);

  // 셀 크기에 비례한 또렷하고 큼직한 한글 이름·소속 폰트 크기 (3~4글자가 짤리지 않는 최대치)
  const effectiveSpan =
    aspect === 1 ? diameter * 0.92 : Math.min(cellW * 0.88, cellH * 1.45);
  const nameFontPx = Math.max(10, Math.min(36, Math.floor(effectiveSpan / 3.7)));
  const orgFontPx = Math.max(9, Math.min(19, Math.floor(nameFontPx * 0.62)));
  const showOrg = cellH >= 56 && cellW >= 68;
  const isCompact = count > 48 || cellH < 64 || cellW < 68;
  const isMicro = count > 110 || cellH < 52 || cellW < 56;

  return {
    cols: best.cols,
    rows: best.rows,
    cellW,
    cellH,
    diameter,
    gap,
    nameFontPx,
    orgFontPx,
    showOrg,
    isCompact,
    isMicro,
  };
}
