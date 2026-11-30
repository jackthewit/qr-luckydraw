import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { readSlideDeckBytes } from './slideDeckStore.js';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const docPromiseCache = new Map();
const pageImageCache = new Map();
const MAX_CACHE_ENTRIES = 80;

function trimImageCache() {
  while (pageImageCache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = pageImageCache.keys().next().value;
    pageImageCache.delete(oldestKey);
  }
}

export function clearPdfDeckCache(deckId) {
  if (!deckId) return;
  docPromiseCache.delete(deckId);
  for (const key of Array.from(pageImageCache.keys())) {
    if (key.startsWith(`${deckId}::`)) {
      pageImageCache.delete(key);
    }
  }
}

// 게임 모드 -> 장표 모드 재진입 시 1프레임 깜빡임 없이 보던 페이지를 즉시 표시하기 위한 동기 캐시 조회
export function getCachedPdfPageUrl(deckId, pageNumber, preferredMinWidth = 0) {
  if (!deckId) return '';
  const prefix = `${deckId}::${pageNumber}::`;
  let bestUrl = '';
  let bestWidth = -1;
  for (const [key, url] of pageImageCache.entries()) {
    if (!key.startsWith(prefix)) continue;
    const w = Number(key.slice(prefix.length)) || 0;
    if (w >= preferredMinWidth && w > bestWidth) {
      bestWidth = w;
      bestUrl = url;
    } else if (!bestUrl) {
      bestUrl = url;
    }
  }
  return bestUrl;
}

export async function getLoadedPdfDocument(deckId) {
  if (!deckId) return null;
  if (docPromiseCache.has(deckId)) {
    return docPromiseCache.get(deckId);
  }

  const promise = (async () => {
    const bytes = await readSlideDeckBytes(deckId);
    if (!bytes || bytes.byteLength === 0) {
      throw new Error('장표 PDF 파일을 찾을 수 없습니다.');
    }
    // pdf.js 워커 전송 시 원본 버퍼 detach 방지를 위해 복사본 전달
    const copied = new Uint8Array(bytes.byteLength);
    copied.set(bytes);
    const loadingTask = pdfjsLib.getDocument({ data: copied });
    return loadingTask.promise;
  })();

  docPromiseCache.set(deckId, promise);
  try {
    return await promise;
  } catch (err) {
    docPromiseCache.delete(deckId);
    throw err;
  }
}

export async function renderPdfPageToDataUrl(deckId, pageNumber, maxWidth = 1920) {
  const cacheKey = `${deckId}::${pageNumber}::${maxWidth}`;
  if (pageImageCache.has(cacheKey)) {
    return pageImageCache.get(cacheKey);
  }

  const pdfDoc = await getLoadedPdfDocument(deckId);
  if (!pdfDoc) return null;

  const safePage = Math.max(1, Math.min(pageNumber, pdfDoc.numPages));
  const page = await pdfDoc.getPage(safePage);
  const baseViewport = page.getViewport({ scale: 1 });
  const scale = Math.min(3.5, Math.max(0.4, maxWidth / Math.max(1, baseViewport.width)));
  const viewport = page.getViewport({ scale });

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({ canvasContext: ctx, viewport }).promise;
  const dataUrl = canvas.toDataURL('image/jpeg', maxWidth >= 1400 ? 0.93 : 0.82);

  // 메모리 회수
  canvas.width = 0;
  canvas.height = 0;

  pageImageCache.set(cacheKey, dataUrl);
  trimImageCache();
  return dataUrl;
}
