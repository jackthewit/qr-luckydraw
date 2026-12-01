import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { put, get, del, list } from '@vercel/blob';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const DATA_DIR = process.env.LUCKYDRAW_DATA_DIR
  ? path.resolve(process.env.LUCKYDRAW_DATA_DIR)
  : path.resolve(__dirname, '../data');
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const STORE_PATH = path.join(DATA_DIR, 'store.json');

const BLOB_STORE_KEY = 'luckydraw/store.json';
const BLOB_RUNTIME_KEY = 'luckydraw/runtime.json';
const BLOB_UPLOAD_PREFIX = 'luckydraw/uploads/';
const BLOB_ENTRY_PREFIX = 'luckydraw/entries/';

function getRedisConfig() {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '';
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '';
  return url && token ? { url: url.replace(/\/+$/, ''), token } : null;
}

export function isRedisStorageEnabled() {
  return Boolean(getRedisConfig());
}

export function isGistStorageEnabled() {
  if (isRedisStorageEnabled()) return false;
  return Boolean(process.env.GIST_STORE_ID && process.env.GIST_STORE_TOKEN);
}

export function isBlobStorageEnabled() {
  if (isRedisStorageEnabled() || isGistStorageEnabled()) return false;
  return Boolean(
    process.env.BLOB_READ_WRITE_TOKEN ||
      (process.env.VERCEL_OIDC_TOKEN && process.env.BLOB_STORE_ID)
  );
}

export function isServerlessRuntime() {
  return Boolean(process.env.VERCEL);
}

export function generateUniqueCode(existingCodesSet) {
  for (let i = 0; i < 500; i++) {
    const num = crypto.randomInt(10000, 100000);
    const code = String(num);
    if (!existingCodesSet.has(code)) {
      existingCodesSet.add(code);
      return code;
    }
  }
  for (let num = 10000; num <= 99999; num++) {
    const code = String(num);
    if (!existingCodesSet.has(code)) {
      existingCodesSet.add(code);
      return code;
    }
  }
  throw new Error('발급 가능한 내부 일련번호가 모두 소진되었습니다.');
}

export function normalizeIdentity(name, org) {
  const n = String(name || '')
    .replace(/\s+/g, '')
    .toLowerCase();
  const o = String(org || '')
    .replace(/\s+/g, '')
    .toLowerCase();
  return `${n}::${o}`;
}

const SAMPLE_PEOPLE = [
  { name: '김민준', org: '미래전략팀' },
  { name: '이서연', org: '브랜드마케팅실' },
  { name: '박지훈', org: '플랫폼개발팀' },
  { name: '최수빈', org: '디자인스튜디오' },
  { name: '정우진', org: '글로벌사업본부' },
  { name: '강하은', org: '고객경험팀' },
  { name: '조현우', org: '데이터사이언스팀' },
  { name: '윤지아', org: '인사문화팀' },
  { name: '장도윤', org: '클라우드인프라팀' },
  { name: '임채원', org: '콘텐츠기획팀' },
  { name: '한시우', org: '영업기획1팀' },
  { name: '오유진', org: '재무회계팀' },
  { name: '서준호', org: 'AI연구센터' },
  { name: '신예은', org: '파트너십팀' },
  { name: '권도현', org: '프로덕트팀' },
  { name: '황소율', org: '홍보커뮤니케이션팀' },
];

export function createSampleParticipants(existingParticipants = [], count = 16) {
  const existingCodes = new Set(existingParticipants.map((p) => p.code));
  const maxOrder = existingParticipants.reduce((max, p) => Math.max(max, p.entryOrder || 0), 0);
  const now = Date.now();
  const extraLastNames = ['김', '이', '박', '최', '정', '강', '조', '윤', '장', '임', '한', '오', '서', '신'];
  const extraFirstNames = ['지원', '현석', '수진', '태양', '나연', '성민', '은지', '재현', '소희', '동혁', '다은', '승현'];
  const extraOrgs = ['전략기획팀', '서비스운영팀', '기술연구소', '디자인팀', '마케팅팀', '영업본부', '경영지원팀', '해외사업팀'];

  const list = [];
  for (let i = 0; i < count; i++) {
    let person;
    if (existingParticipants.length === 0 && i < SAMPLE_PEOPLE.length) {
      person = SAMPLE_PEOPLE[i];
    } else {
      const ln = extraLastNames[crypto.randomInt(0, extraLastNames.length)];
      const fn = extraFirstNames[crypto.randomInt(0, extraFirstNames.length)];
      const org = extraOrgs[crypto.randomInt(0, extraOrgs.length)];
      person = { name: `${ln}${fn}`, org };
    }
    list.push({
      id: `p_${crypto.randomUUID().slice(0, 8)}`,
      code: generateUniqueCode(existingCodes),
      entryOrder: maxOrder + i + 1,
      name: person.name,
      org: person.org,
      deviceToken: null,
      deviceVersion: 1,
      source: 'sample',
      createdAt: new Date(now - (count - i) * 45000).toISOString(),
      isWinner: false,
      isAbsent: false,
      winCount: 0,
      extraDrawQuota: 0,
      prizeId: null,
      prizeRank: null,
      prizeName: null,
      prizesWon: [],
      wonAt: null,
    });
  }
  return list;
}

export function createDefaultPosterConfig(eventTitle = '강원특별자치도주민자치 시군대표자워크숍') {
  return {
    paperPreset: 'A4',
    orientation: 'portrait',
    customWidthMm: 120,
    customHeightMm: 180,
    templateStyle: 'holiday',
    accentColor: '#EA4335',
    bgColor: '#FAF6EE',
    badgeText: 'LIVE STAGE EVENT',
    headline: eventTitle,
    subheadline: '스마트폰으로 QR 코드를 스캔하고 행운의 주인공에 도전하세요!',
    step1Text: '휴대폰 기본 카메라를 켜고 QR 코드를 비춰주세요',
    step2Text: '열리는 화면에 이름과 소속을 입력해 제출하세요 (1인 1회)',
    step3Text: '스크린에서 펼쳐지는 라이브 럭키드로우 게임을 함께 즐겨주세요!',
    showSteps: true,
    footerText: '1인 1회 응모 가능하며, 제출 즉시 현장 추첨 명단에 등록됩니다.',
    showUrlText: true,
    qrScale: 100,
    customBaseUrl: '',
  };
}

export function createDefaultEvent(overrides = {}) {
  const id = overrides.id || `evt_${crypto.randomUUID().slice(0, 8)}`;
  const title = overrides.title || '강원특별자치도주민자치 시군대표자워크숍';
  const includeSample = overrides.includeSample === true;

  return {
    id,
    title,
    subtitle: '함께해 주신 모든 분을 위한 라이브 럭키드로우 스테이지!',
    drawNotice: '끝까지 자리를 지켜주시면 더욱 풍성한 행운의 기회가 찾아옵니다!',
    joinTitle: '',
    joinSubtitle: '이름과 소속을 입력하시면 현장 럭키드로우 추첨에 자동 응모됩니다!',
    joinSuccessMessage: '응모가 완료되었습니다! 잠시 후 대형 화면에서 행운의 추첨 게임이 시작됩니다.',
    nameLabel: '이름',
    namePlaceholder: '성함을 입력해 주세요 (예: 홍길동)',
    orgLabel: '소속',
    orgPlaceholder: '소속 부서나 회사명을 입력해 주세요',
    requireOrg: true,

    maxQrPerDevice: 1,
    maxEntriesPerPerson: 1,
    maxWinsPerPerson: 1,
    deviceResetVersion: 1,

    isRegistrationOpen: true,
    theme: 'holiday-crimson',
    prizes: overrides.prizes || [],
    stageConfig: {
      drawMode: 'spotlight',
      selectedPrizeId: 'none',
      customPrizeName: '',
      drawCount: 1,
      showHeaderInStage: true,
    },
    soundConfig: {
      muted: false,
      volume: 85,
      fanfarePreset: 'grand',
      customFanfareUrl: '',
      customFanfareName: '',
    },
    participants: includeSample ? createSampleParticipants([], 16) : [],
    drawHistory: [],
    posterConfig: createDefaultPosterConfig(title),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

export function isParticipantEligibleForDraw(event, participant, options = {}) {
  if (!participant || participant.isAbsent) return false;
  if (options.includePreviousWinners) return true;
  const winCount = Number(participant.winCount || (participant.isWinner ? 1 : 0));
  const baseLimit = Number(event.maxWinsPerPerson ?? 1);
  if (baseLimit === 0) return true;
  const effectiveLimit = Math.max(0, baseLimit + Number(participant.extraDrawQuota || 0));
  return winCount < effectiveLimit;
}

function normalizeStoreData(rawObj) {
  if (!rawObj || !Array.isArray(rawObj.events) || rawObj.events.length === 0) {
    const defaultEvent = createDefaultEvent({ id: 'evt_main' });
    return {
      revision: Date.now(),
      activeEventId: defaultEvent.id,
      events: [defaultEvent],
    };
  }
  const data = rawObj;
  if (!data.revision) data.revision = Date.now();
  for (const ev of data.events) {
    if (!ev.title || ev.title === '2026 GRAND STAGE · LUCKY DRAW') {
      ev.title = '강원특별자치도주민자치 시군대표자워크숍';
    }
    if (ev.maxQrPerDevice === undefined) ev.maxQrPerDevice = 1;
    if (ev.maxEntriesPerPerson === undefined) ev.maxEntriesPerPerson = 1;
    if (ev.maxWinsPerPerson === undefined) ev.maxWinsPerPerson = 1;
    if (ev.deviceResetVersion === undefined) ev.deviceResetVersion = 1;
    if (!Array.isArray(ev.prizes)) ev.prizes = [];
    if (!Array.isArray(ev.participants)) ev.participants = [];
    if (!Array.isArray(ev.deletedParticipantIds)) ev.deletedParticipantIds = [];
    if (!Array.isArray(ev.drawHistory)) ev.drawHistory = [];
    if (!ev.stageConfig) {
      ev.stageConfig = {
        drawMode: 'spotlight',
        selectedPrizeId: 'none',
        customPrizeName: '',
        drawCount: 1,
        showHeaderInStage: true,
      };
    }
    const ALLOWED_STAGE_MODES = ['spotlight', 'lantern', 'pinspot', 'slot', 'lotto', 'grand'];
    if (!ALLOWED_STAGE_MODES.includes(ev.stageConfig.drawMode)) {
      ev.stageConfig.drawMode = 'spotlight';
    }
    if (!ev.soundConfig) {
      ev.soundConfig = {
        muted: false,
        volume: 85,
        fanfarePreset: 'grand',
        customFanfareUrl: '',
        customFanfareName: '',
      };
    }
    for (const p of ev.participants) {
      if (p.winCount === undefined) p.winCount = p.isWinner ? 1 : 0;
      if (p.extraDrawQuota === undefined) p.extraDrawQuota = 0;
      if (p.isAbsent === undefined) p.isAbsent = false;
      if (!Array.isArray(p.prizesWon)) p.prizesWon = [];
    }
  }
  return data;
}

async function redisCmd(...args) {
  const cfg = getRedisConfig();
  if (!cfg) throw new Error('Redis config missing');
  const res = await fetch(cfg.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(args),
    cache: 'no-store',
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Redis cmd failed: ${res.status} ${txt.slice(0, 160)}`);
  }
  const data = await res.json();
  if (data.error) throw new Error(`Redis error: ${data.error}`);
  return data.result;
}

async function gistFetchAllFiles() {
  const gistId = process.env.GIST_STORE_ID;
  const token = process.env.GIST_STORE_TOKEN;
  const res = await fetch(`https://api.github.com/gists/${gistId}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'qr-luckydraw-stage',
    },
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`Gist fetch failed: ${res.status}`);
  }
  const json = await res.json();
  return json?.files || {};
}

async function gistPatchFiles(filesPatch) {
  const gistId = process.env.GIST_STORE_ID;
  const token = process.env.GIST_STORE_TOKEN;
  const res = await fetch(`https://api.github.com/gists/${gistId}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
      'User-Agent': 'qr-luckydraw-stage',
    },
    body: JSON.stringify({ files: filesPatch }),
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Gist patch failed: ${res.status} ${txt.slice(0, 160)}`);
  }
}

async function readPrivateBlobJson(pathname) {
  try {
    const result = await get(pathname, { access: 'private', useCache: false });
    if (!result || result.statusCode !== 200 || !result.stream) return null;
    const text = await new Response(result.stream).text();
    return JSON.parse(text);
  } catch (err) {
    if (err?.name === 'BlobNotFoundError' || err?.status === 404) {
      return null;
    }
    console.error(`[Blob read error: ${pathname}]`, err?.message || err);
    return null;
  }
}

async function writePrivateBlobJson(pathname, obj) {
  await put(pathname, JSON.stringify(obj), {
    access: 'private',
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: 'application/json',
  });
}

class DataStore {
  constructor() {
    this.data = null;
    this.runtime = {
      commands: [],
      stageStatusByEvent: {},
      lastJoin: null,
    };
    this.entryCache = new Map();
    this.lastEntryListAt = 0;
    this.lastGistFetchAt = 0;
    this.cachedEntryBlobs = [];
    this.initializedLocal = false;
    if (!isRedisStorageEnabled() && !isGistStorageEnabled() && !isBlobStorageEnabled() && !isServerlessRuntime()) {
      this.loadLocalSync();
    }
  }

  loadLocalSync() {
    try {
      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
      if (fs.existsSync(STORE_PATH)) {
        const raw = fs.readFileSync(STORE_PATH, 'utf-8');
        this.data = normalizeStoreData(JSON.parse(raw));
        this.initializedLocal = true;
        return;
      }
    } catch (err) {
      console.error('로컬 저장소 로드 오류, 기본 데이터로 복구합니다:', err.message);
    }
    this.data = normalizeStoreData(null);
    this.initializedLocal = true;
    this.saveLocalSync();
  }

  saveLocalSync() {
    if (isServerlessRuntime()) return;
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmpPath = `${STORE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(this.data, null, 2), 'utf-8');
    fs.renameSync(tmpPath, STORE_PATH);
  }

  async saveParticipantEntry(eventId, participant) {
    if (!eventId || !participant?.id) return;
    if (isRedisStorageEnabled()) {
      try {
        await redisCmd('HSET', `luckydraw:entries:${eventId}`, participant.id, JSON.stringify(participant));
      } catch (err) {
        console.error('[Redis entry write error]', err?.message || err);
      }
      return;
    }
    if (isGistStorageEnabled()) {
      try {
        const fname = `entry_${eventId}_${participant.id}.json`;
        await gistPatchFiles({ [fname]: { content: JSON.stringify(participant) } });
        this.lastGistFetchAt = 0;
      } catch (err) {
        console.error('[Gist entry write error]', err?.message || err);
      }
      return;
    }
    if (!isBlobStorageEnabled()) return;
    const key = `${BLOB_ENTRY_PREFIX}${eventId}/${participant.id}.json`;
    this.entryCache.set(key, participant);
    try {
      await writePrivateBlobJson(key, participant);
      this.lastEntryListAt = 0;
    } catch (err) {
      console.error('[Blob entry write error]', err?.message || err);
    }
  }

  async deleteParticipantEntries(eventId, ids = []) {
    if (!eventId || !Array.isArray(ids) || ids.length === 0) return;
    if (isRedisStorageEnabled()) {
      try {
        await redisCmd('HDEL', `luckydraw:entries:${eventId}`, ...ids);
      } catch {}
      return;
    }
    if (isGistStorageEnabled()) {
      try {
        const patch = {};
        for (const id of ids) {
          patch[`entry_${eventId}_${id}.json`] = null;
        }
        await gistPatchFiles(patch);
        this.lastGistFetchAt = 0;
      } catch {}
      return;
    }
    if (!isBlobStorageEnabled()) return;
    const keys = ids.map((id) => `${BLOB_ENTRY_PREFIX}${eventId}/${id}.json`);
    for (const k of keys) this.entryCache.delete(k);
    try {
      await del(keys);
      this.lastEntryListAt = 0;
    } catch {}
  }

  async mergeBlobEntriesIntoData(data) {
    if (!isBlobStorageEnabled() || !data?.events) return;
    try {
      const now = Date.now();
      // 1.2초 간격으로 개별 참가자 파일 목록을 조회해 동시 QR 등록 유실 0% 보장
      if (now - this.lastEntryListAt > 1200) {
        const listed = await list({ prefix: BLOB_ENTRY_PREFIX, limit: 1000 });
        this.cachedEntryBlobs = Array.isArray(listed?.blobs) ? listed.blobs : [];
        this.lastEntryListAt = now;
      }
      if (this.cachedEntryBlobs.length === 0) return;

      const evById = new Map(data.events.map((e) => [e.id, e]));
      const missingReads = [];

      for (const blob of this.cachedEntryBlobs) {
        const rel = String(blob.pathname || '').slice(BLOB_ENTRY_PREFIX.length);
        const slashIdx = rel.indexOf('/');
        if (slashIdx <= 0) continue;
        const eventId = rel.slice(0, slashIdx);
        const fileName = rel.slice(slashIdx + 1);
        if (!fileName.endsWith('.json')) continue;
        const pid = fileName.slice(0, -5);
        const ev = evById.get(eventId);
        if (!ev) continue;
        const deletedSet = new Set(ev.deletedParticipantIds || []);
        if (deletedSet.has(pid)) continue;
        if (ev.participants.some((p) => p.id === pid)) continue;

        const cached = this.entryCache.get(blob.pathname);
        if (cached) {
          ev.participants.push(cached);
        } else {
          missingReads.push({ ev, pathname: blob.pathname });
        }
      }

      if (missingReads.length > 0) {
        const fetched = await Promise.all(
          missingReads.map(async ({ ev, pathname }) => {
            const obj = await readPrivateBlobJson(pathname);
            if (obj && obj.id) {
              this.entryCache.set(pathname, obj);
              return { ev, obj };
            }
            return null;
          })
        );
        for (const item of fetched) {
          if (!item) continue;
          const deletedSet = new Set(item.ev.deletedParticipantIds || []);
          if (!deletedSet.has(item.obj.id) && !item.ev.participants.some((p) => p.id === item.obj.id)) {
            item.ev.participants.push(item.obj);
          }
        }
      }
    } catch (err) {
      console.error('[Blob entries merge error]', err?.message || err);
    }
  }

  async ensureLoaded(forceCloudRefresh = false) {
    if (isRedisStorageEnabled()) {
      try {
        const rawStore = await redisCmd('GET', 'luckydraw:store');
        if (rawStore) {
          const normalized = normalizeStoreData(JSON.parse(rawStore));
          for (const ev of normalized.events) {
            const rawHash = await redisCmd('HGETALL', `luckydraw:entries:${ev.id}`);
            if (Array.isArray(rawHash) && rawHash.length >= 2) {
              const deletedSet = new Set(ev.deletedParticipantIds || []);
              const byId = new Map();
              for (const p of ev.participants || []) {
                if (!deletedSet.has(p.id)) byId.set(p.id, p);
              }
              for (let i = 0; i < rawHash.length; i += 2) {
                try {
                  const entry = JSON.parse(rawHash[i + 1]);
                  if (entry?.id && !deletedSet.has(entry.id) && !byId.has(entry.id)) {
                    byId.set(entry.id, entry);
                  }
                } catch {}
              }
              ev.participants = Array.from(byId.values());
            }
          }
          this.data = normalized;
        } else if (!this.data) {
          this.data = normalizeStoreData(null);
          await this.save();
        }
      } catch (err) {
        console.error('[Redis ensureLoaded error]', err?.message || err);
        if (!this.data) this.data = normalizeStoreData(null);
      }
      return this.data;
    }

    if (isGistStorageEnabled()) {
      const now = Date.now();
      if (this.data && now - this.lastGistFetchAt < 1800) {
        return this.data;
      }
      try {
        const files = await gistFetchAllFiles();
        this.lastGistFetchAt = Date.now();

        if (files['runtime.json']?.content) {
          try {
            const rt = JSON.parse(files['runtime.json'].content);
            if (rt && typeof rt === 'object') {
              this.runtime = {
                commands: Array.isArray(rt.commands) ? rt.commands : [],
                stageStatusByEvent: rt.stageStatusByEvent || {},
                lastJoin: rt.lastJoin || null,
              };
            }
          } catch {}
        }

        if (files['store.json']?.content) {
          const remote = JSON.parse(files['store.json'].content);
          const normalized = normalizeStoreData(remote);
          const evById = new Map(normalized.events.map((e) => [e.id, e]));

          // 모든 개별 참가자 파일(entry_{eventId}_{pid}.json)을 합집합 병합 (동시 등록 유실 0% + 중복 제거!)
          for (const [fname, fobj] of Object.entries(files)) {
            if (!fname.startsWith('entry_') || !fname.endsWith('.json') || !fobj?.content) continue;
            try {
              const entry = JSON.parse(fobj.content);
              if (!entry || !entry.id) continue;
              const match = fname.match(/^entry_(.+)_(p_[a-zA-Z0-9-]+)\.json$/);
              const targetEvId = match ? match[1] : normalized.activeEventId;
              const ev = evById.get(targetEvId);
              if (!ev) continue;
              const deletedSet = new Set(ev.deletedParticipantIds || []);
              if (deletedSet.has(entry.id)) continue;
              const existsById = ev.participants.some((p) => p.id === entry.id);
              if (!existsById) {
                const entryKey = normalizeIdentity(entry.name, entry.org);
                const existsByIdentity =
                  entry.source === 'qr' &&
                  ev.participants.some((p) => normalizeIdentity(p.name, p.org) === entryKey);
                if (!existsByIdentity) {
                  ev.participants.push(entry);
                }
              }
            } catch {}
          }

          // 기존 메모리와 병합 시 삭제 Tombstone·최신 참가자·오버레이 타임스탬프 보존
          if (!this.data || (normalized.revision || 0) >= (this.data.revision || 0)) {
            if (this.data?.events) {
              const prevById = new Map(this.data.events.map((e) => [e.id, e]));
              const OVERLAY_KEYS = [
                'showStandbyCover',
                'showCeremonyFlag',
                'activeDeckId',
                'currentSlideIndex',
                'slideBlackout',
              ];
              for (const ev of normalized.events) {
                const prevEv = prevById.get(ev.id);
                if (!prevEv) continue;
                const mergedDeleted = Array.from(
                  new Set([...(prevEv.deletedParticipantIds || []), ...(ev.deletedParticipantIds || [])])
                );
                ev.deletedParticipantIds = mergedDeleted;
                const deletedSet = new Set(mergedDeleted);
                const byId = new Map();
                for (const p of prevEv.participants || []) {
                  if (!deletedSet.has(p.id)) byId.set(p.id, p);
                }
                for (const p of ev.participants || []) {
                  if (!deletedSet.has(p.id)) byId.set(p.id, p);
                }
                ev.participants = Array.from(byId.values());

                const prevTs = Number(prevEv?.stageConfig?._overlayTs || 0);
                const nextTs = Number(ev?.stageConfig?._overlayTs || 0);
                if (prevTs > nextTs) {
                  ev.stageConfig = { ...(ev.stageConfig || {}), _overlayTs: prevTs };
                  for (const key of OVERLAY_KEYS) {
                    if (prevEv.stageConfig[key] !== undefined) {
                      ev.stageConfig[key] = prevEv.stageConfig[key];
                    }
                  }
                }
              }
            }
            this.data = normalized;
          }
        } else if (!this.data) {
          this.data = normalizeStoreData(null);
        }
      } catch (err) {
        console.error('[Gist ensureLoaded error]', err?.message || err);
        if (!this.data) {
          this.data = normalizeStoreData(null);
        }
      }
      return this.data;
    }

    if (isBlobStorageEnabled()) {
      if (!this.data || forceCloudRefresh) {
        const remote = await readPrivateBlobJson(BLOB_STORE_KEY);
        if (remote) {
          const normalized = normalizeStoreData(remote);
          // Vercel Blob 일시적 복제 지연(Eventual Consistency)으로 과거 리비전이 읽혀
          // 참가자·대기 장표·설정 등이 이전 상태로 되돌아가는 현상을 원천 차단
          if (!this.data || (normalized.revision || 0) >= (this.data.revision || 0)) {
            if (this.data?.events && normalized?.events) {
              const prevById = new Map(this.data.events.map((e) => [e.id, e]));
              const OVERLAY_KEYS = [
                'showStandbyCover',
                'showCeremonyFlag',
                'activeDeckId',
                'currentSlideIndex',
                'slideBlackout',
              ];
              for (const ev of normalized.events) {
                const prevEv = prevById.get(ev.id);
                if (!prevEv) continue;

                // 삭제 Tombstone 합집합 유지 (삭제된 목업이 부활하지 못하게 차단)
                const mergedDeleted = Array.from(
                  new Set([...(prevEv.deletedParticipantIds || []), ...(ev.deletedParticipantIds || [])])
                );
                ev.deletedParticipantIds = mergedDeleted;
                const deletedSet = new Set(mergedDeleted);

                // 삭제 목록에 없는 참가자는 양쪽 합집합으로 보존 (동시 등록 유실 방지)
                const byId = new Map();
                for (const p of prevEv.participants || []) {
                  if (!deletedSet.has(p.id)) byId.set(p.id, p);
                }
                for (const p of ev.participants || []) {
                  if (!deletedSet.has(p.id)) byId.set(p.id, p);
                }
                ev.participants = Array.from(byId.values());

                // 참가자 등록 등 다른 인스턴스의 쓰기로 옛 stageConfig 오버레이가 덮어쓰이지 않도록 _overlayTs 보존
                const prevTs = Number(prevEv?.stageConfig?._overlayTs || 0);
                const nextTs = Number(ev?.stageConfig?._overlayTs || 0);
                if (prevTs > nextTs) {
                  ev.stageConfig = { ...(ev.stageConfig || {}), _overlayTs: prevTs };
                  for (const key of OVERLAY_KEYS) {
                    if (prevEv.stageConfig[key] !== undefined) {
                      ev.stageConfig[key] = prevEv.stageConfig[key];
                    }
                  }
                }
              }
            }
            this.data = normalized;
          }
        } else if (!this.data) {
          this.data = normalizeStoreData(null);
          await this.save();
        }
      }
      await this.mergeBlobEntriesIntoData(this.data);
      return this.data;
    }

    if (!this.data) {
      if (isServerlessRuntime()) {
        this.data = normalizeStoreData(null);
      } else {
        this.loadLocalSync();
      }
    }
    return this.data;
  }

  async save() {
    if (!this.data) this.data = normalizeStoreData(null);
    this.data.revision = Math.max(Date.now(), (this.data.revision || 0) + 1);
    if (isRedisStorageEnabled()) {
      await redisCmd('SET', 'luckydraw:store', JSON.stringify(this.data));
      return;
    }
    if (isGistStorageEnabled()) {
      await gistPatchFiles({ 'store.json': { content: JSON.stringify(this.data) } });
      this.lastGistFetchAt = 0;
      return;
    }
    if (isBlobStorageEnabled()) {
      await writePrivateBlobJson(BLOB_STORE_KEY, this.data);
      return;
    }
    this.saveLocalSync();
  }

  async loadRuntime() {
    if (isRedisStorageEnabled()) {
      try {
        const raw = await redisCmd('GET', 'luckydraw:runtime');
        if (raw) {
          const rt = JSON.parse(raw);
          if (rt && typeof rt === 'object') {
            this.runtime = {
              commands: Array.isArray(rt.commands) ? rt.commands : [],
              stageStatusByEvent: rt.stageStatusByEvent || {},
              lastJoin: rt.lastJoin || null,
            };
          }
        }
      } catch {}
      return this.runtime;
    }
    if (isGistStorageEnabled()) {
      // ensureLoaded에서 이미 최신 runtime.json을 함께 가져옴
      return this.runtime;
    }
    if (isBlobStorageEnabled()) {
      const remote = await readPrivateBlobJson(BLOB_RUNTIME_KEY);
      if (remote && typeof remote === 'object') {
        this.runtime = {
          commands: Array.isArray(remote.commands) ? remote.commands : [],
          stageStatusByEvent: remote.stageStatusByEvent || {},
          lastJoin: remote.lastJoin || null,
        };
      }
    }
    return this.runtime;
  }

  async saveRuntime() {
    if (isRedisStorageEnabled()) {
      try {
        await redisCmd('SET', 'luckydraw:runtime', JSON.stringify(this.runtime));
      } catch (err) {
        console.error('[Redis runtime write error]', err?.message || err);
      }
      return;
    }
    if (isGistStorageEnabled()) {
      try {
        await gistPatchFiles({ 'runtime.json': { content: JSON.stringify(this.runtime) } });
        this.lastGistFetchAt = 0;
      } catch (err) {
        console.error('[Gist runtime write error]', err?.message || err);
      }
      return;
    }
    if (isBlobStorageEnabled()) {
      await writePrivateBlobJson(BLOB_RUNTIME_KEY, this.runtime);
    }
  }

  async recordStageCommand(cmdObj) {
    await this.loadRuntime();
    const now = Date.now();
    const freshCmd = { ...cmdObj, ts: now };
    const cutoff = now - 60000;
    this.runtime.commands = [
      ...(this.runtime.commands || []).filter((c) => (c.ts || 0) >= cutoff),
      freshCmd,
    ].slice(-40);
    await this.saveRuntime();
    return freshCmd;
  }

  async recordStageStatus(eventId, statusObj) {
    await this.loadRuntime();
    this.runtime.stageStatusByEvent = {
      ...(this.runtime.stageStatusByEvent || {}),
      [eventId]: { ...statusObj, ts: Date.now() },
    };
    await this.saveRuntime();
  }

  async recordRecentJoin(eventId, participant) {
    await this.loadRuntime();
    this.runtime.lastJoin = {
      eventId,
      participant,
      ts: Date.now(),
    };
    await this.saveRuntime();
  }

  async saveAudioFile(storedName, buffer, contentType = 'audio/mpeg') {
    if (isBlobStorageEnabled()) {
      await put(`${BLOB_UPLOAD_PREFIX}${storedName}`, buffer, {
        access: 'private',
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType,
      });
      return `/api/uploads/${storedName}`;
    }
    if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    fs.writeFileSync(path.join(UPLOADS_DIR, storedName), buffer);
    return `/api/uploads/${storedName}`;
  }

  async deleteAudioFile(urlOrPath) {
    if (!urlOrPath) return;
    const filename = path.basename(String(urlOrPath));
    if (!filename) return;
    if (isBlobStorageEnabled()) {
      try {
        await del(`${BLOB_UPLOAD_PREFIX}${filename}`);
      } catch {}
      return;
    }
    const localFile = path.join(UPLOADS_DIR, filename);
    if (fs.existsSync(localFile)) {
      try {
        fs.unlinkSync(localFile);
      } catch {}
    }
  }

  async readAudioFile(filename) {
    const safeName = path.basename(String(filename || ''));
    if (!safeName) return null;
    if (isBlobStorageEnabled()) {
      try {
        const result = await get(`${BLOB_UPLOAD_PREFIX}${safeName}`, { access: 'private' });
        if (!result || result.statusCode !== 200 || !result.stream) return null;
        const arrBuf = await new Response(result.stream).arrayBuffer();
        return {
          buffer: Buffer.from(arrBuf),
          contentType: result.blob?.contentType || 'audio/mpeg',
        };
      } catch {
        return null;
      }
    }
    const localFile = path.join(UPLOADS_DIR, safeName);
    if (!fs.existsSync(localFile)) return null;
    const ext = path.extname(safeName).toLowerCase();
    const mimeMap = {
      '.mp3': 'audio/mpeg',
      '.wav': 'audio/wav',
      '.ogg': 'audio/ogg',
      '.m4a': 'audio/mp4',
      '.aac': 'audio/aac',
    };
    return {
      buffer: fs.readFileSync(localFile),
      contentType: mimeMap[ext] || 'audio/mpeg',
    };
  }

  getActiveEvent() {
    if (!this.data) this.data = normalizeStoreData(null);
    const found = this.data.events.find((e) => e.id === this.data.activeEventId);
    if (found) return found;
    this.data.activeEventId = this.data.events[0].id;
    return this.data.events[0];
  }

  getEventById(eventId) {
    if (!eventId || eventId === 'active') return this.getActiveEvent();
    if (!this.data) this.data = normalizeStoreData(null);
    return this.data.events.find((e) => e.id === eventId) || null;
  }

  getSummaryEvents() {
    if (!this.data) this.data = normalizeStoreData(null);
    return this.data.events.map((e) => ({
      id: e.id,
      title: e.title,
      subtitle: e.subtitle,
      participantCount: e.participants.length,
      winnerCount: e.participants.filter((p) => (p.winCount || 0) > 0 || p.isWinner).length,
      isRegistrationOpen: e.isRegistrationOpen,
      theme: e.theme,
      createdAt: e.createdAt,
      updatedAt: e.updatedAt,
    }));
  }
}

export const store = new DataStore();
