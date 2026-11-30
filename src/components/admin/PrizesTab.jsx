import React, { useState } from 'react';
import {
  Trophy,
  Download,
  RotateCcw,
  Crown,
  UserX,
  UserCheck,
  StickyNote,
  Edit3,
  Check,
  X,
} from 'lucide-react';

const MODE_NAMES = {
  spotlight: '선물상자 서바이벌',
  lantern: '최후의 등불',
  pinspot: '스타라이트 볼',
  slot: '럭키 777 슬롯',
  lotto: '팝 캡슐 가챠',
  grand: '대상 피날레 (전원 포함)',
};

export default function PrizesTab({ event, updateParticipant, saveDrawMemo, revertDraw, resetDraws }) {
  const history = event?.drawHistory || [];
  const absentPeople = (event?.participants || []).filter((p) => p.isAbsent);
  const [editingHistId, setEditingHistId] = useState(null);
  const [editingMemoText, setEditingMemoText] = useState('');
  const [savingMemoId, setSavingMemoId] = useState(null);

  const startEditMemo = (h) => {
    setEditingHistId(h.id);
    setEditingMemoText(h.memo || '');
  };

  const handleSaveRowMemo = async (histId) => {
    if (!saveDrawMemo) return;
    setSavingMemoId(histId);
    try {
      await saveDrawMemo(event.id, {
        historyIds: [histId],
        memo: editingMemoText.trim(),
      });
      setEditingHistId(null);
    } finally {
      setSavingMemoId(null);
    }
  };

  const exportWinnersCsv = () => {
    const headers = ['구분', '고유번호(5자리)', '이름', '소속', '당첨메모', '추첨게임', '보충여부', '당첨일시'];
    const rows = history.map((h) => [
      `"${h.isGrandPrize ? '대상 (전원 포함)' : '일반 추첨'}"`,
      `="${h.code}"`,
      `"${(h.name || '').replace(/"/g, '""')}"`,
      `"${(h.org || '').replace(/"/g, '""')}"`,
      `"${(h.memo || '').replace(/"/g, '""')}"`,
      `"${MODE_NAMES[h.drawMode] || h.drawMode || ''}"`,
      h.isReplacement ? '보충추첨' : '정상',
      h.wonAt ? new Date(h.wonAt).toLocaleString('ko-KR') : '',
    ]);
    const csv = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${event.title}_당첨자명단.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* 불참(부재 제외) 인원 관리 섹션 */}
      <section className="rounded-2xl bg-[#FFFFFF] border-2 border-[#161514] shadow-[4px_4px_0_#161514] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#161514]/12 pb-3">
          <h2 className="text-base font-black text-[#161514] flex items-center gap-2 tabular-nums">
            <UserX className="w-5 h-5 text-[#EA4335]" />
            <span>부재 제외(안 온 사람) 명단 ({absentPeople.length}명)</span>
          </h2>
          <span className="text-xs sm:text-sm font-bold text-[#4A4845]">
            제외된 참가자는 모든 보충·일반·대상 추첨에서 빠지며, 실수 시 언제든 출석 복구할 수 있습니다
          </span>
        </div>

        {absentPeople.length === 0 ? (
          <p className="text-sm font-bold text-[#4A4845] py-4 text-center bg-[#FAF6EE] rounded-xl border border-[#161514]/15">
            현재 부재 제외 처리된 참가자가 없습니다.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {absentPeople.map((p) => (
              <div
                key={p.id}
                className="rounded-xl bg-[#FEF2F2] border-2 border-[#EA4335] px-4 py-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-xs font-mono font-black text-[#991B1B]">#{p.code}</div>
                  <div className="text-sm font-black text-[#161514] truncate">
                    {p.name}{' '}
                    <span className="text-xs font-bold text-[#4A4845]">· {p.org || '-'}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => updateParticipant(event.id, p.id, { isAbsent: false })}
                  className="px-3 py-1.5 rounded-lg bg-[#FFFFFF] hover:bg-[#DCFCE7] border-2 border-[#161514] text-xs font-black text-[#14532D] flex items-center gap-1 cursor-pointer shrink-0 transition"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>출석 복구</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 누적 당첨자 기록 섹션 */}
      <section className="rounded-2xl bg-[#FFFFFF] border-2 border-[#161514] shadow-[4px_4px_0_#161514] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#161514]/12 pb-3">
          <h2 className="text-base font-black text-[#161514] flex items-center gap-2 tabular-nums">
            <Trophy className="w-5 h-5 text-[#2563EB]" />
            <span>누적 당첨자 기록 ({history.length}건)</span>
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            {history.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={exportWinnersCsv}
                  className="px-3.5 py-2 rounded-xl bg-[#DCFCE7] hover:bg-[#BBF7D0] border-2 border-[#161514] text-xs sm:text-sm font-black text-[#14532D] flex items-center gap-1.5 cursor-pointer transition"
                >
                  <Download className="w-4 h-4" />
                  <span>당첨자 CSV 저장</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm('모든 당첨 및 불참 기록을 초기화하시겠습니까?')) {
                      resetDraws(event.id);
                    }
                  }}
                  className="px-3.5 py-2 rounded-xl bg-[#FEE2E2] hover:bg-[#EA4335] text-[#991B1B] hover:text-[#FFFFFF] border-2 border-[#161514] text-xs sm:text-sm font-black flex items-center gap-1.5 cursor-pointer transition"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>전체 당첨·불참 초기화</span>
                </button>
              </>
            )}
          </div>
        </div>

        {history.length === 0 ? (
          <p className="text-sm font-bold text-[#4A4845] py-10 text-center bg-[#FAF6EE] rounded-xl border border-[#161514]/15">
            아직 확정된 당첨 내역이 없습니다.
          </p>
        ) : (
          <div className="space-y-2.5">
            {history.map((h) => (
              <div
                key={h.id}
                className={`rounded-xl border-2 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 ${
                  h.isGrandPrize
                    ? 'bg-[#FEF9C3] border-[#161514] shadow-[3px_3px_0_#EA4335]'
                    : 'bg-[#FAF6EE] border-[#161514]/25'
                }`}
              >
                <div className="flex flex-wrap items-center gap-2.5">
                  {h.isGrandPrize ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#EA4335] text-[#FFFFFF] border border-[#161514] text-xs font-black">
                      <Crown className="w-3.5 h-3.5 text-[#FACC15]" />
                      대상 (전원 포함)
                    </span>
                  ) : (
                    <span className="px-2.5 py-1 rounded-md bg-[#161514] text-[#FACC15] text-xs font-black">
                      일반 추첨
                    </span>
                  )}
                  {h.isReplacement && (
                    <span className="px-2 py-0.5 rounded bg-[#0F9D58] text-[#FFFFFF] text-[11px] font-black">
                      보충 선발
                    </span>
                  )}
                  <span className="tabular-nums text-xs font-black text-[#2563EB] bg-[#FFFFFF] px-2 py-0.5 rounded border border-[#161514]/30">
                    #{h.code}
                  </span>
                  <span className="font-black text-[#161514] text-base">{h.name}</span>
                  <span className="text-sm font-bold text-[#4A4845]">{h.org || '-'}</span>

                  {/* 당첨 기록 옆 메모 표시 & 인라인 수정 */}
                  {editingHistId === h.id ? (
                    <div className="inline-flex items-center gap-1.5">
                      <input
                        type="text"
                        maxLength={200}
                        value={editingMemoText}
                        onChange={(e) => setEditingMemoText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                            e.preventDefault();
                            handleSaveRowMemo(h.id);
                          } else if (e.key === 'Escape') {
                            setEditingHistId(null);
                          }
                        }}
                        placeholder="당첨 메모 입력"
                        autoFocus
                        className="px-2.5 py-1 rounded-lg bg-[#FFFFFF] border-2 border-[#2563EB] text-xs sm:text-sm font-black text-[#161514] w-48 sm:w-64 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={savingMemoId === h.id}
                        onClick={() => handleSaveRowMemo(h.id)}
                        title="메모 저장"
                        className="p-1.5 rounded-lg bg-[#DCFCE7] hover:bg-[#BBF7D0] border border-[#0F9D58] text-[#14532D] cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingHistId(null)}
                        title="취소"
                        className="p-1.5 rounded-lg bg-[#FFFFFF] hover:bg-[#FEE2E2] border border-[#161514]/35 text-[#4A4845] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="inline-flex items-center gap-1.5">
                      {h.memo ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#DBEAFE] border-2 border-[#2563EB] text-xs sm:text-sm font-black text-[#1E3A8A]">
                          <StickyNote className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                          <span>{h.memo}</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FFFFFF] border border-dashed border-[#161514]/30 text-xs font-bold text-[#6B665F]">
                          메모 없음
                        </span>
                      )}
                      {saveDrawMemo && (
                        <button
                          type="button"
                          onClick={() => startEditMemo(h)}
                          title="당첨 메모 수정"
                          aria-label={`${h.name} 당첨 메모 수정`}
                          className="p-1 rounded-md text-[#4A4845] hover:text-[#2563EB] hover:bg-[#FFFFFF] cursor-pointer transition"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}

                  <span className="text-xs font-bold text-[#4A4845]">
                    · {MODE_NAMES[h.drawMode] || h.drawMode}
                  </span>
                  <span className="text-xs font-semibold text-[#6B665F] tabular-nums">
                    ({h.wonAt ? new Date(h.wonAt).toLocaleTimeString('ko-KR') : ''})
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => revertDraw(event.id, { historyId: h.id, participantId: h.participantId })}
                  className="px-3 py-1.5 rounded-lg bg-[#FFFFFF] hover:bg-[#FEE2E2] border-2 border-[#161514] text-xs font-black text-[#161514] hover:text-[#991B1B] cursor-pointer transition"
                >
                  당첨 취소(복원)
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
