import React, { useState, useEffect, useMemo, useRef } from 'react';
import QRCode from 'qrcode';
import { toPng } from 'html-to-image';
import {
  Printer,
  Download,
  QrCode,
  Save,
  Ruler,
  Smartphone,
  ExternalLink,
  RefreshCw,
  Gift,
} from 'lucide-react';

const PAPER_PRESETS = [
  { id: 'A3', label: 'A3 대형 포스터', w: 297, h: 420 },
  { id: 'A4', label: 'A4 표준 안내문', w: 210, h: 297 },
  { id: 'A5', label: 'A5 중소형 안내판', w: 148, h: 210 },
  { id: 'B5', label: 'B5 안내문', w: 176, h: 250 },
  { id: 'DESK', label: '탁상 미니 텐트 (100×150)', w: 100, h: 150 },
  { id: 'MINI', label: '소형 명찰·카드형 (85×120)', w: 85, h: 120 },
  { id: 'LABEL_100x45', label: '와이드 라벨·스티커 (100×45)', w: 100, h: 45, defaultOrientation: 'landscape' },
  { id: 'STICKER', label: '소형 정사각 스티커 (80×80)', w: 80, h: 80 },
  { id: 'CUSTOM', label: '직접 치수 입력 (커스텀)', w: 120, h: 180 },
];

const TEMPLATE_STYLES = [
  { id: 'holiday', label: '연말 홀리데이 갈라', desc: '루비·골드·파인그린 연말 파티 서식' },
  { id: 'luxury', label: '그랜드 브라스 다크', desc: '격식 있는 송년 시상식·어워드용' },
  { id: 'modern', label: '에디토리얼 포스터', desc: '선명한 상단 밴드와 단계별 안내' },
  { id: 'compact', label: '미니멀 컴팩트', desc: '소형 탁상·스티커용 대형 QR 중심' },
];

const ACCENT_PRESETS = ['#b91c1c', '#14532d', '#171512', '#1e4d7b', '#b45309', '#7f1d1d'];

// PNG 바이너리에 실제 물리 크기(mm)에 해당하는 pHYs(DPI) 청크를 삽입해
// 한글·워드·포토샵·라벨프린터 등에서 실물 mm 치수 그대로 열리도록 보장
const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32Bytes(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function injectPngPhysicalDpi(pngDataUrl, widthMm, heightMm, pixelW, pixelH) {
  try {
    const base64 = pngDataUrl.split(',')[1];
    if (!base64) return null;
    const binStr = atob(base64);
    const src = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i++) src[i] = binStr.charCodeAt(i);
    if (src.length < 33) return null;

    const ppmX = Math.max(1, Math.round((pixelW / Math.max(1, widthMm)) * 1000));
    const ppmY = Math.max(1, Math.round((pixelH / Math.max(1, heightMm)) * 1000));

    // pHYs 청크 (총 21바이트: 4 길이 + 4 타입 + 9 데이터 + 4 CRC)
    const chunk = new Uint8Array(21);
    const dv = new DataView(chunk.buffer);
    dv.setUint32(0, 9, false);
    chunk[4] = 0x70; // p
    chunk[5] = 0x48; // H
    chunk[6] = 0x59; // Y
    chunk[7] = 0x73; // s
    dv.setUint32(8, ppmX, false);
    dv.setUint32(12, ppmY, false);
    chunk[16] = 1; // meter 단위
    dv.setUint32(17, crc32Bytes(chunk.subarray(4, 17)), false);

    // PNG 시그니처(8) + IHDR 청크(25) = 33바이트 직후에 삽입
    const out = new Uint8Array(src.length + chunk.length);
    out.set(src.subarray(0, 33), 0);
    out.set(chunk, 33);
    out.set(src.subarray(33), 33 + chunk.length);
    return new Blob([out], { type: 'image/png' });
  } catch {
    return null;
  }
}

// (1인 1회) 같은 괄호 안 문구가 중간에서 쪼개지지 않고 통째로 다음 줄로 넘어가도록 처리
function renderProtectedStepText(text) {
  const parts = String(text || '').split(/(\([^)]+\))/g);
  return parts.map((part, i) =>
    part.startsWith('(') && part.endsWith(')') ? (
      <span key={i} className="whitespace-nowrap inline-block">
        {part}
      </span>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    )
  );
}

export default function PosterStudioTab({ event, networkUrls, updateEvent }) {
  const [cfg, setCfg] = useState(() => {
    const baseCfg = {
      paperPreset: 'A4',
      orientation: 'portrait',
      customWidthMm: 120,
      customHeightMm: 180,
      templateStyle: 'holiday',
      accentColor: '#b91c1c',
      bgColor: '#fffcf5',
      badgeText: 'YEAR-END LUCKY DRAW',
      headline: '행운권 추첨 QR 등록',
      subheadline: '스마트폰으로 아래 QR 코드를 스캔하고 행운의 주인공에 도전하세요!',
      step1Text: '휴대폰 기본 카메라를 켜고 QR 코드를 비춰주세요',
      step2Text: '열리는 화면에 이름과 소속을 입력해 제출하세요 (1인 1회)',
      step3Text: '대형 스크린에서 펼쳐지는 럭키드로우 게임을 함께 즐겨주세요!',
      showSteps: true,
      footerText: '1인 1회 응모 가능하며, 제출 즉시 현장 추첨 명단에 등록됩니다.',
      showUrlText: true,
      qrScale: 100,
      customBaseUrl: '',
      ...(event?.posterConfig || {}),
    };
    if (baseCfg.accentColor === '#6366f1') baseCfg.accentColor = '#b91c1c';
    if (baseCfg.templateStyle === 'festival') baseCfg.templateStyle = 'holiday';
    return baseCfg;
  });

  const [qrDataUrl, setQrDataUrl] = useState('');
  const [exporting, setExporting] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [saveToast, setSaveToast] = useState('');

  const posterCanvasRef = useRef(null);
  const previewWrapRef = useRef(null);
  const [previewScale, setPreviewScale] = useState(0.5);

  useEffect(() => {
    if (!event?.posterConfig) return;
    setCfg((prev) => {
      const merged = { ...prev, ...event.posterConfig };
      if (merged.accentColor === '#6366f1') merged.accentColor = '#b91c1c';
      return merged;
    });
  }, [event?.id, event?.posterConfig]);

  const { finalWidthMm, finalHeightMm } = useMemo(() => {
    const preset = PAPER_PRESETS.find((p) => p.id === cfg.paperPreset) || PAPER_PRESETS[1];
    const rawW =
      cfg.paperPreset === 'CUSTOM'
        ? Math.max(40, Math.min(800, Number(cfg.customWidthMm) || 100))
        : preset.w;
    const rawH =
      cfg.paperPreset === 'CUSTOM'
        ? Math.max(40, Math.min(1000, Number(cfg.customHeightMm) || 150))
        : preset.h;

    if (cfg.orientation === 'landscape') {
      return {
        finalWidthMm: Math.max(rawW, rawH),
        finalHeightMm: Math.min(rawW, rawH),
      };
    }
    return {
      finalWidthMm: Math.min(rawW, rawH),
      finalHeightMm: Math.max(rawW, rawH),
    };
  }, [cfg.paperPreset, cfg.customWidthMm, cfg.customHeightMm, cfg.orientation]);

  const { designPxW, designPxH } = useMemo(() => {
    const baseShort = 680;
    if (finalWidthMm <= finalHeightMm) {
      return {
        designPxW: baseShort,
        designPxH: Math.round((baseShort * finalHeightMm) / finalWidthMm),
      };
    }
    return {
      designPxW: Math.round((baseShort * finalWidthMm) / finalHeightMm),
      designPxH: baseShort,
    };
  }, [finalWidthMm, finalHeightMm]);

  useEffect(() => {
    const updateScale = () => {
      if (!previewWrapRef.current) return;
      const availW = previewWrapRef.current.clientWidth - 40;
      const availH = 680;
      const s = Math.min(availW / designPxW, availH / designPxH, 0.85);
      setPreviewScale(Math.max(0.2, s));
    };
    updateScale();
    window.addEventListener('resize', updateScale);
    return () => window.removeEventListener('resize', updateScale);
  }, [designPxW, designPxH]);

  const targetJoinUrl = useMemo(() => {
    const base = cfg.customBaseUrl?.trim()
      ? cfg.customBaseUrl.trim().replace(/\/+$/, '')
      : networkUrls?.[0] || window.location.origin;
    return `${base}/join`;
  }, [cfg.customBaseUrl, networkUrls]);

  // 선택한 실물 규격(mm)에 맞춰 인쇄 표준 300 DPI(소형 라벨·명찰은 600 DPI) 출력 픽셀 자동 계산
  const exportSpec = useMemo(() => {
    const longMm = Math.max(finalWidthMm, finalHeightMm);
    const desiredDpi = longMm <= 160 ? 600 : 300;
    const rawTargetW = (finalWidthMm / 25.4) * desiredDpi;
    const maxSafeRatio = Math.min(5400 / Math.max(designPxW, designPxH), 6.5);
    const pixelRatio = Math.max(3, Math.min(rawTargetW / designPxW, maxSafeRatio));
    const pixelW = Math.round(designPxW * pixelRatio);
    const pixelH = Math.round(designPxH * pixelRatio);
    const actualDpi = Math.round((pixelW / Math.max(1, finalWidthMm)) * 25.4);
    return { pixelRatio, pixelW, pixelH, actualDpi };
  }, [finalWidthMm, finalHeightMm, designPxW, designPxH]);

  useEffect(() => {
    QRCode.toDataURL(targetJoinUrl, {
      width: 2400,
      margin: 1,
      errorCorrectionLevel: 'H',
      color: {
        dark: '#1b140e',
        light: '#ffffff',
      },
    })
      .then(setQrDataUrl)
      .catch(() => {});
  }, [targetJoinUrl]);

  const handleSaveConfig = async () => {
    await updateEvent(event.id, { posterConfig: cfg });
    setSaveToast('안내물 디자인 설정이 저장되었습니다.');
    setTimeout(() => setSaveToast(''), 3000);
  };

  const renderHighResPosterDataUrl = async () => {
    if (!posterCanvasRef.current) throw new Error('미리보기 캔버스를 찾을 수 없습니다.');
    if (document.fonts?.ready) {
      await document.fonts.ready;
    }
    return toPng(posterCanvasRef.current, {
      cacheBust: true,
      width: designPxW,
      height: designPxH,
      pixelRatio: exportSpec.pixelRatio,
      style: {
        transform: 'none',
        transformOrigin: 'top left',
        margin: '0',
        width: `${designPxW}px`,
        height: `${designPxH}px`,
      },
    });
  };

  const handleDownloadPng = async () => {
    if (!posterCanvasRef.current) return;
    setExporting(true);
    try {
      const dataUrl = await renderHighResPosterDataUrl();
      const dpiBlob = injectPngPhysicalDpi(
        dataUrl,
        finalWidthMm,
        finalHeightMm,
        exportSpec.pixelW,
        exportSpec.pixelH
      );
      const a = document.createElement('a');
      const fileName = `${event.title}_QR안내물_${finalWidthMm}x${finalHeightMm}mm_${exportSpec.actualDpi}dpi.png`;
      if (dpiBlob) {
        const blobUrl = URL.createObjectURL(dpiBlob);
        a.href = blobUrl;
        a.download = fileName;
        a.click();
        setTimeout(() => URL.revokeObjectURL(blobUrl), 3000);
      } else {
        a.href = dataUrl;
        a.download = fileName;
        a.click();
      }
    } catch (err) {
      alert('이미지 생성 중 오류가 발생했습니다: ' + err.message);
    } finally {
      setExporting(false);
    }
  };

  const handleDownloadQrOnly = () => {
    if (!qrDataUrl) return;
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = `${event.title}_QR코드단독_고해상도.png`;
    a.click();
  };

  // 어떤 규격(A3·A4·A5·100x45mm 등)이든 부모 레이아웃 간섭 없이 정확히 실물 mm 치수 1장으로 출력·PDF 저장
  const handlePrintPoster = async () => {
    if (!posterCanvasRef.current || printing) return;
    setPrinting(true);
    try {
      const dataUrl = await renderHighResPosterDataUrl();
      const oldFrame = document.getElementById('poster-exact-print-iframe');
      if (oldFrame) oldFrame.remove();

      const iframe = document.createElement('iframe');
      iframe.id = 'poster-exact-print-iframe';
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      iframe.style.visibility = 'hidden';
      document.body.appendChild(iframe);

      const doc = iframe.contentWindow?.document;
      if (!doc) throw new Error('인쇄 창을 준비하지 못했습니다.');

      doc.open();
      doc.write(`<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<title>${(event?.title || 'QR안내물').replace(/</g, '&lt;')} (${finalWidthMm}×${finalHeightMm}mm)</title>
<style>
  @page {
    size: ${finalWidthMm}mm ${finalHeightMm}mm;
    margin: 0mm;
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${finalWidthMm}mm;
    height: ${finalHeightMm}mm;
    margin: 0;
    padding: 0;
    overflow: hidden;
    background: #ffffff;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  img {
    display: block;
    width: ${finalWidthMm}mm;
    height: ${finalHeightMm}mm;
    object-fit: fill;
    page-break-inside: avoid;
    break-inside: avoid;
  }
</style>
</head>
<body>
  <img id="print-poster-img" src="${dataUrl}" alt="QR 안내물" />
</body>
</html>`);
      doc.close();

      await new Promise((resolve) => {
        const imgEl = doc.getElementById('print-poster-img');
        if (!imgEl || imgEl.complete) return resolve();
        imgEl.onload = () => resolve();
        imgEl.onerror = () => resolve();
      });

      setTimeout(() => {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        setTimeout(() => iframe.remove(), 60000);
      }, 120);
    } catch (err) {
      alert('규격 맞춤 인쇄 준비 중 오류가 발생했습니다: ' + err.message);
    } finally {
      setPrinting(false);
    }
  };

  const isLandscape = finalWidthMm > finalHeightMm * 1.12;
  const isWideLabel = finalWidthMm / Math.max(1, finalHeightMm) >= 1.85;
  const isSquareish = Math.abs(finalWidthMm - finalHeightMm) / Math.max(finalWidthMm, finalHeightMm) < 0.15;
  const isCompactMode = cfg.templateStyle === 'compact' || isSquareish;
  const qrPxSize = Math.round(
    (isWideLabel ? 390 : isCompactMode ? 275 : isLandscape ? 225 : 240) *
      ((Number(cfg.qrScale) || 100) / 100)
  );

  const renderPosterBody = () => {
    const accent = cfg.accentColor || '#b91c1c';

    // 100×45mm 등 가로 와이드 라벨·스티커 전용 레이아웃 (넉넉한 사방 안전 여백 + 초대형 가독성 제목 + 대형 QR)
    if (isWideLabel) {
      const isDark = cfg.templateStyle === 'luxury';
      const titleText = (cfg.headline || '행운권 추첨 QR 등록').trim();
      const titleSizeClass =
        titleText.length <= 13
          ? 'text-[92px]'
          : titleText.length <= 18
          ? 'text-[72px]'
          : 'text-[58px]';
      const cappedQrSize = Math.max(260, Math.min(430, qrPxSize));

      return (
        <div
          className="w-full h-full flex items-center justify-center relative overflow-hidden"
          style={{
            backgroundColor: isDark ? '#140508' : '#ffffff',
            padding: '50px 70px',
          }}
        >
          <div
            className="w-full h-full rounded-[28px] flex flex-row items-center justify-between gap-12 px-12 py-7"
            style={{
              backgroundColor: isDark ? '#1f080d' : '#fffcf5',
              border: `6px solid ${isDark ? '#f6c453' : accent}`,
            }}
          >
            {/* 좌측: 큼직하고 선명한 QR 코드 */}
            <div
              className="shrink-0 p-4 rounded-2xl bg-white flex items-center justify-center shadow-md"
              style={{ border: `5px solid ${isDark ? '#f6c453' : '#1b140e'}` }}
            >
              {qrDataUrl && (
                <img
                  src={qrDataUrl}
                  alt="참가 등록 QR 코드"
                  style={{ width: `${cappedQrSize}px`, height: `${cappedQrSize}px` }}
                  className="block"
                />
              )}
            </div>

            {/* 우측: 초대형 제목 + 큼직한 핵심 안내 */}
            <div className="flex-1 min-w-0 flex flex-col justify-center items-start text-left space-y-4">
              <div
                className="inline-flex items-center gap-3 px-7 py-2.5 rounded-full text-[35px] font-black tracking-tight"
                style={{
                  backgroundColor: isDark ? '#f6c453' : accent,
                  color: isDark ? '#1b140e' : '#ffffff',
                }}
              >
                <Smartphone className="w-9 h-9 shrink-0" />
                <span>카메라로 QR을 비춰주세요</span>
              </div>

              <h1
                className={`${titleSizeClass} font-black tracking-tight leading-[1.08] break-keep`}
                style={{ color: isDark ? '#fff9ed' : '#161514' }}
              >
                {titleText}
              </h1>

              {cfg.subheadline && (
                <p
                  className="text-[38px] font-black leading-[1.24] break-keep"
                  style={{ color: isDark ? '#f3d9b1' : '#2e2a26' }}
                >
                  {renderProtectedStepText(cfg.subheadline)}
                </p>
              )}

              {cfg.showUrlText && (
                <p
                  className="text-[26px] font-mono font-bold tracking-tight truncate max-w-full"
                  style={{ color: isDark ? '#c49d79' : '#575049' }}
                >
                  {targetJoinUrl}
                </p>
              )}
            </div>
          </div>
        </div>
      );
    }

    if (cfg.templateStyle === 'holiday') {
      const titleText = cfg.headline || '행운권 추첨 QR 등록';
      const titleSize = titleText.length <= 14 ? 'text-[58px]' : 'text-[44px]';
      return (
        <div
          className="w-full h-full flex flex-col justify-between p-5 relative overflow-hidden"
          style={{ backgroundColor: '#7f1d1d' }}
        >
          <div className="w-full h-full rounded-3xl bg-[#fffcf5] border-4 border-[#f6c453] text-[#1b140e] overflow-hidden flex flex-col justify-between">
            <div className="h-3 w-full festive-ribbon-bar" />

            <div className="text-center px-6 pt-4 space-y-2">
              <div className="w-11 h-11 rounded-full bg-[#b91c1c] text-[#f6c453] flex items-center justify-center mx-auto shadow-md">
                <Gift className="w-6 h-6" />
              </div>
              <h1 className={`${titleSize} font-black tracking-tight text-[#1b140e] leading-[1.1] break-keep`}>
                {titleText}
              </h1>
              {cfg.subheadline && (
                <p className="text-[23px] text-[#5c3e20] font-black leading-[1.28] break-keep">
                  {renderProtectedStepText(cfg.subheadline)}
                </p>
              )}
            </div>

            <div
              className={`flex ${
                isLandscape ? 'flex-row items-center justify-center gap-7 px-7' : 'flex-col items-center gap-4 px-6'
              } my-auto`}
            >
              <div className="p-3.5 rounded-2xl bg-white border-4 border-[#b91c1c] shadow-xl shrink-0">
                {qrDataUrl && (
                  <img
                    src={qrDataUrl}
                    alt="참가 등록 QR 코드"
                    style={{ width: `${qrPxSize}px`, height: `${qrPxSize}px` }}
                    className="block"
                  />
                )}
              </div>

              {cfg.showSteps && !isCompactMode && (
                <div className={`space-y-2.5 ${isLandscape ? 'flex-1 min-w-0' : 'w-full'} text-left`}>
                  {[cfg.step1Text, cfg.step2Text, cfg.step3Text].filter(Boolean).map((st, idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-3.5 px-4 py-3 rounded-xl bg-[#fff5eb] border-2 border-[#f6c453]"
                    >
                      <span className="w-11 h-11 rounded-full bg-[#15803d] text-white font-black text-[22px] tabular-nums flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <span className="text-[23px] font-black text-[#1b140e] leading-[1.28] break-keep">
                        {renderProtectedStepText(st)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pb-4 px-6 text-center space-y-1">
              {cfg.footerText && (
                <p className="text-[18px] font-black text-[#6b4824] break-keep">{cfg.footerText}</p>
              )}
              {cfg.showUrlText && <p className="text-[16px] font-mono font-bold text-[#8a6a44]">{targetJoinUrl}</p>}
            </div>
          </div>
        </div>
      );
    }

    if (cfg.templateStyle === 'luxury') {
      const titleText = cfg.headline || '행운권 추첨 QR 등록';
      const titleSize = titleText.length <= 14 ? 'text-[58px]' : 'text-[44px]';
      return (
        <div
          className="w-full h-full flex flex-col justify-between p-8 text-[#fff9ed] relative overflow-hidden"
          style={{ backgroundColor: '#140508' }}
        >
          <div className="absolute inset-4 border-2 border-[#f6c453]/70 rounded-2xl pointer-events-none" />
          <div className="absolute inset-6 border border-[#f6c453]/30 rounded-xl pointer-events-none" />

          <div className="relative z-10 text-center pt-3 space-y-2">
            <h1 className={`${titleSize} font-black tracking-tight text-[#f6c453] leading-[1.1] break-keep px-2`}>
              {titleText}
            </h1>
            {cfg.subheadline && (
              <p className="text-[23px] text-[#f3d9b1] font-extrabold leading-[1.28] break-keep px-3">
                {renderProtectedStepText(cfg.subheadline)}
              </p>
            )}
          </div>

          <div
            className={`relative z-10 flex ${
              isLandscape ? 'flex-row items-center justify-center gap-7 px-4' : 'flex-col items-center gap-4 px-2'
            } my-auto`}
          >
            <div className="p-3.5 rounded-2xl bg-white border-4 border-[#f6c453] shrink-0">
              {qrDataUrl && (
                <img
                  src={qrDataUrl}
                  alt="참가 등록 QR 코드"
                  style={{ width: `${qrPxSize}px`, height: `${qrPxSize}px` }}
                  className="block"
                />
              )}
            </div>

            {cfg.showSteps && !isCompactMode && (
              <div className={`space-y-2.5 ${isLandscape ? 'flex-1 min-w-0' : 'w-full'} text-left`}>
                {[cfg.step1Text, cfg.step2Text, cfg.step3Text].filter(Boolean).map((st, idx) => (
                  <div
                    key={idx}
                    className="flex items-center gap-3.5 px-4 py-3 rounded-xl bg-[#260910] border-2 border-[#f6c453]/55"
                  >
                    <span className="w-11 h-11 rounded-full bg-[#f6c453] text-[#23080b] font-black text-[22px] tabular-nums flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <span className="text-[23px] font-extrabold text-[#fff9ed] leading-[1.28] break-keep">
                      {renderProtectedStepText(st)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="relative z-10 text-center pb-2 space-y-1">
            {cfg.footerText && (
              <p className="text-[18px] text-[#f6c453] font-extrabold break-keep">{cfg.footerText}</p>
            )}
            {cfg.showUrlText && <p className="text-[16px] font-mono font-bold text-[#d4ae8a]">{targetJoinUrl}</p>}
          </div>
        </div>
      );
    }

    if (cfg.templateStyle === 'compact') {
      const titleText = cfg.headline || '행운권 추첨 QR 등록';
      const titleSize = titleText.length <= 14 ? 'text-[58px]' : 'text-[42px]';
      return (
        <div
          className="w-full h-full flex flex-col items-center justify-between p-7 text-center"
          style={{ backgroundColor: '#fffcf5', color: '#1b140e' }}
        >
          <div className="w-full pt-2 space-y-2">
            <h1 className={`${titleSize} font-black leading-[1.1] tracking-tight break-keep`}>{titleText}</h1>
            {cfg.subheadline && (
              <p className="text-[25px] text-[#5c3e20] font-black leading-[1.26] break-keep">
                {renderProtectedStepText(cfg.subheadline)}
              </p>
            )}
          </div>

          <div
            className="p-4 rounded-2xl bg-white border-[5px] my-auto"
            style={{ borderColor: accent }}
          >
            {qrDataUrl && (
              <img
                src={qrDataUrl}
                alt="참가 등록 QR 코드"
                style={{ width: `${qrPxSize}px`, height: `${qrPxSize}px` }}
                className="block"
              />
            )}
          </div>

          <div className="w-full pb-1 space-y-1">
            {cfg.footerText && (
              <p className="text-[19px] font-black text-[#5c3e20] break-keep">{cfg.footerText}</p>
            )}
            {cfg.showUrlText && <p className="text-[17px] font-mono font-bold text-[#6e665c]">{targetJoinUrl}</p>}
          </div>
        </div>
      );
    }

    const modernTitle = cfg.headline || '행운권 추첨 QR 등록';
    const modernTitleSize = modernTitle.length <= 14 ? 'text-[62px]' : 'text-[46px]';

    return (
      <div
        className="w-full h-full flex flex-col justify-between overflow-hidden"
        style={{ backgroundColor: '#fffcf5', color: '#1b140e' }}
      >
        <div
          className="px-7 py-6 text-white text-center space-y-2"
          style={{ backgroundColor: accent }}
        >
          <h1 className={`${modernTitleSize} font-black tracking-tight leading-[1.1] break-keep`}>
            {modernTitle}
          </h1>
          {cfg.subheadline && (
            <p className="text-[24px] text-white/95 font-black leading-[1.28] break-keep">
              {renderProtectedStepText(cfg.subheadline)}
            </p>
          )}
        </div>

        <div
          className={`flex ${
            isLandscape ? 'flex-row items-center justify-center gap-7 px-7' : 'flex-col items-center gap-4 px-7'
          } my-auto`}
        >
          <div className="p-3.5 rounded-2xl bg-white border-[3px] border-[#dfd7c8] flex flex-col items-center shrink-0">
            {qrDataUrl && (
              <img
                src={qrDataUrl}
                alt="참가 등록 QR 코드"
                style={{ width: `${qrPxSize}px`, height: `${qrPxSize}px` }}
                className="block"
              />
            )}
            <div
              className="mt-2.5 px-7 py-2 rounded-xl text-[22px] font-black text-white flex items-center gap-2"
              style={{ backgroundColor: accent }}
            >
              <Smartphone className="w-6 h-6" />
              <span>카메라로 스캔 후 참가 등록</span>
            </div>
          </div>

          {cfg.showSteps && (
            <div className={`space-y-2.5 ${isLandscape ? 'flex-1 min-w-0' : 'w-full'} text-left`}>
              {[cfg.step1Text, cfg.step2Text, cfg.step3Text].filter(Boolean).map((st, idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-3.5 px-4 py-3 rounded-xl bg-white border-2 border-[#dfd7c8]"
                >
                  <span
                    className="w-11 h-11 rounded-full text-white font-black text-[22px] tabular-nums flex items-center justify-center shrink-0"
                    style={{ backgroundColor: accent }}
                  >
                    {idx + 1}
                  </span>
                  <span className="text-[24px] font-black text-[#1b140e] leading-[1.28] break-keep">
                    {renderProtectedStepText(st)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="px-6 py-4 bg-[#f5efe2] border-t-2 border-[#dfd7c8] text-center space-y-1">
          {cfg.footerText && (
            <p className="text-[19px] font-black text-[#3f3930] break-keep">{cfg.footerText}</p>
          )}
          {cfg.showUrlText && <p className="text-[17px] font-mono font-bold text-[#665e53]">{targetJoinUrl}</p>}
        </div>
      </div>
    );
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      <div className="xl:col-span-5 space-y-5">
        {saveToast && (
          <div className="rounded-xl bg-[#DCFCE7] border-2 border-[#0F9D58] px-4 py-3 text-sm font-black text-[#14532D]">
            {saveToast}
          </div>
        )}

        <section className="rounded-2xl bg-[#FFFFFF] border-2 border-[#161514] shadow-[4px_4px_0_#161514] p-5 space-y-4">
          <h2 className="text-sm sm:text-base font-black text-[#161514] flex items-center gap-2">
            <Ruler className="w-4 h-4 text-[#2563EB]" />
            <span>출력 규격 선택 (A3 · A4 · 소형 커스텀)</span>
          </h2>

          <div className="grid grid-cols-2 gap-2">
            {PAPER_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() =>
                  setCfg((c) => ({
                    ...c,
                    paperPreset: p.id,
                    ...(p.defaultOrientation ? { orientation: p.defaultOrientation } : {}),
                    ...(p.id === 'LABEL_100x45'
                      ? {
                          headline: '행운권 추첨 QR 등록',
                          subheadline: '성함과 소속(시·군)을 입력해 주세요',
                          showSteps: false,
                          qrScale: 100,
                        }
                      : {}),
                  }))
                }
                className={`px-3 py-2.5 rounded-xl border-2 text-left text-xs font-black transition cursor-pointer ${
                  p.id === 'CUSTOM' ? 'col-span-2' : ''
                } ${
                  cfg.paperPreset === p.id
                    ? 'bg-[#FEF9C3] border-[#161514] text-[#161514] shadow-[2px_2px_0_#2563EB]'
                    : 'bg-[#FAF6EE] border-[#161514]/25 text-[#161514] hover:border-[#161514]'
                }`}
              >
                <div>{p.label}</div>
                {p.id !== 'CUSTOM' && (
                  <div className="text-[11px] text-[#4A4845] font-bold mt-0.5 tabular-nums">
                    {p.w} × {p.h} mm
                  </div>
                )}
              </button>
            ))}
          </div>

          {cfg.paperPreset === 'CUSTOM' && (
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-xs font-black text-[#161514] mb-1">맞춤 가로 (mm, 최소 40)</label>
                <input
                  type="number"
                  min={40}
                  max={800}
                  value={cfg.customWidthMm}
                  onChange={(e) => setCfg((c) => ({ ...c, customWidthMm: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-[#FAF6EE] border-2 border-[#161514] text-sm font-black text-[#161514] tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-black text-[#161514] mb-1">맞춤 세로 (mm, 최소 40)</label>
                <input
                  type="number"
                  min={40}
                  max={1000}
                  value={cfg.customHeightMm}
                  onChange={(e) => setCfg((c) => ({ ...c, customHeightMm: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-[#FAF6EE] border-2 border-[#161514] text-sm font-black text-[#161514] tabular-nums"
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-between pt-1">
            <span className="text-xs sm:text-sm font-black text-[#161514]">용지 방향</span>
            <div className="inline-flex rounded-xl bg-[#FAF6EE] p-1 border-2 border-[#161514]">
              <button
                type="button"
                onClick={() => setCfg((c) => ({ ...c, orientation: 'portrait' }))}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-black cursor-pointer ${
                  cfg.orientation === 'portrait' ? 'bg-[#2563EB] text-[#FFFFFF]' : 'text-[#4A4845]'
                }`}
              >
                세로형
              </button>
              <button
                type="button"
                onClick={() => setCfg((c) => ({ ...c, orientation: 'landscape' }))}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-black cursor-pointer ${
                  cfg.orientation === 'landscape' ? 'bg-[#2563EB] text-[#FFFFFF]' : 'text-[#4A4845]'
                }`}
              >
                가로형
              </button>
            </div>
          </div>
        </section>

        <section className="rounded-2xl bg-[#FFFFFF] border-2 border-[#161514] shadow-[4px_4px_0_#161514] p-5 space-y-4">
          <h2 className="text-sm sm:text-base font-black text-[#161514]">디자인 서식 및 인쇄 색상</h2>

          <div className="grid grid-cols-2 gap-2">
            {TEMPLATE_STYLES.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setCfg((c) => ({ ...c, templateStyle: st.id }))}
                className={`p-3 rounded-xl border-2 text-left transition cursor-pointer ${
                  cfg.templateStyle === st.id
                    ? 'bg-[#FEF9C3] border-[#161514] text-[#161514] shadow-[2px_2px_0_#2563EB]'
                    : 'bg-[#FAF6EE] border-[#161514]/25 text-[#161514]'
                }`}
              >
                <div className="text-xs font-black">{st.label}</div>
                <div className="text-[11px] font-bold text-[#4A4845] mt-0.5">{st.desc}</div>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs sm:text-sm text-[#161514] font-black">대표 잉크 색상</span>
            <div className="flex items-center gap-2">
              {ACCENT_PRESETS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  aria-label={`색상 ${hex}`}
                  onClick={() => setCfg((c) => ({ ...c, accentColor: hex }))}
                  className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                    cfg.accentColor === hex ? 'border-[#161514] scale-115 ring-2 ring-[#2563EB]' : 'border-[#161514]/40'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
              <input
                type="color"
                aria-label="직접 색상 선택"
                value={cfg.accentColor}
                onChange={(e) => setCfg((c) => ({ ...c, accentColor: e.target.value }))}
                className="w-7 h-7 rounded cursor-pointer bg-transparent"
              />
            </div>
          </div>

          <div>
            <div className="flex justify-between text-xs sm:text-sm font-black text-[#161514] mb-1 tabular-nums">
              <span>QR 코드 크기 비율</span>
              <span className="text-[#2563EB]">{cfg.qrScale}%</span>
            </div>
            <input
              type="range"
              min={65}
              max={135}
              value={cfg.qrScale}
              onChange={(e) => setCfg((c) => ({ ...c, qrScale: Number(e.target.value) }))}
              className="w-full accent-[#2563EB]"
            />
          </div>
        </section>

        <section className="rounded-2xl bg-[#FFFFFF] border-2 border-[#161514] shadow-[4px_4px_0_#161514] p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm sm:text-base font-black text-[#161514]">QR 연결 주소 및 문구 첨삭</h2>
            <button
              type="button"
              onClick={() => setCfg((c) => ({ ...c, headline: event.title }))}
              className="text-xs font-black text-[#2563EB] hover:underline flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>행사명 불러오기</span>
            </button>
          </div>

          <div>
            <label className="block text-xs font-black text-[#161514] mb-1">
              접속 기본 주소 (비워두면 현재 네트워크 주소 자동 사용)
            </label>
            <input
              type="text"
              value={cfg.customBaseUrl}
              onChange={(e) => setCfg((c) => ({ ...c, customBaseUrl: e.target.value }))}
              placeholder={networkUrls?.[0] || window.location.origin}
              className="w-full px-3 py-2 rounded-xl bg-[#FAF6EE] border-2 border-[#161514] text-xs font-mono font-bold text-[#161514]"
            />
            {networkUrls?.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-1.5">
                {networkUrls.map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => setCfg((c) => ({ ...c, customBaseUrl: u }))}
                    className="px-2.5 py-1 rounded-lg bg-[#FEF9C3] hover:bg-[#FACC15] border border-[#161514] text-[11px] font-mono font-black text-[#161514] cursor-pointer"
                  >
                    {u} 적용
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-black text-[#161514] mb-1">안내물 메인 제목</label>
            <input
              type="text"
              value={cfg.headline}
              onChange={(e) => setCfg((c) => ({ ...c, headline: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl bg-[#FAF6EE] border-2 border-[#161514] text-sm font-black text-[#161514]"
            />
          </div>

          <div>
            <label className="block text-xs font-black text-[#161514] mb-1">보조 안내 멘트</label>
            <input
              type="text"
              value={cfg.subheadline}
              onChange={(e) => setCfg((c) => ({ ...c, subheadline: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl bg-[#FAF6EE] border-2 border-[#161514] text-xs sm:text-sm font-bold text-[#161514]"
            />
          </div>

          <div className="space-y-2 pt-1">
            <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-black text-[#161514] cursor-pointer">
              <input
                type="checkbox"
                checked={cfg.showSteps}
                onChange={(e) => setCfg((c) => ({ ...c, showSteps: e.target.checked }))}
                className="rounded accent-[#2563EB] w-4 h-4"
              />
              <span>1·2·3 참여 순서 안내 표시</span>
            </label>

            {cfg.showSteps && (
              <div className="space-y-1.5">
                <input
                  type="text"
                  value={cfg.step1Text}
                  onChange={(e) => setCfg((c) => ({ ...c, step1Text: e.target.value }))}
                  placeholder="1단계 안내"
                  className="w-full px-3 py-2 rounded-lg bg-[#FAF6EE] border-2 border-[#161514]/40 text-xs font-bold text-[#161514]"
                />
                <input
                  type="text"
                  value={cfg.step2Text}
                  onChange={(e) => setCfg((c) => ({ ...c, step2Text: e.target.value }))}
                  placeholder="2단계 안내"
                  className="w-full px-3 py-2 rounded-lg bg-[#FAF6EE] border-2 border-[#161514]/40 text-xs font-bold text-[#161514]"
                />
                <input
                  type="text"
                  value={cfg.step3Text}
                  onChange={(e) => setCfg((c) => ({ ...c, step3Text: e.target.value }))}
                  placeholder="3단계 안내"
                  className="w-full px-3 py-2 rounded-lg bg-[#FAF6EE] border-2 border-[#161514]/40 text-xs font-bold text-[#161514]"
                />
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-black text-[#161514] mb-1">하단 안내 문구</label>
            <input
              type="text"
              value={cfg.footerText}
              onChange={(e) => setCfg((c) => ({ ...c, footerText: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl bg-[#FAF6EE] border-2 border-[#161514] text-xs sm:text-sm font-bold text-[#161514]"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-black text-[#161514] cursor-pointer">
            <input
              type="checkbox"
              checked={cfg.showUrlText}
              onChange={(e) => setCfg((c) => ({ ...c, showUrlText: e.target.checked }))}
              className="rounded accent-[#2563EB] w-4 h-4"
            />
            <span>하단에 접속 주소(URL) 함께 표기</span>
          </label>

          <button
            type="button"
            onClick={handleSaveConfig}
            className="w-full py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] border-2 border-[#161514] shadow-[2px_2px_0_#161514] text-xs sm:text-sm font-black text-[#FFFFFF] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>현재 디자인 설정 저장하기</span>
          </button>
        </section>
      </div>

      <div className="xl:col-span-7 space-y-4 xl:sticky xl:top-24">
        <div className="rounded-2xl bg-[#FFFFFF] border-2 border-[#161514] shadow-[4px_4px_0_#161514] p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm sm:text-base font-black text-[#161514] tabular-nums flex flex-wrap items-center gap-2">
              <span>인쇄물 미리보기 ({finalWidthMm} × {finalHeightMm} mm)</span>
              <span className="px-2 py-0.5 rounded-md bg-[#DCFCE7] border border-[#0F9D58] text-[11px] font-black text-[#14532D]">
                출력 {exportSpec.pixelW}×{exportSpec.pixelH}px · {exportSpec.actualDpi} DPI
              </span>
            </div>
            <a
              href={targetJoinUrl}
              target="_blank"
              rel="noreferrer"
              className="text-xs font-black text-[#2563EB] hover:underline inline-flex items-center gap-1 mt-0.5"
            >
              <span>모바일 참가 페이지 열어보기</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadQrOnly}
              className="px-3.5 py-2 rounded-xl bg-[#FAF6EE] hover:bg-[#FACC15] border-2 border-[#161514] text-xs font-black text-[#161514] flex items-center gap-1.5 cursor-pointer"
            >
              <QrCode className="w-4 h-4 text-[#2563EB]" />
              <span>QR만 저장</span>
            </button>

            <button
              type="button"
              disabled={exporting}
              onClick={handleDownloadPng}
              className="px-4 py-2 rounded-xl bg-[#0F9D58] hover:bg-[#15803D] border-2 border-[#161514] text-xs font-black text-[#FFFFFF] flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              <span>{exporting ? '초고해상도 생성 중...' : `초고해상도 PNG (${exportSpec.actualDpi} DPI)`}</span>
            </button>

            <button
              type="button"
              disabled={printing}
              onClick={handlePrintPoster}
              className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] border-2 border-[#161514] shadow-[2px_2px_0_#161514] text-[#FFFFFF] text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Printer className="w-4 h-4" />
              <span>{printing ? '인쇄 준비 중...' : '규격 맞춤 인쇄 / PDF'}</span>
            </button>
          </div>
        </div>

        <div
          ref={previewWrapRef}
          className="rounded-2xl bg-[#E8E2D5] border-2 border-[#161514] p-6 flex items-center justify-center overflow-hidden min-h-[540px]"
        >
          <div
            style={{
              width: `${Math.round(designPxW * previewScale)}px`,
              height: `${Math.round(designPxH * previewScale)}px`,
            }}
            className="relative stage-panel-depth"
          >
            {/* 축소 미리보기 래퍼와 원본 해상도 캡처 캔버스를 분리해 PNG 해상도 저하 원천 차단 */}
            <div
              style={{
                width: `${designPxW}px`,
                height: `${designPxH}px`,
                transform: `scale(${previewScale})`,
                transformOrigin: 'top left',
              }}
            >
              <div
                id="printable-poster-root"
                ref={posterCanvasRef}
                style={{
                  width: `${designPxW}px`,
                  height: `${designPxH}px`,
                }}
                className="overflow-hidden bg-[#fffcf5] select-none"
              >
                {renderPosterBody()}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
