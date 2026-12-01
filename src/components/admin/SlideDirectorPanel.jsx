import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  FileUp,
  ChevronLeft,
  ChevronRight,
  Trash2,
  Presentation,
  MonitorOff,
  SkipBack,
  FileText,
  Gamepad2,
  Loader2,
  AlertCircle,
  Music,
  Play,
  Pause,
  Square,
  Volume2,
  Repeat,
  TrendingDown,
} from 'lucide-react';
import standbyCoverUrl from '../../assets/standby-cover.jpg';
import { EVENT_CUE_TRACKS } from '../../utils/ceremonyAssets.js';
import {
  DEFAULT_COVER_DECK_ID,
  isPptxAutoConvertAvailable,
  listSlideDecks,
  pickAndAddDeckNative,
  addSlideDeckFromFile,
  deleteSlideDeck,
  subscribeSlideDecksChange,
} from '../../utils/slideDeckStore.js';
import {
  getLoadedPdfDocument,
  renderPdfPageToDataUrl,
  getCachedPdfPageUrl,
  clearPdfDeckCache,
} from '../../utils/pdfRenderer.js';

export default function SlideDirectorPanel({
  stageCfg,
  patchStage,
  onSwitchToGame,
}) {
  const activeDeckId = stageCfg?.activeDeckId || DEFAULT_COVER_DECK_ID;
  const currentSlideIndex = Math.max(0, Number(stageCfg?.currentSlideIndex || 0));
  const slideBlackout = Boolean(stageCfg?.slideBlackout);

  const [decks, setDecks] = useState([]);
  const [totalPages, setTotalPages] = useState(() =>
    activeDeckId === DEFAULT_COVER_DECK_ID ? 1 : Math.max(1, currentSlideIndex + 1)
  );
  const [currentImg, setCurrentImg] = useState(() =>
    activeDeckId === DEFAULT_COVER_DECK_ID
      ? standbyCoverUrl
      : getCachedPdfPageUrl(activeDeckId, currentSlideIndex + 1, 600) || ''
  );
  const [nextImg, setNextImg] = useState(() =>
    activeDeckId === DEFAULT_COVER_DECK_ID
      ? ''
      : getCachedPdfPageUrl(activeDeckId, currentSlideIndex + 2, 300) || ''
  );
  const [thumbnails, setThumbnails] = useState({});
  const [importing, setImporting] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const fileInputRef = useRef(null);
  const activeThumbRef = useRef(null);
  const pptxSupported = isPptxAutoConvertAvailable();

  // 장표 송출 모드 전용 행사 진행 음원(등장·퇴장·시상식 BGM) 플레이어 상태
  const cueAudioRef = useRef(null);
  const fadeTimerRef = useRef(null);
  const [activeCueId, setActiveCueId] = useState('');
  const [isCuePlaying, setIsCuePlaying] = useState(false);
  const [cueLoop, setCueLoop] = useState(false);
  const [cueVolume, setCueVolume] = useState(85);
  const [cueTime, setCueTime] = useState({ current: 0, duration: 0 });
  const [isFadingOut, setIsFadingOut] = useState(false);

  const formatCueTime = (sec) => {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  };

  const clearFadeTimer = () => {
    if (fadeTimerRef.current) {
      clearInterval(fadeTimerRef.current);
      fadeTimerRef.current = null;
    }
    setIsFadingOut(false);
  };

  const stopCueAudio = useCallback(() => {
    clearFadeTimer();
    const audio = cueAudioRef.current;
    if (audio) {
      audio.pause();
      try {
        audio.currentTime = 0;
      } catch {}
    }
    setIsCuePlaying(false);
    setActiveCueId('');
    setCueTime({ current: 0, duration: 0 });
  }, []);

  const fadeOutAndStopCue = () => {
    const audio = cueAudioRef.current;
    if (!audio || audio.paused) {
      stopCueAudio();
      return;
    }
    clearFadeTimer();
    setIsFadingOut(true);
    const startVol = audio.volume;
    const steps = 18;
    let step = 0;
    fadeTimerRef.current = setInterval(() => {
      step += 1;
      const ratio = Math.max(0, 1 - step / steps);
      try {
        audio.volume = startVol * ratio;
      } catch {}
      if (step >= steps) {
        stopCueAudio();
      }
    }, 85);
  };

  const handlePlayCueTrack = (track) => {
    clearFadeTimer();
    if (activeCueId === track.id && cueAudioRef.current) {
      if (cueAudioRef.current.paused) {
        cueAudioRef.current.volume = Math.max(0.05, Math.min(1, cueVolume / 100));
        cueAudioRef.current.play().catch(() => {});
        setIsCuePlaying(true);
      } else {
        cueAudioRef.current.pause();
        setIsCuePlaying(false);
      }
      return;
    }

    if (cueAudioRef.current) {
      cueAudioRef.current.pause();
    }

    const audio = new Audio(track.url);
    audio.preload = 'auto';
    audio.loop = Boolean(track.defaultLoop);
    audio.volume = Math.max(0.05, Math.min(1, cueVolume / 100));
    audio.onloadedmetadata = () => {
      setCueTime({ current: 0, duration: audio.duration || 0 });
    };
    audio.ontimeupdate = () => {
      setCueTime({ current: audio.currentTime || 0, duration: audio.duration || 0 });
    };
    audio.onended = () => {
      if (!audio.loop) {
        setIsCuePlaying(false);
      }
    };
    cueAudioRef.current = audio;
    setCueLoop(Boolean(track.defaultLoop));
    setActiveCueId(track.id);
    setIsCuePlaying(true);
    audio.play().catch(() => setIsCuePlaying(false));
  };

  useEffect(() => {
    if (cueAudioRef.current && !isFadingOut) {
      cueAudioRef.current.volume = Math.max(0.05, Math.min(1, cueVolume / 100));
    }
  }, [cueVolume, isFadingOut]);

  useEffect(() => {
    if (cueAudioRef.current) {
      cueAudioRef.current.loop = cueLoop;
    }
  }, [cueLoop]);

  useEffect(() => {
    return () => {
      clearFadeTimer();
      if (cueAudioRef.current) {
        cueAudioRef.current.pause();
        cueAudioRef.current = null;
      }
    };
  }, []);

  const refreshDecks = useCallback(async () => {
    const list = await listSlideDecks();
    setDecks(list);
    return list;
  }, []);

  useEffect(() => {
    refreshDecks();
    const unsub = subscribeSlideDecksChange((nextList) => {
      if (Array.isArray(nextList)) setDecks(nextList);
      else refreshDecks();
    });
    return () => unsub?.();
  }, [refreshDecks]);

  // 활성 덱의 총 페이지 수 로드 및 썸네일 생성
  useEffect(() => {
    let cancelled = false;
    setErrorMsg('');

    if (!activeDeckId || activeDeckId === DEFAULT_COVER_DECK_ID) {
      setTotalPages(1);
      setThumbnails({ 1: standbyCoverUrl });
      return () => {
        cancelled = true;
      };
    }

    (async () => {
      try {
        const pdfDoc = await getLoadedPdfDocument(activeDeckId);
        if (cancelled || !pdfDoc) return;
        const num = pdfDoc.numPages || 1;
        setTotalPages(num);
        if (currentSlideIndex >= num) {
          patchStage({ currentSlideIndex: 0 });
        }

        // 썸네일을 순차적으로 백그라운드 렌더링 (최대 60페이지까지 즉시, 이후는 필요 시)
        setThumbnails({});
        const limit = Math.min(num, 80);
        for (let p = 1; p <= limit; p++) {
          if (cancelled) return;
          const thumb = await renderPdfPageToDataUrl(activeDeckId, p, 300);
          if (cancelled) return;
          setThumbnails((prev) => ({ ...prev, [p]: thumb }));
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(err.message || '장표 PDF를 불러오지 못했습니다.');
          setTotalPages(1);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeDeckId]);

  // 현재 송출 페이지 및 다음 페이지 미리보기 렌더링
  useEffect(() => {
    let cancelled = false;

    if (!activeDeckId || activeDeckId === DEFAULT_COVER_DECK_ID) {
      setCurrentImg(standbyCoverUrl);
      setNextImg('');
      return () => {
        cancelled = true;
      };
    }

    const curPage = Math.max(1, Math.min(currentSlideIndex + 1, totalPages));
    const nxtPage = curPage < totalPages ? curPage + 1 : null;

    (async () => {
      try {
        const curUrl = await renderPdfPageToDataUrl(activeDeckId, curPage, 1024);
        if (!cancelled && curUrl) setCurrentImg(curUrl);
        if (nxtPage) {
          const nxtUrl = await renderPdfPageToDataUrl(activeDeckId, nxtPage, 640);
          if (!cancelled) setNextImg(nxtUrl || '');
        } else if (!cancelled) {
          setNextImg('');
        }
      } catch {
        // 무시
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeDeckId, currentSlideIndex, totalPages]);

  // 선택된 썸네일이 항상 보이도록 부드럽게 스크롤
  useEffect(() => {
    activeThumbRef.current?.scrollIntoView?.({
      behavior: 'smooth',
      inline: 'center',
      block: 'nearest',
    });
  }, [currentSlideIndex]);

  const goToSlide = useCallback(
    (nextIdx) => {
      const clamped = Math.max(0, Math.min(totalPages - 1, nextIdx));
      patchStage({
        showStandbyCover: true,
        showCeremonyFlag: false,
        currentSlideIndex: clamped,
        slideBlackout: false,
      });
    },
    [totalPages, patchStage]
  );

  // 키보드 & 무선 프리젠터 클리커(PageUp/PageDown/화살표/Space) 조종
  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(e.key)) {
        e.preventDefault();
        goToSlide(currentSlideIndex + 1);
      } else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) {
        e.preventDefault();
        goToSlide(currentSlideIndex - 1);
      } else if (e.key === 'Home') {
        e.preventDefault();
        goToSlide(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        goToSlide(totalPages - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentSlideIndex, totalPages, goToSlide]);

  const handleAddDeckClick = async () => {
    setErrorMsg('');
    setStatusMsg('');

    if (pptxSupported) {
      setImporting(true);
      setStatusMsg('파일 선택 중... (PPTX/PPT는 자동으로 PDF 변환됩니다)');
      try {
        const res = await pickAndAddDeckNative();
        if (!res || res.canceled) {
          setStatusMsg('');
          return;
        }
        if (res.error) {
          setErrorMsg(res.error);
          setStatusMsg('');
          return;
        }
        if (res.decks) setDecks(res.decks);
        if (res.deck?.id) {
          patchStage({
            showStandbyCover: true,
            showCeremonyFlag: false,
            activeDeckId: res.deck.id,
            currentSlideIndex: 0,
            slideBlackout: false,
          });
          setStatusMsg(`'${res.deck.name}' 장표가 추가되어 송출 준비 완료되었습니다!`);
          setTimeout(() => setStatusMsg(''), 3500);
        }
      } catch (err) {
        setErrorMsg(err.message || '장표 추가 중 오류가 발생했습니다.');
        setStatusMsg('');
      } finally {
        setImporting(false);
      }
      return;
    }

    fileInputRef.current?.click();
  };

  const handleFileInputChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setImporting(true);
    setErrorMsg('');
    setStatusMsg(`'${file.name}' 장표를 불러오는 중입니다...`);
    try {
      const res = await addSlideDeckFromFile(file);
      if (res?.decks) setDecks(res.decks);
      if (res?.deck?.id) {
        patchStage({
          showStandbyCover: true,
          showCeremonyFlag: false,
          activeDeckId: res.deck.id,
          currentSlideIndex: 0,
          slideBlackout: false,
        });
        setStatusMsg(`'${res.deck.name}' 장표가 추가되었습니다!`);
        setTimeout(() => setStatusMsg(''), 3500);
      }
    } catch (err) {
      setErrorMsg(err.message || '장표 추가에 실패했습니다.');
      setStatusMsg('');
    } finally {
      setImporting(false);
    }
  };

  const handleSelectDeck = (deckId) => {
    setErrorMsg('');
    patchStage({
      showStandbyCover: true,
      showCeremonyFlag: false,
      activeDeckId: deckId,
      currentSlideIndex: 0,
      slideBlackout: false,
    });
  };

  const handleDeleteDeck = async (deckId, deckName) => {
    if (!window.confirm(`'${deckName}' 장표를 목록에서 삭제하시겠습니까?`)) return;
    clearPdfDeckCache(deckId);
    const nextList = await deleteSlideDeck(deckId);
    setDecks(nextList);
    if (activeDeckId === deckId) {
      const fallbackId = nextList[0]?.id || DEFAULT_COVER_DECK_ID;
      patchStage({ activeDeckId: fallbackId, currentSlideIndex: 0, slideBlackout: false });
    }
  };

  const currentDeckName =
    activeDeckId === DEFAULT_COVER_DECK_ID
      ? '기본 행사 표지 장표 (1장)'
      : decks.find((d) => d.id === activeDeckId)?.name || '선택된 장표';

  return (
    <div className="animate-stage-in rounded-2xl bg-[#FAF6EE] border-[3px] border-[#161514] shadow-[5px_5px_0_#2563EB] p-4 sm:p-5 space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.pptx,.ppt"
        onChange={handleFileInputChange}
        className="hidden"
      />

      {/* 상단: 장표 파일 목록 & PDF/PPTX 추가 버튼 */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b-2 border-[#161514]/15 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#2563EB] text-[#FFFFFF] border-2 border-[#161514] text-xs font-black">
            <Presentation className="w-4 h-4 text-[#FACC15]" />
            <span>장표 슬라이드쇼 송출 중</span>
          </span>
          <span className="text-sm font-black text-[#161514] truncate max-w-[260px] sm:max-w-md">
            {currentDeckName}
          </span>
          <span className="px-2.5 py-0.5 rounded-md bg-[#161514] text-[#FACC15] text-xs font-black tabular-nums">
            {currentSlideIndex + 1} / {totalPages} 페이지
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={importing}
            onClick={handleAddDeckClick}
            className="px-3.5 py-2 rounded-xl bg-[#0F9D58] hover:bg-[#15803D] text-[#FFFFFF] border-2 border-[#161514] shadow-[2px_2px_0_#161514] text-xs sm:text-sm font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition"
          >
            {importing ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileUp className="w-4 h-4" />}
            <span>{pptxSupported ? 'PDF · PPTX 장표 추가' : 'PDF 장표 추가'}</span>
          </button>

          <button
            type="button"
            onClick={onSwitchToGame}
            className="px-3.5 py-2 rounded-xl bg-[#161514] hover:bg-[#EA4335] text-[#FACC15] hover:text-[#FFFFFF] border-2 border-[#161514] text-xs sm:text-sm font-black flex items-center gap-1.5 cursor-pointer transition"
          >
            <Gamepad2 className="w-4 h-4" />
            <span>게임 모드로 전환</span>
          </button>
        </div>
      </div>

      {/* 상태/오류 안내 */}
      {statusMsg && (
        <div className="px-3.5 py-2 rounded-xl bg-[#DCFCE7] border-2 border-[#0F9D58] text-xs sm:text-sm font-black text-[#14532D]">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="px-3.5 py-2 rounded-xl bg-[#FEE2E2] border-2 border-[#EA4335] text-xs sm:text-sm font-black text-[#991B1B] flex items-center gap-1.5">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* 등록된 장표 파일 전환 칩 바 */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => handleSelectDeck(DEFAULT_COVER_DECK_ID)}
          className={`px-3 py-1.5 rounded-xl border-2 text-xs font-black flex items-center gap-1.5 cursor-pointer transition ${
            activeDeckId === DEFAULT_COVER_DECK_ID
              ? 'bg-[#FACC15] border-[#161514] text-[#161514] shadow-[2px_2px_0_#161514]'
              : 'bg-[#FFFFFF] border-[#161514]/30 text-[#4A4845] hover:border-[#161514]'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          <span>기본 행사 표지 (1장)</span>
        </button>

        {decks.map((d) => {
          const isSelected = activeDeckId === d.id;
          return (
            <div
              key={d.id}
              className={`inline-flex items-center rounded-xl border-2 overflow-hidden transition ${
                isSelected
                  ? 'bg-[#2563EB] border-[#161514] text-[#FFFFFF] shadow-[2px_2px_0_#161514]'
                  : 'bg-[#FFFFFF] border-[#161514]/30 text-[#161514] hover:border-[#161514]'
              }`}
            >
              <button
                type="button"
                onClick={() => handleSelectDeck(d.id)}
                className="px-3 py-1.5 text-xs font-black flex items-center gap-1.5 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 shrink-0" />
                <span className="max-w-[180px] truncate">{d.name}</span>
                {d.sourceExt && (
                  <span
                    className={`px-1.5 py-0.2 rounded text-[10px] font-black ${
                      isSelected ? 'bg-[#161514] text-[#FACC15]' : 'bg-[#FAF6EE] text-[#4A4845]'
                    }`}
                  >
                    {d.sourceExt}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => handleDeleteDeck(d.id, d.name)}
                title="이 장표 삭제"
                className={`px-2 py-1.5 border-l cursor-pointer transition ${
                  isSelected
                    ? 'border-[#FFFFFF]/25 hover:bg-[#EA4335] text-[#FFFFFF]'
                    : 'border-[#161514]/15 hover:bg-[#FEE2E2] text-[#991B1B]'
                }`}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>

      {/* 중앙: 발표자 도구 스타일 듀얼 프리뷰 (좌: 현재 송출 중 / 우: 다음 장표 + 대형 넘김 버튼) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* 좌측 (7칸): 현재 보조 모니터 송출 화면 미리보기 */}
        <div className="lg:col-span-7 rounded-2xl bg-[#0b1020] border-[3px] border-[#161514] p-3 flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs font-black text-[#FAF6EE] px-1">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#EA4335] animate-pulse" />
              <span>LIVE 현재 보조 모니터 송출 중</span>
            </span>
            <span className="text-[#FACC15] tabular-nums">
              {slideBlackout ? '블랙아웃 (검은 화면)' : `${currentSlideIndex + 1} / ${totalPages}`}
            </span>
          </div>

          <div className="relative w-full aspect-[16/9] bg-[#050812] rounded-xl overflow-hidden flex items-center justify-center border border-white/10">
            {slideBlackout ? (
              <div className="text-center space-y-1 text-[#9CA3AF]">
                <MonitorOff className="w-10 h-10 mx-auto opacity-70" />
                <div className="text-sm font-black">블랙아웃 (보조 모니터 검은 화면 송출 중)</div>
              </div>
            ) : currentImg ? (
              <img
                src={currentImg}
                alt={`현재 슬라이드 ${currentSlideIndex + 1}`}
                className="w-full h-full object-contain select-none"
              />
            ) : (
              <Loader2 className="w-8 h-8 text-[#FACC15] animate-spin" />
            )}
          </div>
        </div>

        {/* 우측 (5칸): 다음 슬라이드 미리보기 + 큼직한 슬라이드 넘김 조종 버튼 */}
        <div className="lg:col-span-5 rounded-2xl bg-[#FFFFFF] border-2 border-[#161514] p-4 flex flex-col justify-between gap-3">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-black text-[#4A4845]">
              <span>NEXT 다음 장표 미리보기</span>
              <span className="tabular-nums">
                {currentSlideIndex + 1 < totalPages
                  ? `${currentSlideIndex + 2} / ${totalPages}`
                  : '마지막 장표'}
              </span>
            </div>

            <div className="w-full aspect-[16/9] bg-[#0b1020] rounded-xl overflow-hidden border-2 border-[#161514]/25 flex items-center justify-center">
              {currentSlideIndex + 1 < totalPages && nextImg ? (
                <img
                  src={nextImg}
                  alt={`다음 슬라이드 ${currentSlideIndex + 2}`}
                  className="w-full h-full object-contain select-none"
                />
              ) : (
                <span className="text-xs font-black text-[#9CA3AF]">
                  {totalPages <= 1
                    ? 'PDF/PPTX 장표를 추가하면 여러 페이지를 넘길 수 있습니다'
                    : '마지막 페이지입니다'}
                </span>
              )}
            </div>
          </div>

          {/* 큼직한 이전/다음 슬라이드 버튼 + 블랙아웃/처음으로 */}
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={currentSlideIndex <= 0}
                onClick={() => goToSlide(currentSlideIndex - 1)}
                className="py-3.5 px-4 rounded-xl bg-[#FAF6EE] hover:bg-[#FACC15] disabled:opacity-40 border-[3px] border-[#161514] shadow-[3px_3px_0_#161514] disabled:shadow-none text-[#161514] font-black text-base flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed transition"
              >
                <ChevronLeft className="w-5 h-5" />
                <span>이전 장</span>
              </button>

              <button
                type="button"
                disabled={currentSlideIndex >= totalPages - 1}
                onClick={() => goToSlide(currentSlideIndex + 1)}
                className="py-3.5 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-40 border-[3px] border-[#161514] shadow-[3px_3px_0_#161514] disabled:shadow-none text-[#FFFFFF] font-black text-base flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed transition"
              >
                <span>다음 장</span>
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={currentSlideIndex === 0 && !slideBlackout}
                onClick={() => goToSlide(0)}
                className="py-2 px-3 rounded-xl bg-[#FAF6EE] hover:bg-[#E5E0D5] disabled:opacity-40 border-2 border-[#161514] text-xs font-black text-[#161514] flex items-center justify-center gap-1 cursor-pointer transition"
              >
                <SkipBack className="w-3.5 h-3.5" />
                <span>첫 장으로</span>
              </button>

              <button
                type="button"
                onClick={() => patchStage({ slideBlackout: !slideBlackout })}
                className={`py-2 px-3 rounded-xl border-2 border-[#161514] text-xs font-black flex items-center justify-center gap-1 cursor-pointer transition ${
                  slideBlackout
                    ? 'bg-[#EA4335] text-[#FFFFFF]'
                    : 'bg-[#FAF6EE] hover:bg-[#161514] text-[#161514] hover:text-[#FFFFFF]'
                }`}
              >
                <MonitorOff className="w-3.5 h-3.5" />
                <span>{slideBlackout ? '검은 화면 해제' : '검은 화면 (블랙아웃)'}</span>
              </button>
            </div>

            <p className="text-[11px] font-bold text-[#4A4845] text-center">
              키보드 <strong>← / →</strong> · <strong>Space</strong> · 무선 프리젠터(<strong>PageUp/Down</strong>) 지원
            </p>
          </div>
        </div>
      </div>

      {/* 하단: 행사 진행 음원 데크 (등장 · 퇴장 · 시상식 배경음악 · 슬라이드 넘김과 독립 재생) */}
      <div className="rounded-2xl bg-[#FFFFFF] border-2 border-[#161514] p-3.5 sm:p-4 space-y-3 shadow-[3px_3px_0_#161514]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#161514] text-[#FACC15] text-xs font-black">
              <Music className="w-3.5 h-3.5" />
              <span>행사 진행 음원</span>
            </span>
            <span className="text-xs font-bold text-[#4A4845]">
              등장 · 퇴장 · 시상식 배경음악 (장표를 넘겨도 음악이 끊기지 않습니다)
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Volume2 className="w-4 h-4 text-[#2563EB]" />
            <input
              type="range"
              min={10}
              max={100}
              value={cueVolume}
              onChange={(e) => setCueVolume(Number(e.target.value))}
              aria-label="행사 음원 볼륨"
              className="w-24 accent-[#2563EB] cursor-pointer"
            />
            <span className="text-xs font-black text-[#161514] tabular-nums w-9">{cueVolume}%</span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {EVENT_CUE_TRACKS.map((track) => {
            const isCurrent = activeCueId === track.id;
            const playingThis = isCurrent && isCuePlaying;
            return (
              <button
                key={track.id}
                type="button"
                onClick={() => handlePlayCueTrack(track)}
                style={
                  playingThis
                    ? { backgroundColor: track.accent, color: '#FFFFFF' }
                    : undefined
                }
                className={`px-3.5 py-3 rounded-xl border-2 border-[#161514] text-left flex items-center justify-between gap-2 cursor-pointer transition ${
                  playingThis
                    ? 'shadow-[3px_3px_0_#161514]'
                    : isCurrent
                    ? 'bg-[#FEF9C3] text-[#161514] shadow-[3px_3px_0_#161514]'
                    : 'bg-[#FAF6EE] hover:bg-[#FEF9C3] text-[#161514] shadow-[2px_2px_0_#161514]'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-black truncate">{track.label}</div>
                  <div
                    className={`text-[11px] font-bold mt-0.5 truncate ${
                      playingThis ? 'text-white/90' : 'text-[#4A4845]'
                    }`}
                  >
                    {playingThis ? '▶ 재생 중 (클릭 시 일시정지)' : track.badge}
                  </div>
                </div>
                <span
                  className={`w-8 h-8 rounded-full border-2 border-[#161514] flex items-center justify-center shrink-0 ${
                    playingThis ? 'bg-[#FACC15] text-[#161514]' : 'bg-[#FFFFFF] text-[#161514]'
                  }`}
                >
                  {playingThis ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                </span>
              </button>
            );
          })}
        </div>

        {activeCueId && (
          <div className="flex flex-wrap items-center gap-2.5 bg-[#FAF6EE] border-2 border-[#161514] rounded-xl px-3.5 py-2">
            <span className="text-xs font-black text-[#161514] shrink-0">
              {EVENT_CUE_TRACKS.find((t) => t.id === activeCueId)?.shortLabel}
            </span>
            <input
              type="range"
              min={0}
              max={cueTime.duration || 100}
              step={0.1}
              value={cueTime.current}
              onChange={(e) => {
                const nextSec = Number(e.target.value);
                if (cueAudioRef.current) cueAudioRef.current.currentTime = nextSec;
                setCueTime((prev) => ({ ...prev, current: nextSec }));
              }}
              aria-label="행사 음원 재생 위치"
              className="flex-1 min-w-[120px] accent-[#2563EB] cursor-pointer"
            />
            <span className="text-xs font-mono font-black text-[#4A4845] tabular-nums shrink-0">
              {formatCueTime(cueTime.current)} / {formatCueTime(cueTime.duration)}
            </span>
            <button
              type="button"
              onClick={() => setCueLoop((l) => !l)}
              title="반복 재생 전환"
              className={`px-2.5 py-1 rounded-lg border-2 border-[#161514] text-xs font-black flex items-center gap-1 cursor-pointer transition ${
                cueLoop ? 'bg-[#2563EB] text-[#FFFFFF]' : 'bg-[#FFFFFF] text-[#4A4845]'
              }`}
            >
              <Repeat className="w-3.5 h-3.5" />
              <span>{cueLoop ? '반복 ON' : '1회'}</span>
            </button>
            <button
              type="button"
              disabled={isFadingOut || !isCuePlaying}
              onClick={fadeOutAndStopCue}
              className="px-2.5 py-1 rounded-lg bg-[#FEF9C3] hover:bg-[#FACC15] disabled:opacity-40 border-2 border-[#161514] text-xs font-black text-[#161514] flex items-center gap-1 cursor-pointer transition"
            >
              <TrendingDown className="w-3.5 h-3.5 text-[#EA4335]" />
              <span>{isFadingOut ? '줄어드는 중...' : '서서히 정지'}</span>
            </button>
            <button
              type="button"
              onClick={stopCueAudio}
              className="px-2.5 py-1 rounded-lg bg-[#FEE2E2] hover:bg-[#EA4335] text-[#991B1B] hover:text-[#FFFFFF] border-2 border-[#161514] text-xs font-black flex items-center gap-1 cursor-pointer transition"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>즉시 정지</span>
            </button>
          </div>
        )}
      </div>

      {/* 하단: 전체 페이지 썸네일 스트립 (원하는 페이지 즉시 점프) */}
      {totalPages > 1 && (
        <div className="pt-2 border-t-2 border-[#161514]/15">
          <div className="flex items-center gap-2.5 overflow-x-auto pb-2">
            {Array.from({ length: totalPages }, (_, idx) => {
              const pageNum = idx + 1;
              const isActive = currentSlideIndex === idx;
              const thumbUrl = thumbnails[pageNum];
              return (
                <button
                  key={pageNum}
                  ref={isActive ? activeThumbRef : null}
                  type="button"
                  onClick={() => goToSlide(idx)}
                  className={`shrink-0 w-32 rounded-xl border-[3px] overflow-hidden text-left transition cursor-pointer ${
                    isActive
                      ? 'border-[#EA4335] shadow-[3px_3px_0_#161514] scale-[1.03]'
                      : 'border-[#161514]/30 hover:border-[#2563EB] opacity-85 hover:opacity-100'
                  }`}
                >
                  <div className="w-full aspect-[16/9] bg-[#0b1020] flex items-center justify-center overflow-hidden">
                    {thumbUrl ? (
                      <img
                        src={thumbUrl}
                        alt={`${pageNum}페이지`}
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <span className="text-[11px] font-black text-[#9CA3AF] tabular-nums">
                        {pageNum}P
                      </span>
                    )}
                  </div>
                  <div
                    className={`px-2 py-0.5 text-[11px] font-black text-center tabular-nums ${
                      isActive ? 'bg-[#EA4335] text-[#FFFFFF]' : 'bg-[#FFFFFF] text-[#161514]'
                    }`}
                  >
                    {pageNum} 페이지
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
