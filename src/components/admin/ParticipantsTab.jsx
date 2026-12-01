import React, { useState, useMemo } from 'react';
import {
  UserPlus,
  Upload,
  Download,
  Trash2,
  Search,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  RefreshCw,
  Edit3,
  Check,
  X,
  RotateCcw,
  Users,
  Trophy,
  Smartphone,
  Plus,
  Minus,
  UserX,
  UserCheck,
  StickyNote,
} from 'lucide-react';
import { getRemainingDraws } from '../../utils/eligibility.js';

function getShortDeviceCode(p) {
  const raw = p?.cookieDeviceId || p?.deviceToken || '';
  if (!raw) return '';
  const cleaned = String(raw).replace(/^(cdev_|dev_)/, '').replace(/[^a-zA-Z0-9]/g, '');
  return cleaned.slice(0, 6).toUpperCase();
}

export default function ParticipantsTab({
  event,
  updateEvent,
  addParticipant,
  bulkAddParticipants,
  updateParticipant,
  deleteParticipants,
  revertDraw,
  resetDraws,
}) {
  const [newName, setNewName] = useState('');
  const [newOrg, setNewOrg] = useState('');
  const [newCode, setNewCode] = useState('');
  const [formMsg, setFormMsg] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortField, setSortField] = useState('entryOrder');
  const [sortDir, setSortDir] = useState('desc');

  const [selectedIds, setSelectedIds] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState({ name: '', org: '', code: '' });
  const [confirmAction, setConfirmAction] = useState(''); // 'delete-selected' | 'delete-all' | 'delete-samples' | 'reset-draws'
  const [deletingIds, setDeletingIds] = useState({});
  const [approvedExceptionKeys, setApprovedExceptionKeys] = useState(() => {
    try {
      const raw = localStorage.getItem('luckydraw_dup_exceptions_v1');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [bulkBusy, setBulkBusy] = useState(false);

  const participants = event?.participants || [];

  // 동시 등록이나 중간 삭제로 entryOrder가 겹치거나 비어도
  // 항상 1 ~ 총인원수까지 정확히 연속 순번이 맞도록 등록시각 기준으로 부여
  const displayOrderById = useMemo(() => {
    const sorted = [...participants].sort((a, b) => {
      const ta = new Date(a.createdAt || 0).getTime();
      const tb = new Date(b.createdAt || 0).getTime();
      if (ta !== tb) return ta - tb;
      const oa = Number(a.entryOrder || 0);
      const ob = Number(b.entryOrder || 0);
      if (oa !== ob) return oa - ob;
      return String(a.id || '').localeCompare(String(b.id || ''));
    });
    const map = new Map();
    sorted.forEach((p, idx) => map.set(p.id, idx + 1));
    return map;
  }, [participants]);
  const memosByParticipantId = useMemo(() => {
    const map = new Map();
    for (const h of event?.drawHistory || []) {
      const m = String(h.memo || '').trim();
      if (!m || !h.participantId) continue;
      if (!map.has(h.participantId)) map.set(h.participantId, []);
      map.get(h.participantId).push(m);
    }
    return map;
  }, [event?.drawHistory]);

  const stats = useMemo(() => {
    const total = participants.length;
    const eligible = participants.filter((p) => getRemainingDraws(event, p) > 0).length;
    const winners = participants.filter((p) => (p.winCount || 0) > 0 || p.isWinner).length;
    const absent = participants.filter((p) => p.isAbsent).length;
    const qrCount = participants.filter((p) => p.source === 'qr').length;
    return { total, eligible, winners, absent, qrCount };
  }, [participants, event]);

  const toggleSort = (field) => {
    if (sortField === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'entryOrder' || field === 'createdAt' ? 'desc' : 'asc');
    }
  };

  const filteredAndSorted = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = participants.filter((p) => {
      if (q) {
        const matchCode = String(p.code || '').toLowerCase().includes(q);
        const matchName = String(p.name || '').toLowerCase().includes(q);
        const matchOrg = String(p.org || '').toLowerCase().includes(q);
        const matchMemo = (memosByParticipantId.get(p.id) || []).some((m) =>
          m.toLowerCase().includes(q)
        );
        if (!matchCode && !matchName && !matchOrg && !matchMemo) return false;
      }
      if (statusFilter === 'eligible') return getRemainingDraws(event, p) > 0;
      if (statusFilter === 'winner') return (p.winCount || 0) > 0 || p.isWinner;
      if (statusFilter === 'absent') return Boolean(p.isAbsent);
      if (statusFilter === 'qr') return p.source === 'qr';
      if (statusFilter === 'manual') return p.source !== 'qr';
      return true;
    });

    const dir = sortDir === 'asc' ? 1 : -1;
    list.sort((a, b) => {
      if (sortField === 'entryOrder') {
        return ((displayOrderById.get(a.id) || 0) - (displayOrderById.get(b.id) || 0)) * dir;
      }
      if (sortField === 'code') {
        return String(a.code || '').localeCompare(String(b.code || '')) * dir;
      }
      if (sortField === 'name') {
        return String(a.name || '').localeCompare(String(b.name || ''), 'ko') * dir;
      }
      if (sortField === 'org') {
        return String(a.org || '').localeCompare(String(b.org || ''), 'ko') * dir;
      }
      if (sortField === 'status') {
        const remA = getRemainingDraws(event, a);
        const remB = getRemainingDraws(event, b);
        const scoreA = remA === Infinity ? 9999 : remA;
        const scoreB = remB === Infinity ? 9999 : remB;
        return (scoreA - scoreB) * dir;
      }
      if (sortField === 'createdAt') {
        return (new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime()) * dir;
      }
      return 0;
    });

    return list;
  }, [participants, searchQuery, statusFilter, sortField, sortDir, event, memosByParticipantId, displayOrderById]);

  const handleQuickAdd = async (e) => {
    e.preventDefault();
    setFormMsg('');
    if (!newName.trim()) {
      setFormMsg('이름을 입력해 주세요.');
      return;
    }
    try {
      const res = await addParticipant(event.id, {
        name: newName.trim(),
        org: newOrg.trim(),
        source: 'admin',
        customCode: newCode.trim(),
      });
      setNewName('');
      setNewOrg('');
      setNewCode('');
      setFormMsg(`추가됨: ${res.participant.name} (#${res.participant.code})`);
      setTimeout(() => setFormMsg(''), 3000);
    } catch (err) {
      setFormMsg(`오류: ${err.message}`);
    }
  };

  const handleBulkPasteSubmit = async () => {
    const lines = bulkText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    const items = lines.map((line) => {
      const parts = line.split(/[\t,|/]+/).map((s) => s.trim());
      return {
        name: parts[0] || '',
        org: parts[1] || '',
        code: parts[2] || '',
      };
    });

    setBulkBusy(true);
    try {
      const res = await bulkAddParticipants(event.id, { mode: 'list', items, skipDuplicates: true });
      alert(
        `${res.addedCount}명이 일괄 등록되었습니다.${
          res.skippedCount > 0 ? ` (중복 ${res.skippedCount}명 자동 제외)` : ''
        }`
      );
      setBulkText('');
      setShowBulkModal(false);
    } catch (err) {
      alert(err.message);
    } finally {
      setBulkBusy(false);
    }
  };

  const handleAddSamples = async () => {
    await bulkAddParticipants(event.id, { mode: 'sample', sampleCount: 10 });
  };

  const startEditing = (p) => {
    setEditingId(p.id);
    setEditForm({ name: p.name, org: p.org || '', code: p.code });
  };

  const saveEdit = async (participantId) => {
    try {
      await updateParticipant(event.id, participantId, {
        name: editForm.name,
        org: editForm.org,
        code: editForm.code,
      });
      setEditingId(null);
    } catch (err) {
      alert(err.message);
    }
  };

  const handleRegenerateCode = async (participantId) => {
    try {
      await updateParticipant(event.id, participantId, { regenerateCode: true });
    } catch (err) {
      alert(err.message);
    }
  };

  const handleAdjustQuota = async (p, delta) => {
    const nextQuota = Number(p.extraDrawQuota || 0) + delta;
    await updateParticipant(event.id, p.id, { extraDrawQuota: nextQuota });
  };

  const handleToggleAbsent = async (p) => {
    await updateParticipant(event.id, p.id, { isAbsent: !p.isAbsent });
  };

  const handleSelectAllVisible = (checked) => {
    if (checked) {
      setSelectedIds(filteredAndSorted.map((p) => p.id));
    } else {
      setSelectedIds([]);
    }
  };

  const sampleParticipantIds = useMemo(
    () => participants.filter((p) => p.source === 'sample').map((p) => p.id),
    [participants]
  );

  // ★ 관리자 전용 사후 중복 탐지: 같은 기기(deviceToken / cookieDeviceId) + 같은 이름(소속 다름) 통합 분석 ★
  const { duplicateGroups, duplicateDeviceIdSet, duplicateNameSet } = useMemo(() => {
    const n = participants.length;
    const parent = Array.from({ length: n }, (_, i) => i);
    const find = (x) => (parent[x] === x ? x : (parent[x] = find(parent[x])));
    const union = (a, b) => {
      const ra = find(a);
      const rb = find(b);
      if (ra !== rb) parent[ra] = rb;
    };

    const byDeviceToken = new Map();
    const byCookieId = new Map();
    const byName = new Map();
    const sameDeviceIdx = new Set();
    const sameNameSet = new Set();

    participants.forEach((p, idx) => {
      if (p.deviceToken) {
        if (byDeviceToken.has(p.deviceToken)) {
          const first = byDeviceToken.get(p.deviceToken);
          union(first, idx);
          sameDeviceIdx.add(first);
          sameDeviceIdx.add(idx);
        } else {
          byDeviceToken.set(p.deviceToken, idx);
        }
      }
      if (p.cookieDeviceId) {
        if (byCookieId.has(p.cookieDeviceId)) {
          const first = byCookieId.get(p.cookieDeviceId);
          union(first, idx);
          sameDeviceIdx.add(first);
          sameDeviceIdx.add(idx);
        } else {
          byCookieId.set(p.cookieDeviceId, idx);
        }
      }
      const normName = String(p.name || '').replace(/\s+/g, '').toLowerCase();
      if (normName) {
        if (byName.has(normName)) {
          const first = byName.get(normName);
          union(first, idx);
          sameNameSet.add(normName);
        } else {
          byName.set(normName, idx);
        }
      }
    });

    const clusters = new Map();
    for (let i = 0; i < n; i++) {
      const root = find(i);
      if (!clusters.has(root)) clusters.set(root, []);
      clusters.get(root).push({ p: participants[i], idx: i });
    }

    const dupDevParticipantIds = new Set();
    sameDeviceIdx.forEach((i) => dupDevParticipantIds.add(participants[i].id));

    const groups = [];
    for (const items of clusters.values()) {
      if (items.length < 2) continue;
      const members = items
        .map((x) => x.p)
        .sort((a, b) => (a.entryOrder || 0) - (b.entryOrder || 0));
      const hasSameDevice = items.some((x) => sameDeviceIdx.has(x.idx));
      const names = new Set(
        members.map((m) => String(m.name || '').replace(/\s+/g, '').toLowerCase()).filter(Boolean)
      );
      const hasSameName = names.size < members.length;
      const groupKey = members.map((m) => m.id).sort().join('|');
      const deviceCodes = Array.from(new Set(members.map((m) => getShortDeviceCode(m)).filter(Boolean)));
      groups.push({
        key: groupKey,
        title: hasSameDevice && hasSameName
          ? `${members[0].name} (같은 기기 + 동일 이름)`
          : hasSameDevice
          ? `같은 휴대폰 재접속 (${members.map((m) => m.name).join(', ')})`
          : `${members[0].name} (동일 이름 · 소속 차이)`,
        hasSameDevice,
        hasSameName,
        deviceCodes,
        members,
      });
    }

    groups.sort(
      (a, b) =>
        Number(b.hasSameDevice) - Number(a.hasSameDevice) ||
        b.members.length - a.members.length
    );

    return {
      duplicateGroups: groups,
      duplicateDeviceIdSet: dupDevParticipantIds,
      duplicateNameSet: sameNameSet,
    };
  }, [participants]);

  const approvedSet = useMemo(() => new Set(approvedExceptionKeys), [approvedExceptionKeys]);
  const pendingDuplicateGroups = useMemo(
    () => duplicateGroups.filter((g) => !approvedSet.has(g.key)),
    [duplicateGroups, approvedSet]
  );

  const handleApproveException = (groupKey) => {
    setApprovedExceptionKeys((prev) => {
      const next = Array.from(new Set([...prev, groupKey]));
      try {
        localStorage.setItem('luckydraw_dup_exceptions_v1', JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const handleKeepOnlyOneInGroup = async (group, keepMember) => {
    const toRemove = group.members.filter((m) => m.id !== keepMember.id).map((m) => m.id);
    if (toRemove.length === 0) return;
    setDeletingIds((prev) => {
      const next = { ...prev };
      toRemove.forEach((id) => (next[id] = true));
      return next;
    });
    try {
      await deleteParticipants(event.id, { ids: toRemove });
      setSelectedIds((prev) => prev.filter((id) => !toRemove.includes(id)));
    } catch (err) {
      setFormMsg(`정리 오류: ${err.message}`);
    } finally {
      setDeletingIds((prev) => {
        const next = { ...prev };
        toRemove.forEach((id) => delete next[id]);
        return next;
      });
    }
  };

  const isPostCheckMode = Number(event?.maxQrPerDevice ?? 1) === 0;
  const handleTogglePostCheckMode = async () => {
    if (!updateEvent) return;
    await updateEvent(event.id, {
      maxQrPerDevice: isPostCheckMode ? 1 : 0,
      ...(isPostCheckMode ? {} : { resetDeviceLocks: true }),
    });
  };

  const armConfirm = (actionKey) => {
    setConfirmAction(actionKey);
    setTimeout(() => {
      setConfirmAction((cur) => (cur === actionKey ? '' : cur));
    }, 4500);
  };

  const handleDeleteOne = async (p) => {
    if (deletingIds[p.id]) return;
    setDeletingIds((prev) => ({ ...prev, [p.id]: true }));
    try {
      await deleteParticipants(event.id, { ids: [p.id] });
      setSelectedIds((prev) => prev.filter((id) => id !== p.id));
    } catch (err) {
      setFormMsg(`삭제 오류: ${err.message}`);
    } finally {
      setDeletingIds((prev) => {
        const next = { ...prev };
        delete next[p.id];
        return next;
      });
    }
  };

  const handleDeleteSamples = async () => {
    if (sampleParticipantIds.length === 0) return;
    if (confirmAction !== 'delete-samples') {
      armConfirm('delete-samples');
      return;
    }
    setConfirmAction('');
    await deleteParticipants(event.id, { ids: sampleParticipantIds });
    setSelectedIds((prev) => prev.filter((id) => !sampleParticipantIds.includes(id)));
  };

  const handleDeleteSelected = async () => {
    if (selectedIds.length === 0) return;
    if (confirmAction !== 'delete-selected') {
      armConfirm('delete-selected');
      return;
    }
    setConfirmAction('');
    await deleteParticipants(event.id, { ids: selectedIds });
    setSelectedIds([]);
  };

  const handleDeleteAll = async () => {
    if (participants.length === 0) return;
    if (confirmAction !== 'delete-all') {
      armConfirm('delete-all');
      return;
    }
    setConfirmAction('');
    await deleteParticipants(event.id, { deleteAll: true });
    setSelectedIds([]);
  };

  const handleResetAllDraws = async () => {
    if (confirmAction !== 'reset-draws') {
      armConfirm('reset-draws');
      return;
    }
    setConfirmAction('');
    await resetDraws(event.id);
  };

  const exportCsv = () => {
    const headers = ['순번', '고유번호(5자리)', '이름', '소속', '등록경로', '출석상태', '당첨횟수', '당첨메모', '등록일시'];
    const rows = filteredAndSorted.map((p) => {
      const winMemos = (memosByParticipantId.get(p.id) || []).join(' / ');
      return [
        displayOrderById.get(p.id) || '',
        `="${p.code}"`,
        `"${(p.name || '').replace(/"/g, '""')}"`,
        `"${(p.org || '').replace(/"/g, '""')}"`,
        p.source === 'qr' ? 'QR현장등록' : '관리자등록',
        p.isAbsent ? '부재제외' : '출석',
        p.winCount || 0,
        `"${winMemos.replace(/"/g, '""')}"`,
        p.createdAt ? new Date(p.createdAt).toLocaleString('ko-KR') : '',
      ];
    });
    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${event.title}_참가자명단_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderSortIcon = (field) => {
    if (sortField !== field) return <ArrowUpDown className="w-3.5 h-3.5 opacity-45" />;
    return sortDir === 'asc' ? (
      <ArrowUp className="w-3.5 h-3.5 text-[#2563EB]" />
    ) : (
      <ArrowDown className="w-3.5 h-3.5 text-[#2563EB]" />
    );
  };

  return (
    <div className="space-y-5">
      {/* 상단 핵심 운영 지표 요약 바 */}
      <div className="rounded-2xl bg-[#FFFFFF] border-2 border-[#161514] shadow-[4px_4px_0_#161514] px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm tabular-nums">
          <div className="flex items-center gap-2">
            <span className="font-bold text-[#4A4845]">전체 등록</span>
            <strong className="text-lg font-black text-[#161514]">{stats.total}명</strong>
            <span className="text-xs font-bold text-[#4A4845]">(QR {stats.qrCount})</span>
          </div>
          <div className="h-4 w-0.5 bg-[#161514]/15 hidden sm:block" />
          <div className="flex items-center gap-2">
            <span className="font-bold text-[#4A4845]">일반 추첨 후보</span>
            <strong className="text-lg font-black text-[#0F9D58]">{stats.eligible}명</strong>
          </div>
          <div className="h-4 w-0.5 bg-[#161514]/15 hidden sm:block" />
          <div className="flex items-center gap-2">
            <span className="font-bold text-[#4A4845]">당첨 완료</span>
            <strong className="text-lg font-black text-[#2563EB]">{stats.winners}명</strong>
          </div>
          {stats.absent > 0 && (
            <>
              <div className="h-4 w-0.5 bg-[#161514]/15 hidden sm:block" />
              <div className="flex items-center gap-2">
                <span className="font-bold text-[#991B1B]">부재 제외</span>
                <strong className="text-lg font-black text-[#EA4335]">{stats.absent}명</strong>
              </div>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {updateEvent && (
            <button
              type="button"
              onClick={handleTogglePostCheckMode}
              title="켜면 이미 등록한 폰이 재접속해도 차단 없이 받아 기기값을 기록하고, 아래 사후 중복 확인 패널에서 관리자만 보고 걸러낼 수 있습니다"
              className={`py-2 px-3.5 rounded-xl border-2 border-[#161514] text-xs sm:text-sm font-black flex items-center gap-1.5 transition cursor-pointer ${
                isPostCheckMode
                  ? 'bg-[#DBEAFE] text-[#1E3A8A] hover:bg-[#BFDBFE]'
                  : 'bg-[#FAF6EE] text-[#4A4845] hover:bg-[#E5E0D5]'
              }`}
            >
              <Smartphone className="w-4 h-4 text-[#2563EB]" />
              <span>
                {isPostCheckMode
                  ? '재접속 사후확인 모드 ON (기기값 추적 중)'
                  : '재접속 사후확인 모드 OFF (1기기 1회 차단)'}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={handleResetAllDraws}
            className={`py-2 px-4 rounded-xl border-2 border-[#161514] text-xs sm:text-sm font-black flex items-center gap-1.5 transition cursor-pointer ${
              confirmAction === 'reset-draws'
                ? 'bg-[#EA4335] text-[#FFFFFF]'
                : 'bg-[#FEF9C3] hover:bg-[#FACC15] text-[#161514]'
            }`}
          >
            <RotateCcw className="w-4 h-4" />
            <span>{confirmAction === 'reset-draws' ? '한 번 더 클릭 시 초기화 확정' : '전원 당첨·불참 초기화'}</span>
          </button>
        </div>
      </div>

      {/* ★ 관리자 전용 사후 중복 확인 · 예외처리 패널 (같은 기기 재접속 + 동일 이름 통합 탐지) ★ */}
      {pendingDuplicateGroups.length > 0 && (
        <section className="rounded-2xl bg-[#FEF9C3] border-[3px] border-[#161514] shadow-[5px_5px_0_#EA4335] p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#161514]/15 pb-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-1 rounded-lg bg-[#EA4335] text-[#FFFFFF] border-2 border-[#161514] text-xs font-black">
                관리자 전용 · 중복 의심 {pendingDuplicateGroups.length}그룹
              </span>
              <h2 className="text-sm sm:text-base font-black text-[#161514]">
                같은 기기(재접속) · 동일 이름 사후 중복 확인 및 예외처리
              </h2>
            </div>
            <span className="text-xs font-extrabold text-[#4A4845]">
              기기값과 소속을 비교해 [이 건만 남기기]로 정리하거나, 정상 동명이인/대리접수는 [예외 인정]을 누르세요
            </span>
          </div>

          <div className="space-y-2.5">
            {pendingDuplicateGroups.map((group) => (
              <div
                key={group.key}
                className="rounded-xl bg-[#FFFFFF] border-2 border-[#161514] p-3 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs sm:text-sm font-black text-[#161514] flex flex-wrap items-center gap-1.5">
                    {group.hasSameDevice && (
                      <span className="px-2 py-0.5 rounded bg-[#EA4335] text-[#FFFFFF] border border-[#161514] text-[11px]">
                        📱 같은 기기 재접속
                      </span>
                    )}
                    {group.hasSameName && (
                      <span className="px-2 py-0.5 rounded bg-[#FACC15] text-[#161514] border border-[#161514] text-[11px]">
                        👤 동일 이름
                      </span>
                    )}
                    <span>{group.title}</span>
                    {group.deviceCodes.length > 0 && (
                      <span className="px-2 py-0.5 rounded bg-[#EFF6FF] border border-[#2563EB] text-[#1E3A8A] text-[11px] font-mono">
                        기기 #{group.deviceCodes.join(', #')}
                      </span>
                    )}
                    <span className="text-[#EA4335] tabular-nums">({group.members.length}건)</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleApproveException(group.key)}
                    className="px-2.5 py-1 rounded-lg bg-[#DCFCE7] hover:bg-[#BBF7D0] text-[#14532D] border-2 border-[#161514] text-xs font-black cursor-pointer transition"
                  >
                    ✓ 정상 예외 인정 (둘 다 유지)
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                  {group.members.map((m) => {
                    const devCode = getShortDeviceCode(m);
                    return (
                      <div
                        key={m.id}
                        className="rounded-lg bg-[#FAF6EE] border-2 border-[#161514]/30 px-3 py-2.5 flex flex-col justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-black text-[#161514] truncate">
                            {m.name} · <span className="text-[#2563EB]">{m.org || '(소속 없음)'}</span>
                          </div>
                          <div className="text-[11px] font-bold text-[#4A4845] tabular-nums mt-0.5 flex flex-wrap items-center gap-1.5">
                            <span>#{m.code}</span>
                            {devCode && (
                              <span className="px-1.5 py-0.2 rounded bg-[#DBEAFE] text-[#1E3A8A] font-mono font-black">
                                기기:{devCode}
                              </span>
                            )}
                            <span>
                              {m.createdAt
                                ? new Date(m.createdAt).toLocaleTimeString('ko-KR', {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                    second: '2-digit',
                                  })
                                : ''}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={Boolean(deletingIds[m.id])}
                            onClick={() => handleKeepOnlyOneInGroup(group, m)}
                            className="flex-1 px-2 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-40 text-[#FFFFFF] border-2 border-[#161514] text-[11px] font-black cursor-pointer transition"
                          >
                            이 건만 남기기
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(deletingIds[m.id])}
                            onClick={() => handleDeleteOne(m)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#FEE2E2] hover:bg-[#EA4335] disabled:opacity-40 text-[#991B1B] hover:text-[#FFFFFF] border-2 border-[#161514] text-[11px] font-black shrink-0 cursor-pointer transition"
                          >
                            삭제
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 직접 인원 추가 및 일괄 도구 */}
      <section className="rounded-2xl bg-[#FFFFFF] border-2 border-[#161514] shadow-[4px_4px_0_#161514] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm sm:text-base font-black text-[#161514] flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-[#2563EB]" />
            <span>참가자 직접 추가</span>
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowBulkModal(true)}
              className="px-3.5 py-2 rounded-xl bg-[#FAF6EE] hover:bg-[#FACC15] border-2 border-[#161514] text-xs sm:text-sm font-black text-[#161514] flex items-center gap-1.5 cursor-pointer transition"
            >
              <Upload className="w-4 h-4 text-[#2563EB]" />
              <span>엑셀·명단 일괄 붙여넣기</span>
            </button>
            <button
              type="button"
              onClick={handleAddSamples}
              className="px-3.5 py-2 rounded-xl bg-[#FAF6EE] hover:bg-[#F2ECE0] border-2 border-[#161514] text-xs sm:text-sm font-black text-[#161514] flex items-center gap-1.5 cursor-pointer transition"
            >
              <Users className="w-4 h-4 text-[#4A4845]" />
              <span>리허설 샘플 +10명</span>
            </button>
            <button
              type="button"
              onClick={exportCsv}
              className="px-3.5 py-2 rounded-xl bg-[#DCFCE7] hover:bg-[#BBF7D0] border-2 border-[#161514] text-xs sm:text-sm font-black text-[#14532D] flex items-center gap-1.5 cursor-pointer transition"
            >
              <Download className="w-4 h-4" />
              <span>CSV 내보내기</span>
            </button>
          </div>
        </div>

        <form onSubmit={handleQuickAdd} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={`${event.nameLabel || '이름'} *`}
            className="sm:col-span-4 px-3.5 py-2.5 rounded-xl bg-[#FAF6EE] border-2 border-[#161514] text-sm font-bold text-[#161514] placeholder-[#6B665F] focus:outline-none focus:bg-[#FFFFFF] focus:ring-2 focus:ring-[#2563EB]"
          />
          <input
            type="text"
            value={newOrg}
            onChange={(e) => setNewOrg(e.target.value)}
            placeholder={event.orgLabel || '소속'}
            className="sm:col-span-4 px-3.5 py-2.5 rounded-xl bg-[#FAF6EE] border-2 border-[#161514] text-sm font-bold text-[#161514] placeholder-[#6B665F] focus:outline-none focus:bg-[#FFFFFF] focus:ring-2 focus:ring-[#2563EB]"
          />
          <input
            type="text"
            value={newCode}
            onChange={(e) => setNewCode(e.target.value.replace(/\D/g, '').slice(0, 5))}
            placeholder="5자리 번호 (선택)"
            className="sm:col-span-2 px-3.5 py-2.5 rounded-xl bg-[#FAF6EE] border-2 border-[#161514] text-sm font-bold tabular-nums text-[#161514] placeholder-[#6B665F] focus:outline-none focus:bg-[#FFFFFF] focus:ring-2 focus:ring-[#2563EB]"
          />
          <button
            type="submit"
            className="sm:col-span-2 py-2.5 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-[#FFFFFF] border-2 border-[#161514] shadow-[2px_2px_0_#161514] font-black text-sm transition cursor-pointer"
          >
            인원 추가
          </button>
        </form>
        {formMsg && <p className="text-xs sm:text-sm text-[#0F9D58] font-black">{formMsg}</p>}
      </section>

      {/* 검색, 필터, 정렬 및 데이터 표 */}
      <section className="rounded-2xl bg-[#FFFFFF] border-2 border-[#161514] shadow-[4px_4px_0_#161514] p-5 space-y-4">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-[#4A4845] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="고유번호, 이름, 소속 검색..."
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#FAF6EE] border-2 border-[#161514] text-sm font-bold text-[#161514] placeholder-[#6B665F] focus:outline-none focus:bg-[#FFFFFF] focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>

            <select
              aria-label="참가자 상태 필터"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl bg-[#FAF6EE] border-2 border-[#161514] text-sm font-black text-[#161514] tabular-nums focus:outline-none"
            >
              <option value="all">전체 상태 ({participants.length})</option>
              <option value="eligible">일반 추첨 후보만</option>
              <option value="winner">당첨자만</option>
              <option value="absent">부재 제외(안 옴)만</option>
              <option value="qr">QR 현장 등록자만</option>
              <option value="manual">관리자 등록자만</option>
            </select>

            <div className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#FAF6EE] border-2 border-[#161514] text-sm font-black">
              <ArrowUpDown className="w-4 h-4 text-[#2563EB]" />
              <select
                aria-label="목록 정렬 기준"
                value={`${sortField}:${sortDir}`}
                onChange={(e) => {
                  const [f, d] = e.target.value.split(':');
                  setSortField(f);
                  setSortDir(d);
                }}
                className="bg-transparent text-[#161514] font-black focus:outline-none"
              >
                <option value="entryOrder:desc">최신 등록순</option>
                <option value="entryOrder:asc">오래된 등록순</option>
                <option value="code:asc">고유번호 오름차순</option>
                <option value="code:desc">고유번호 내림차순</option>
                <option value="name:asc">이름 가나다순 (ㄱ→ㅎ)</option>
                <option value="name:desc">이름 역순 (ㅎ→ㄱ)</option>
                <option value="org:asc">소속 가나다순 (ㄱ→ㅎ)</option>
                <option value="org:desc">소속 역순 (ㅎ→ㄱ)</option>
                <option value="status:desc">남은 추첨기회 많은순</option>
                <option value="status:asc">당첨 완료 우선순</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 justify-end">
            {sampleParticipantIds.length > 0 && (
              <button
                type="button"
                onClick={handleDeleteSamples}
                className={`px-3.5 py-2 rounded-xl border-2 border-[#161514] text-xs sm:text-sm font-black flex items-center gap-1.5 cursor-pointer tabular-nums transition ${
                  confirmAction === 'delete-samples'
                    ? 'bg-[#EA4335] text-[#FFFFFF]'
                    : 'bg-[#FEF9C3] hover:bg-[#FACC15] text-[#161514]'
                }`}
              >
                <Trash2 className="w-4 h-4" />
                <span>
                  {confirmAction === 'delete-samples'
                    ? `목업 ${sampleParticipantIds.length}명 삭제 확정 (클릭)`
                    : `목업(샘플)만 삭제 (${sampleParticipantIds.length}명)`}
                </span>
              </button>
            )}
            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={handleDeleteSelected}
                className={`px-3.5 py-2 rounded-xl border-2 border-[#161514] text-xs sm:text-sm font-black flex items-center gap-1.5 cursor-pointer tabular-nums transition ${
                  confirmAction === 'delete-selected'
                    ? 'bg-[#EA4335] text-[#FFFFFF]'
                    : 'bg-[#FEE2E2] hover:bg-[#EA4335] text-[#991B1B] hover:text-[#FFFFFF]'
                }`}
              >
                <Trash2 className="w-4 h-4" />
                <span>
                  {confirmAction === 'delete-selected'
                    ? `선택 ${selectedIds.length}명 삭제 확정 (클릭)`
                    : `선택 삭제 (${selectedIds.length}명)`}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={handleDeleteAll}
              className={`px-3.5 py-2 rounded-xl border-2 border-[#161514] text-xs sm:text-sm font-black flex items-center gap-1.5 cursor-pointer transition ${
                confirmAction === 'delete-all'
                  ? 'bg-[#EA4335] text-[#FFFFFF]'
                  : 'bg-[#FAF6EE] hover:bg-[#FEE2E2] text-[#161514] hover:text-[#991B1B]'
              }`}
            >
              <Trash2 className="w-4 h-4" />
              <span>
                {confirmAction === 'delete-all' ? '전체 명단 비우기 확정 (클릭)' : '전체 명단 비우기'}
              </span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border-2 border-[#161514]">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#FAF6EE] text-[#161514] text-xs sm:text-sm font-black border-b-2 border-[#161514] select-none">
              <tr>
                <th className="py-3 px-3 w-10">
                  <input
                    type="checkbox"
                    aria-label="전체 선택"
                    checked={
                      filteredAndSorted.length > 0 && selectedIds.length === filteredAndSorted.length
                    }
                    onChange={(e) => handleSelectAllVisible(e.target.checked)}
                    className="rounded accent-[#2563EB] w-4 h-4"
                  />
                </th>
                <th onClick={() => toggleSort('entryOrder')} className="py-3 px-3 cursor-pointer">
                  <div className="inline-flex items-center gap-1">순번 {renderSortIcon('entryOrder')}</div>
                </th>
                <th onClick={() => toggleSort('code')} className="py-3 px-3 cursor-pointer">
                  <div className="inline-flex items-center gap-1">일련번호 {renderSortIcon('code')}</div>
                </th>
                <th onClick={() => toggleSort('name')} className="py-3 px-3 cursor-pointer">
                  <div className="inline-flex items-center gap-1">
                    {event.nameLabel || '이름'} {renderSortIcon('name')}
                  </div>
                </th>
                <th onClick={() => toggleSort('org')} className="py-3 px-3 cursor-pointer">
                  <div className="inline-flex items-center gap-1">
                    {event.orgLabel || '소속'} {renderSortIcon('org')}
                  </div>
                </th>
                <th onClick={() => toggleSort('status')} className="py-3 px-3 cursor-pointer">
                  <div className="inline-flex items-center gap-1">
                    추첨 상태 / 출석 {renderSortIcon('status')}
                  </div>
                </th>
                <th className="py-3 px-3">경로</th>
                <th className="py-3 px-3 text-right">관리</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#161514]/15 bg-[#FFFFFF]">
              {filteredAndSorted.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-[#4A4845] font-bold">
                    조건에 맞는 참가자가 없습니다. 위 입력창에서 참가자를 추가하거나 검색어를 지워보세요.
                  </td>
                </tr>
              ) : (
                filteredAndSorted.map((p) => {
                  const isEditing = editingId === p.id;
                  const remaining = getRemainingDraws(event, p);
                  const checked = selectedIds.includes(p.id);
                  return (
                    <tr
                      key={p.id}
                      className={`transition ${
                        p.isAbsent
                          ? 'bg-[#FEF2F2]/75'
                          : 'hover:bg-[#FAF6EE]'
                      }`}
                    >
                      <td className="py-3 px-3">
                        <input
                          type="checkbox"
                          aria-label={`${p.name} 선택`}
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) setSelectedIds((prev) => [...prev, p.id]);
                            else setSelectedIds((prev) => prev.filter((id) => id !== p.id));
                          }}
                          className="rounded accent-[#2563EB] w-4 h-4"
                        />
                      </td>
                      <td className="py-3 px-3 text-xs font-bold text-[#4A4845] tabular-nums">
                        {displayOrderById.get(p.id) || p.entryOrder}
                      </td>

                      <td className="py-3 px-3">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editForm.code}
                            onChange={(e) =>
                              setEditForm((f) => ({
                                ...f,
                                code: e.target.value.replace(/\D/g, '').slice(0, 5),
                              }))
                            }
                            className="w-24 px-2 py-1 rounded-lg bg-[#FFFFFF] border-2 border-[#2563EB] tabular-nums text-xs font-bold text-[#161514]"
                          />
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <span className="px-2.5 py-1 rounded-md bg-[#FAF6EE] border border-[#161514]/35 text-[#161514] tabular-nums font-black text-xs">
                              #{p.code}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRegenerateCode(p.id)}
                              title="새 5자리 고유번호 재발급"
                              aria-label="새 5자리 고유번호 재발급"
                              className="p-1 text-[#4A4845] hover:text-[#2563EB] cursor-pointer"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-3 font-black text-[#161514] text-base">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editForm.name}
                            onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
                            className="w-28 px-2 py-1 rounded-lg bg-[#FFFFFF] border-2 border-[#2563EB] text-sm font-bold text-[#161514]"
                          />
                        ) : (
                          <>
                            <span className={p.isAbsent ? 'line-through text-[#991B1B]' : ''}>
                              {p.name}
                            </span>
                            {duplicateDeviceIdSet.has(p.id) && (
                              <span className="ml-1.5 inline-flex items-center px-1.5 py-0.5 rounded bg-[#FEE2E2] border border-[#EA4335] text-[#991B1B] text-[10px] font-black align-middle">
                                기기중복
                              </span>
                            )}
                            {duplicateNameSet.has(String(p.name || '').replace(/\s+/g, '').toLowerCase()) && (
                              <span className="ml-1 inline-flex items-center px-1.5 py-0.5 rounded bg-[#FEF9C3] border border-[#EA4335] text-[#991B1B] text-[10px] font-black align-middle">
                                동일이름
                              </span>
                            )}
                          </>
                        )}
                      </td>

                      <td className="py-3 px-3 font-bold text-[#4A4845]">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editForm.org}
                            onChange={(e) => setEditForm((f) => ({ ...f, org: e.target.value }))}
                            className="w-36 px-2 py-1 rounded-lg bg-[#FFFFFF] border-2 border-[#2563EB] text-sm font-bold text-[#161514]"
                          />
                        ) : (
                          p.org || '-'
                        )}
                      </td>

                      <td className="py-3 px-3">
                        <div className="flex flex-wrap items-center gap-2">
                          {p.isAbsent && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-[#FEE2E2] border border-[#EA4335] text-[#991B1B] text-xs font-black">
                              <UserX className="w-3 h-3" />
                              부재 제외
                            </span>
                          )}

                          {p.isWinner && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-[#FEF9C3] border border-[#161514] text-[#161514] text-xs font-black tabular-nums">
                              <Trophy className="w-3 h-3 text-[#EA4335]" />
                              당첨 ({p.winCount || 1}회)
                            </span>
                          )}

                          {(memosByParticipantId.get(p.id) || []).map((memoText, mIdx) => (
                            <span
                              key={`${p.id}_memo_${mIdx}`}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#DBEAFE] border border-[#2563EB] text-[#1E3A8A] text-xs font-black"
                            >
                              <StickyNote className="w-3 h-3 text-[#2563EB] shrink-0" />
                              <span>{memoText}</span>
                            </span>
                          ))}

                          {!p.isAbsent && (
                            <div className="inline-flex items-center gap-1 bg-[#FAF6EE] border border-[#161514]/35 rounded-md px-2 py-0.5 text-xs tabular-nums">
                              <span className="text-[#4A4845] font-bold">기회:</span>
                              <strong className={remaining > 0 ? 'text-[#0F9D58]' : 'text-[#4A4845]'}>
                                {remaining === Infinity ? '무제한' : `${remaining}회`}
                              </strong>
                              {remaining !== Infinity && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleAdjustQuota(p, -1)}
                                    title="추첨 가능 횟수 -1"
                                    aria-label="추첨 가능 횟수 1 차감"
                                    className="ml-1 p-0.5 rounded hover:bg-[#E5E0D5] text-[#161514] cursor-pointer"
                                  >
                                    <Minus className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleAdjustQuota(p, 1)}
                                    title="추첨 가능 횟수 +1 추가"
                                    aria-label="추첨 가능 횟수 1 추가"
                                    className="p-0.5 rounded hover:bg-[#E5E0D5] text-[#161514] hover:text-[#0F9D58] cursor-pointer"
                                  >
                                    <Plus className="w-3 h-3" />
                                  </button>
                                </>
                              )}
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={() => handleToggleAbsent(p)}
                            className={`px-2 py-0.5 rounded-md border text-[11px] font-black cursor-pointer transition inline-flex items-center gap-1 ${
                              p.isAbsent
                                ? 'bg-[#DCFCE7] border-[#0F9D58] text-[#14532D] hover:bg-[#BBF7D0]'
                                : 'bg-[#FFFFFF] border-[#161514]/35 text-[#4A4845] hover:border-[#EA4335] hover:text-[#991B1B]'
                            }`}
                          >
                            {p.isAbsent ? (
                              <>
                                <UserCheck className="w-3 h-3" />
                                <span>출석복구</span>
                              </>
                            ) : (
                              <>
                                <UserX className="w-3 h-3" />
                                <span>불참처리</span>
                              </>
                            )}
                          </button>

                          {p.isWinner && (
                            <button
                              type="button"
                              onClick={() => revertDraw(event.id, { participantId: p.id })}
                              className="text-xs font-black text-[#2563EB] hover:underline cursor-pointer"
                            >
                              당첨취소
                            </button>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-3 text-xs font-black">
                        {p.source === 'qr' ? (
                          <div className="flex flex-col gap-0.5">
                            <span className="inline-flex items-center gap-1 text-[#0F9D58]">
                              <Smartphone className="w-3.5 h-3.5" />
                              QR
                            </span>
                            {getShortDeviceCode(p) && (
                              <span className="text-[10px] font-mono text-[#4A4845]">
                                #{getShortDeviceCode(p)}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-[#4A4845]">관리자</span>
                        )}
                      </td>

                      <td className="py-3 px-3 text-right">
                        {isEditing ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              aria-label="수정 저장"
                              onClick={() => saveEdit(p.id)}
                              className="p-1.5 rounded-lg bg-[#DCFCE7] text-[#14532D] border border-[#0F9D58] cursor-pointer"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              aria-label="수정 취소"
                              onClick={() => setEditingId(null)}
                              className="p-1.5 rounded-lg bg-[#FAF6EE] text-[#161514] border border-[#161514]/30 cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => startEditing(p)}
                              title="정보 및 고유번호 수정"
                              aria-label={`${p.name} 수정`}
                              className="p-1.5 rounded-lg hover:bg-[#FAF6EE] text-[#4A4845] hover:text-[#161514] cursor-pointer"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(deletingIds[p.id])}
                              onClick={() => handleDeleteOne(p)}
                              title="참가자 삭제"
                              aria-label={`${p.name} 삭제`}
                              className="p-1.5 rounded-lg hover:bg-[#FEE2E2] disabled:opacity-40 text-[#4A4845] hover:text-[#EA4335] cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {showBulkModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-[#161514]/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="animate-stage-in w-full max-w-lg rounded-2xl bg-[#FFFFFF] border-[3px] border-[#161514] shadow-[8px_8px_0_#161514] p-6 space-y-4 text-[#161514]">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black">엑셀 · 텍스트 명단 일괄 추가</h3>
              <button
                type="button"
                aria-label="닫기"
                onClick={() => setShowBulkModal(false)}
                className="p-1.5 rounded-lg bg-[#FAF6EE] hover:bg-[#FEE2E2] border border-[#161514] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs sm:text-sm font-bold text-[#4A4845] leading-relaxed">
              한 줄에 한 명씩 <strong className="text-[#161514]">이름, 소속</strong> (또는 엑셀에서 두 열을 복사해 그대로 붙여넣기) 형식으로 입력하세요. 5자리 고유번호는 자동 생성됩니다.
            </p>
            <textarea
              rows={8}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={`홍길동, 기획팀\n김영희\t마케팅본부\n이철수, 개발1팀`}
              className="w-full rounded-xl bg-[#FAF6EE] border-2 border-[#161514] p-3.5 text-sm font-bold text-[#161514] placeholder-[#6B665F] focus:outline-none focus:bg-[#FFFFFF] focus:ring-2 focus:ring-[#2563EB]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowBulkModal(false)}
                className="px-4 py-2.5 rounded-xl bg-[#FAF6EE] border-2 border-[#161514] text-sm font-black cursor-pointer"
              >
                취소
              </button>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={handleBulkPasteSubmit}
                className="px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-sm font-black text-[#FFFFFF] border-2 border-[#161514] shadow-[2px_2px_0_#161514] cursor-pointer"
              >
                {bulkBusy ? '등록 중...' : '일괄 등록하기'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
