import React, { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import confetti from 'canvas-confetti';
import {
  CheckCircle2,
  Trophy,
  Building2,
  User,
  RefreshCw,
  Lock,
  PlusCircle,
  Crown,
  AlertCircle,
} from 'lucide-react';
import { useEventStore } from '../context/EventContext.jsx';
import { HolidayGarlandLights } from '../components/common/FestiveDecor.jsx';
import { RISO_CONFETTI_COLORS } from '../utils/stagePerformance.js';

function getOrCreateDeviceToken() {
  const key = 'luckydraw_device_token_v1';
  let token = localStorage.getItem(key);
  if (!token) {
    token = `dev_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`;
    localStorage.setItem(key, token);
  }
  return token;
}

export default function JoinPage() {
  const { eventId: paramEventId } = useParams();
  const [searchParams] = useSearchParams();
  const targetEventId = paramEventId || searchParams.get('event') || 'active';

  const { activeEvent, addParticipant } = useEventStore();
  const [specificEvent, setSpecificEvent] = useState(null);
  const [serverMyEntries, setServerMyEntries] = useState([]);
  const [loadingEvent, setLoadingEvent] = useState(true);

  const [name, setName] = useState('');
  const [org, setOrg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [justSubmitted, setJustSubmitted] = useState(false);
  const [lastSubmittedTicket, setLastSubmittedTicket] = useState(null);
  const orgInputRef = useRef(null);

  const formatPersonLabel = (person) => {
    if (!person) return '';
    const cleanOrg = String(person.org || '').trim();
    const cleanName = String(person.name || '').trim();
    return cleanOrg ? `${cleanOrg} ${cleanName}님` : `${cleanName}님`;
  };

  const deviceToken = useMemo(() => getOrCreateDeviceToken(), []);

  const syncWithServer = useCallback(
    async (evId) => {
      setLoadingEvent(true);
      try {
        const res = await fetch(`/api/events/${evId}?deviceToken=${encodeURIComponent(deviceToken)}`, {
          cache: 'no-store',
        });
        if (!res.ok) throw new Error('행사를 찾을 수 없습니다.');
        const data = await res.json();
        setSpecificEvent(data.event);
        setServerMyEntries(Array.isArray(data.myEntries) ? data.myEntries : []);
      } catch {
        // 기본 활성 행사 데이터 사용
      } finally {
        setLoadingEvent(false);
      }
    },
    [deviceToken]
  );

  useEffect(() => {
    syncWithServer(targetEventId);
  }, [targetEventId, syncWithServer]);

  const currentEvent = useMemo(() => {
    if (activeEvent && (!specificEvent || activeEvent.id === specificEvent.id)) {
      return activeEvent;
    }
    return specificEvent || activeEvent;
  }, [activeEvent, specificEvent]);

  const myTickets = useMemo(() => {
    if (!currentEvent?.participants) return [];
    const currentVer = currentEvent.deviceResetVersion || 1;
    const savedIdsKey = `luckydraw_ticket_ids_${currentEvent.id}_v${currentVer}`;
    let localIds = [];
    try {
      localIds = JSON.parse(localStorage.getItem(savedIdsKey) || '[]');
    } catch {
      localIds = [];
    }

    const serverIds = new Set(serverMyEntries.map((e) => e.id));
    localIds.forEach((id) => serverIds.add(id));

    return currentEvent.participants.filter(
      (p) =>
        serverIds.has(p.id) ||
        (p.deviceToken && p.deviceToken === deviceToken)
    );
  }, [currentEvent, serverMyEntries, deviceToken]);

  const maxQrPerDevice = Number(currentEvent?.maxQrPerDevice ?? 1);
  const canRegisterMoreOnDevice = maxQrPerDevice === 0 || myTickets.length < maxQrPerDevice;

  const anyWinCount = useMemo(
    () => myTickets.reduce((acc, t) => acc + Number(t.winCount || (t.isWinner ? 1 : 0)), 0),
    [myTickets]
  );

  useEffect(() => {
    if (anyWinCount > 0) {
      confetti({
        particleCount: 95,
        spread: 75,
        colors: RISO_CONFETTI_COLORS,
        origin: { y: 0.6 },
      });
    }
  }, [anyWinCount]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!currentEvent) return;
    setErrorMsg('');

    const cleanName = name.trim();
    const cleanOrg = org.trim();
    if (!cleanName) {
      setErrorMsg(`${currentEvent.nameLabel || '이름'}을 먼저 적어 주세요.`);
      return;
    }
    if (currentEvent.requireOrg && !cleanOrg) {
      setErrorMsg(`${currentEvent.orgLabel || '소속'}을 적어 주세요.`);
      return;
    }

    setSubmitting(true);
    try {
      const res = await addParticipant(currentEvent.id, {
        name: cleanName,
        org: cleanOrg,
        source: 'qr',
        deviceToken,
      });

      const issued = res.participant;
      const currentVer = currentEvent.deviceResetVersion || 1;
      const savedIdsKey = `luckydraw_ticket_ids_${currentEvent.id}_v${currentVer}`;
      let prevIds = [];
      try {
        prevIds = JSON.parse(localStorage.getItem(savedIdsKey) || '[]');
      } catch {
        prevIds = [];
      }
      if (!prevIds.includes(issued.id)) {
        prevIds.push(issued.id);
        localStorage.setItem(savedIdsKey, JSON.stringify(prevIds));
      }

      setServerMyEntries((prev) => {
        if (prev.some((x) => x.id === issued.id)) return prev;
        return [...prev, issued];
      });
      setLastSubmittedTicket(issued);
      setName('');
      setOrg('');
      setJustSubmitted(true);
      setShowAddForm(false);

      confetti({
        particleCount: 70,
        spread: 70,
        colors: RISO_CONFETTI_COLORS,
        origin: { y: 0.65 },
      });
    } catch (err) {
      if (err.data?.participant) {
        const matched = err.data.participant;
        const currentVer = currentEvent.deviceResetVersion || 1;
        const savedIdsKey = `luckydraw_ticket_ids_${currentEvent.id}_v${currentVer}`;
        try {
          const prevIds = JSON.parse(localStorage.getItem(savedIdsKey) || '[]');
          if (!prevIds.includes(matched.id)) {
            prevIds.push(matched.id);
            localStorage.setItem(savedIdsKey, JSON.stringify(prevIds));
          }
        } catch {}

        setServerMyEntries((prev) => {
          if (prev.some((x) => x.id === matched.id)) return prev;
          return [...prev, matched];
        });
        setJustSubmitted(false);
        setShowAddForm(false);
        setErrorMsg('');
        return;
      }
      setErrorMsg(err.message || '등록 중 문제가 생겼습니다. 다시 눌러 주세요.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingEvent && !currentEvent) {
    return (
      <div className="min-h-screen bg-[#FAF6EE] text-[#161514] flex items-center justify-center p-6">
        <div className="bg-[#FFFFFF] border-[3px] border-[#161514] shadow-[5px_5px_0_#161514] rounded-2xl px-6 py-5 flex items-center gap-3 text-xl font-black">
          <RefreshCw className="w-7 h-7 animate-spin text-[#2563EB] shrink-0" />
          <span>화면을 불러오는 중입니다...</span>
        </div>
      </div>
    );
  }

  if (!currentEvent) {
    return (
      <div className="min-h-screen bg-[#FAF6EE] text-[#161514] flex items-center justify-center p-6">
        <p className="bg-[#FFFFFF] border-[3px] border-[#161514] rounded-2xl px-6 py-5 text-xl font-black text-center">
          진행 중인 행사를 찾을 수 없습니다.
        </p>
      </div>
    );
  }

  const displayTitle = currentEvent.joinTitle?.trim() || currentEvent.title;
  // 사후 중복 확인 모드(maxQrPerDevice === 0)에서는 재접속 시 "이미 등록됨" 대신 바로 입력창을 띄우고,
  // 기기값(deviceToken/cookieDeviceId)만 백그라운드로 수집해 관리자가 사후 중복 예외처리할 수 있도록 지원
  const isPostCheckMode = maxQrPerDevice === 0;
  const displayedTickets = isPostCheckMode
    ? lastSubmittedTicket
      ? [lastSubmittedTicket]
      : myTickets.slice(-1)
    : myTickets;
  const shouldShowTicketView = isPostCheckMode
    ? justSubmitted && displayedTickets.length > 0 && !showAddForm
    : myTickets.length > 0 && !showAddForm;
  const nameLabel = currentEvent.nameLabel || '이름';
  const orgLabel = currentEvent.orgLabel || '소속';

  return (
    <div className="min-h-screen bg-[#FAF6EE] text-[#161514] flex flex-col justify-between relative overflow-x-hidden">
      <HolidayGarlandLights />

      <div className="relative z-10 w-full max-w-lg mx-auto my-auto px-4 sm:px-6 py-6 sm:py-8">
        {/* 어르신도 한눈에 읽히는 초대형 상단 제목 */}
        <header className="text-center mb-6 sm:mb-7 space-y-2.5">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#FACC15] border-[3px] border-[#161514] shadow-[3px_3px_0_#161514] text-base font-black text-[#161514]">
            <Trophy className="w-5 h-5 text-[#EA4335]" />
            <span>행운권 추첨 참가</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight leading-snug text-[#161514] break-keep">
            {displayTitle}
          </h1>
          {!shouldShowTicketView && (
            <p className="text-lg sm:text-xl font-extrabold text-[#3B3834] leading-relaxed break-keep">
              {currentEvent.joinSubtitle || '아래 빈칸을 채우고 파란 버튼을 눌러 주세요.'}
            </p>
          )}
        </header>

        {/* 1) 등록 완료 / 이미 등록 완료 초대형 확인 화면 */}
        {shouldShowTicketView ? (
          <div className="space-y-5 animate-stage-in">
            {displayedTickets.map((ticket, tIdx) => {
              const personDisplay = formatPersonLabel(ticket);
              const isAlreadyDone = !justSubmitted;
              return (
                <div
                  key={ticket.id}
                  className={`rounded-3xl overflow-hidden border-4 border-[#161514] ${
                    ticket.isWinner
                      ? 'bg-[#FACC15] shadow-[8px_8px_0_#EA4335]'
                      : 'bg-[#FFFFFF] shadow-[8px_8px_0_#0F9D58]'
                  }`}
                >
                  <div
                    className={`py-4 px-5 border-b-4 border-[#161514] flex items-center justify-center gap-2.5 text-xl sm:text-2xl font-black text-[#FFFFFF] ${
                      ticket.isWinner ? 'bg-[#EA4335]' : 'bg-[#0F9D58]'
                    }`}
                  >
                    {ticket.isWinner ? (
                      <>
                        <Crown className="w-8 h-8 text-[#FACC15] fill-[#FACC15] shrink-0" />
                        <span>축하합니다! 당첨!</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-8 h-8 shrink-0" />
                        <span>
                          {isAlreadyDone
                            ? '이미 등록이 완료되셨습니다'
                            : '등록이 완료되었습니다!'}
                          {myTickets.length > 1 ? ` (${tIdx + 1})` : ''}
                        </span>
                      </>
                    )}
                  </div>

                  <div className="px-5 py-8 text-center space-y-3">
                    {!ticket.isWinner && (
                      <p className="text-xl sm:text-2xl font-black text-[#0F9D58] break-keep leading-snug">
                        {isAlreadyDone
                          ? '이미 등록이 완료되셨습니다'
                          : '참가 등록이 완료되었습니다!'}
                      </p>
                    )}

                    <div className="rounded-2xl bg-[#FAF6EE] border-[3px] border-[#161514] px-4 py-6 space-y-1.5">
                      <div className="text-3xl sm:text-4xl font-black tracking-tight text-[#161514] leading-snug break-keep">
                        &lsquo;{personDisplay}&rsquo;
                      </div>
                      {ticket.org && (
                        <div className="text-lg sm:text-xl font-extrabold text-[#2563EB] break-keep">
                          {ticket.org} · {ticket.name}
                        </div>
                      )}
                    </div>

                    {ticket.isWinner && (
                      <div className="mt-4 px-5 py-4 rounded-2xl bg-[#161514] text-[#FACC15] text-xl font-black">
                        🎉 무대 앞으로 나와 주세요!
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            <div className="rounded-3xl bg-[#FFFFFF] border-[3px] border-[#161514] shadow-[5px_5px_0_#161514] p-6 text-center space-y-2">
              <p className="text-xl sm:text-2xl font-black text-[#161514] leading-snug break-keep">
                다시 입력하지 않으셔도 됩니다!
              </p>
              <p className="text-lg font-extrabold text-[#3B3834] leading-relaxed break-keep">
                이제 휴대폰을 내려놓고 앞의 큰 화면을 함께 봐주세요.
              </p>
            </div>

            {canRegisterMoreOnDevice && currentEvent.isRegistrationOpen && (
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setShowAddForm(true);
                }}
                className="w-full py-5 px-6 rounded-2xl bg-[#FFFFFF] hover:bg-[#FEF9C3] border-[3px] border-[#161514] shadow-[5px_5px_0_#161514] text-xl font-black text-[#161514] flex items-center justify-center gap-2.5 transition cursor-pointer"
              >
                <PlusCircle className="w-7 h-7 text-[#2563EB] shrink-0" />
                <span>
                  다른 분 추가 신청하기
                  {maxQrPerDevice > 0 ? ` (${maxQrPerDevice - myTickets.length}회 남음)` : ''}
                </span>
              </button>
            )}
          </div>
        ) : !currentEvent.isRegistrationOpen ? (
          /* 2) 접수 마감 초대형 안내 */
          <div className="rounded-3xl bg-[#FFFFFF] border-4 border-[#161514] shadow-[8px_8px_0_#EA4335] p-8 text-center space-y-4">
            <div className="w-20 h-20 rounded-2xl bg-[#FEE2E2] border-[3px] border-[#161514] text-[#EA4335] flex items-center justify-center mx-auto">
              <Lock className="w-10 h-10" />
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-[#161514] break-keep">
              참가 신청이 마감되었습니다
            </h2>
            <p className="text-lg sm:text-xl font-extrabold text-[#3B3834] leading-relaxed break-keep">
              잠시 후 큰 화면에서 행운권 추첨이 시작됩니다!
            </p>
          </div>
        ) : (
          /* 3) 어르신 친화 초대형 참가 입력 폼 */
          <form
            onSubmit={handleSubmit}
            className="rounded-3xl bg-[#FFFFFF] border-4 border-[#161514] shadow-[8px_8px_0_#161514] p-6 sm:p-7 space-y-6"
          >
            {errorMsg && (
              <div
                role="alert"
                className="rounded-2xl bg-[#FEE2E2] border-[3px] border-[#EA4335] px-5 py-4 text-lg sm:text-xl font-black text-[#991B1B] flex items-start gap-3 break-keep"
              >
                <AlertCircle className="w-7 h-7 shrink-0 mt-0.5 text-[#EA4335]" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* 1번 입력칸: 이름 */}
            <div className="space-y-2.5">
              <label
                htmlFor="join-name-input"
                className="flex items-center gap-2.5 text-xl sm:text-2xl font-black text-[#161514]"
              >
                <span className="w-8 h-8 rounded-full bg-[#2563EB] text-[#FFFFFF] border-2 border-[#161514] text-base font-black flex items-center justify-center shrink-0">
                  1
                </span>
                <span>{nameLabel}</span>
                <span className="px-2.5 py-0.5 rounded-md bg-[#FEE2E2] text-[#991B1B] border border-[#EA4335] text-sm font-black">
                  필수
                </span>
              </label>
              <div className="relative">
                <User className="w-7 h-7 text-[#2563EB] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="join-name-input"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      orgInputRef.current?.focus();
                    }
                  }}
                  placeholder={currentEvent.namePlaceholder || '예: 홍길동'}
                  maxLength={30}
                  autoComplete="name"
                  enterKeyHint="next"
                  className="w-full pl-14 pr-5 py-5 rounded-2xl bg-[#FAF6EE] border-[3px] border-[#161514] text-2xl font-black text-[#161514] placeholder-[#6B665F] focus:outline-none focus:bg-[#FEFCE8] focus:border-[#2563EB] focus:ring-4 focus:ring-[#2563EB]/25"
                />
              </div>
            </div>

            {/* 2번 입력칸: 소속 */}
            <div className="space-y-2.5">
              <label
                htmlFor="join-org-input"
                className="flex items-center gap-2.5 text-xl sm:text-2xl font-black text-[#161514]"
              >
                <span className="w-8 h-8 rounded-full bg-[#0F9D58] text-[#FFFFFF] border-2 border-[#161514] text-base font-black flex items-center justify-center shrink-0">
                  2
                </span>
                <span>{orgLabel}</span>
                {currentEvent.requireOrg ? (
                  <span className="px-2.5 py-0.5 rounded-md bg-[#FEE2E2] text-[#991B1B] border border-[#EA4335] text-sm font-black">
                    필수
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-md bg-[#FAF6EE] text-[#4A4845] border border-[#161514]/30 text-sm font-black">
                    선택
                  </span>
                )}
              </label>
              <div className="relative">
                <Building2 className="w-7 h-7 text-[#0F9D58] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={orgInputRef}
                  id="join-org-input"
                  type="text"
                  value={org}
                  onChange={(e) => setOrg(e.target.value)}
                  placeholder={currentEvent.orgPlaceholder || '소속이나 모임을 적어 주세요'}
                  maxLength={40}
                  autoComplete="organization"
                  enterKeyHint="done"
                  className="w-full pl-14 pr-5 py-5 rounded-2xl bg-[#FAF6EE] border-[3px] border-[#161514] text-2xl font-black text-[#161514] placeholder-[#6B665F] focus:outline-none focus:bg-[#FEFCE8] focus:border-[#2563EB] focus:ring-4 focus:ring-[#2563EB]/25"
                />
              </div>
            </div>

            {/* 초대형 파란 제출 버튼 (터치 영역 극대화) */}
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-6 px-6 rounded-2xl bg-[#2563EB] hover:bg-[#1D4ED8] active:translate-y-1 text-[#FFFFFF] border-4 border-[#161514] shadow-[6px_6px_0_#161514] font-black text-2xl sm:text-[26px] flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50 transition"
            >
              <CheckCircle2 className="w-8 h-8 text-[#FACC15] shrink-0" />
              <span>{submitting ? '등록 중입니다...' : '참가 신청하기'}</span>
            </button>

            {myTickets.length > 0 && (
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="w-full py-3.5 rounded-xl bg-[#FAF6EE] border-2 border-[#161514] text-lg font-black text-[#161514] cursor-pointer"
              >
                내 신청 완료 화면으로 돌아가기
              </button>
            )}
          </form>
        )}
      </div>

      <footer className="relative z-10 text-center text-base font-black text-[#4A4845] pb-6 px-4 tabular-nums">
        현재 <strong className="text-[#2563EB]">{currentEvent.participants?.length || 0}명</strong> 참가 중
      </footer>
    </div>
  );
}
