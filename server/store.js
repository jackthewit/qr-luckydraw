import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { put, get, del } from '@vercel/blob';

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

export function isBlobStorageEnabled() {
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

export function createDefaultPosterConfig(eventTitle = '2026 GRAND STAGE · LUCKY DRAW') {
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
  const title = overrides.title || '2026 GRAND STAGE · LUCKY DRAW';
  const includeSample = overrides.includeSample !== false;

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
    if (ev.maxQrPerDevice === undefined) ev.maxQrPerDevice = 1;
    if (ev.maxEntriesPerPerson === undefined) ev.maxEntriesPerPerson = 1;
    if (ev.maxWinsPerPerson === undefined) ev.maxWinsPerPerson = 1;
    if (ev.deviceResetVersion === undefined) ev.deviceResetVersion = 1;
    if (!Array.isArray(ev.prizes)) ev.prizes = [];
    if (!Array.isArray(ev.participants)) ev.participants = [];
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
    this.initializedLocal = false;
    if (!isBlobStorageEnabled() && !isServerlessRuntime()) {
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

  async ensureLoaded(forceCloudRefresh = false) {
    if (isBlobStorageEnabled()) {
      if (!this.data || forceCloudRefresh) {
        const remote = await readPrivateBlobJson(BLOB_STORE_KEY);
        if (remote) {
          const normalized = normalizeStoreData(remote);
          // Vercel Blob 일시적 복제 지연(Eventual Consistency)으로 과거 리비전이 읽혀
          // 대기 장표·설정 등이 이전 상태로 되돌아가는 현상을 원천 차단
          if (!this.data || (normalized.revision || 0) >= (this.data.revision || 0)) {
            // 참가자 등록 등 다른 인스턴스의 쓰기로 옛 stageConfig 오버레이가 덮어쓰이지 않도록 _overlayTs 보존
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
    if (isBlobStorageEnabled()) {
      await writePrivateBlobJson(BLOB_STORE_KEY, this.data);
      return;
    }
    this.saveLocalSync();
  }

  async loadRuntime() {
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
