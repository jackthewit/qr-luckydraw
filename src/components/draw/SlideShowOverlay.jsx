import React, { useEffect, useState } from 'react';
import standbyCoverUrl from '../../assets/standby-cover.jpg';
import { DEFAULT_COVER_DECK_ID } from '../../utils/slideDeckStore.js';
import {
  getLoadedPdfDocument,
  renderPdfPageToDataUrl,
  getCachedPdfPageUrl,
} from '../../utils/pdfRenderer.js';

// 보조 모니터 송출 화면 전용 초고화질 PDF 슬라이드쇼 오버레이 (인접 페이지 프리렌더 + 동기 캐시로 0ms 컷 전환)
export default function SlideShowOverlay({
  activeDeckId = DEFAULT_COVER_DECK_ID,
  currentSlideIndex = 0,
  slideBlackout = false,
  fallbackAlt = '행사 장표',
}) {
  const [imgSrc, setImgSrc] = useState(() => {
    if (!activeDeckId || activeDeckId === DEFAULT_COVER_DECK_ID) return standbyCoverUrl;
    const pageNum = Math.max(1, Number(currentSlideIndex || 0) + 1);
    return getCachedPdfPageUrl(activeDeckId, pageNum, 1200) || '';
  });

  useEffect(() => {
    let cancelled = false;

    if (!activeDeckId || activeDeckId === DEFAULT_COVER_DECK_ID) {
      setImgSrc(standbyCoverUrl);
      return () => {
        cancelled = true;
      };
    }

    const pageNum = Math.max(1, Number(currentSlideIndex || 0) + 1);
    const targetW = Math.min(2560, Math.max(1920, Math.round((window.innerWidth || 1920) * (window.devicePixelRatio || 1))));

    (async () => {
      try {
        const pdfDoc = await getLoadedPdfDocument(activeDeckId);
        if (cancelled || !pdfDoc) return;

        const safePage = Math.max(1, Math.min(pageNum, pdfDoc.numPages));
        const url = await renderPdfPageToDataUrl(activeDeckId, safePage, targetW);
        if (!cancelled && url) {
          setImgSrc(url);
        }

        // 다음·이전 페이지를 백그라운드에서 미리 렌더링해 두어 클리커 넘김 시 0ms 즉시 전환!
        const prefetchPages = [safePage + 1, safePage + 2, safePage - 1].filter(
          (p) => p >= 1 && p <= pdfDoc.numPages
        );
        for (const p of prefetchPages) {
          if (cancelled) return;
          await renderPdfPageToDataUrl(activeDeckId, p, targetW).catch(() => {});
        }
      } catch {
        if (!cancelled) {
          setImgSrc(standbyCoverUrl);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeDeckId, currentSlideIndex]);

  return (
    <div
      className={`fixed inset-0 z-45 flex items-center justify-center select-none ${
        slideBlackout ? 'bg-[#000000]' : 'bg-[#080c18]'
      }`}
    >
      {!slideBlackout && imgSrc && (
        <img
          src={imgSrc}
          alt={fallbackAlt}
          className="w-full h-full object-contain select-none pointer-events-none"
        />
      )}
    </div>
  );
}
