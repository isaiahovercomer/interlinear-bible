// UI language detection, persistence (localStorage key: 'lang') and live zh / en switching.
// Detection rule:
// - Read navigator.languages (fallback to navigator.language).
// - If the first entry is zh-* (zh-TW, zh-HK, zh-CN, zh, zh-Hant, zh-Hans), use Traditional Chinese ('zh').
// - Otherwise (en-US, ja-JP, ko, fr, etc.), use English ('en').
// - Explicit user choice via the 中 / EN toggle is stored in localStorage['lang'] and overrides detection.

const LANG_KEY = 'lang';
const subs = new Set();

export function normalizeLang(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return null;
  if (s === 'zh' || /^zh[-_]/.test(s)) return 'zh';
  if (s === 'en' || /^en[-_]/.test(s)) return 'en';
  return null;
}

export function detectLang(nav = typeof document !== 'undefined' && typeof navigator !== 'undefined' ? navigator : null) {
  if (!nav) return 'zh'; // Node unit-test environment without browser navigator
  const list = Array.isArray(nav.languages) && nav.languages.length
    ? nav.languages
    : (nav.language ? [nav.language] : []);
  const first = String(list[0] || '').trim().toLowerCase();
  return /^zh(?:$|[-_])/.test(first) ? 'zh' : 'en';
}

export function savedLang() {
  try {
    if (typeof localStorage === 'undefined') return null;
    return normalizeLang(localStorage.getItem(LANG_KEY));
  } catch {
    return null;
  }
}

let current = savedLang() || detectLang();

export const getLang = () => current;
export const isEn = () => current === 'en';
export const t = (zh, en) => (current === 'en' ? en : zh);

export function syncDocumentLang() {
  if (typeof document === 'undefined') return;
  const r = document.documentElement;
  r.dataset.lang = current;
  if (current === 'en') {
    r.lang = 'en';
  } else {
    r.lang = r.dataset.zh === 'hans' ? 'zh-Hans' : 'zh-Hant';
  }
}

export function onLangChange(fn) {
  subs.add(fn);
  return () => subs.delete(fn);
}

const STATIC_MAP = {
  // document
  'doc.title': ['原文對照聖經', 'Interlinear Bible'],
  'doc.desc': ['可離線使用的希臘文／希伯來文原文對照聖經', 'Offline Greek & Hebrew Interlinear Bible'],
  // read view
  'read.title.tip': ['選擇書卷', 'Select book'],
  'selbar.aria': ['經文工具列', 'Verse toolbar'],
  'sel.copy': ['複製', 'Copy'],
  'sel.share': ['分享', 'Share'],
  'sel.image': ['截圖', 'Image'],
  'sel.bookmark': ['書籤', 'Bookmark'],
  'sel.note': ['筆記', 'Note'],
  'sel.syntax': ['句法', 'Syntax'],
  'sel.clear.aria': ['取消選取', 'Clear selection'],
  // home view
  'home.logo.aria': ['IN CHRIST 標誌（ΕΝ ΧΡΙΣΤΩ）', 'IN CHRIST emblem (ΕΝ ΧΡΙΣΤΩ)'],
  'home.title': ['原文對照聖經', 'Interlinear Bible'],
  'home.sub': ['希臘文・希伯來文原文與譯本對照', 'Greek & Hebrew interlinear with parallel versions'],
  'home.ed': ['NA28 新約 · 列寧格勒抄本舊約', 'NA28 New Testament · Leningrad Codex Old Testament'],
  'home.search.ph': ['搜尋：約3:16、G25、愛', 'Search: John 3:16, G25, love'],
  'home.search.aria': ['搜尋經文', 'Search Scripture'],
  'home.quick.notes': ['書籤與筆記', 'Bookmarks & Notes'],
  'home.quick.settings': ['設定', 'Settings'],
  // picker
  'picker.jump.ph': ['跳到：約三16、jn3:16、太5', 'Jump to: John 3:16, jn3:16, Matt 5'],
  'picker.close': ['關閉', 'Close'],
  // search view
  'search.title': ['搜尋', 'Search'],
  'search.q.ph': ['經文出處、G/H 編號或關鍵字', 'Reference, Strong’s G/H number, or keyword'],
  'search.q.aria': ['搜尋', 'Search'],
  'search.mode.aria': ['比對方式', 'Match mode'],
  'search.mode.exact': ['精確', 'Exact'],
  'search.mode.fuzzy': ['模糊', 'Fuzzy'],
  'search.hint': [
    '經文出處（例：約3:16）直接跳過去；G/H 編號（例：G25）列出出處；其他字詞搜尋原文、中文與英文。模糊比對忽略希臘文重音與大小寫、希伯來文母音與重音符號、中文標點。',
    'Enter a reference (e.g. John 3:16) to jump directly, a Strong’s number (e.g. G25) to list occurrences, or keywords to search Greek, Hebrew, Chinese, and English. Fuzzy mode ignores Greek accents/case, Hebrew vowels/cantillation, and Chinese punctuation.',
  ],
  // notes view
  'notes.title': ['書籤與筆記', 'Bookmarks & Notes'],
  'notes.hint': [
    '書籤與筆記只存在這台裝置（IndexedDB）。換手機或清除瀏覽器資料前，請先「匯出 JSON」備份。往左滑可以刪除。',
    'Bookmarks and notes are stored locally on this device (IndexedDB). Export JSON to back them up before switching devices or clearing browser data. Swipe left to delete.',
  ],
  // primer view
  'primer.title': ['原文入門', 'Original Language Primer'],
  'primer.sub': ['零基礎也能看懂、唸出原文聖經的字。', 'Read and pronounce Greek and Hebrew Bible words from scratch.'],
  // settings view
  'settings.title': ['設定', 'Settings'],
  // tabbar
  'tabbar.aria': ['主要分頁', 'Primary navigation'],
  'tab.home': ['首頁', 'Home'],
  'tab.read': ['讀經', 'Read'],
  'tab.search': ['搜尋', 'Search'],
  'tab.notes': ['書籤筆記', 'Notes'],
  'tab.primer': ['原文入門', 'Primer'],
  'tab.settings': ['設定', 'Settings'],
  // sheet
  'sheet.aria': ['字卡', 'Word card'],
};

function staticText(key) {
  const pair = STATIC_MAP[key];
  return pair ? (current === 'en' ? pair[1] : pair[0]) : null;
}

export function applyStaticI18n() {
  if (typeof document === 'undefined') return;
  syncDocumentLang();
  document.title = staticText('doc.title');
  document.querySelector('meta[name="description"]')?.setAttribute('content', staticText('doc.desc'));

  for (const el of document.querySelectorAll('[data-i18n]')) {
    const val = staticText(el.dataset.i18n);
    if (val != null) el.textContent = val;
  }
  for (const el of document.querySelectorAll('[data-i18n-aria]')) {
    const val = staticText(el.dataset.i18nAria);
    if (val != null) el.setAttribute('aria-label', val);
  }
  for (const el of document.querySelectorAll('[data-i18n-title]')) {
    const val = staticText(el.dataset.i18nTitle);
    if (val != null) el.setAttribute('title', val);
  }
  for (const el of document.querySelectorAll('[data-i18n-ph]')) {
    const val = staticText(el.dataset.i18nPh);
    if (val != null) el.setAttribute('placeholder', val);
  }
  for (const btn of document.querySelectorAll('[data-lang-toggle]')) {
    btn.dataset.curLang = current;
    btn.setAttribute('aria-label', current === 'en' ? 'Switch language to Traditional Chinese (切換為繁體中文)' : '切換介面語言為英文 (Switch to English)');
    btn.setAttribute('title', current === 'en' ? '切換為繁體中文' : 'Switch to English');
    for (const opt of btn.querySelectorAll('[data-opt]')) {
      opt.classList.toggle('on', opt.dataset.opt === current);
    }
  }
}

export function setLang(next, { persist = true } = {}) {
  const norm = normalizeLang(next) || 'en';
  if (persist) {
    try { localStorage.setItem(LANG_KEY, norm); } catch {}
  }
  const changed = norm !== current;
  current = norm;
  applyStaticI18n();
  if (changed) {
    for (const fn of subs) {
      try { fn(current); } catch (err) { console.error(err); }
    }
  }
}

export function toggleLang() {
  setLang(current === 'en' ? 'zh' : 'en', { persist: true });
}

let bound = false;
export function initI18n() {
  current = savedLang() || detectLang();
  applyStaticI18n();
  if (bound || typeof document === 'undefined') return;
  bound = true;
  document.addEventListener('click', (e) => {
    const btn = e.target.closest?.('[data-lang-toggle]');
    if (!btn) return;
    e.stopPropagation();
    toggleLang();
  });
}
