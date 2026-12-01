import os from 'node:os';
import crypto from 'node:crypto';
import express from 'express';
import {
  store,
  isGistStorageEnabled,
  isBlobStorageEnabled,
  isServerlessRuntime,
  generateUniqueCode,
  normalizeIdentity,
  createSampleParticipants,
  createDefaultEvent,
  createDefaultPosterConfig,
  isParticipantEligibleForDraw,
} from './store.js';

export function getLocalNetworkUrls(port) {
  // 클라우드(Vercel) 배포 환경에서는 브라우저 origin을 QR 주소로 쓰도록 빈 배열 반환
  if (isServerlessRuntime()) return [];
  const interfaces = os.networkInterfaces();
  const urls = [];
  for (const name of Object.keys(interfaces)) {
    for (const net of interfaces[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        urls.push(`http://${net.address}:${port}`);
      }
    }
  }
  return urls;
}

function parseCookies(cookieHeader = '') {
  const out = {};
  cookieHeader.split(';').forEach((pair) => {
    const idx = pair.indexOf('=');
    if (idx > 0) {
      const k = pair.slice(0, idx).trim();
      const v = decodeURIComponent(pair.slice(idx + 1).trim());
      out[k] = v;
    }
  });
  return out;
}

function getOrSetServerDeviceCookie(req, res) {
  const cookies = parseCookies(req.headers.cookie || '');
  let cookieDeviceId = cookies.ld_device_id;
  if (!cookieDeviceId) {
    cookieDeviceId = `cdev_${crypto.randomUUID()}`;
    res.setHeader(
      'Set-Cookie',
      `ld_device_id=${encodeURIComponent(cookieDeviceId)}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax`
    );
  }
  return cookieDeviceId;
}

const sseClients = new Set();

function broadcastEvent(type, payload) {
  const message = `data: ${JSON.stringify({ type, payload, timestamp: Date.now() })}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(message);
    } catch {
      sseClients.delete(res);
    }
  }
}

function buildStatePayload(port) {
  return {
    revision: store.data?.revision || Date.now(),
    activeEventId: store.data.activeEventId,
    eventsSummary: store.getSummaryEvents(),
    activeEvent: store.getActiveEvent(),
    networkUrls: getLocalNetworkUrls(port),
    port,
    isCloud: isServerlessRuntime(),
    storageMode: isGistStorageEnabled()
      ? 'github-gist'
      : isBlobStorageEnabled()
      ? 'vercel-blob'
      : 'local-file',
  };
}

export function createApp({ port = Number(process.env.PORT || 3000) } = {}) {
  const app = express();
  app.use(express.json({ limit: '30mb' }));

  // 커스텀 업로드 음원 스트리밍 (로컬 & Vercel Blob 공용)
  const handleServeAudio = async (req, res) => {
    try {
      const fileObj = await store.readAudioFile(req.params.filename);
      if (!fileObj) return res.status(404).end();
      res.setHeader('Content-Type', fileObj.contentType);
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.send(fileObj.buffer);
    } catch {
      res.status(500).end();
    }
  };
  app.get('/api/uploads/:filename', handleServeAudio);
  app.get('/uploads/:filename', handleServeAudio);

  // 모든 API 요청 전에 클라우드 최신 상태 보장 (uploads/stream 제외)
  app.use('/api', async (req, res, next) => {
    if (req.path === '/stream' || req.path.startsWith('/uploads/')) {
      return next();
    }
    try {
      await store.ensureLoaded(true);
      next();
    } catch (err) {
      console.error('저장소 동기화 오류:', err);
      res.status(500).json({ error: '저장소를 불러오는 중 오류가 발생했습니다.' });
    }
  });

  // SSE 실시간 스트림 (로컬 환경에서 초저지연 스트리밍; Vercel에서는 폴링 /api/sync와 병행)
  app.get('/api/stream', (req, res) => {
    req.socket?.setNoDelay?.(true);
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    res.write(`data: ${JSON.stringify({ type: 'connected', timestamp: Date.now() })}\n\n`);
    sseClients.add(res);

    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
        sseClients.delete(res);
      }
    }, 20000);

    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
    });
  });

  // 클라우드 멀티 기기 실시간 동기화용 초경량 폴링 엔드포인트 (부조정실 ↔ 송출 무대 ↔ QR 모바일)
  app.get('/api/sync', async (req, res) => {
    const sinceTs = Number(req.query.since || 0);
    const clientRev = Number(req.query.rev || 0);
    const activeEventId = String(req.query.eventId || store.data?.activeEventId || '');
    const runtime = await store.loadRuntime();

    const currentRev = Number(store.data?.revision || 0);
    // 과거 리비전이 클라이언트의 최신 상태를 덮어쓰지 않도록 엄격히 더 최신일 때만 동기화
    const stateChanged = currentRev > clientRev;
    const commands = (runtime.commands || []).filter((c) => (c.ts || 0) > sinceTs);
    const stageStatus = activeEventId ? runtime.stageStatusByEvent?.[activeEventId] || null : null;
    const recentJoin =
      runtime.lastJoin && (runtime.lastJoin.ts || 0) > sinceTs ? runtime.lastJoin : null;

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      serverTime: Date.now(),
      revision: currentRev,
      stateChanged,
      state: stateChanged ? buildStatePayload(port) : null,
      commands,
      stageStatus,
      recentJoin,
    });
  });

  app.get('/api/state', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(buildStatePayload(port));
  });

  app.get('/api/events/:eventId', (req, res) => {
    const ev = store.getEventById(req.params.eventId);
    if (!ev) {
      return res.status(404).json({ error: '해당 행사를 찾을 수 없습니다.' });
    }
    const cookieDevId = getOrSetServerDeviceCookie(req, res);
    const clientToken = String(req.query.deviceToken || '').trim();
    const currentVer = ev.deviceResetVersion || 1;

    const myEntries = ev.participants.filter(
      (p) =>
        p.source === 'qr' &&
        (p.deviceVersion || 1) === currentVer &&
        ((cookieDevId && p.cookieDeviceId === cookieDevId) ||
          (clientToken && p.deviceToken === clientToken))
    );

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      event: ev,
      myEntries,
    });
  });

  // 새 행사 추가 또는 복제
  app.post('/api/events', async (req, res) => {
    const { title, subtitle, duplicateFromId, includeSample = false } = req.body || {};
    let newEvent;
    if (duplicateFromId) {
      const source = store.getEventById(duplicateFromId);
      if (source) {
        newEvent = createDefaultEvent({
          title: title?.trim() || `${source.title} (사본)`,
          subtitle: subtitle?.trim() || source.subtitle,
          drawNotice: source.drawNotice,
          joinTitle: source.joinTitle,
          joinSubtitle: source.joinSubtitle,
          joinSuccessMessage: source.joinSuccessMessage,
          nameLabel: source.nameLabel,
          namePlaceholder: source.namePlaceholder,
          orgLabel: source.orgLabel,
          orgPlaceholder: source.orgPlaceholder,
          requireOrg: source.requireOrg,
          maxQrPerDevice: source.maxQrPerDevice ?? 1,
          maxEntriesPerPerson: source.maxEntriesPerPerson ?? 1,
          maxWinsPerPerson: source.maxWinsPerPerson ?? 1,
          theme: source.theme,
          prizes: [],
          stageConfig: {
            ...(source.stageConfig || {}),
            selectedPrizeId: 'none',
          },
          soundConfig: { ...(source.soundConfig || {}) },
          posterConfig: {
            ...createDefaultPosterConfig(title?.trim() || `${source.title} (사본)`),
            ...source.posterConfig,
            headline: title?.trim() || `${source.title} (사본)`,
          },
          includeSample: Boolean(includeSample),
          participants: includeSample ? createSampleParticipants([], 16) : [],
          drawHistory: [],
        });
      }
    }
    if (!newEvent) {
      newEvent = createDefaultEvent({
        title: title?.trim() || '새 럭키드로우 행사',
        ...(subtitle?.trim() ? { subtitle: subtitle.trim() } : {}),
        includeSample: Boolean(includeSample),
      });
    }

    store.data.events.push(newEvent);
    store.data.activeEventId = newEvent.id;
    await store.save();

    const state = buildStatePayload(port);
    broadcastEvent('state-updated', state);
    res.status(201).json(state);
  });

  // 활성 행사 전환
  app.post('/api/events/:eventId/activate', async (req, res) => {
    const ev = store.getEventById(req.params.eventId);
    if (!ev) {
      return res.status(404).json({ error: '행사를 찾을 수 없습니다.' });
    }
    store.data.activeEventId = ev.id;
    await store.save();

    const state = buildStatePayload(port);
    broadcastEvent('state-updated', state);
    res.json(state);
  });

  // 행사 설정/문구/무대 설정/사운드 설정/QR 디자인 수정
  app.patch('/api/events/:eventId', async (req, res) => {
    const ev = store.getEventById(req.params.eventId);
    if (!ev) {
      return res.status(404).json({ error: '행사를 찾을 수 없습니다.' });
    }

    const allowedFields = [
      'title',
      'subtitle',
      'drawNotice',
      'joinTitle',
      'joinSubtitle',
      'joinSuccessMessage',
      'nameLabel',
      'namePlaceholder',
      'orgLabel',
      'orgPlaceholder',
      'requireOrg',
      'maxQrPerDevice',
      'maxEntriesPerPerson',
      'maxWinsPerPerson',
      'isRegistrationOpen',
      'theme',
      'prizes',
      'posterConfig',
      'stageConfig',
      'soundConfig',
    ];

    for (const key of allowedFields) {
      if (req.body[key] !== undefined) {
        if (['posterConfig', 'stageConfig', 'soundConfig'].includes(key) && typeof req.body[key] === 'object') {
          if (key === 'stageConfig') {
            const OVERLAY_KEYS = [
              'showStandbyCover',
              'showCeremonyFlag',
              'activeDeckId',
              'currentSlideIndex',
              'slideBlackout',
            ];
            const incomingCfg = req.body.stageConfig || {};
            const existingCfg = ev.stageConfig || {};
            const existingTs = Number(existingCfg._overlayTs || 0);
            const incomingTs = Number(incomingCfg._overlayTs || 0);
            const touchesOverlay = OVERLAY_KEYS.some((k) => incomingCfg[k] !== undefined);
            const merged = { ...existingCfg, ...incomingCfg };
            if (touchesOverlay) {
              merged._overlayTs = Math.max(Date.now(), existingTs + 1, incomingTs);
            } else if (existingTs > 0) {
              merged._overlayTs = existingTs;
            }
            ev.stageConfig = merged;
          } else {
            ev[key] = { ...(ev[key] || {}), ...req.body[key] };
          }
        } else if (['maxQrPerDevice', 'maxEntriesPerPerson', 'maxWinsPerPerson'].includes(key)) {
          ev[key] = Math.max(0, Math.floor(Number(req.body[key]) || 0));
        } else {
          ev[key] = req.body[key];
        }
      }
    }

    if (req.body.resetDeviceLocks) {
      ev.deviceResetVersion = (ev.deviceResetVersion || 1) + 1;
    }

    ev.updatedAt = new Date().toISOString();
    await store.save();

    const state = buildStatePayload(port);
    broadcastEvent('state-updated', state);
    res.json(state);
  });

  // 커스텀 팡파레 효과음 파일 업로드
  app.post('/api/events/:eventId/fanfare', async (req, res) => {
    const ev = store.getEventById(req.params.eventId);
    if (!ev) {
      return res.status(404).json({ error: '행사를 찾을 수 없습니다.' });
    }

    const { fileName, dataUrl } = req.body || {};
    if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:audio/')) {
      return res.status(400).json({ error: '유효한 오디오 파일(MP3, WAV, OGG, M4A 등)만 업로드할 수 있습니다.' });
    }

    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) {
      return res.status(400).json({ error: '오디오 데이터 형식이 올바르지 않습니다.' });
    }

    const mimeMatch = dataUrl.slice(0, commaIdx).match(/^data:(audio\/[a-zA-Z0-9.+-]+);base64$/);
    const contentType = mimeMatch ? mimeMatch[1] : 'audio/mpeg';
    const base64Data = dataUrl.slice(commaIdx + 1);
    const buffer = Buffer.from(base64Data, 'base64');
    if (buffer.length > 22 * 1024 * 1024) {
      return res.status(400).json({ error: '오디오 파일 크기는 20MB 이하여야 합니다.' });
    }

    const extMatch = String(fileName || 'fanfare.mp3').match(/\.[a-zA-Z0-9]{2,5}$/);
    const ext = extMatch ? extMatch[0].toLowerCase() : '.mp3';
    const storedName = `fanfare_${ev.id}_${Date.now()}${ext}`;

    if (ev.soundConfig?.customFanfareUrl) {
      await store.deleteAudioFile(ev.soundConfig.customFanfareUrl);
    }

    const savedUrl = await store.saveAudioFile(storedName, buffer, contentType);

    ev.soundConfig = {
      ...(ev.soundConfig || {}),
      fanfarePreset: 'custom',
      customFanfareUrl: savedUrl,
      customFanfareName: String(fileName || storedName),
    };
    ev.updatedAt = new Date().toISOString();
    await store.save();

    const state = buildStatePayload(port);
    broadcastEvent('state-updated', state);
    res.json(state);
  });

  // 관리자 -> 게임 송출 화면 원격 액션 신호 전달 (로컬 SSE + 클라우드 runtime.json 동시 기록)
  app.post('/api/events/:eventId/stage-command', async (req, res) => {
    const { action, payload = {}, commandId } = req.body || {};
    if (action === 'sync-status') {
      await store.recordStageStatus(req.params.eventId, payload);
      broadcastEvent('stage-status', {
        eventId: req.params.eventId,
        status: payload,
      });
      return res.json({ ok: true });
    }
    const cmdObj = {
      eventId: req.params.eventId,
      action,
      payload,
      commandId: commandId || crypto.randomUUID(),
    };
    await store.recordStageCommand(cmdObj);
    broadcastEvent('stage-command', cmdObj);
    res.json({ ok: true });
  });

  // 행사 삭제
  app.delete('/api/events/:eventId', async (req, res) => {
    const idx = store.data.events.findIndex((e) => e.id === req.params.eventId);
    if (idx === -1) {
      return res.status(404).json({ error: '행사를 찾을 수 없습니다.' });
    }

    store.data.events.splice(idx, 1);
    if (store.data.events.length === 0) {
      const fresh = createDefaultEvent({ title: '새 럭키드로우 행사', includeSample: false });
      store.data.events.push(fresh);
      store.data.activeEventId = fresh.id;
    } else if (store.data.activeEventId === req.params.eventId) {
      store.data.activeEventId = store.data.events[0].id;
    }
    await store.save();

    const state = buildStatePayload(port);
    broadcastEvent('state-updated', state);
    res.json(state);
  });

  // 참가자 등록
  app.post('/api/events/:eventId/participants', async (req, res) => {
    const ev = store.getEventById(req.params.eventId);
    if (!ev) {
      return res.status(404).json({ error: '행사를 찾을 수 없습니다.' });
    }

    const { name, org, source = 'qr', deviceToken = null, customCode = '' } = req.body || {};
    const cleanName = String(name || '').trim();
    const cleanOrg = String(org || '').trim();

    if (source === 'qr' && !ev.isRegistrationOpen) {
      return res.status(403).json({ error: '현재 참가 등록이 마감되었습니다.' });
    }
    if (!cleanName) {
      return res.status(400).json({ error: `${ev.nameLabel || '이름'}을 입력해 주세요.` });
    }
    if (source === 'qr' && ev.requireOrg && !cleanOrg) {
      return res.status(400).json({ error: `${ev.orgLabel || '소속'}을 입력해 주세요.` });
    }

    const cookieDevId = source === 'qr' ? getOrSetServerDeviceCookie(req, res) : null;
    const currentVer = ev.deviceResetVersion || 1;

    const maxQrPerDevice = Number(ev.maxQrPerDevice ?? 1);
    if (source === 'qr' && maxQrPerDevice > 0) {
      const deviceMatches = ev.participants.filter(
        (p) =>
          p.source === 'qr' &&
          (p.deviceVersion || 1) === currentVer &&
          ((cookieDevId && p.cookieDeviceId === cookieDevId) ||
            (deviceToken && p.deviceToken === deviceToken))
      );
      if (deviceMatches.length >= maxQrPerDevice) {
        const lastEntry = deviceMatches[deviceMatches.length - 1];
        const label = lastEntry?.org ? `${lastEntry.org} ${lastEntry.name}님` : `${lastEntry?.name || ''}님`;
        return res.status(409).json({
          error:
            maxQrPerDevice === 1
              ? `이미 등록이 완료되셨습니다 '${label}'`
              : `이 기기에서 등록 가능한 최대 횟수(${maxQrPerDevice}회)를 모두 사용했습니다.`,
          alreadyRegistered: true,
          participant: lastEntry,
          entries: deviceMatches,
        });
      }
    }

    const maxEntriesPerPerson = Number(ev.maxEntriesPerPerson ?? 1);
    if (source === 'qr' && maxEntriesPerPerson > 0) {
      const targetKey = normalizeIdentity(cleanName, cleanOrg);
      const personMatches = ev.participants.filter(
        (p) => normalizeIdentity(p.name, p.org) === targetKey
      );
      if (personMatches.length >= maxEntriesPerPerson) {
        // 전사 재스캔 시 이미 같은 이름+소속으로 등록된 참가자가 다시 QR을 찍어도
        // 오류("이미 등록됨") 대신 기존 등록을 유지하며 정상 완료 화면으로 안내 (명단 중복 추가 방지)
        const existing = personMatches[personMatches.length - 1];
        existing.deviceToken = deviceToken || existing.deviceToken;
        existing.cookieDeviceId = cookieDevId || existing.cookieDeviceId;
        existing.deviceVersion = currentVer;
        ev.updatedAt = new Date().toISOString();
        await store.saveParticipantEntry(ev.id, existing);
        await store.save();
        const state = buildStatePayload(port);
        return res.status(200).json({ participant: existing, deduplicated: true, state });
      }
    }

    const existingCodes = new Set(ev.participants.map((p) => p.code));
    let finalCode = '';
    const trimmedCustomCode = String(customCode || '').trim();
    if (source !== 'qr' && trimmedCustomCode) {
      if (!/^\d{5}$/.test(trimmedCustomCode)) {
        return res.status(400).json({ error: '내부 일련번호는 숫자 5자리여야 합니다.' });
      }
      if (existingCodes.has(trimmedCustomCode)) {
        return res.status(409).json({ error: `이미 사용 중인 일련번호(${trimmedCustomCode})입니다.` });
      }
      finalCode = trimmedCustomCode;
    } else {
      finalCode = generateUniqueCode(existingCodes);
    }

    const maxOrder = ev.participants.reduce((max, p) => Math.max(max, p.entryOrder || 0), 0);
    const participant = {
      id: `p_${crypto.randomUUID().slice(0, 8)}`,
      code: finalCode,
      entryOrder: maxOrder + 1,
      name: cleanName,
      org: cleanOrg,
      deviceToken: source === 'qr' ? deviceToken : null,
      cookieDeviceId: source === 'qr' ? cookieDevId : null,
      deviceVersion: currentVer,
      source,
      createdAt: new Date().toISOString(),
      isWinner: false,
      isAbsent: false,
      winCount: 0,
      extraDrawQuota: 0,
      prizeId: null,
      prizeRank: null,
      prizeName: null,
      prizesWon: [],
      wonAt: null,
    };

    ev.participants.push(participant);
    ev.updatedAt = new Date().toISOString();
    await store.saveParticipantEntry(ev.id, participant);
    await store.save();
    await store.recordRecentJoin(ev.id, participant);

    const state = buildStatePayload(port);
    broadcastEvent('participant-joined', { eventId: ev.id, participant, state });
    res.status(201).json({ participant, state });
  });

  // 참가자 일괄 추가 또는 샘플 추가
  app.post('/api/events/:eventId/participants/bulk', async (req, res) => {
    const ev = store.getEventById(req.params.eventId);
    if (!ev) {
      return res.status(404).json({ error: '행사를 찾을 수 없습니다.' });
    }

    const { mode, items = [], sampleCount = 10, skipDuplicates = true } = req.body || {};
    let added = [];
    let skipped = 0;

    if (mode === 'sample') {
      const cnt = Math.min(Math.max(Number(sampleCount) || 10, 1), 200);
      added = createSampleParticipants(ev.participants, cnt);
      ev.participants.push(...added);
    } else if (Array.isArray(items) && items.length > 0) {
      const existingCodes = new Set(ev.participants.map((p) => p.code));
      const existingIdentities = new Set(ev.participants.map((p) => normalizeIdentity(p.name, p.org)));
      let maxOrder = ev.participants.reduce((max, p) => Math.max(max, p.entryOrder || 0), 0);

      for (const raw of items) {
        const cleanName = String(raw.name || '').trim();
        const cleanOrg = String(raw.org || '').trim();
        if (!cleanName) continue;

        const idKey = normalizeIdentity(cleanName, cleanOrg);
        if (skipDuplicates && existingIdentities.has(idKey)) {
          skipped += 1;
          continue;
        }
        existingIdentities.add(idKey);

        let code = '';
        if (raw.code && /^\d{5}$/.test(String(raw.code).trim()) && !existingCodes.has(String(raw.code).trim())) {
          code = String(raw.code).trim();
          existingCodes.add(code);
        } else {
          code = generateUniqueCode(existingCodes);
        }
        maxOrder += 1;
        const p = {
          id: `p_${crypto.randomUUID().slice(0, 8)}`,
          code,
          entryOrder: maxOrder,
          name: cleanName,
          org: cleanOrg,
          deviceToken: null,
          cookieDeviceId: null,
          deviceVersion: ev.deviceResetVersion || 1,
          source: 'bulk',
          createdAt: new Date().toISOString(),
          isWinner: false,
          isAbsent: false,
          winCount: 0,
          extraDrawQuota: 0,
          prizeId: null,
          prizeRank: null,
          prizeName: null,
          prizesWon: [],
          wonAt: null,
        };
        ev.participants.push(p);
        added.push(p);
      }
    }

    ev.updatedAt = new Date().toISOString();
    if (mode !== 'sample' && added.length > 0) {
      await Promise.all(added.map((p) => store.saveParticipantEntry(ev.id, p)));
    }
    await store.save();

    const state = buildStatePayload(port);
    broadcastEvent('state-updated', state);
    res.status(201).json({ addedCount: added.length, skippedCount: skipped, state });
  });

  // 참가자 수정
  app.patch('/api/events/:eventId/participants/:participantId', async (req, res) => {
    const ev = store.getEventById(req.params.eventId);
    if (!ev) {
      return res.status(404).json({ error: '행사를 찾을 수 없습니다.' });
    }
    const target = ev.participants.find((p) => p.id === req.params.participantId);
    if (!target) {
      return res.status(404).json({ error: '참가자를 찾을 수 없습니다.' });
    }

    const { name, org, code, regenerateCode, extraDrawQuota, clearDeviceLock, isAbsent } = req.body || {};
    if (name !== undefined) {
      const cleanName = String(name).trim();
      if (!cleanName) return res.status(400).json({ error: '이름은 비워둘 수 없습니다.' });
      target.name = cleanName;
    }
    if (org !== undefined) {
      target.org = String(org).trim();
    }

    if (regenerateCode) {
      const existingCodes = new Set(ev.participants.filter((p) => p.id !== target.id).map((p) => p.code));
      target.code = generateUniqueCode(existingCodes);
    } else if (code !== undefined) {
      const cleanCode = String(code).trim();
      if (!/^\d{5}$/.test(cleanCode)) {
        return res.status(400).json({ error: '일련번호는 숫자 5자리여야 합니다.' });
      }
      const dup = ev.participants.find((p) => p.id !== target.id && p.code === cleanCode);
      if (dup) {
        return res.status(409).json({ error: `이미 다른 참가자(${dup.name})가 사용 중인 일련번호입니다.` });
      }
      target.code = cleanCode;
    }

    if (extraDrawQuota !== undefined) {
      target.extraDrawQuota = Math.max(-10, Math.min(99, Math.floor(Number(extraDrawQuota) || 0)));
    }

    if (clearDeviceLock) {
      target.deviceToken = null;
      target.cookieDeviceId = null;
    }

    if (isAbsent !== undefined) {
      target.isAbsent = Boolean(isAbsent);
    }

    for (const h of ev.drawHistory) {
      if (h.participantId === target.id) {
        h.name = target.name;
        h.org = target.org;
        h.code = target.code;
      }
    }

    ev.updatedAt = new Date().toISOString();
    await store.save();

    const state = buildStatePayload(port);
    broadcastEvent('state-updated', state);
    res.json({ participant: target, state });
  });

  // 참가자 삭제
  app.post('/api/events/:eventId/participants/delete', async (req, res) => {
    const ev = store.getEventById(req.params.eventId);
    if (!ev) {
      return res.status(404).json({ error: '행사를 찾을 수 없습니다.' });
    }

    const { ids, deleteAll = false } = req.body || {};
    if (!Array.isArray(ev.deletedParticipantIds)) ev.deletedParticipantIds = [];
    let removedIds = [];
    if (deleteAll) {
      removedIds = ev.participants.map((p) => p.id);
      ev.participants = [];
      ev.drawHistory = [];
    } else if (Array.isArray(ids) && ids.length > 0) {
      const idSet = new Set(ids);
      removedIds = ids;
      ev.participants = ev.participants.filter((p) => !idSet.has(p.id));
      ev.drawHistory = ev.drawHistory.filter((h) => !idSet.has(h.participantId));
    }
    if (removedIds.length > 0) {
      ev.deletedParticipantIds = Array.from(new Set([...ev.deletedParticipantIds, ...removedIds]));
      await store.deleteParticipantEntries(ev.id, removedIds);
    }

    ev.updatedAt = new Date().toISOString();
    await store.save();

    const state = buildStatePayload(port);
    broadcastEvent('state-updated', state);
    res.json(state);
  });

  // 추첨 결과 확정
  app.post('/api/events/:eventId/draw/commit', async (req, res) => {
    const ev = store.getEventById(req.params.eventId);
    if (!ev) {
      return res.status(404).json({ error: '행사를 찾을 수 없습니다.' });
    }

    const {
      winnerIds = [],
      prizeId = null,
      prizeRank = '',
      prizeName = '',
      drawMode = 'spotlight',
      includePreviousWinners = false,
      isGrandPrize = false,
      batchId = '',
      isReplacement = false,
    } = req.body || {};

    const cleanPrizeRank = String(prizeRank || '').trim();
    const cleanPrizeName = String(prizeName || '').trim();

    if (!Array.isArray(winnerIds) || winnerIds.length === 0) {
      return res.status(400).json({ error: '당첨자 정보가 없습니다.' });
    }

    const uniqueWinnerIds = Array.from(new Set(winnerIds));
    const nowIso = new Date().toISOString();
    const resolvedBatchId = String(batchId || '').trim() || `batch_${crypto.randomUUID().slice(0, 8)}`;
    const newRecords = [];

    for (const pid of uniqueWinnerIds) {
      const p = ev.participants.find((item) => item.id === pid);
      if (!p) continue;
      if (!isParticipantEligibleForDraw(ev, p, { includePreviousWinners: Boolean(includePreviousWinners) })) {
        continue;
      }

      const histId = `win_${crypto.randomUUID().slice(0, 8)}`;
      p.winCount = Number(p.winCount || 0) + 1;
      p.isWinner = true;
      p.prizeId = prizeId || null;
      p.prizeRank = cleanPrizeRank || (isGrandPrize ? '대상 (전원 포함)' : '현장 추첨');
      p.prizeName = cleanPrizeName || (isGrandPrize ? '그랜드 피날레 대상' : '럭키드로우');
      p.wonAt = nowIso;
      if (!Array.isArray(p.prizesWon)) p.prizesWon = [];
      p.prizesWon.push({
        historyId: histId,
        batchId: resolvedBatchId,
        prizeId: p.prizeId,
        prizeRank: p.prizeRank,
        prizeName: p.prizeName,
        memo: '',
        isGrandPrize: Boolean(isGrandPrize),
        isReplacement: Boolean(isReplacement),
        wonAt: nowIso,
      });

      const record = {
        id: histId,
        batchId: resolvedBatchId,
        participantId: p.id,
        code: p.code,
        entryOrder: p.entryOrder,
        name: p.name,
        org: p.org,
        prizeId: p.prizeId,
        prizeRank: p.prizeRank,
        prizeName: p.prizeName,
        memo: '',
        isGrandPrize: Boolean(isGrandPrize),
        isReplacement: Boolean(isReplacement),
        winNumber: p.winCount,
        drawMode,
        wonAt: nowIso,
      };
      ev.drawHistory.unshift(record);
      newRecords.push(record);
    }

    ev.updatedAt = nowIso;
    await store.save();

    const state = buildStatePayload(port);
    broadcastEvent('winner-drawn', { eventId: ev.id, winners: newRecords, state });
    res.json({ winners: newRecords, batchId: resolvedBatchId, state });
  });

  // 당첨 기록 메모 저장 (한 텀 일괄 또는 개별 당첨 기록 수정)
  app.post('/api/events/:eventId/draw/memo', async (req, res) => {
    const ev = store.getEventById(req.params.eventId);
    if (!ev) {
      return res.status(404).json({ error: '행사를 찾을 수 없습니다.' });
    }

    const { historyIds = [], batchId = '', memo = '' } = req.body || {};
    const cleanMemo = String(memo || '').trim().slice(0, 200);
    const idSet = new Set(Array.isArray(historyIds) ? historyIds.filter(Boolean) : []);
    const cleanBatchId = String(batchId || '').trim();

    if (idSet.size === 0 && !cleanBatchId) {
      return res.status(400).json({ error: '메모를 저장할 당첨 기록이 지정되지 않았습니다.' });
    }

    const matchedHistIds = new Set();
    const touchedParticipantIds = new Set();

    for (const h of ev.drawHistory) {
      const matched =
        (idSet.size > 0 && idSet.has(h.id)) ||
        (idSet.size === 0 && cleanBatchId && h.batchId === cleanBatchId);
      if (matched) {
        h.memo = cleanMemo;
        matchedHistIds.add(h.id);
        if (h.participantId) touchedParticipantIds.add(h.participantId);
      }
    }

    for (const pid of touchedParticipantIds) {
      const p = ev.participants.find((item) => item.id === pid);
      if (!p || !Array.isArray(p.prizesWon)) continue;
      for (const pw of p.prizesWon) {
        if (matchedHistIds.has(pw.historyId)) {
          pw.memo = cleanMemo;
        }
      }
    }

    ev.updatedAt = new Date().toISOString();
    await store.save();

    const state = buildStatePayload(port);
    broadcastEvent('state-updated', state);
    res.json({ ok: true, updatedCount: matchedHistIds.size, state });
  });

  // 부재(안 온 사람) 제외 처리
  app.post('/api/events/:eventId/draw/mark-absent', async (req, res) => {
    const ev = store.getEventById(req.params.eventId);
    if (!ev) {
      return res.status(404).json({ error: '행사를 찾을 수 없습니다.' });
    }

    const { participantId, historyId, markAbsent = true } = req.body || {};
    let targetPid = participantId;

    if (historyId) {
      const foundHist = ev.drawHistory.find((h) => h.id === historyId);
      if (foundHist) targetPid = foundHist.participantId;
      ev.drawHistory = ev.drawHistory.filter((h) => h.id !== historyId);
    } else if (targetPid) {
      const latestIdx = ev.drawHistory.findIndex((h) => h.participantId === targetPid);
      if (latestIdx !== -1) ev.drawHistory.splice(latestIdx, 1);
    }

    if (targetPid) {
      const remainingWins = ev.drawHistory.filter((h) => h.participantId === targetPid);
      const p = ev.participants.find((item) => item.id === targetPid);
      if (p) {
        p.isAbsent = Boolean(markAbsent);
        p.winCount = remainingWins.length;
        p.prizesWon = remainingWins
          .slice()
          .reverse()
          .map((w) => ({
            historyId: w.id,
            batchId: w.batchId || null,
            prizeId: w.prizeId,
            prizeRank: w.prizeRank,
            prizeName: w.prizeName,
            memo: w.memo || '',
            isGrandPrize: Boolean(w.isGrandPrize),
            isReplacement: Boolean(w.isReplacement),
            wonAt: w.wonAt,
          }));
        if (remainingWins.length > 0) {
          const latest = remainingWins[0];
          p.isWinner = true;
          p.prizeId = latest.prizeId;
          p.prizeRank = latest.prizeRank;
          p.prizeName = latest.prizeName;
          p.wonAt = latest.wonAt;
        } else {
          p.isWinner = false;
          p.prizeId = null;
          p.prizeRank = null;
          p.prizeName = null;
          p.wonAt = null;
        }
      }
    }

    ev.updatedAt = new Date().toISOString();
    await store.save();

    const state = buildStatePayload(port);
    broadcastEvent('state-updated', state);
    res.json(state);
  });

  // 당첨 취소
  app.post('/api/events/:eventId/draw/revert', async (req, res) => {
    const ev = store.getEventById(req.params.eventId);
    if (!ev) {
      return res.status(404).json({ error: '행사를 찾을 수 없습니다.' });
    }

    const { participantId, historyId } = req.body || {};
    let targetPid = participantId;

    if (historyId) {
      const foundHist = ev.drawHistory.find((h) => h.id === historyId);
      if (foundHist) targetPid = foundHist.participantId;
      ev.drawHistory = ev.drawHistory.filter((h) => h.id !== historyId);
    } else if (targetPid) {
      ev.drawHistory = ev.drawHistory.filter((h) => h.participantId !== targetPid);
    }

    if (targetPid) {
      const remainingWins = ev.drawHistory.filter((h) => h.participantId === targetPid);
      const p = ev.participants.find((item) => item.id === targetPid);
      if (p) {
        p.winCount = remainingWins.length;
        p.prizesWon = remainingWins
          .slice()
          .reverse()
          .map((w) => ({
            historyId: w.id,
            batchId: w.batchId || null,
            prizeId: w.prizeId,
            prizeRank: w.prizeRank,
            prizeName: w.prizeName,
            memo: w.memo || '',
            isGrandPrize: Boolean(w.isGrandPrize),
            isReplacement: Boolean(w.isReplacement),
            wonAt: w.wonAt,
          }));
        if (remainingWins.length > 0) {
          const latest = remainingWins[0];
          p.isWinner = true;
          p.prizeId = latest.prizeId;
          p.prizeRank = latest.prizeRank;
          p.prizeName = latest.prizeName;
          p.wonAt = latest.wonAt;
        } else {
          p.isWinner = false;
          p.prizeId = null;
          p.prizeRank = null;
          p.prizeName = null;
          p.wonAt = null;
        }
      }
    }

    ev.updatedAt = new Date().toISOString();
    await store.save();

    const state = buildStatePayload(port);
    broadcastEvent('state-updated', state);
    res.json(state);
  });

  // 전체 당첨·불참 초기화
  app.post('/api/events/:eventId/draw/reset', async (req, res) => {
    const ev = store.getEventById(req.params.eventId);
    if (!ev) {
      return res.status(404).json({ error: '행사를 찾을 수 없습니다.' });
    }

    ev.drawHistory = [];
    for (const p of ev.participants) {
      p.isWinner = false;
      p.isAbsent = false;
      p.winCount = 0;
      p.extraDrawQuota = 0;
      p.prizeId = null;
      p.prizeRank = null;
      p.prizeName = null;
      p.prizesWon = [];
      p.wonAt = null;
    }

    ev.updatedAt = new Date().toISOString();
    await store.save();

    const state = buildStatePayload(port);
    broadcastEvent('state-updated', state);
    res.json(state);
  });

  return app;
}

const defaultApp = createApp();
export default defaultApp;
