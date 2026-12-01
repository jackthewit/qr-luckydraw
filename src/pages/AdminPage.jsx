import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  Settings,
  Trophy,
  QrCode,
  ExternalLink,
  Unlock,
  Lock,
  Sparkles,
  CalendarRange,
} from 'lucide-react';
import { useEventStore } from '../context/EventContext.jsx';
import DesktopStageBar from '../components/admin/DesktopStageBar.jsx';
import LiveDirectorPanel from '../components/admin/LiveDirectorPanel.jsx';
import ParticipantsTab from '../components/admin/ParticipantsTab.jsx';
import SettingsTab from '../components/admin/SettingsTab.jsx';
import PrizesTab from '../components/admin/PrizesTab.jsx';
import PosterStudioTab from '../components/admin/PosterStudioTab.jsx';
import EventsTab from '../components/admin/EventsTab.jsx';

const TABS = [
  { id: 'participants', label: '참가자 명단 관리', icon: Users },
  { id: 'prizes', label: '당첨 · 불참 기록', icon: Trophy },
  { id: 'events', label: '행사 전환 · 추가', icon: CalendarRange },
  { id: 'settings', label: '음원 · 문구 · 규칙 설정', icon: Settings },
  { id: 'poster', label: 'QR 안내물 제작', icon: QrCode },
];

export default function AdminPage() {
  const {
    activeEvent,
    eventsSummary,
    networkUrls,
    liveStageStatus,
    updateEvent,
    uploadCustomFanfare,
    sendStageCommand,
    createEvent,
    activateEvent,
    deleteEvent,
    addParticipant,
    bulkAddParticipants,
    updateParticipant,
    deleteParticipants,
    saveDrawMemo,
    revertDraw,
    markWinnerAbsent,
    resetDraws,
  } = useEventStore();

  const [activeTab, setActiveTab] = useState('participants');

  if (!activeEvent) {
    return (
      <div className="min-h-screen bg-[#FAF6EE] text-[#161514] flex items-center justify-center">
        <span className="px-6 py-3 bg-[#FFFFFF] border-2 border-[#161514] shadow-[4px_4px_0_#161514] font-black text-base">
          관리자 부조정실을 불러오는 중입니다...
        </span>
      </div>
    );
  }

  const toggleRegistrationOpen = async () => {
    await updateEvent(activeEvent.id, {
      isRegistrationOpen: !activeEvent.isRegistrationOpen,
    });
  };

  return (
    <div className="min-h-screen bg-[#FAF6EE] text-[#161514] pb-16">
      {/* 상단 4색 리소 등록 바 */}
      <div className="grid grid-cols-4 h-2.5 w-full border-b-2 border-[#161514]">
        <div className="bg-[#EA4335] border-r-2 border-[#161514]" />
        <div className="bg-[#FACC15] border-r-2 border-[#161514]" />
        <div className="bg-[#2563EB] border-r-2 border-[#161514]" />
        <div className="bg-[#0F9D58]" />
      </div>

      <header className="border-b-[3px] border-[#161514] bg-[#FFFFFF] sticky top-0 z-30 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-lg sm:text-xl font-black tracking-tight text-[#161514] flex items-center gap-2">
              <span className="w-8 h-8 rounded-lg bg-[#FACC15] border-2 border-[#161514] flex items-center justify-center">
                <Trophy className="w-4 h-4 text-[#161514]" />
              </span>
              <span>럭키드로우 관리자 부조정실</span>
            </h1>

            <div className="h-5 w-0.5 bg-[#161514]/20 hidden sm:block" />

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="운영할 행사 빠른 전환"
                value={activeEvent.id}
                onChange={(e) => activateEvent(e.target.value)}
                className="px-3.5 py-2 rounded-xl bg-[#FAF6EE] border-2 border-[#161514] text-sm font-black text-[#161514] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              >
                {eventsSummary.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title} (
                    {ev.id === activeEvent.id
                      ? (activeEvent.participants || []).length
                      : ev.participantCount}
                    명)
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setActiveTab('events')}
                className="px-3.5 py-2 rounded-xl bg-[#FFFFFF] hover:bg-[#FAF6EE] border-2 border-[#161514] text-xs sm:text-sm font-black text-[#161514] flex items-center gap-1.5 cursor-pointer transition"
              >
                <CalendarRange className="w-4 h-4 text-[#2563EB]" />
                <span>행사 관리</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 justify-end">
            <button
              type="button"
              onClick={toggleRegistrationOpen}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-black flex items-center gap-1.5 border-2 border-[#161514] transition cursor-pointer ${
                activeEvent.isRegistrationOpen
                  ? 'bg-[#DCFCE7] text-[#14532D] hover:bg-[#BBF7D0]'
                  : 'bg-[#FEE2E2] text-[#991B1B] hover:bg-[#FECACA]'
              }`}
            >
              {activeEvent.isRegistrationOpen ? (
                <>
                  <Unlock className="w-4 h-4" />
                  <span>QR 접수 열림</span>
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4" />
                  <span>QR 접수 마감</span>
                </>
              )}
            </button>

            <Link
              to="/join"
              target="_blank"
              className="px-3.5 py-2 rounded-xl bg-[#FAF6EE] hover:bg-[#F2ECE0] border-2 border-[#161514] text-xs sm:text-sm font-black text-[#161514] flex items-center gap-1.5 transition"
            >
              <span>모바일 참가 화면</span>
              <ExternalLink className="w-4 h-4 text-[#2563EB]" />
            </Link>

            {typeof window !== 'undefined' && window.electronStage ? (
              <button
                type="button"
                onClick={() => window.electronStage.openStage()}
                className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-[#FFFFFF] border-2 border-[#161514] shadow-[3px_3px_0_#161514] text-xs sm:text-sm font-black flex items-center gap-1.5 cursor-pointer transition"
              >
                <Sparkles className="w-4 h-4 fill-[#FACC15] text-[#FACC15]" />
                <span>보조 모니터 송출 창 열기</span>
              </button>
            ) : (
              <Link
                to="/draw"
                target="_blank"
                className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-[#FFFFFF] border-2 border-[#161514] shadow-[3px_3px_0_#161514] text-xs sm:text-sm font-black flex items-center gap-1.5 transition"
              >
                <Sparkles className="w-4 h-4 fill-[#FACC15] text-[#FACC15]" />
                <span>송출 화면 새 탭 열기</span>
              </Link>
            )}
          </div>
        </div>

        <nav className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center gap-1.5 overflow-x-auto pt-1">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`px-4 py-3 text-sm font-black border-b-4 whitespace-nowrap flex items-center gap-2 transition cursor-pointer ${
                  active
                    ? 'border-[#2563EB] text-[#161514] bg-[#FAF6EE]/80'
                    : 'border-transparent text-[#4A4845] hover:text-[#161514] hover:bg-[#FAF6EE]/50'
                }`}
              >
                <Icon className={`w-4 h-4 ${active ? 'text-[#2563EB]' : 'text-[#4A4845]'}`} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </nav>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {/* Electron 데스크톱 전용 듀얼 모니터 송출 컨트롤 바 */}
        <DesktopStageBar />

        {/* 상단 고정 LIVE 무대 송출 조종석 */}
        <LiveDirectorPanel
          event={activeEvent}
          liveStageStatus={liveStageStatus}
          updateEvent={updateEvent}
          sendStageCommand={sendStageCommand}
          saveDrawMemo={saveDrawMemo}
          markWinnerAbsent={markWinnerAbsent}
          resetDraws={resetDraws}
        />

        {activeTab === 'participants' && (
          <ParticipantsTab
            event={activeEvent}
            updateEvent={updateEvent}
            addParticipant={addParticipant}
            bulkAddParticipants={bulkAddParticipants}
            updateParticipant={updateParticipant}
            deleteParticipants={deleteParticipants}
            revertDraw={revertDraw}
            resetDraws={resetDraws}
          />
        )}

        {activeTab === 'prizes' && (
          <PrizesTab
            event={activeEvent}
            updateParticipant={updateParticipant}
            saveDrawMemo={saveDrawMemo}
            revertDraw={revertDraw}
            resetDraws={resetDraws}
          />
        )}

        {activeTab === 'events' && (
          <EventsTab
            activeEvent={activeEvent}
            eventsSummary={eventsSummary}
            createEvent={createEvent}
            activateEvent={activateEvent}
            deleteEvent={deleteEvent}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsTab
            event={activeEvent}
            updateEvent={updateEvent}
            uploadCustomFanfare={uploadCustomFanfare}
            resetDraws={resetDraws}
          />
        )}

        {activeTab === 'poster' && (
          <PosterStudioTab
            event={activeEvent}
            networkUrls={networkUrls}
            updateEvent={updateEvent}
          />
        )}
      </main>
    </div>
  );
}
