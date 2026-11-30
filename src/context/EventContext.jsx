import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';

const EventContext = createContext(null);
const CHANNEL_NAME = 'luckydraw_zero_delay_bus_v1';

function isLocalHostname() {
  if (typeof window === 'undefined') return true;
  const h = window.location.hostname || '';
  return (
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h.startsWith('192.168.') ||
    h.startsWith('10.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h)
  );
}

export function EventProvider({ children }) {
  const [state, setState] = useState({
    loading: true,
    error: null,
    revision: 0,
    activeEventId: null,
    eventsSummary: [],
    activeEvent: null,
    networkUrls: [],
    port: 3000,
    isCloud: false,
  });

  const [recentJoin, setRecentJoin] = useState(null);
  const [recentWin, setRecentWin] = useState(null);
  const [liveStageStatus, setLiveStageStatus] = useState({
    phase: 'idle', // idle | running | celebration
    celebration: null,
  });

  const joinTimerRef = useRef(null);
  const bcRef = useRef(null);
  const processedCmdIdsRef = useRef(new Set());
  const stateRef = useRef(state);
  const lastSyncTsRef = useRef(Date.now());
  const lastJoinSeenTsRef = useRef(0);
  const lastStatusTsRef = useRef(0);
  const pendingMutationsRef = useRef(0);
  const localPatchLockUntilRef = useRef(0);

  stateRef.current = state;

  // 과거 리비전 스냅샷이 현재 최신 상태를 되돌리지 못하도록 단조 증가 가드 적용
  const applyIncomingState = useCallback((incoming, { force = false } = {}) => {
    if (!incoming) return;
    setState((prev) => {
      const prevRev = Number(prev.revision || 0);
      const nextRev = Number(incoming.revision || 0);
      if (!force && prevRev > 0 && nextRev > 0 && nextRev < prevRev) {
        return prev;
      }
      return {
        ...prev,
        loading: false,
        error: null,
        ...incoming,
      };
    });
  }, []);

  const dispatchIncomingStageCommand = useCallback((cmd) => {
    if (!cmd?.commandId) return;
    if (processedCmdIdsRef.current.has(cmd.commandId)) return;
    processedCmdIdsRef.current.add(cmd.commandId);
    if (processedCmdIdsRef.current.size > 200) {
      const first = processedCmdIdsRef.current.values().next().value;
      processedCmdIdsRef.current.delete(first);
    }
    window.dispatchEvent(new CustomEvent('luckydraw-raw-stage-cmd', { detail: cmd }));
  }, []);

  const postInstantBus = useCallback((type, payload) => {
    try {
      bcRef.current?.postMessage({ type, payload, ts: Date.now() });
    } catch {}
  }, []);

  const showJoinToast = useCallback((participant) => {
    if (!participant) return;
    setRecentJoin({ ...participant, _ts: Date.now() });
    if (joinTimerRef.current) clearTimeout(joinTimerRef.current);
    joinTimerRef.current = setTimeout(() => setRecentJoin(null), 5000);
  }, []);

  const fetchState = useCallback(async () => {
    try {
      const res = await fetch('/api/state', { cache: 'no-store' });
      if (!res.ok) throw new Error('상태를 불러오지 못했습니다.');
      const data = await res.json();
      setState((prev) => ({
        ...prev,
        loading: false,
        error: null,
        ...data,
      }));
    } catch (err) {
      setState((prev) => ({ ...prev, loading: false, error: err.message }));
    }
  }, []);

  useEffect(() => {
    fetchState();

    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel(CHANNEL_NAME);
      bcRef.current = bc;
      bc.onmessage = (ev) => {
        const { type, payload } = ev.data || {};
        if (type === 'instant-stage-patch' && payload) {
          localPatchLockUntilRef.current = Date.now() + 2500;
          setState((prev) => {
            if (!prev.activeEvent || prev.activeEvent.id !== payload.eventId) return prev;
            return {
              ...prev,
              activeEvent: {
                ...prev.activeEvent,
                ...payload.patch,
                stageConfig: payload.patch.stageConfig
                  ? { ...(prev.activeEvent.stageConfig || {}), ...payload.patch.stageConfig }
                  : prev.activeEvent.stageConfig,
                soundConfig: payload.patch.soundConfig
                  ? { ...(prev.activeEvent.soundConfig || {}), ...payload.patch.soundConfig }
                  : prev.activeEvent.soundConfig,
              },
            };
          });
        } else if (type === 'instant-stage-command' && payload) {
          dispatchIncomingStageCommand(payload);
        } else if (type === 'instant-stage-status' && payload) {
          setLiveStageStatus(payload);
        } else if (type === 'instant-state-sync' && payload) {
          applyIncomingState(payload);
        } else if (type === 'request-stage-status') {
          window.dispatchEvent(new CustomEvent('luckydraw-ping-stage'));
        }
      };

      setTimeout(() => {
        try {
          bc.postMessage({ type: 'request-stage-status', ts: Date.now() });
        } catch {}
      }, 80);
    }

    const useLocalSse = isLocalHostname();
    let es = null;
    let pollTimer = null;
    let pollingInFlight = false;
    let cancelled = false;

    const startCloudPolling = () => {
      if (pollTimer || cancelled) return;
      const runPoll = async () => {
        if (cancelled || pollingInFlight || document.hidden) return;
        pollingInFlight = true;
        try {
          const cur = stateRef.current;
          const params = new URLSearchParams({
            since: String(lastSyncTsRef.current || 0),
            rev: String(cur.revision || 0),
            eventId: cur.activeEventId || '',
          });
          const res = await fetch(`/api/sync?${params.toString()}`, { cache: 'no-store' });
          if (!res.ok) return;
          const data = await res.json();
          if (cancelled) return;

          if (
            data.stateChanged &&
            data.state &&
            pendingMutationsRef.current === 0 &&
            Date.now() >= localPatchLockUntilRef.current
          ) {
            applyIncomingState(data.state);
          }

          if (Array.isArray(data.commands) && data.commands.length > 0) {
            let maxTs = lastSyncTsRef.current;
            for (const cmd of data.commands) {
              if ((cmd.ts || 0) > maxTs) maxTs = cmd.ts;
              dispatchIncomingStageCommand(cmd);
            }
            lastSyncTsRef.current = maxTs;
          } else if (data.serverTime && lastSyncTsRef.current === 0) {
            lastSyncTsRef.current = data.serverTime;
          }

          if (data.stageStatus && (data.stageStatus.ts || 0) > lastStatusTsRef.current) {
            lastStatusTsRef.current = data.stageStatus.ts || Date.now();
            setLiveStageStatus(data.stageStatus);
          }

          if (
            data.recentJoin?.participant &&
            (data.recentJoin.ts || 0) > lastJoinSeenTsRef.current
          ) {
            lastJoinSeenTsRef.current = data.recentJoin.ts;
            showJoinToast(data.recentJoin.participant);
          }
        } catch {
        } finally {
          pollingInFlight = false;
        }
      };

      runPoll();
      pollTimer = setInterval(runPoll, 900);
    };

    if (useLocalSse) {
      es = new EventSource('/api/stream');
      es.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if (msg.type === 'state-updated' && msg.payload) {
            setState((prev) => ({ ...prev, loading: false, error: null, ...msg.payload }));
          } else if (msg.type === 'participant-joined' && msg.payload) {
            if (msg.payload.state) {
              setState((prev) => ({ ...prev, loading: false, error: null, ...msg.payload.state }));
            }
            if (msg.payload.participant) {
              showJoinToast(msg.payload.participant);
            }
          } else if (msg.type === 'winner-drawn' && msg.payload) {
            if (msg.payload.state) {
              setState((prev) => ({ ...prev, loading: false, error: null, ...msg.payload.state }));
            }
            if (msg.payload.winners) {
              setRecentWin({ eventId: msg.payload.eventId, winners: msg.payload.winners, _ts: Date.now() });
            }
          } else if (msg.type === 'stage-command' && msg.payload) {
            dispatchIncomingStageCommand(msg.payload);
          } else if (msg.type === 'stage-status' && msg.payload?.status) {
            setLiveStageStatus(msg.payload.status);
          }
        } catch {}
      };
      es.onerror = () => {
        // SSE 연결 실패 시 자동으로 클라우드 폴링 백업 전환
        startCloudPolling();
      };
    } else {
      startCloudPolling();
    }

    return () => {
      cancelled = true;
      es?.close();
      if (pollTimer) clearInterval(pollTimer);
      bcRef.current?.close?.();
      if (joinTimerRef.current) clearTimeout(joinTimerRef.current);
    };
  }, [fetchState, dispatchIncomingStageCommand, showJoinToast, applyIncomingState]);

  const apiCall = useCallback(
    async (url, options = {}) => {
      const isMutation = options.method && options.method.toUpperCase() !== 'GET';
      if (isMutation) {
        pendingMutationsRef.current += 1;
        localPatchLockUntilRef.current = Date.now() + 2500;
      }
      try {
        const res = await fetch(url, {
          headers: { 'Content-Type': 'application/json' },
          ...options,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          const error = new Error(data.error || '요청 처리 중 오류가 발생했습니다.');
          error.data = data;
          error.status = res.status;
          throw error;
        }
        const nextFull = data.activeEvent ? data : data.state?.activeEvent ? data.state : null;
        if (nextFull) {
          applyIncomingState(nextFull, { force: true });
          postInstantBus('instant-state-sync', nextFull);
        }
        return data;
      } finally {
        if (isMutation) {
          pendingMutationsRef.current = Math.max(0, pendingMutationsRef.current - 1);
          localPatchLockUntilRef.current = Date.now() + 1800;
        }
      }
    },
    [postInstantBus, applyIncomingState]
  );

  const updateEvent = useCallback(
    async (eventId, patch) => {
      localPatchLockUntilRef.current = Date.now() + 3000;
      setState((prev) => {
        if (!prev.activeEvent || prev.activeEvent.id !== eventId) return prev;
        return {
          ...prev,
          activeEvent: {
            ...prev.activeEvent,
            ...patch,
            stageConfig: patch.stageConfig
              ? { ...(prev.activeEvent.stageConfig || {}), ...patch.stageConfig }
              : prev.activeEvent.stageConfig,
            soundConfig: patch.soundConfig
              ? { ...(prev.activeEvent.soundConfig || {}), ...patch.soundConfig }
              : prev.activeEvent.soundConfig,
          },
        };
      });
      postInstantBus('instant-stage-patch', { eventId, patch });

      return apiCall(`/api/events/${eventId}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
    },
    [apiCall, postInstantBus]
  );

  const uploadCustomFanfare = useCallback(
    (eventId, payload) =>
      apiCall(`/api/events/${eventId}/fanfare`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    [apiCall]
  );

  const sendStageCommand = useCallback(
    (eventId, action, payload = {}) => {
      const commandId = `cmd_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const cmdObj = { eventId, action, payload, commandId };
      postInstantBus('instant-stage-command', cmdObj);
      dispatchIncomingStageCommand(cmdObj);

      return fetch(`/api/events/${eventId}/stage-command`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, payload, commandId }),
      }).catch(() => {});
    },
    [postInstantBus, dispatchIncomingStageCommand]
  );

  const reportStageStatus = useCallback(
    (eventId, statusObj) => {
      setLiveStageStatus(statusObj);
      postInstantBus('instant-stage-status', statusObj);
      if (eventId) {
        fetch(`/api/events/${eventId}/stage-command`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'sync-status', payload: statusObj }),
        }).catch(() => {});
      }
    },
    [postInstantBus]
  );

  const createEvent = useCallback(
    (payload) =>
      apiCall('/api/events', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    [apiCall]
  );

  const activateEvent = useCallback(
    (eventId) =>
      apiCall(`/api/events/${eventId}/activate`, {
        method: 'POST',
      }),
    [apiCall]
  );

  const deleteEvent = useCallback(
    (eventId) =>
      apiCall(`/api/events/${eventId}`, {
        method: 'DELETE',
      }),
    [apiCall]
  );

  const addParticipant = useCallback(
    (eventId, payload) =>
      apiCall(`/api/events/${eventId}/participants`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    [apiCall]
  );

  const bulkAddParticipants = useCallback(
    (eventId, payload) =>
      apiCall(`/api/events/${eventId}/participants/bulk`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    [apiCall]
  );

  const updateParticipant = useCallback(
    (eventId, participantId, payload) =>
      apiCall(`/api/events/${eventId}/participants/${participantId}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    [apiCall]
  );

  const deleteParticipants = useCallback(
    (eventId, payload) =>
      apiCall(`/api/events/${eventId}/participants/delete`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    [apiCall]
  );

  const commitDraw = useCallback(
    (eventId, payload) =>
      apiCall(`/api/events/${eventId}/draw/commit`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    [apiCall]
  );

  const saveDrawMemo = useCallback(
    (eventId, payload) =>
      apiCall(`/api/events/${eventId}/draw/memo`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    [apiCall]
  );

  const revertDraw = useCallback(
    (eventId, payload) =>
      apiCall(`/api/events/${eventId}/draw/revert`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    [apiCall]
  );

  const markWinnerAbsent = useCallback(
    (eventId, payload) =>
      apiCall(`/api/events/${eventId}/draw/mark-absent`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    [apiCall]
  );

  const resetDraws = useCallback(
    (eventId) =>
      apiCall(`/api/events/${eventId}/draw/reset`, {
        method: 'POST',
      }),
    [apiCall]
  );

  return (
    <EventContext.Provider
      value={{
        ...state,
        recentJoin,
        recentWin,
        liveStageStatus,
        refresh: fetchState,
        updateEvent,
        uploadCustomFanfare,
        sendStageCommand,
        reportStageStatus,
        createEvent,
        activateEvent,
        deleteEvent,
        addParticipant,
        bulkAddParticipants,
        updateParticipant,
        deleteParticipants,
        commitDraw,
        saveDrawMemo,
        revertDraw,
        markWinnerAbsent,
        resetDraws,
      }}
    >
      {children}
    </EventContext.Provider>
  );
}

export function useEventStore() {
  const ctx = useContext(EventContext);
  if (!ctx) throw new Error('EventProvider 내부에서 사용해야 합니다.');
  return ctx;
}
