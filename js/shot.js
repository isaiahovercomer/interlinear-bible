// One-tap copy + share-as-image (截圖) for the word card, verses and primer examples.
// Images are drawn on a <canvas> by hand (no library): text only (fillText), themed from the
// current CSS custom properties, RTL lines for Hebrew. Share = Web Share API with files when the
// browser can share PNGs (Android / iOS), else the PNG is downloaded.
import { h, toast, copyText } from './util.js';
import { out as zhOut } from './zh.js'; // 簡體 setting: copies and images follow it
import { t } from './i18n.js';

const APP_ZH = '原文對照聖經';
const APP_EN = 'Interlinear Bible';
const appTitle = () => t(APP_ZH, APP_EN);
const W = 360, PAD = 22, SCALE = 3, MAX_LINES = 400, MAX_CANVAS_H = 16000;
const CJK = '\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF\u3000-\u303F';
const TOKEN = new RegExp(`\\n|[${CJK}]|\\s+|[^\\s${CJK}]+`, 'g');

/** Copy `text`, toast 「已複製」 (or a hint when no clipboard is available). */
export async function copyWithToast(text) {
  let ok = false;
  try { ok = await copyText(zhOut(text)); } catch { ok = false; }
  toast(ok ? t('已複製', 'Copied') : t('無法複製，請長按文字自行選取', 'Unable to copy. Long-press to select text manually.'));
  return ok;
}

/** Element text with <br> / block boundaries as newlines (definitions are rendered DOM). */
export function textOf(el) {
  if (!el) return '';
  let out = '';
  const walk = (n) => {
    for (const c of n.childNodes) {
      if (c.nodeType === 3) out += c.textContent;
      else if (c.nodeType === 1) {
        if (c.tagName === 'BR') { out += '\n'; continue; }
        walk(c);
        if (/^(P|DIV|LI|DD|H\d)$/.test(c.tagName)) out += '\n';
      }
    }
  };
  walk(el);
  return out.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

function theme() {
  const cs = getComputedStyle(document.documentElement);
  const v = (k, d) => cs.getPropertyValue(k).trim() || d;
  return {
    bg: v('--card', '#FFFDF8'), fg: v('--fg', '#2F3343'), fg2: v('--fg2', '#4A4F63'), muted: v('--muted', '#67645F'),
    accent: v('--accent', '#8A6431'), line: v('--line', '#E4DCCC'), logo: v('--logo', '#9C733D'),
    chrome: v('--chrome', '#2F3343'), chromeFg: v('--chrome-accent', '#D9A466'),
    fonts: { grc: v('--greek', 'serif'), hbo: v('--hebrew', 'serif'), zh: v('--serif-zh', 'serif'), serif: v('--serif', 'serif'), ui: v('--ui', 'sans-serif') },
  };
}

function wrap(ctx, text, maxW) {
  const fits = (x) => ctx.measureText(x).width <= maxW;
  const lines = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    for (const tok of para.match(TOKEN) || []) {
      if (/^\s+$/.test(tok)) { if (line) line += ' '; continue; }
      if (fits(line + tok)) { line += tok; continue; }
      if (line.trim()) { lines.push(line.trimEnd()); line = ''; }
      if (fits(tok)) { line = tok; continue; }
      for (const ch of tok) { // a single token wider than the line: break it by characters
        if (line && !fits(line + ch)) { lines.push(line); line = ''; }
        line += ch;
      }
    }
    lines.push(line.trimEnd());
  }
  return lines;
}

// 有畫重點的行（block.marks = [{s, e, rgb, a, t}]，js/highlight.js）：記住每個字的位置，才畫得出重點
const MTOK = new RegExp(`[${CJK}]|\\s+|[^\\s${CJK}]+`, 'g');
const NO_LINE_START = /^[，。、；：？！」』）》〉】,.;:!?)\]”’…—]/;
function wrapMarked(ctx, text, maxW) {
  const lines = [];
  let line = [], x = 0;
  for (const m of String(text).matchAll(MTOK)) {
    const t = m[0], blank = /^\s+$/.test(t), w = ctx.measureText(t).width;
    if (x + w > maxW && line.length) {
      if (blank) { lines.push(line); line = []; x = 0; continue; }
      if (!NO_LINE_START.test(t)) { lines.push(line); line = []; x = 0; }
    }
    if (!line.length && blank) continue;
    line.push({ t, s: m.index, e: m.index + t.length, x, w });
    x += w;
  }
  if (line.length) lines.push(line);
  return lines;
}
/** 一行裡每筆重點的範圍（從行首量起的 x0–x1） */
function markRuns(ctx, units, marks) {
  const out = [];
  for (const mk of marks) {
    let x0 = Infinity, x1 = -Infinity;
    for (const u of units) {
      if (u.e <= mk.s || u.s >= mk.e || /^\s+$/.test(u.t)) continue;
      const a = Math.max(mk.s, u.s) - u.s, b = Math.min(mk.e, u.e) - u.s;
      x0 = Math.min(x0, u.x + (a ? ctx.measureText(u.t.slice(0, a)).width : 0));
      x1 = Math.max(x1, u.x + (b < u.t.length ? ctx.measureText(u.t.slice(0, b)).width : u.w));
    }
    if (x1 > x0) out.push({ x0, x1, mk });
  }
  return out;
}
function drawMark(ctx, r, left, base, size, rtl, right) {
  const a = rtl ? right - r.x1 : left + r.x0, w = r.x1 - r.x0, rgb = r.mk.rgb.split(' ').join(',');
  if (r.mk.t === 'marker' || r.mk.t === 'half') {
    ctx.fillStyle = `rgba(${rgb},${r.mk.a})`;
    if (r.mk.t === 'marker') ctx.fillRect(a - 1, base - size * 0.92, w + 2, size * 1.22);
    else ctx.fillRect(a - 1, base - size * 0.32, w + 2, size * 0.58);
    return;
  }
  ctx.strokeStyle = `rgba(${rgb},.9)`;
  ctx.lineWidth = r.mk.t === 'under' ? 2.2 : 1.5;
  ctx.beginPath();
  const y = base + size * 0.24;
  if (r.mk.t === 'under') { ctx.moveTo(a, y); ctx.lineTo(a + w, y); }
  else for (let x = 0; x <= w; x += 1) ctx.lineTo(a + x, y + Math.sin(x / 6 * Math.PI) * 1.5);
  ctx.stroke();
}

let logoImg = null;
function logo() {
  if (!logoImg) logoImg = new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = 'icons/in-christ.svg'; });
  return logoImg;
}

/**
 * Draw blocks into a PNG-ready canvas.
 * block: { text, size=15, font='zh'|'grc'|'hbo'|'serif'|'ui', weight, color='fg'|'fg2'|'muted'|'accent', dir, gap, lh, maxLines }
 *        { rule: true }
 */
export async function renderShot(blocks, { footer = '', maxLines = MAX_LINES } = {}) {
  blocks = blocks.map(b => (b && typeof b.text === 'string' ? { ...b, text: zhOut(b.text) } : b));
  footer = zhOut(footer);
  const t = theme();
  const font = (b) => `${b.weight || 400} ${b.size || 15}px ${t.fonts[b.font || 'zh']}`;
  try { await Promise.all(blocks.filter(b => b.text).map(b => document.fonts.load(font(b), b.text.slice(0, 200)))); } catch {}
  const probe = document.createElement('canvas').getContext('2d');
  const inner = W - PAD * 2;
  let y = PAD + 40, budget = maxLines == null ? MAX_LINES : maxLines;
  const ops = [];
  for (const b of blocks) {
    if (b.rule) { y += 6; ops.push({ rule: true, y }); y += 10; continue; }
    if (!b.text || budget <= 0) continue;
    probe.font = font(b);
    probe.direction = b.dir === 'rtl' ? 'rtl' : 'ltr';
    if (b.marks?.length) { // 有重點：逐字排版，記住位置
      let ml = wrapMarked(probe, b.text, inner);
      const cap = Math.min(b.maxLines || Infinity, budget);
      if (ml.length > cap) ml = ml.slice(0, cap);
      if (Number.isFinite(budget)) budget -= ml.length;
      const lh = Math.round((b.size || 15) * (b.lh || 1.6));
      y += b.gap ?? 4;
      for (const u of ml) { ops.push({ b, text: u.map(x => x.t).join('').trimEnd(), y: y + Math.round(lh * 0.75), runs: markRuns(probe, u, b.marks) }); y += lh; }
      continue;
    }
    let lines = wrap(probe, b.text, inner);
    const cap = Math.min(b.maxLines || Infinity, budget);
    if (lines.length > cap) { lines = lines.slice(0, cap); lines[cap - 1] = lines[cap - 1].replace(/.{0,2}$/u, '…'); }
    if (Number.isFinite(budget)) budget -= lines.length;
    const lh = Math.round((b.size || 15) * (b.lh || 1.6));
    y += b.gap ?? 4;
    for (const l of lines) { ops.push({ b, text: l, y: y + Math.round(lh * 0.75) }); y += lh; }
  }
  const H = y + PAD + 34;
  let scale = SCALE;
  if (H * scale > MAX_CANVAS_H) scale = 2;
  if (H * scale > MAX_CANVAS_H) scale = 1.5;
  if (H * scale > MAX_CANVAS_H) scale = Math.max(1, MAX_CANVAS_H / H);
  const c = document.createElement('canvas');
  c.width = Math.round(W * scale); c.height = Math.min(MAX_CANVAS_H, Math.ceil(H * scale));
  const ctx = c.getContext('2d');
  ctx.scale(scale, scale);
  ctx.fillStyle = t.bg; ctx.fillRect(0, 0, W, H);
  // header band: app name in gold on navy (the app's chrome colours)
  ctx.fillStyle = t.chrome; ctx.fillRect(0, 0, W, 34);
  ctx.fillStyle = t.chromeFg; ctx.font = `600 13px ${t.fonts.ui}`; ctx.textBaseline = 'alphabetic';
  const img = await logo();
  if (img) { try { ctx.drawImage(img, PAD, 6, 22, 22); } catch {} }
  ctx.fillText(zhOut(appTitle()), PAD + (img ? 30 : 0), 22);
  for (const o of ops) {
    if (o.rule) { ctx.fillStyle = t.line; ctx.fillRect(PAD, o.y, inner, 1); continue; }
    ctx.font = font(o.b);
    const rtl = o.b.dir === 'rtl';
    for (const r of o.runs || []) drawMark(ctx, r, PAD, o.y, o.b.size || 15, rtl, W - PAD);
    ctx.fillStyle = t[o.b.color || 'fg'] || t.fg;
    ctx.direction = rtl ? 'rtl' : 'ltr';
    ctx.textAlign = rtl ? 'right' : 'left';
    ctx.fillText(o.text, rtl ? W - PAD : PAD, o.y);
  }
  ctx.direction = 'ltr'; ctx.textAlign = 'left';
  ctx.fillStyle = t.line; ctx.fillRect(PAD, H - PAD - 22, inner, 1);
  ctx.fillStyle = t.muted; ctx.font = `12px ${t.fonts.ui}`;
  ctx.fillText(footer, PAD, H - PAD - 4);
  ctx.textAlign = 'right'; ctx.fillStyle = t.logo;
  ctx.fillText(zhOut(appTitle()), W - PAD, H - PAD - 4);
  return c;
}

const toBlob = (c) => new Promise((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('toBlob'))), 'image/png'));

/** Share a canvas as PNG (Web Share with files), else download it. Returns 'shared' | 'cancel' | 'download'. */
export async function shareCanvas(canvas, name, title) {
  name = zhOut(name); title = zhOut(title);
  const blob = await toBlob(canvas);
  const file = typeof File === 'function' ? new File([blob], name, { type: 'image/png' }) : null;
  if (file && navigator.canShare?.({ files: [file] }) && navigator.share) {
    try { await navigator.share({ files: [file], title }); return 'shared'; } catch (e) { if (e?.name === 'AbortError') return 'cancel'; }
  }
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: name, hidden: true });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  toast(t('已儲存圖片', 'Image saved'));
  return 'download';
}

/** Render + share with a busy state on the button. */
export async function shotAndShare(btn, blocks, { footer, name, title, maxLines }) {
  if (btn?.dataset.busy) return;
  if (btn) btn.dataset.busy = '1';
  try { return await shareCanvas(await renderShot(blocks, { footer, maxLines }), name, title); }
  catch { toast(t('無法產生圖片', 'Unable to generate image')); return null; }
  finally { if (btn) delete btn.dataset.busy; }
}

/** Safe file name piece (book abbr / Strong / ref). */
export const fileSafe = (s) => String(s || '').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 40);

// ---- line icons (stroke = currentColor), in the app's icon style ----
const ICONS = {
  copy: ['M9 9h10v11H9z', 'M5 15V4h10'],
  shot: ['M4 8h3l2-3h6l2 3h3v11H4z', 'M12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z'],
};
export function icon(name) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true');
  for (const d of ICONS[name]) { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); svg.append(p); }
  return svg;
}
/** Small pill button「複製」/「截圖」; taps do not reach the sheet drag. */
export function actButton(kind, onClick, cls = '') {
  const label = kind === 'copy' ? t('複製', 'Copy') : t('截圖', 'Image');
  const b = h(`button.act-btn.press${cls ? '.' + cls : ''}`, { type: 'button', 'data-act': kind, 'aria-label': kind === 'copy' ? t('複製文字', 'Copy text') : t('截圖分享', 'Share image') }, icon(kind), h('span', label));
  for (const t of ['pointerdown', 'touchstart']) b.addEventListener(t, (e) => e.stopPropagation(), { passive: true });
  b.addEventListener('click', (e) => { e.stopPropagation(); onClick(b); });
  return b;
}
