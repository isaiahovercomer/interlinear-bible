// Recovery Version footnotes & Taiwan Gospel Book Room Life-study link builders + API client.
import { BOOK } from './books.js';

const RECOVERY_BASE = 'https://www.recoveryversion.com.tw/Style0A/026/read_List.php';
const LIFESTUDY_BASE = 'https://line.twgbr.org/life-study';
const DEFAULT_TIMEOUT_MS = 8000;

/** OSIS book id → canonical 1..66 book number (matches BOOKS order). */
export function bookNumber(book) {
  const b = BOOK[book];
  return b ? b.order + 1 : null;
}

/** Online Recovery Version Bible (with footnotes) URL for a book & chapter. */
export function recoveryVersionUrl(book, ch = 1) {
  const no = bookNumber(book);
  if (!no) return null;
  const c = Math.max(1, parseInt(ch, 10) || 1);
  return `${RECOVERY_BASE}?f_BookNo=${no}&f_ChapterNo=${c}`;
}

/** Taiwan Gospel Book Room Life-study index URL for a book. */
export function lifeStudyBookUrl(book) {
  const no = bookNumber(book);
  if (!no) return null;
  return `${LIFESTUDY_BASE}/${no}.html`;
}

/** Taiwan Gospel Book Room Life-study message URL (with optional #O<id> anchor). */
export function lifeStudyMsgUrl(book, msgNo, anchor = '') {
  const no = bookNumber(book);
  const n = parseInt(msgNo, 10);
  if (!no || !n || n < 1) return lifeStudyBookUrl(book);
  const hash = anchor ? `#${String(anchor).startsWith('O') ? anchor : 'O' + anchor}` : '';
  return `${LIFESTUDY_BASE}/${no}_${n}.html${hash}`;
}

/** Fallback direct links for a given book & chapter. */
export function ministryFallbackLinks(book, ch = 1) {
  return {
    bookNo: bookNumber(book),
    recoveryUrl: recoveryVersionUrl(book, ch),
    lifeStudyUrl: lifeStudyBookUrl(book),
  };
}

// In-memory cache for /api/ministry-refs responses
const cache = new Map();

export function clearMinistryCache() {
  cache.clear();
}

/**
 * Fetch Recovery Version footnotes and Life-study excerpts from same-origin /api/ministry-refs.
 * Includes 8s timeout and in-memory caching. Never throws — returns graceful fallback on error/offline.
 */
export async function fetchMinistryRefs(
  { book, ch, v, strong = '', word = '', gloss = '' } = {},
  { timeoutMs = DEFAULT_TIMEOUT_MS, apiBase = '/api/ministry-refs' } = {},
) {
  const fallback = ministryFallbackLinks(book, ch);
  if (!book || !ch || !v || !fallback.bookNo) {
    return { ok: false, offline: false, notes: [], lifeStudy: [], fallback };
  }

  const params = new URLSearchParams({
    book: String(book),
    ch: String(ch),
    v: String(v),
    strong: String(strong || ''),
    word: String(word || ''),
    gloss: String(gloss || ''),
  });
  const key = `${apiBase}?${params.toString()}`;
  if (cache.has(key)) return cache.get(key);

  const reqP = (async () => {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    try {
      const res = await fetch(key, {
        headers: { Accept: 'application/json' },
        signal: ctrl?.signal,
      });
      if (!res.ok) {
        return { ok: false, offline: true, notes: [], lifeStudy: [], fallback };
      }
      const ct = res.headers?.get?.('content-type') || '';
      if (ct && !ct.includes('json')) {
        return { ok: false, offline: true, notes: [], lifeStudy: [], fallback };
      }
      const data = await res.json();
      if (!data || typeof data !== 'object') {
        return { ok: false, offline: true, notes: [], lifeStudy: [], fallback };
      }
      return {
        ok: Boolean(data.ok !== false),
        offline: false,
        notes: Array.isArray(data.notes) ? data.notes : [],
        lifeStudy: Array.isArray(data.lifeStudy) ? data.lifeStudy : [],
        fallback: data.fallback || fallback,
      };
    } catch {
      return { ok: false, offline: true, notes: [], lifeStudy: [], fallback };
    } finally {
      if (timer != null) clearTimeout(timer);
    }
  })();

  cache.set(key, reqP);
  // Do not permanently cache transient offline/timeout failures
  reqP.then((r) => {
    if (!r.ok && cache.get(key) === reqP) cache.delete(key);
  });
  return reqP;
}
