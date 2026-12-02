// 畫重點（讀經頁）：右下角浮動筆按鈕 → 工具列。移植自「中英晨興聖言 TODAY」（js/notes.js）。
//   畫筆：左右劃過經文就上色（原文行、譯本行都可以；跨節時只畫同一種行，例如從和合本劃到下一節的和合本），
//         上下滑動照常捲動（畫的時候經文行 touch-action: pan-y，左右滑不會換章）；點一下＝標記點到的詞。
//         6 色、4 種筆觸（螢光筆／半格螢光／底線／波浪線）、透明度 25／40（預設）／55／70%、對齊詞語（中文用 Intl.Segmenter，
//         經文出處「約三16」整個算一詞；希臘文、希伯來文、英文以空白分詞）。點已畫的重點＝換色、註記、複製、刪除。
//   橡皮擦：劃過擦掉那一段；點一下擦掉整筆。復原／重做（Ctrl/⌘+Z）。
//   截圖：點經文選取（等於點節號），按「產生圖片」＝既有的經文截圖（js/shot.js），畫的重點一起畫進圖裡。
//   儲存：每筆都立刻存在這個裝置的 IndexedDB（js/notes.js，kind:'highlight'），筆記本＝「書籤筆記」分頁的「重點」，匯出／匯入一起帶。
import { COLORS, STYLES, ALPHAS, DEFAULT_ALPHA, add, cut, hitAt, snap, rgbOf, newId } from './hlcore.js';
import { chapterHighlights, writeBatch } from './notes.js';
import { refRangeLabel } from './ref.js';
import { versionById } from './data.js';
import { h, $, toast, copyText } from './util.js';
import { icon } from './icons.js';
import { isEn, t } from './i18n.js';

const PREF = 'il.pen';
const LINES = '.verse .orig, .verse .tr';
const SKIP = '.ab, small, button, svg, .vs-say, .syn-ic'; // 版本縮寫、Strong／詞形小字、按鈕不算經文文字
const pager = $('#pager');
const curPage = () => pager.children[1];

const tool = { open: false, mode: 'pen', ...loadPref() };
let hooks = { openNotebook() {}, tab: () => 'read' };
let ui = null;
const cache = new Map(); // 'John.3' → highlight items
const undoStack = [], redoStack = [];

function loadPref() {
  const d = { c: 'yellow', t: 'marker', a: DEFAULT_ALPHA, snap: true };
  try { const j = JSON.parse(localStorage.getItem(PREF) || '{}'); return { ...d, ...(j && typeof j === 'object' ? j : {}) }; } catch { return d; }
}
const savePref = () => { try { localStorage.setItem(PREF, JSON.stringify({ c: tool.c, t: tool.t, a: tool.a, snap: tool.snap })); } catch {} };

// ---------- 行、文字位置 ----------
const lineId = (line) => (line.classList.contains('orig') ? 'orig' : line.dataset.ver);
const verseKey = (page, line) => { const r = page._ref; return r && `${r.book}.${r.ch}.${line.closest('.verse').dataset.v}`; };
function texts(line) {
  const w = document.createTreeWalker(line, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement.closest(SKIP) && line.contains(n.parentElement.closest(SKIP)) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
  const out = [];
  for (let n = w.nextNode(); n; n = w.nextNode()) out.push(n);
  return out;
}
export const lineText = (line) => texts(line).map(n => n.data).join('');
/** DOM 位置 → 這一行文字的位置（略過縮寫、小字、按鈕） */
function offsetOf(line, node, off) {
  const r = document.createRange();
  try { r.setStart(node, off); } catch { return 0; }
  let pos = 0;
  for (const n of texts(line)) {
    if (n === node) return pos + Math.min(off, n.data.length);
    if (r.comparePoint(n, n.data.length) <= 0) pos += n.data.length; // 整個在這點之前
    else break;
  }
  return pos;
}
function locate(line, off, preferNext) {
  let pos = 0, last = null;
  for (const n of texts(line)) {
    const end = pos + n.data.length;
    if (off < end || (off === end && !preferNext)) return { node: n, off: off - pos };
    pos = end; last = n;
  }
  return last ? { node: last, off: last.data.length } : { node: line, off: 0 };
}
function domRange(line, s, e) {
  const a = locate(line, s, true), b = locate(line, e, false), r = document.createRange();
  r.setStart(a.node, a.off); r.setEnd(b.node, b.off);
  return r;
}

// ---------- 讀寫 ----------
const chKey = (ref) => `${ref.book}.${ref.ch}`;
async function load(ref, force) {
  const k = chKey(ref);
  if (!force && cache.has(k)) return cache.get(k);
  let items = [];
  try { items = await chapterHighlights(ref.book, ref.ch); } catch {}
  cache.set(k, items);
  return items;
}
const itemsOf = (page, line) => {
  const vk = verseKey(page, line), id = lineId(line);
  return (cache.get(chKey(page._ref)) || []).filter(it => it.refs[0] === vk && it.line === id);
};
/** 這一行現在要畫哪些（長度對得上照位置；不一樣就用原文找） */
function shown(page, line, text = lineText(line)) {
  return itemsOf(page, line).map((it) => {
    const x = { id: it.id, s: it.s, e: it.e, c: it.c, t: it.t, a: it.a, n: it.note, it };
    if ((it.L == null || it.L === text.length) && x.e <= text.length) return x;
    const i = it.text ? text.indexOf(it.text) : -1;
    return i < 0 ? null : { ...x, s: i, e: i + it.text.length };
  }).filter(Boolean);
}
function unwrap(line) {
  const ms = line.querySelectorAll('mark.hlm');
  if (!ms.length) return;
  for (const m of ms) m.replaceWith(...m.childNodes);
  line.normalize();
}
function paintLine(page, line) {
  unwrap(line);
  const list = shown(page, line);
  if (!list.length) return;
  let pos = 0;
  for (const n of texts(line)) {
    const a0 = pos, len = n.data.length;
    pos += len;
    const segs = list.filter(x => x.s < a0 + len && x.e > a0).map(x => ({ x, a: Math.max(x.s, a0) - a0, b: Math.min(x.e, a0 + len) - a0 })).sort((p, q) => q.a - p.a);
    for (const { x, a, b } of segs) {
      const mid = n.splitText(a);
      mid.splitText(b - a);
      const m = document.createElement('mark');
      m.className = `hlm hlm-${x.t}`;
      m.dataset.c = x.c; m.dataset.hid = x.id;
      m.style.setProperty('--ha', String(x.a));
      if (x.n && x.e === a0 + b) m.dataset.note = '';
      mid.replaceWith(m); m.append(mid);
    }
  }
}
async function paintPage(page, force) {
  const ref = page?._ref;
  if (!ref || !page.querySelector('.verse')) return;
  const items = await load(ref, force);
  if (page._ref !== ref) return;
  const lines = new Set(items.map(it => `${it.refs[0].split('.')[2]}|${it.line}`));
  for (const line of page.querySelectorAll(LINES)) {
    const key = `${line.closest('.verse').dataset.v}|${lineId(line)}`;
    if (lines.has(key) || line.querySelector('mark.hlm')) paintLine(page, line);
  }
}
const paintAll = (force) => { for (const p of pager.children) paintPage(p, force); };

/** 改一行：新的區間清單 → 和舊的比對，寫入差異；可復原 */
async function commitLines(changes) {
  const puts = [], dels = [], before = [];
  const now = Date.now();
  for (const { page, line, list } of changes) {
    const text = lineText(line), vk = verseKey(page, line), id = lineId(line);
    const old = itemsOf(page, line);
    const oldById = new Map(old.map(it => [it.id, it]));
    const keep = new Set();
    for (const x of list) {
      const prev = oldById.get(x.id);
      const q = text.slice(x.s, x.e);
      const same = prev && prev.s === x.s && prev.e === x.e && prev.c === x.c && prev.t === x.t && prev.a === x.a && (prev.note || '') === (x.n || '') && prev.L === text.length;
      keep.add(x.id);
      if (same) continue;
      if (prev) before.push(prev);
      puts.push({ id: x.id, kind: 'highlight', refs: [vk], line: id, s: x.s, e: x.e, c: x.c, t: x.t, a: x.a, L: text.length, text: q,
        ...(x.n ? { note: x.n } : {}), color: null, created: prev?.created || now, updated: now });
    }
    for (const it of old) if (!keep.has(it.id)) { dels.push(it.id); before.push(it); }
    // 先更新快取（畫面立刻反應），再寫入
    const k = chKey(page._ref);
    const rest = (cache.get(k) || []).filter(it => !(it.refs[0] === vk && it.line === id));
    cache.set(k, [...rest, ...puts.filter(p => p.refs[0] === vk && p.line === id), ...old.filter(it => keep.has(it.id) && !puts.some(p => p.id === it.id))]);
    paintLine(page, line);
  }
  if (!puts.length && !dels.length) return;
  undoStack.push({ before, after: puts, removed: dels });
  if (undoStack.length > 80) undoStack.shift();
  redoStack.length = 0;
  await writeBatch(puts, dels);
  renderBar();
}
async function undo() {
  const op = undoStack.pop();
  if (!op) return;
  redoStack.push(op);
  const keep = new Set(op.before.map(x => x.id));
  await writeBatch(op.before, op.after.map(x => x.id).filter(id => !keep.has(id)));
  renderBar();
}
async function redo() {
  const op = redoStack.pop();
  if (!op) return;
  undoStack.push(op);
  const keep = new Set(op.after.map(x => x.id));
  await writeBatch(op.after, [...op.removed, ...op.before.map(x => x.id)].filter(id => !keep.has(id)));
  renderBar();
}
/** segs：[{ line, s, e }] */
function apply(segs, kind) {
  const page = curPage();
  segs = segs.filter(x => x.e > x.s);
  if (!segs.length || !page?._ref) return;
  commitLines(segs.map(({ line, s, e }) => {
    const cur = shown(page, line);
    return { page, line, list: kind === 'add' ? add(cur, { id: newId(), s, e, c: tool.c, t: tool.t, a: tool.a }) : cut(cur, s, e) };
  }));
}

// ---------- 劃過 ----------
let drag = null, suppressClick = 0, ghostRaf = 0;
function caret(x, y) {
  if (document.caretPositionFromPoint) { const c = document.caretPositionFromPoint(x, y); return c && { node: c.offsetNode, off: c.offset }; }
  if (document.caretRangeFromPoint) { const r = document.caretRangeFromPoint(x, y); return r && { node: r.startContainer, off: r.startOffset }; }
  return null;
}
function posAt(x, y) {
  const page = curPage();
  const c = caret(x, y);
  const host = c && (c.node.nodeType === 3 ? c.node.parentElement : c.node);
  const line = host?.closest?.('.orig, .tr');
  if (line && page.contains(line) && !host.closest(SKIP)) return { line, off: offsetOf(line, c.node, c.off) };
  const q = document.elementFromPoint(x, y)?.closest?.('.orig, .tr');
  if (!q || !page.contains(q)) return null;
  const r = q.getBoundingClientRect();
  return { line: q, off: y < r.top + r.height / 2 ? 0 : lineText(q).length };
}
function span(a, b) {
  const id = lineId(a.line);
  const list = [...curPage().querySelectorAll(LINES)].filter(l => lineId(l) === id); // 跨節只畫同一種行
  if (lineId(b.line) !== id) b = { line: b.line.closest('.verse').querySelector(a.line.classList.contains('orig') ? '.orig' : `.tr[data-ver="${CSS.escape(id)}"]`) || a.line, off: 0 };
  let ia = list.indexOf(a.line), ib = list.indexOf(b.line);
  if (ia < 0 || ib < 0) return [];
  if (ia > ib || (ia === ib && a.off > b.off)) { [a, b] = [b, a]; [ia, ib] = [ib, ia]; }
  const out = [];
  for (let i = ia; i <= ib; i++) out.push({ line: list[i], s: i === ia ? a.off : 0, e: i === ib ? b.off : lineText(list[i]).length });
  return out;
}
const locale = (line) => (document.documentElement.dataset.zh === 'hans' ? 'zh-Hans' : line.lang || 'zh-Hant');
const snapped = (segs) => (tool.snap ? segs.map(x => { const [s, e] = snap(lineText(x.line), x.s, x.e, locale(x.line)); return { ...x, s, e }; }) : segs);
const drawing = () => tool.open && (tool.mode === 'pen' || tool.mode === 'erase') && hooks.tab() === 'read';

function onDown(e) {
  if (!drawing() || (e.pointerType === 'mouse' && e.button !== 0)) return;
  if (!curPage()?.contains(e.target) || e.target.closest(SKIP) || !e.target.closest('.orig, .tr')) return;
  const pos = posAt(e.clientX, e.clientY);
  if (!pos) return;
  drag = { id: e.pointerId, a: pos, b: pos, x: e.clientX, y: e.clientY, moved: false };
  try { pager.setPointerCapture(e.pointerId); } catch {}
  if (e.pointerType === 'mouse') e.preventDefault();
}
function onMove(e) {
  if (!drag || e.pointerId !== drag.id) return;
  if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
  drag.moved = true;
  const pos = posAt(e.clientX, e.clientY);
  if (pos) drag.b = pos;
  if (!ghostRaf) ghostRaf = requestAnimationFrame(() => { ghostRaf = 0; ghost(); });
}
function onUp(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag;
  drag = null; ghost();
  suppressClick = Date.now() + 500;
  if (d.moved) { const segs = span(d.a, d.b); apply(tool.mode === 'pen' ? snapped(segs) : segs, tool.mode === 'pen' ? 'add' : 'erase'); return; }
  const { line, off } = d.a, text = lineText(line);
  if (!text.length) return;
  const o = Math.min(off, text.length - 1);
  const hit = hitAt(shown(curPage(), line), o);
  if (tool.mode === 'pen') {
    if (hit) { const m = line.querySelector(`mark.hlm[data-hid="${CSS.escape(hit.id)}"]`); if (m) showPop(m); return; } // 點已畫的＝編輯
    const [s, e2] = snap(text, o, o + 1, locale(line));
    apply([{ line, s, e: e2 }], 'add');
  } else if (hit) apply([{ line, s: hit.s, e: hit.e }], 'erase');
}
function onCancel(e) { if (drag && e.pointerId === drag.id) { drag = null; ghost(); } }
function ghost() {
  const layer = ui.ghost;
  layer.replaceChildren();
  if (!drag?.moved) return;
  let segs = span(drag.a, drag.b);
  if (tool.mode === 'pen') segs = snapped(segs);
  layer.dataset.mode = tool.mode;
  layer.style.setProperty('--hrgb', rgbOf(tool.c));
  let n = 0;
  for (const { line, s, e } of segs) {
    if (e <= s) continue;
    for (const r of domRange(line, s, e).getClientRects()) {
      if (r.width < 1 || ++n > 400) continue;
      const g = document.createElement('i');
      Object.assign(g.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
      layer.append(g);
    }
  }
}
// 畫的時候：點字不開字卡、點經文不選取；截圖模式：點經文＝選取那一節
function onClickCapture(e) {
  if (Date.now() < suppressClick) { e.preventDefault(); e.stopPropagation(); suppressClick = 0; return; }
  if (!tool.open || hooks.tab() !== 'read' || !curPage()?.contains(e.target)) return;
  if (e.target.closest('.vn')) return;
  if (drawing()) { e.stopPropagation(); return; }
  if (tool.mode === 'shot') {
    const v = e.target.closest('.verse');
    if (!v) return;
    e.preventDefault(); e.stopPropagation();
    v.querySelector('.vn')?.click();
  }
}

// ---------- 工具列 ----------
const selCount = () => curPage()?.querySelectorAll('.verse.sel').length || 0;
function btn(cls, ic, label, onclick, extra = {}) {
  return h(`button.hl-b.press${cls ? '.' + cls : ''}`, { type: 'button', 'aria-label': label, title: label, onclick, ...extra }, icon(ic, 'hl-ic'), h('span.hl-bt', label));
}
function build() {
  const fab = h('button#hl-fab.hl-fab.press', { type: 'button', 'aria-label': t('畫重點工具', 'Highlight tools'), 'aria-expanded': 'false', 'data-testid': 'hl-fab', hidden: true, onclick: () => openBar(true) },
    icon('pen', 'hl-fab-ic'), h('i.hl-fab-dot', { 'aria-hidden': 'true' }));
  const bar = h('section#hl-bar.hl-bar', { 'aria-label': t('畫重點工具列', 'Highlight toolbar'), 'data-testid': 'hl-bar', hidden: true });
  const ghostLayer = h('div.hl-ghost', { 'aria-hidden': 'true' });
  const pop = h('div.hl-pop', { role: 'dialog', 'aria-label': t('這筆重點', 'Highlight actions'), 'data-testid': 'hl-pop', hidden: true });
  const sheet = h('div.hl-sheet', { hidden: true });
  // inside #app (position: fixed = its own stacking context), so the z-indexes stack with the
  // app's layers: the pen button stays under the word card / picker instead of floating on top
  ($('#app') || document.body).append(ghostLayer, fab, bar, pop, sheet);
  ui = { fab, bar, ghost: ghostLayer, pop, sheet };
}
export function refreshHighlightLang() {
  if (!ui) return;
  ui.fab.setAttribute('aria-label', t('畫重點工具', 'Highlight tools'));
  ui.bar.setAttribute('aria-label', t('畫重點工具列', 'Highlight toolbar'));
  ui.pop.setAttribute('aria-label', t('這筆重點', 'Highlight actions'));
  renderBar();
}
function renderBar() {
  if (!ui) return;
  ui.fab.querySelector('.hl-fab-dot').dataset.c = tool.c;
  if (!tool.open) return;
  const en = isEn();
  const mode = (m, ic, label) => btn(tool.mode === m ? 'on' : '', ic, label, () => setMode(m), { 'aria-pressed': String(tool.mode === m), 'data-testid': `hl-${m}` });
  const rows = [h('div.hl-row.hl-tools',
    mode('pen', 'pen', t('畫筆', 'Pen')), mode('erase', 'eraser', t('橡皮擦', 'Eraser')), mode('shot', 'frame', t('截圖', 'Image')),
    btn('', 'undo', t('復原', 'Undo'), undo, { disabled: !undoStack.length, 'data-testid': 'hl-undo' }),
    btn('', 'redo', t('重做', 'Redo'), redo, { disabled: !redoStack.length }),
    btn('', 'save', t('儲存', 'Save'), saveNow, { 'data-testid': 'hl-save' }),
    btn('', 'notebook', t('筆記本', 'Notes'), () => { openBar(false); hooks.openNotebook(); }, { 'data-testid': 'hl-notebook' }),
    btn('', 'down', t('收起', 'Close'), () => openBar(false), { 'data-testid': 'hl-close' }))];
  if (tool.mode === 'pen') {
    rows.push(h('div.hl-row.hl-colors', { role: 'group', 'aria-label': t('顏色', 'Color') },
      COLORS.map(([k, zh, enL]) => h('button.hl-sw.press', { type: 'button', 'data-c': k, 'aria-label': en ? enL : zh, 'aria-pressed': String(tool.c === k), onclick: () => { tool.c = k; savePref(); renderBar(); } }))));
    rows.push(h('div.hl-row.hl-styles', { role: 'group', 'aria-label': t('筆觸', 'Style') },
      STYLES.map(([k, zh, enL]) => h('button.hl-st.press', { type: 'button', 'data-t': k, 'aria-pressed': String(tool.t === k), onclick: () => { tool.t = k; savePref(); renderBar(); } }, sample(k, en ? enL : zh)))));
    rows.push(h('div.hl-row.hl-opts',
      h('span.hl-lab', t('透明度', 'Opacity')),
      h('div.hl-alpha', { role: 'group', 'aria-label': t('透明度', 'Opacity') }, ALPHAS.map(a => h('button.press', { type: 'button', 'aria-pressed': String(tool.a === a), onclick: () => { tool.a = a; savePref(); renderBar(); } },
        h('i.hl-ab', { 'data-c': tool.c, 'data-a': String(a), 'aria-hidden': 'true' }), `${Math.round(a * 100)}%`))),
      h('button.hl-snap.press', { type: 'button', 'aria-pressed': String(tool.snap), 'data-testid': 'hl-snap', onclick: () => { tool.snap = !tool.snap; savePref(); renderBar(); } }, icon('check', 'hl-ic'), t('對齊詞語', 'Snap word'))));
  }
  if (tool.mode === 'shot') {
    const n = selCount();
    rows.push(h('div.hl-row.hl-shotrow',
      h('span.hl-count', { 'data-testid': 'hl-count' }, en ? `${n} selected` : `已選 ${n} 節`),
      h('button.hl-tx.press', { type: 'button', disabled: !n, onclick: () => $('#selbar [data-act="clear"]')?.click() }, t('全不選', 'Clear')),
      h('button.hl-go.press', { type: 'button', disabled: !n, 'data-testid': 'hl-make', onclick: () => $('#selbar [data-act="image"]')?.click() }, icon('frame', 'hl-ic'), t('產生圖片', 'Create Image'))));
  }
  rows.push(h('p.hl-hint', {
    pen: t('左右劃過經文＝畫重點（上下滑動照常捲動，左右滑不換章）；點一下＝標記那個詞，點已畫的重點可換色、加註記。', 'Swipe across text to highlight (scroll vertically as usual); tap a word to mark it, or tap an existing highlight to change color or add a note.'),
    erase: t('劃過要擦掉的部分；點一下擦掉整筆。', 'Swipe over a section to erase; tap once to remove the entire highlight.'),
    shot: t('點經文選取（可選多節），再按「產生圖片」：含書卷章節、經文、版本與出處，畫的重點也會一起畫進去。', 'Tap verses to select, then tap “Create Image” to generate a shareable image including your highlights.'),
  }[tool.mode]));
  ui.bar.replaceChildren(...rows);
  document.documentElement.style.setProperty('--hl-pad', `${Math.ceil(ui.bar.offsetHeight || 0)}px`);
}
function sample(t, label) {
  const m = h(`mark.hlm.hlm-${t}`, { 'data-c': tool.c }, label);
  m.style.setProperty('--ha', String(tool.a));
  return m;
}
function setMode(m) {
  tool.mode = m;
  if (m !== 'shot' && selCount()) $('#selbar [data-act="clear"]')?.click();
  classes(); renderBar();
}
function classes() {
  const on = tool.open && hooks.tab() === 'read';
  const b = document.body.classList;
  b.toggle('hl-open', on);
  b.toggle('hl-draw', on && (tool.mode === 'pen' || tool.mode === 'erase'));
  b.toggle('hl-shooting', on && tool.mode === 'shot');
}
function openBar(open) {
  tool.open = open && hooks.tab() === 'read';
  ui.bar.hidden = !tool.open;
  ui.fab.hidden = hooks.tab() !== 'read' || tool.open;
  ui.fab.setAttribute('aria-expanded', String(tool.open));
  hidePop();
  if (!tool.open && tool.mode === 'shot' && selCount()) $('#selbar [data-act="clear"]')?.click();
  classes();
  renderBar();
}
function saveNow() {
  const n = (cache.get(chKey(curPage()?._ref || {})) || []).length;
  navigator.storage?.persist?.().catch(() => {});
  toast(t(`已儲存在這個裝置：本章 ${n} 處重點（筆記本可看全部、匯出備份）`, `Saved on this device: ${n} highlights in this chapter (view all or export in Notes)`));
}

// ---------- 點已畫的重點：換色、註記、複製、刪除 ----------
function showPop(m) {
  const page = curPage(), line = m.closest('.orig, .tr');
  const x = line && shown(page, line).find(y => y.id === m.dataset.hid);
  if (!x) return;
  const edit = (fn) => commitLines([{ page, line, list: shown(page, line).map(y => (y.id === x.id ? fn({ ...y }) : y)) }]);
  const text = lineText(line).slice(x.s, x.e);
  const en = isEn();
  ui.pop.replaceChildren(
    h('div.hl-row.hl-colors', COLORS.map(([k, zh, enL]) => h('button.hl-sw.press', { type: 'button', 'data-c': k, 'aria-label': en ? enL : zh, 'aria-pressed': String(x.c === k), onclick: () => { edit(y => ({ ...y, c: k })); hidePop(); } }))),
    x.n ? h('p.hl-note-show', x.n) : null,
    h('div.hl-row.hl-pop-btns',
      btn('', 'edit', x.n ? t('改註記', 'Edit Note') : t('加註記', 'Add Note'), () => { hidePop(); noteEditor(x.n || '', (v) => edit(y => ({ ...y, n: v || undefined }))); }, { 'data-testid': 'hl-pop-note' }),
      btn('', 'copy', t('複製', 'Copy'), async () => { hidePop(); await copyText(`${text}\n—— ${refRangeLabel([verseKey(page, line)])}${en ? ` (${lineLabel(lineId(line))})` : `（${lineLabel(lineId(line))}）`}`); toast(t('已複製（附出處）', 'Copied with reference')); }),
      btn('', 'trash', t('刪除', 'Delete'), () => { hidePop(); apply([{ line, s: x.s, e: x.e }], 'erase'); }, { 'data-testid': 'hl-pop-del' })));
  ui.pop.hidden = false;
  const r = m.getBoundingClientRect(), ph = ui.pop.offsetHeight;
  ui.pop.style.top = `${r.bottom + 8 + ph < innerHeight - 80 ? r.bottom + 8 : Math.max(8, r.top - ph - 8)}px`;
  ui.pop.style.left = `${Math.max(8, Math.min(innerWidth - ui.pop.offsetWidth - 8, r.left))}px`;
}
const hidePop = () => { if (ui) ui.pop.hidden = true; };
export const lineLabel = (id) => (id === 'orig' ? t('原文', 'Original') : versionById(id)?.abbr || versionById(id)?.name || id);
/** 註記編輯（也給「書籤筆記」分頁用）：done(新註記) */
export function noteEditor(value, done) {
  const ta = h('textarea.hl-ta', { rows: '4', 'aria-label': t('註記', 'Note'), placeholder: t('寫下領受、禱告或要分享的話…', 'Write your enjoyment, prayer, or fellowship…'), 'data-testid': 'hl-note-ta' });
  ta.value = value;
  const close = () => { ui.sheet.hidden = true; };
  ui.sheet.replaceChildren(h('div.hl-sheet-in', { role: 'dialog', 'aria-label': t('註記', 'Note') },
    h('h2.hl-sheet-h', t('註記', 'Note')), ta,
    h('div.hl-sheet-btns',
      h('button.hl-go.press', { type: 'button', 'data-testid': 'hl-note-save', onclick: () => { done(ta.value.trim()); close(); } }, t('儲存', 'Save')),
      h('button.hl-tx.press', { type: 'button', onclick: close }, t('取消', 'Cancel')))));
  ui.sheet.hidden = false;
  ta.focus();
}
/** 「書籤筆記」分頁改註記：直接改那一筆 */
export async function editItemNote(it) {
  noteEditor(it.note || '', async (v) => {
    const o = { ...it, updated: Date.now() };
    if (v) o.note = v; else delete o.note;
    await writeBatch([o]);
  });
}

// ---------- 截圖：這一行的重點（js/reader.js 的經文截圖用） ----------
/** 第 n 節這一行（'orig' 或譯本 id）畫面上的文字與重點；沒有重點回傳 null */
export function lineMarks(n, id) {
  const page = curPage();
  const v = page?.querySelector(`.verse[data-v="${n}"]`);
  const line = v && (id === 'orig' ? v.querySelector('.orig') : v.querySelector(`.tr[data-ver="${CSS.escape(id)}"]`));
  if (!line) return null;
  const text = lineText(line);
  const list = shown(page, line, text);
  return list.length ? { text, marks: list.map(x => ({ s: x.s, e: x.e, rgb: rgbOf(x.c), a: x.a, t: x.t })) } : null;
}

// ---------- 對外 ----------
export function initHighlight(h0) {
  hooks = { ...hooks, ...h0 };
  build();
  pager.addEventListener('pointerdown', onDown);
  pager.addEventListener('pointermove', onMove);
  pager.addEventListener('pointerup', onUp);
  pager.addEventListener('pointercancel', onCancel);
  pager.addEventListener('lostpointercapture', onCancel);
  pager.addEventListener('click', onClickCapture, true);
  document.addEventListener('selectstart', (e) => { // 畫的時候不出現系統選字
    const t = e.target?.nodeType === 3 ? e.target.parentElement : e.target;
    if (drawing() && t?.closest?.('.orig, .tr')) e.preventDefault();
  });
  document.addEventListener('pointerdown', (e) => { if (!ui.pop.hidden && !ui.pop.contains(e.target)) hidePop(); }, true);
  addEventListener('keydown', (e) => {
    if (!tool.open || hooks.tab() !== 'read' || !(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z') return;
    e.preventDefault(); e.shiftKey ? redo() : undo();
  });
  // 章節畫好（三頁換內容）就畫上重點
  const mo = new MutationObserver((ms) => { for (const m of ms) if (m.type === 'childList') paintPage(m.target); });
  for (const p of pager.children) mo.observe(p, { childList: true });
  // 別處（書籤筆記分頁、匯入、復原）改了 → 重讀
  let t = 0;
  addEventListener('notes:changed', () => { clearTimeout(t); t = setTimeout(() => { cache.clear(); paintAll(true); }, 30); });
  // 截圖模式：已選幾節
  new MutationObserver(() => { if (tool.open && tool.mode === 'shot') renderBar(); }).observe($('#selbar .selcount'), { childList: true, characterData: true, subtree: true });
  setTab(hooks.tab());
}
/** main.js 換分頁時呼叫：只有讀經頁有浮動按鈕 */
export function setTab(name) {
  if (!ui) return;
  const read = name === 'read';
  if (!read && tool.open) openBar(false);
  ui.fab.hidden = !read || tool.open;
  renderBar();
  classes();
}
export const barOpen = () => tool.open;
