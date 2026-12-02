// Bookmarks and notes in IndexedDB (DESIGN 決策 10).
// One record per bookmark / note:
//   {id, kind:'bookmark'|'note', refs:['John.3.16',…], text, color, created, updated}
// `refs` has a multiEntry index so the reader can ask "what is marked in this chapter".
// Export / import is plain JSON ({format:'interlinear-notes', v:1, items:[…]}).
// 畫重點（js/highlight.js）也存在同一個 store：kind:'highlight'，refs 只有一節，另有
//   line（'orig' 或譯本 id）、s/e（該行文字的位置）、c（重點顏色）、t（筆觸）、a（透明度）、L（當時該行長度）、
//   text（畫到的原文，筆記本顯示用）、note（註記）。書籤筆記的 color 不用（null）。匯出／匯入一起帶。
import { BOOK } from './books.js';
import { COLORS as HL_COLORS, STYLES as HL_STYLES } from './hlcore.js';
import { isEn, t } from './i18n.js';

export const COLORS = { red: '紅', yellow: '黃', green: '綠', blue: '藍', purple: '紫' };
export const COLORS_EN = { red: 'Red', yellow: 'Yellow', green: 'Green', blue: 'Blue', purple: 'Purple' };
export const KINDS = { bookmark: '書籤', note: '筆記', highlight: '重點' };
export const KINDS_EN = { bookmark: 'Bookmark', note: 'Note', highlight: 'Highlight' };
export const colorLabel = (c) => (isEn() ? COLORS_EN[c] : COLORS[c]) || c;
export const kindLabel = (k) => (isEn() ? KINDS_EN[k] : KINDS[k]) || k;
export const FORMAT = 'interlinear-notes';
const MAX_TEXT = 20000;

let dbp = null;
function db() {
  dbp ??= new Promise((resolve, reject) => {
    let failed = false;
    const r = indexedDB.open('interlinear', 2);
    r.onupgradeneeded = (e) => {
      const d = r.result;
      const t = r.transaction;
      const items = d.createObjectStore('items', { keyPath: 'id' });
      items.createIndex('refs', 'refs', { multiEntry: true });
      items.createIndex('updated', 'updated');
      // v1 (Phase 1) had separate `bookmarks` / `notes` stores: migrate them.
      if (e.oldVersion === 1) {
        const move = (name, kind) => {
          if (!d.objectStoreNames.contains(name)) return;
          t.objectStore(name).getAll().onsuccess = (ev) => {
            for (const o of ev.target.result) {
              const at = o.created || Date.now();
              items.put({ id: uid(), kind, refs: o.refs, text: o.text || '', color: null, created: at, updated: at });
            }
            d.deleteObjectStore(name);
          };
        };
        move('bookmarks', 'bookmark');
        move('notes', 'note');
      }
    };
    r.onsuccess = () => { if (failed) r.result.close(); else resolve(r.result); };
    r.onerror = () => { failed = true; reject(r.error); };
    r.onblocked = () => { failed = true; reject(new Error('IndexedDB blocked')); };
  }).catch(err => { dbp = null; throw err; });
  return dbp;
}
async function tx(mode, fn) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction('items', mode);
    let out;
    const ret = fn(t.objectStore('items'), (v) => { out = v; });
    t.oncomplete = () => resolve(out !== undefined ? out : ret?.result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

export function uid() {
  return (crypto.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);
}
function changed() { dispatchEvent(new CustomEvent('notes:changed')); }

const sameRefs = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

/** Add (or return the existing identical) bookmark for these verse keys. */
export async function addBookmark(refs, color = null) {
  const existing = (await byRef(refs[0])).find(x => x.kind === 'bookmark' && sameRefs(x.refs, refs));
  if (existing) return { item: existing, existed: true };
  const now = Date.now();
  const item = { id: uid(), kind: 'bookmark', refs, text: '', color, created: now, updated: now };
  await tx('readwrite', s => s.put(item));
  changed();
  return { item, existed: false };
}
export async function saveItem(item) {
  const now = Date.now();
  const o = { id: item.id || uid(), kind: item.kind || 'note', refs: item.refs, text: item.text || '', color: item.color || null, created: item.created || now, updated: now };
  await tx('readwrite', s => s.put(o));
  changed();
  return o;
}
export async function putRaw(item) { await tx('readwrite', s => s.put(item)); changed(); }
export async function removeItem(id) { await tx('readwrite', s => s.delete(id)); changed(); }
export const getItem = (id) => tx('readonly', s => s.get(id));
export const listItems = () => tx('readonly', s => s.getAll());
export const byRef = (key) => tx('readonly', s => s.index('refs').getAll(key));

/** Items touching a chapter → Map(verse number → {bookmark, note, color}). */
export async function chapterMarks(book, ch) {
  const pre = `${book}.${ch}.`;
  const items = await tx('readonly', s => s.index('refs').getAll(IDBKeyRange.bound(pre, pre + '￿')));
  const out = new Map();
  for (const it of items) {
    if (it.kind === 'highlight') continue; // 重點畫在字上，不在節號上標記
    for (const k of it.refs) {
      if (!k.startsWith(pre)) continue;
      const n = +k.slice(pre.length);
      const m = out.get(n) || { bookmark: false, note: false, color: null };
      m[it.kind] = true;
      m.color ||= it.color;
      out.set(n, m);
    }
  }
  return out;
}

/** 一章的所有重點（kind:'highlight'） */
export async function chapterHighlights(book, ch) {
  const pre = `${book}.${ch}.`;
  const items = await tx('readonly', s => s.index('refs').getAll(IDBKeyRange.bound(pre, pre + '\uffff')));
  return items.filter(x => x.kind === 'highlight');
}
/** 一次寫入多筆、刪除多筆（同一個交易），再通知畫面 */
export async function writeBatch(puts = [], dels = []) {
  if (!puts.length && !dels.length) return;
  await tx('readwrite', s => { for (const o of puts) s.put(o); for (const id of dels) s.delete(id); });
  changed();
}

// ---------- sorting ----------
/** Canonical order key: book order, chapter, verse. */
export function canonKey(key) {
  const [b, c, v] = String(key).split('.');
  return (BOOK[b]?.order ?? 999) * 1e6 + (+c || 0) * 1e3 + (+v || 0);
}
export function sortItems(items, by) {
  const a = [...items];
  if (by === 'book') a.sort((x, y) => canonKey(x.refs[0]) - canonKey(y.refs[0]) || y.updated - x.updated);
  else a.sort((x, y) => y.updated - x.updated);
  return a;
}

// ---------- export / import ----------
export async function exportJSON() {
  const items = sortItems(await listItems(), 'book');
  return { format: FORMAT, v: 1, exported: new Date().toISOString(), count: items.length, items };
}

const KEY_RE = /^([1-3]?[A-Za-z]+)\.(\d{1,3})\.(\d{1,3})$/;
/** Validate one imported item; returns a clean copy or a reason string. */
export function validateItem(o) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return t('不是物件', 'Not an object');
  if (!(o.kind in KINDS)) return t(`kind 不正確（${String(o.kind).slice(0, 20)}）`, `Invalid kind (${String(o.kind).slice(0, 20)})`);
  if (!Array.isArray(o.refs) || !o.refs.length || o.refs.length > 200) return t('refs 必須是非空陣列', 'refs must be a non-empty array');
  for (const k of o.refs) {
    const m = typeof k === 'string' && KEY_RE.exec(k);
    if (!m || !BOOK[m[1]]) return t(`經節鍵不正確（${String(k).slice(0, 30)}）`, `Invalid verse key (${String(k).slice(0, 30)})`);
  }
  if (o.text != null && typeof o.text !== 'string') return t('text 必須是字串', 'text must be a string');
  if ((o.text || '').length > MAX_TEXT) return t('text 太長', 'text is too long');
  if (o.kind === 'note' && !(o.text || '').trim()) return t('筆記沒有內容', 'Note is empty');
  if (o.color != null && !(o.color in COLORS)) return t(`color 不正確（${String(o.color).slice(0, 20)}）`, `Invalid color (${String(o.color).slice(0, 20)})`);
  const num = (x) => Number.isFinite(x) && x > 0 && x < 8.64e15;
  if (o.created != null && !num(o.created)) return t('created 不是時間', 'Invalid created timestamp');
  if (o.updated != null && !num(o.updated)) return t('updated 不是時間', 'Invalid updated timestamp');
  if (o.id != null && (typeof o.id !== 'string' || o.id.length > 100)) return t('id 不正確', 'Invalid id');
  const created = o.created ?? o.updated ?? Date.now();
  if (o.kind === 'highlight') {
    const int = (x) => Number.isInteger(x) && x >= 0 && x < 1e6;
    if (o.refs.length !== 1) return t('重點只能對應一節', 'Highlight must reference a single verse');
    if (typeof o.line !== 'string' || !o.line || o.line.length > 40) return t('line 不正確', 'Invalid line');
    if (!int(o.s) || !int(o.e) || o.e <= o.s) return t('s／e 不正確', 'Invalid s/e range');
    if (!HL_COLORS.some(x => x[0] === o.c)) return t(`重點顏色不正確（${String(o.c).slice(0, 20)}）`, `Invalid highlight color (${String(o.c).slice(0, 20)})`);
    if (!HL_STYLES.some(x => x[0] === o.t)) return t(`筆觸不正確（${String(o.t).slice(0, 20)}）`, `Invalid highlight style (${String(o.t).slice(0, 20)})`);
    if (o.note != null && (typeof o.note !== 'string' || o.note.length > MAX_TEXT)) return t('note 不正確', 'Invalid note');
    return { id: o.id || uid(), kind: 'highlight', refs: [...o.refs], line: o.line, s: o.s, e: o.e, c: o.c, t: o.t,
      a: typeof o.a === 'number' && o.a > 0 && o.a <= 1 ? o.a : 0.4, L: int(o.L) ? o.L : null, text: o.text || '',
      ...(o.note ? { note: o.note } : {}), color: null, created, updated: o.updated ?? created };
  }
  return { id: o.id || uid(), kind: o.kind, refs: [...o.refs], text: o.text || '', color: o.color || null, created, updated: o.updated ?? created };
}

/**
 * Merge an export file into the store.
 * - same id: keep whichever has the newer `updated` (older → skipped as duplicate)
 * - different id but same kind + refs + text: duplicate, skipped (a bookmark ignores text)
 * Returns {added, updated, duplicates, invalid:[{index, reason}]}. Throws on a bad envelope.
 */
export async function importJSON(data) {
  if (!data || typeof data !== 'object' || data.format !== FORMAT) throw new Error(t('不是書籤筆記匯出檔（format 不符）', 'Not a bookmarks/notes export file (format mismatch)'));
  if (data.v !== 1) throw new Error(t(`不支援的版本 v=${data.v}`, `Unsupported version v=${data.v}`));
  if (!Array.isArray(data.items)) throw new Error(t('items 必須是陣列', 'items must be an array'));
  const res = { added: 0, updated: 0, duplicates: 0, invalid: [] };
  const existing = await listItems();
  const byId = new Map(existing.map(x => [x.id, x]));
  const sig = (x) => `${x.kind}|${x.refs.join(',')}|${x.kind === 'note' ? x.text.trim() : x.kind === 'highlight' ? `${x.line}|${x.s}|${x.e}` : ''}`;
  const sigs = new Set(existing.map(sig));
  const writes = [];
  data.items.forEach((raw, index) => {
    const o = validateItem(raw);
    if (typeof o === 'string') { res.invalid.push({ index, reason: o }); return; }
    const old = byId.get(o.id);
    if (old) {
      if (o.updated > old.updated) { writes.push(o); res.updated++; sigs.add(sig(o)); byId.set(o.id, o); }
      else res.duplicates++;
      return;
    }
    if (sigs.has(sig(o))) { res.duplicates++; return; }
    sigs.add(sig(o)); byId.set(o.id, o);
    writes.push(o); res.added++;
  });
  if (writes.length) await tx('readwrite', s => { for (const o of writes) s.put(o); });
  if (writes.length) changed();
  return res;
}
