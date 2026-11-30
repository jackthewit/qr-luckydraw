import React, { useState } from 'react';
import { CalendarPlus, CheckCircle2, Copy, Trash2, Users, Trophy, Play } from 'lucide-react';

export default function EventsTab({
  activeEvent,
  eventsSummary,
  createEvent,
  activateEvent,
  deleteEvent,
}) {
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [includeSample, setIncludeSample] = useState(false);
  const [busy, setBusy] = useState(false);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    try {
      await createEvent({
        title: title.trim(),
        subtitle: subtitle.trim(),
        includeSample,
      });
      setTitle('');
      setSubtitle('');
      setIncludeSample(false);
    } finally {
      setBusy(false);
    }
  };

  const handleDuplicate = async (ev) => {
    await createEvent({
      title: `${ev.title} (사본)`,
      duplicateFromId: ev.id,
      includeSample: false,
    });
  };

  const handleDelete = async (ev) => {
    const msg =
      eventsSummary.length <= 1
        ? `'${ev.title}' 행사를 삭제하고 깨끗한 새 기본 행사로 초기화하시겠습니까?`
        : `'${ev.title}' 행사와 포함된 참가자(${ev.participantCount}명) 데이터를 영구 삭제하시겠습니까?`;
    if (!window.confirm(msg)) return;
    await deleteEvent(ev.id);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <form
        onSubmit={handleCreate}
        className="lg:col-span-5 rounded-2xl bg-[#FFFFFF] border-2 border-[#161514] shadow-[4px_4px_0_#161514] p-6 space-y-4"
      >
        <h2 className="text-base font-black text-[#161514] flex items-center gap-2">
          <CalendarPlus className="w-5 h-5 text-[#2563EB]" />
          <span>새로운 행사 추가하기</span>
        </h2>
        <p className="text-xs sm:text-sm font-bold text-[#4A4845] leading-relaxed">
          세션별·부서별·일자별 행사를 각각 독립된 명단으로 만들어 즉시 전환할 수 있습니다.
        </p>

        <div>
          <label className="block text-xs sm:text-sm font-black text-[#161514] mb-1.5">
            새 행사 이름 *
          </label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="예: 2026 그랜드 페스티벌 2부 럭키드로우"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF6EE] border-2 border-[#161514] text-sm font-bold text-[#161514] placeholder-[#6B665F] focus:outline-none focus:bg-[#FFFFFF] focus:ring-2 focus:ring-[#2563EB]"
          />
        </div>

        <div>
          <label className="block text-xs sm:text-sm font-black text-[#161514] mb-1.5">
            환영 부제목 (선택)
          </label>
          <input
            type="text"
            value={subtitle}
            onChange={(e) => setSubtitle(e.target.value)}
            placeholder="예: 행운의 주인공을 지금 공개합니다!"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF6EE] border-2 border-[#161514] text-sm font-bold text-[#161514] placeholder-[#6B665F] focus:outline-none focus:bg-[#FFFFFF] focus:ring-2 focus:ring-[#2563EB]"
          />
        </div>

        <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-[#161514] cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={includeSample}
            onChange={(e) => setIncludeSample(e.target.checked)}
            className="rounded accent-[#2563EB] w-4 h-4"
          />
          <span>테스트·리허설용 가상 참가자 16명 미리 넣기</span>
        </label>

        <button
          type="submit"
          disabled={busy || !title.trim()}
          className="w-full py-3.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-[#FFFFFF] border-2 border-[#161514] shadow-[3px_3px_0_#161514] font-black text-sm cursor-pointer disabled:opacity-40 transition"
        >
          {busy ? '생성 중...' : '+ 새 행사 만들고 바로 전환하기'}
        </button>
      </form>

      <div className="lg:col-span-7 rounded-2xl bg-[#FFFFFF] border-2 border-[#161514] shadow-[4px_4px_0_#161514] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#161514]/12 pb-3">
          <h2 className="text-base font-black text-[#161514] tabular-nums">
            등록된 행사 목록 ({eventsSummary.length}개)
          </h2>
          <span className="text-xs font-bold text-[#4A4845]">
            전환 시 송출 화면과 QR 접수 화면이 즉시 연동됩니다
          </span>
        </div>

        <div className="space-y-3">
          {eventsSummary.map((ev) => {
            const isActive = ev.id === activeEvent.id;
            return (
              <div
                key={ev.id}
                className={`rounded-2xl border-2 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition ${
                  isActive
                    ? 'bg-[#FEF9C3] border-[#161514] shadow-[4px_4px_0_#2563EB]'
                    : 'bg-[#FAF6EE] border-[#161514]/25 hover:border-[#161514]'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {isActive && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#2563EB] text-[#FFFFFF] border border-[#161514] text-xs font-black">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        현재 진행 중
                      </span>
                    )}
                    <h3 className="text-base font-black text-[#161514]">{ev.title}</h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm font-bold text-[#4A4845] tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Users className="w-4 h-4 text-[#2563EB]" />
                      참가자 {ev.participantCount}명
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Trophy className="w-4 h-4 text-[#EA4335]" />
                      당첨자 {ev.winnerCount}명
                    </span>
                    <span className={ev.isRegistrationOpen ? 'text-[#0F9D58]' : 'text-[#EA4335]'}>
                      {ev.isRegistrationOpen ? 'QR 접수 열림' : 'QR 접수 마감'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {!isActive && (
                    <button
                      type="button"
                      onClick={() => activateEvent(ev.id)}
                      className="px-3.5 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-[#FFFFFF] border-2 border-[#161514] text-xs font-black flex items-center gap-1 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>전환</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleDuplicate(ev)}
                    title="이 행사 설정 복제"
                    className="px-3 py-2 rounded-xl bg-[#FFFFFF] hover:bg-[#FAF6EE] border-2 border-[#161514] text-xs font-black text-[#161514] flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5 text-[#2563EB]" />
                    <span>복제</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDelete(ev)}
                    title="행사 삭제"
                    className="px-3 py-2 rounded-xl bg-[#FEE2E2] hover:bg-[#EA4335] border-2 border-[#161514] text-xs font-black text-[#991B1B] hover:text-[#FFFFFF] flex items-center gap-1 cursor-pointer transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>삭제</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
