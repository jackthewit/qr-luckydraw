// Electron(userData 무제한 로컬 파일 + PPTX/PPT 자동 PDF 변환) 및 웹 브라우저(IndexedDB) 통합 장표 저장소

export const DEFAULT_COVER_DECK_ID = '__default_cover__';
const IDB_NAME = 'luckydraw_slide_decks_v1';
const IDB_STORE = 'decks';
const DECK_BUS_NAME = 'luckydraw_decks_sync_v1';

function getElectronBridge() {
  if (typeof window !== 'undefined' && window.electronStage?.listDecks) {
    return window.electronStage;
  }
  return null;
}

function openIdb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB를 사용할 수 없습니다.'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('로컬 저장소 열기 실패'));
  });
}

function notifyWebDecksChanged() {
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel(DECK_BUS_NAME);
      bc.postMessage({ type: 'decks-changed', ts: Date.now() });
      bc.close();
    }
  } catch {}
}

export function isPptxAutoConvertAvailable() {
  return Boolean(getElectronBridge());
}

export async function listSlideDecks() {
  const bridge = getElectronBridge();
  if (bridge) {
    try {
      const list = await bridge.listDecks();
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  }

  try {
    const db = await openIdb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).getAll();
      req.onsuccess = () => {
        const items = (req.result || [])
          .map(({ bytes, ...meta }) => meta)
          .sort((a, b) => new Date(b.addedAt || 0).getTime() - new Date(a.addedAt || 0).getTime());
        resolve(items);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function pickAndAddDeckNative() {
  const bridge = getElectronBridge();
  if (!bridge) return null;
  return bridge.pickAndAddDeck();
}

export async function addSlideDeckFromFile(file) {
  if (!file) throw new Error('파일이 선택되지 않았습니다.');
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  const bridge = getElectronBridge();

  if (bridge) {
    const arrBuf = await file.arrayBuffer();
    const res = await bridge.saveDeckBytes(file.name, new Uint8Array(arrBuf));
    if (res?.error) throw new Error(res.error);
    return res;
  }

  if (ext !== 'pdf') {
    throw new Error(
      '웹 브라우저에서는 PDF 파일만 직접 열 수 있습니다. PowerPoint(.pptx/.ppt) 파일은 PDF로 저장해 올리시거나, Windows Electron 앱에서 바로 열어 자동 변환해 주세요.'
    );
  }

  const arrBuf = await file.arrayBuffer();
  const deckId = `deck_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const record = {
    id: deckId,
    name: file.name.replace(/\.pdf$/i, ''),
    originalName: file.name,
    size: file.size,
    sourceExt: 'PDF',
    addedAt: new Date().toISOString(),
    bytes: new Uint8Array(arrBuf),
  };

  const db = await openIdb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('장표 저장 실패'));
  });

  notifyWebDecksChanged();
  const decks = await listSlideDecks();
  const { bytes, ...meta } = record;
  return { deck: meta, decks };
}

export async function readSlideDeckBytes(deckId) {
  if (!deckId || deckId === DEFAULT_COVER_DECK_ID) return null;
  const bridge = getElectronBridge();
  if (bridge) {
    const data = await bridge.readDeckBytes(deckId);
    if (!data) return null;
    return data instanceof Uint8Array ? data : new Uint8Array(data);
  }

  try {
    const db = await openIdb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(deckId);
      req.onsuccess = () => {
        const rec = req.result;
        if (!rec?.bytes) return resolve(null);
        resolve(rec.bytes instanceof Uint8Array ? rec.bytes : new Uint8Array(rec.bytes));
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function deleteSlideDeck(deckId) {
  if (!deckId || deckId === DEFAULT_COVER_DECK_ID) return listSlideDecks();
  const bridge = getElectronBridge();
  if (bridge) {
    const res = await bridge.deleteDeck(deckId);
    return res?.decks || (await listSlideDecks());
  }

  const db = await openIdb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).delete(deckId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  notifyWebDecksChanged();
  return listSlideDecks();
}

export function subscribeSlideDecksChange(callback) {
  const bridge = getElectronBridge();
  if (bridge?.onDecksChange) {
    return bridge.onDecksChange(callback);
  }
  if (typeof BroadcastChannel === 'undefined') return () => {};
  const bc = new BroadcastChannel(DECK_BUS_NAME);
  bc.onmessage = async () => {
    const next = await listSlideDecks();
    callback(next);
  };
  return () => bc.close();
}
