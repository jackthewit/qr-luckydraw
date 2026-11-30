import React, { useState, useEffect, useRef } from 'react';
import {
  Save,
  ShieldCheck,
  Type,
  RotateCcw,
  Smartphone,
  Trophy,
  Volume2,
  Upload,
  Play,
  Square,
  Music,
} from 'lucide-react';
import { sound } from '../../utils/sound.js';

const FANFARE_PRESETS = [
  { id: 'grand', label: '웅장한 오케스트라 브라스 팡파레 (기본)' },
  { id: 'holiday', label: '페스티벌 차임 팡파레' },
  { id: 'arcade', label: '레트로 아케이드 잭팟 하이스코어 팡파레' },
  { id: 'custom', label: '직접 업로드한 커스텀 음원 파일 사용' },
];

export default function SettingsTab({ event, updateEvent, uploadCustomFanfare, resetDraws }) {
  const [form, setForm] = useState({
    title: '',
    subtitle: '',
    drawNotice: '',
    joinTitle: '',
    joinSubtitle: '',
    joinSuccessMessage: '',
    nameLabel: '이름',
    namePlaceholder: '',
    orgLabel: '소속',
    orgPlaceholder: '',
    requireOrg: true,
    maxQrPerDevice: 1,
    maxEntriesPerPerson: 1,
    maxWinsPerPerson: 1,
    theme: 'holiday-crimson',
  });

  const [soundForm, setSoundForm] = useState({
    muted: false,
    volume: 85,
    fanfarePreset: 'grand',
    customFanfareUrl: '',
    customFanfareName: '',
  });

  const [uploadingAudio, setUploadingAudio] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (!event) return;
    setForm({
      title: event.title || '',
      subtitle: event.subtitle || '',
      drawNotice: event.drawNotice || '',
      joinTitle: event.joinTitle || '',
      joinSubtitle: event.joinSubtitle || '',
      joinSuccessMessage: event.joinSuccessMessage || '',
      nameLabel: event.nameLabel || '이름',
      namePlaceholder: event.namePlaceholder || '',
      orgLabel: event.orgLabel || '소속',
      orgPlaceholder: event.orgPlaceholder || '',
      requireOrg: Boolean(event.requireOrg),
      maxQrPerDevice: Number(event.maxQrPerDevice ?? 1),
      maxEntriesPerPerson: Number(event.maxEntriesPerPerson ?? 1),
      maxWinsPerPerson: Number(event.maxWinsPerPerson ?? 1),
      theme: event.theme || 'holiday-crimson',
    });
    if (event.soundConfig) {
      setSoundForm({
        muted: Boolean(event.soundConfig.muted),
        volume: Number(event.soundConfig.volume ?? 85),
        fanfarePreset: event.soundConfig.fanfarePreset || 'grand',
        customFanfareUrl: event.soundConfig.customFanfareUrl || '',
        customFanfareName: event.soundConfig.customFanfareName || '',
      });
    }
  }, [event]);

  const handleSave = async (e) => {
    e?.preventDefault();
    await updateEvent(event.id, {
      ...form,
      soundConfig: soundForm,
    });
    setSavedNotice('설정이 저장되어 게임 송출 화면과 모바일 QR 화면에 즉시 반영되었습니다.');
    setTimeout(() => setSavedNotice(''), 3500);
  };

  const handleAudioFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) {
      alert('오디오 파일은 20MB 이하만 업로드할 수 있습니다.');
      return;
    }

    setUploadingAudio(true);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const dataUrl = String(reader.result || '');
        const res = await uploadCustomFanfare(event.id, {
          fileName: file.name,
          dataUrl,
        });
        const updatedSound = res.activeEvent?.soundConfig;
        if (updatedSound) {
          setSoundForm((prev) => ({
            ...prev,
            fanfarePreset: 'custom',
            customFanfareUrl: updatedSound.customFanfareUrl,
            customFanfareName: updatedSound.customFanfareName,
          }));
        }
        setSavedNotice(`'${file.name}' 팡파레 음원 업로드 완료! 당첨 시 이 효과음이 재생됩니다.`);
        setTimeout(() => setSavedNotice(''), 4000);
      } catch (err) {
        alert(err.message || '음원 업로드 중 오류가 발생했습니다.');
      } finally {
        setUploadingAudio(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.onerror = () => {
      setUploadingAudio(false);
      alert('파일을 읽는 중 오류가 발생했습니다.');
    };
    reader.readAsDataURL(file);
  };

  const handlePreviewFanfare = () => {
    sound.configure({ ...soundForm, muted: false });
    sound.playFanfare(soundForm.fanfarePreset, soundForm.customFanfareUrl);
  };

  const handleStopPreview = () => {
    sound.stopCustomAudio();
  };

  const handleResetDeviceLocks = async () => {
    if (
      !window.confirm(
        '모든 스마트폰의 QR 중복 등록 잠금 기록을 초기화하여 다시 QR 입력이 가능하도록 허용하시겠습니까?'
      )
    ) {
      return;
    }
    await updateEvent(event.id, { resetDeviceLocks: true });
    setSavedNotice('스마트폰 QR 기기 잠금 기록이 모두 초기화되었습니다.');
    setTimeout(() => setSavedNotice(''), 3500);
  };

  const handleResetWinCounts = async () => {
    if (!window.confirm('전원의 당첨·불참 기록을 초기화하고 모든 참가자의 추첨 가능 횟수를 복원하시겠습니까?')) {
      return;
    }
    await resetDraws(event.id);
    setSavedNotice('모든 참가자의 당첨·불참 기록이 초기화되었습니다.');
    setTimeout(() => setSavedNotice(''), 3500);
  };

  const inputClass =
    'w-full px-3.5 py-2.5 rounded-xl bg-[#FAF6EE] border-2 border-[#161514] text-sm font-bold text-[#161514] placeholder-[#6B665F] focus:outline-none focus:bg-[#FFFFFF] focus:ring-2 focus:ring-[#2563EB]';

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {savedNotice && (
        <div className="rounded-xl bg-[#DCFCE7] border-2 border-[#0F9D58] px-4 py-3 text-sm font-black text-[#14532D]">
          {savedNotice}
        </div>
      )}

      {/* 1. 팡파레 효과음 선택 및 음원 파일 업로드 */}
      <section className="rounded-2xl bg-[#FFFFFF] border-2 border-[#161514] shadow-[4px_4px_0_#161514] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#161514]/12 pb-3">
          <h2 className="text-base font-black text-[#161514] flex items-center gap-2">
            <Volume2 className="w-5 h-5 text-[#2563EB]" />
            <span>게임 효과음 및 당첨 팡파레 음원 설정</span>
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePreviewFanfare}
              className="px-3.5 py-2 rounded-xl bg-[#FACC15] hover:bg-[#FDE047] border-2 border-[#161514] text-[#161514] text-xs font-black flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>미리듣기</span>
            </button>
            <button
              type="button"
              onClick={handleStopPreview}
              className="px-3.5 py-2 rounded-xl bg-[#FAF6EE] hover:bg-[#FEE2E2] border-2 border-[#161514] text-[#161514] text-xs font-black flex items-center gap-1 cursor-pointer"
            >
              <Square className="w-3 h-3 fill-current" />
              <span>정지</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 space-y-2.5">
            <label className="block text-xs sm:text-sm font-black text-[#161514]">
              당첨 순간 재생할 팡파레 선택
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {FANFARE_PRESETS.map((fp) => {
                const disabledCustom = fp.id === 'custom' && !soundForm.customFanfareUrl;
                const active = soundForm.fanfarePreset === fp.id;
                return (
                  <button
                    key={fp.id}
                    type="button"
                    disabled={disabledCustom}
                    onClick={() => {
                      const next = { ...soundForm, fanfarePreset: fp.id };
                      setSoundForm(next);
                      updateEvent(event.id, { soundConfig: next });
                    }}
                    className={`p-3.5 rounded-xl border-2 text-left text-xs sm:text-sm font-black transition cursor-pointer disabled:opacity-45 ${
                      active
                        ? 'border-[#161514] bg-[#FEF9C3] text-[#161514] shadow-[3px_3px_0_#2563EB]'
                        : 'border-[#161514]/25 bg-[#FAF6EE] text-[#161514] hover:border-[#161514]'
                    }`}
                  >
                    <div>{fp.label}</div>
                    {fp.id === 'custom' && (
                      <div className="text-xs text-[#2563EB] font-bold mt-1 truncate">
                        {soundForm.customFanfareName
                          ? `현재 파일: ${soundForm.customFanfareName}`
                          : '우측에서 음원 파일을 업로드해 주세요'}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5 rounded-xl bg-[#FAF6EE] border-2 border-[#161514] p-4 space-y-4">
            <div>
              <div className="text-xs sm:text-sm font-black text-[#161514] mb-2 flex items-center gap-1.5">
                <Music className="w-4 h-4 text-[#2563EB]" />
                <span>커스텀 팡파레 업로드 (MP3 · WAV · OGG · M4A)</span>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*"
                onChange={handleAudioFileChange}
                className="hidden"
                id="fanfare-file-upload"
              />
              <label
                htmlFor="fanfare-file-upload"
                className="w-full py-3 px-4 rounded-xl bg-[#FFFFFF] hover:bg-[#FEF9C3] border-2 border-dashed border-[#161514] text-xs sm:text-sm font-black text-[#161514] flex items-center justify-center gap-2 cursor-pointer transition"
              >
                <Upload className="w-4 h-4 text-[#2563EB]" />
                <span>
                  {uploadingAudio
                    ? '음원 파일 업로드 중...'
                    : soundForm.customFanfareName
                    ? `다른 음원으로 교체 (${soundForm.customFanfareName})`
                    : '내 컴퓨터에서 오디오 파일 선택'}
                </span>
              </label>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs sm:text-sm font-black text-[#161514] mb-1.5 tabular-nums">
                <span>무대 효과음 · 팡파레 전체 음량</span>
                <strong className="text-[#2563EB]">{soundForm.volume}%</strong>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={soundForm.volume}
                onChange={(e) => {
                  const next = { ...soundForm, volume: Number(e.target.value) };
                  setSoundForm(next);
                  updateEvent(event.id, { soundConfig: next });
                }}
                className="w-full accent-[#2563EB]"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 2. 중복 방지 및 추첨 가능 횟수 규칙 */}
      <section className="rounded-2xl bg-[#FFFFFF] border-2 border-[#161514] shadow-[4px_4px_0_#161514] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#161514]/12 pb-3">
          <h2 className="text-base font-black text-[#161514] flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#0F9D58]" />
            <span>QR 중복 방지 및 1인당 추첨 가능 횟수 규칙</span>
          </h2>
          <span className="text-xs sm:text-sm font-bold text-[#4A4845]">
            대상 피날레 게임은 이 규칙과 무관하게 기당첨자 전원 포함
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-xl bg-[#FAF6EE] border-2 border-[#161514]/30 p-4 flex flex-col justify-between space-y-4">
            <div>
              <div className="flex items-center gap-1.5 text-sm font-black text-[#161514]">
                <Smartphone className="w-4 h-4 text-[#2563EB]" />
                <span>스마트폰당 QR 등록 허용 횟수</span>
              </div>
              <p className="text-xs font-bold text-[#4A4845] mt-1.5 leading-relaxed">
                한 휴대폰으로 QR 중복 입력을 막습니다. (1 = 1회만 허용, 0 = 무제한)
              </p>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center gap-2.5">
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={form.maxQrPerDevice}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, maxQrPerDevice: Math.max(0, Number(e.target.value)) }))
                  }
                  className="w-24 px-3 py-2 rounded-xl bg-[#FFFFFF] border-2 border-[#161514] font-black text-[#161514] text-sm tabular-nums"
                />
                <span className="text-xs font-black text-[#161514] tabular-nums">
                  {form.maxQrPerDevice === 0 ? '무제한 허용' : `최대 ${form.maxQrPerDevice}회`}
                </span>
              </div>
              <button
                type="button"
                onClick={handleResetDeviceLocks}
                className="w-full py-2 px-3 rounded-xl bg-[#FFFFFF] hover:bg-[#FEF9C3] border-2 border-[#161514] text-xs font-black text-[#161514] flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#2563EB]" />
                <span>스마트폰 중복 잠금 초기화</span>
              </button>
            </div>
          </div>

          <div className="rounded-xl bg-[#FAF6EE] border-2 border-[#161514]/30 p-4 flex flex-col justify-between space-y-4">
            <div>
              <div className="flex items-center gap-1.5 text-sm font-black text-[#161514]">
                <ShieldCheck className="w-4 h-4 text-[#0F9D58]" />
                <span>동일 이름+소속 등록 허용 횟수</span>
              </div>
              <p className="text-xs font-bold text-[#4A4845] mt-1.5 leading-relaxed">
                다른 기기로 같은 이름·소속 중복 입력을 차단합니다. (1 = 중복 불가, 0 = 무제한)
              </p>
            </div>

            <div className="flex items-center gap-2.5 pt-2">
              <input
                type="number"
                min={0}
                max={50}
                value={form.maxEntriesPerPerson}
                onChange={(e) =>
                  setForm((f) => ({ ...f, maxEntriesPerPerson: Math.max(0, Number(e.target.value)) }))
                }
                className="w-24 px-3 py-2 rounded-xl bg-[#FFFFFF] border-2 border-[#161514] font-black text-[#161514] text-sm tabular-nums"
              />
              <span className="text-xs font-black text-[#161514] tabular-nums">
                {form.maxEntriesPerPerson === 0 ? '무제한 허용' : `1인당 ${form.maxEntriesPerPerson}회`}
              </span>
            </div>
          </div>

          <div className="rounded-xl bg-[#FAF6EE] border-2 border-[#161514]/30 p-4 flex flex-col justify-between space-y-4">
            <div>
              <div className="flex items-center gap-1.5 text-sm font-black text-[#161514]">
                <Trophy className="w-4 h-4 text-[#EA4335]" />
                <span>일반 게임 1인당 최대 당첨 횟수</span>
              </div>
              <p className="text-xs font-bold text-[#4A4845] mt-1.5 leading-relaxed">
                기본 1회 설정 시 일반 게임에서는 중복 당첨이 방지됩니다. (대상 피날레는 항상 전원 포함)
              </p>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center gap-2.5">
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={form.maxWinsPerPerson}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, maxWinsPerPerson: Math.max(0, Number(e.target.value)) }))
                  }
                  className="w-24 px-3 py-2 rounded-xl bg-[#FFFFFF] border-2 border-[#161514] font-black text-[#161514] text-sm tabular-nums"
                />
                <span className="text-xs font-black text-[#2563EB] tabular-nums">
                  {form.maxWinsPerPerson === 0 ? '무제한 가능' : `1인당 ${form.maxWinsPerPerson}회`}
                </span>
              </div>
              <button
                type="button"
                onClick={handleResetWinCounts}
                className="w-full py-2 px-3 rounded-xl bg-[#FEF9C3] hover:bg-[#FACC15] border-2 border-[#161514] text-xs font-black text-[#161514] flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>전원 당첨·불참 기록 초기화</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 3. 행사명 및 멘트 첨삭 */}
      <section className="rounded-2xl bg-[#FFFFFF] border-2 border-[#161514] shadow-[4px_4px_0_#161514] p-6 space-y-5">
        <div className="border-b-2 border-[#161514]/12 pb-3">
          <h2 className="text-base font-black text-[#161514] flex items-center gap-2">
            <Type className="w-5 h-5 text-[#2563EB]" />
            <span>행사명 및 송출·모바일 안내 문구</span>
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs sm:text-sm font-black text-[#161514] mb-1.5">
              행사명 (메인 타이틀)
            </label>
            <input
              type="text"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              className={inputClass}
            />
          </div>

          <div>
            <label className="block text-xs sm:text-sm font-black text-[#161514] mb-1.5">
              추첨 화면 부제목
            </label>
            <input
              type="text"
              value={form.subtitle}
              onChange={(e) => setForm((f) => ({ ...f, subtitle: e.target.value }))}
              className={inputClass}
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs sm:text-sm font-black text-[#161514] mb-1.5">
              추첨 화면 하단 진행 안내 멘트
            </label>
            <input
              type="text"
              value={form.drawNotice}
              onChange={(e) => setForm((f) => ({ ...f, drawNotice: e.target.value }))}
              className={inputClass}
            />
          </div>

          <div>
            <label className="block text-xs sm:text-sm font-black text-[#161514] mb-1.5">
              모바일 QR 화면 제목 (비워두면 행사명 자동 사용)
            </label>
            <input
              type="text"
              value={form.joinTitle}
              onChange={(e) => setForm((f) => ({ ...f, joinTitle: e.target.value }))}
              placeholder={form.title}
              className={inputClass}
            />
          </div>

          <div>
            <label className="block text-xs sm:text-sm font-black text-[#161514] mb-1.5">
              모바일 QR 화면 상단 안내 멘트
            </label>
            <input
              type="text"
              value={form.joinSubtitle}
              onChange={(e) => setForm((f) => ({ ...f, joinSubtitle: e.target.value }))}
              className={inputClass}
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs sm:text-sm font-black text-[#161514] mb-1.5">
              모바일 응모 완료 후 안내 멘트
            </label>
            <input
              type="text"
              value={form.joinSuccessMessage}
              onChange={(e) => setForm((f) => ({ ...f, joinSuccessMessage: e.target.value }))}
              className={inputClass}
            />
          </div>

          <div>
            <label className="block text-xs sm:text-sm font-black text-[#161514] mb-1.5">
              이름 입력칸 명칭 / 예시 문구
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={form.nameLabel}
                onChange={(e) => setForm((f) => ({ ...f, nameLabel: e.target.value }))}
                className="w-28 px-3 py-2.5 rounded-xl bg-[#FAF6EE] border-2 border-[#161514] text-sm font-bold text-[#161514]"
              />
              <input
                type="text"
                value={form.namePlaceholder}
                onChange={(e) => setForm((f) => ({ ...f, namePlaceholder: e.target.value }))}
                placeholder="예시 안내 문구"
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs sm:text-sm font-black text-[#161514] mb-1.5">
              소속 입력칸 명칭 / 예시 문구
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={form.orgLabel}
                onChange={(e) => setForm((f) => ({ ...f, orgLabel: e.target.value }))}
                className="w-28 px-3 py-2.5 rounded-xl bg-[#FAF6EE] border-2 border-[#161514] text-sm font-bold text-[#161514]"
              />
              <input
                type="text"
                value={form.orgPlaceholder}
                onChange={(e) => setForm((f) => ({ ...f, orgPlaceholder: e.target.value }))}
                placeholder="예시 안내 문구"
                className={inputClass}
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-[#161514] mt-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={form.requireOrg}
                onChange={(e) => setForm((f) => ({ ...f, requireOrg: e.target.checked }))}
                className="rounded accent-[#2563EB] w-4 h-4"
              />
              <span>모바일 등록 시 소속 항목 필수 입력으로 지정</span>
            </label>
          </div>
        </div>
      </section>

      <div className="flex justify-end">
        <button
          type="submit"
          className="px-8 py-3.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-[#FFFFFF] border-2 border-[#161514] shadow-[4px_4px_0_#161514] font-black text-sm sm:text-base flex items-center gap-2 cursor-pointer transition"
        >
          <Save className="w-5 h-5" />
          <span>모든 행사·음향·규칙 설정 저장하기</span>
        </button>
      </div>
    </form>
  );
}
