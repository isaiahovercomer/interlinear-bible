// 畫重點的純函式（瀏覽器 js/highlight.js 與測試共用，不碰 DOM）。移植自「中英晨興聖言 TODAY」。
// 一行經文上的重點＝不重疊的區間 [s, e)（以 UTF-16 位置計），每個區間帶顏色 c、筆觸 t、透明度 a、註記 n。

// 顏色：key、中文、English、RGB（「r g b」給 CSS rgb(var(--hrgb) / a) 與截圖用）
export const COLORS = [
  ['yellow', '黃', 'Yellow', '245 197 24'],
  ['green', '綠', 'Green', '76 191 107'],
  ['blue', '藍', 'Blue', '74 155 232'],
  ['pink', '粉', 'Pink', '238 111 168'],
  ['orange', '橘', 'Orange', '245 140 50'],
  ['purple', '紫', 'Purple', '155 123 230'],
];
// 筆觸：螢光筆（整行底色）、半格螢光（下半格，像麥克筆劃在字下半）、底線、波浪線
export const STYLES = [
  ['marker', '螢光筆', 'Highlighter'],
  ['half', '半格螢光', 'Half marker'],
  ['under', '底線', 'Underline'],
  ['wavy', '波浪線', 'Wavy line'],
];
export const DEFAULT_ALPHA = 0.4; // 預設透明度（螢光筆／半格螢光）；底線與波浪線一律實色
export const ALPHAS = [0.25, 0.4, 0.55, 0.7];
export const rgbOf = (c) => (COLORS.find(x => x[0] === c) || COLORS[0])[3];

let seq = 0;
export const newId = () => (globalThis.crypto?.randomUUID?.() || `h${Date.now().toString(36)}${(++seq).toString(36)}`);

const same = (a, b) => a.c === b.c && a.t === b.t && a.a === b.a;

/** 擦掉 [s, e)：區間被切開的保留兩邊（註記留在左邊那一段） */
export function cut(list, s, e) {
  const out = [];
  for (const h of list || []) {
    if (h.e <= s || h.s >= e) { out.push(h); continue; }
    if (h.s < s) out.push({ ...h, e: s });
    if (h.e > e) out.push({ ...h, s: e, id: h.s < s ? newId() : h.id, ...(h.s < s ? { n: undefined } : {}) });
  }
  return clean(out);
}

/** 加一筆重點：蓋過重疊的舊重點；與相鄰、同色同筆觸、都沒有註記的合併 */
export function add(list, h) {
  if (!(h.e > h.s)) return clean(list || []);
  const out = cut(list, h.s, h.e);
  out.push({ ...h });
  out.sort((x, y) => x.s - y.s);
  const merged = [];
  for (const x of out) {
    const prev = merged[merged.length - 1];
    if (prev && prev.e === x.s && same(prev, x) && !prev.n && !x.n) prev.e = x.e;
    else merged.push({ ...x });
  }
  return clean(merged);
}

/** 位置 off 所在的重點（沒有就 null） */
export const hitAt = (list, off) => (list || []).find(h => h.s <= off && off < h.e) || null;

function clean(list) {
  return list.filter(h => h.e > h.s).map(h => { const o = { ...h }; if (o.n == null || o.n === '') delete o.n; return o; }).sort((x, y) => x.s - y.s);
}


const CJK = /[㐀-鿿豈-﫿]/;
const EDGE = /[\s\p{P}\p{S}]/u;

// 經文出處（恢復本縮寫＋中文章數＋節數，例「創十七1」「林後十二7～10」）整個算一個詞；繁簡都認
const BOOK = '(?:撒上|撒下|王上|王下|代上|代下|林前|林後|林后|帖前|帖後|帖后|提前|提後|提后|彼前|彼後|彼后|約壹|約貳|約參|约壹|约贰|约参|[創创出利民申書书士得拉尼斯伯詩诗箴傳传歌賽赛耶哀結结但何珥摩俄拿彌弥鴻鸿哈番該该亞亚瑪玛太可路約约徒羅罗加弗腓西多門门來来雅猶犹啟启])';
const REF = new RegExp(`${BOOK}[〇一二三四五六七八九十百]+\\d+(?:[上下])?(?:[～~\\-–]\\d+)?`, 'g');

const segs = new Map();
function wordPieces(s, locale) {
  if (typeof Intl === 'undefined' || !Intl.Segmenter) return [...s];
  let seg = segs.get(locale);
  if (!seg) segs.set(locale, (seg = new Intl.Segmenter(locale, { granularity: 'word' })));
  return [...seg.segment(s)].map(x => x.segment);
}

/** 一行文字切成詞（接起來等於原文）：中文用 Intl.Segmenter，經文出處整個算一詞；其他語言（希臘文、希伯來文、英文）以空白分 */
export function pieces(text, locale = 'zh-Hant') {
  const s = String(text ?? '');
  if (!s) return [];
  if (!CJK.test(s)) return s.match(/\s+|[^\s]+/g) || [s];
  const out = [];
  let last = 0;
  for (const m of s.matchAll(REF)) {
    if (m.index > last) out.push(...wordPieces(s.slice(last, m.index), locale));
    out.push(m[0]);
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push(...wordPieces(s.slice(last), locale));
  return out;
}

/**
 * 劃過的範圍自動對齊到整個詞（劃到「晨興聖」→「晨興聖言」）；頭尾的空白與標點去掉。
 * 回傳新的 [s, e]；去完什麼都不剩時維持原範圍。
 */
export function snap(text, s, e, locale) {
  const ps = pieces(text, locale);
  let pos = 0, S = s, E = e;
  for (const p of ps) {
    const a = pos, b = pos + p.length;
    if (a <= s && s < b) S = a;
    if (a < e && e <= b) E = b;
    pos = b;
  }
  let a = S, b = E;
  while (a < b && EDGE.test(text[a])) a++;
  while (b > a && EDGE.test(text[b - 1])) b--;
  return b > a ? [a, b] : [s, e];
}

/** 給截圖用：一段文字切成排版單位（中文逐字、英文以詞＋後面的空白為一單位） */
export const units = (s) => String(s).match(/[A-Za-z0-9À-ɏ’'‘\-–.:;,!?()[\]"“”/]+\s*|\s+|[\s\S]/gu) || [];
// 不放行首的標點（截圖排版時掛在上一行尾）
export const NO_LINE_START = /^[，。、；：？！」』）》〉】,.;:!?)\]”’…—]/;
