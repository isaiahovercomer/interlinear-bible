// Word card content for the bottom sheet: peek / half / full sections.
import { edFor } from './editions.js';
import { sheet } from './sheet.js';
import { dictEntry, dictZhEntry, occurrences, normStrong, chapter, store, versionById, verseText, originalFor, morphZh, mainStrong, mainLemma, wordStrongs } from './data.js';
import { syntaxView } from './syntax.js';
import { enabledVersions } from './settings.js';
import { parseMorph } from './morph.js';
import { parseKey, parseRef, refShort } from './ref.js';
import { BOOK, BOOKS } from './books.js';
import { h } from './util.js';
import { plain as zhPlain } from './zh.js';
import { sayWord, canSpeak, onVoices } from './speech.js';
import { copyWithToast, shotAndShare, actButton, textOf, fileSafe } from './shot.js';
import { isEn, t } from './i18n.js';
import { analyzeEtymology, parseCbolStrongRefs } from './etymology.js';
import { fetchMinistryRefs, ministryFallbackLinks } from './ministry-links.js';

const HALF_N = 20;
const SHOT_WAIT_MS = 2500;
const KNOWN = { lemma: '原形', translit: '音譯', gloss: '簡義', def: '字義', strong: 'Strong', m: '詞類', pos: '詞性', derivation: '字源', kjv: 'KJV 譯法', zh: '中文', from: '查詢編號' };
const KNOWN_EN = { lemma: 'Lemma', translit: 'Transliteration', gloss: 'Gloss', def: 'Definition', strong: 'Strong’s', m: 'Part of Speech', pos: 'POS', derivation: 'Derivation', kjv: 'KJV Usage', zh: 'Chinese', from: 'Query Strong’s' };

// STEPBible book abbreviations used in lexicon <ref='Mat.5.43'> tags → OSIS ids.
const STEP = 'Gen Exo Lev Num Deu Jos Jdg Rut 1Sa 2Sa 1Ki 2Ki 1Ch 2Ch Ezr Neh Est Job Psa Pro Ecc Sng Isa Jer Lam Ezk Dan Hos Jol Amo Oba Jon Mic Nam Hab Zep Hag Zec Mal Mat Mrk Luk Jhn Act Rom 1Co 2Co Gal Eph Php Col 1Th 2Th 1Ti 2Ti Tit Phm Heb Jas 1Pe 2Pe 1Jn 2Jn 3Jn Jud Rev'.split(' ');
const STEP_OSIS = Object.fromEntries(STEP.map((a, i) => [a.toLowerCase(), BOOKS[i].id]));
function stepRef(attr) {
  const m = /^([1-3]?[A-Za-z]+)\.(\d+)\.(\d+)/.exec(attr || '');
  if (!m) return null;
  const book = STEP_OSIS[m[1].toLowerCase()] || parseRef(`${m[1]} ${m[2]}:${m[3]}`)?.book;
  return book ? `${book}.${m[2]}.${m[3]}` : null;
}

/** Lexicon HTML → safe DOM: keep b/i/br, turn <ref> into jump links, unwrap everything else. */
export function renderDef(html) {
  const src = String(html || '')
    .replace(/<ref='([^']*)'>/gi, (_, r) => `<a data-sref="${r.replace(/"/g, '')}">`)
    .replace(/<\/ref>/gi, '</a>')
    .replace(/__/g, '');
  const doc = new DOMParser().parseFromString(`<body>${src}</body>`, 'text/html');
  const frag = document.createDocumentFragment();
  const walk = (node, out) => {
    for (const n of node.childNodes) {
      if (n.nodeType === 3) { out.append(n.textContent); continue; }
      if (n.nodeType !== 1) continue;
      const tag = n.tagName.toLowerCase();
      if (tag === 'br') { out.append(document.createElement('br')); continue; }
      let el = null;
      if (tag === 'b' || tag === 'i') el = document.createElement(tag);
      else if (tag === 'a' && n.dataset.sref) {
        const key = stepRef(n.dataset.sref);
        if (key) { el = document.createElement('a'); el.href = '#' + key; el.dataset.ref = key; }
      }
      if (el) { walk(n, el); out.append(el); } else walk(n, out);
    }
  };
  walk(doc.body, frag);
  return frag;
}
const plain = (html) => String(html || '').replace(/<[^>]*>/g, '').replace(/__/g, '').trim();

/** CBOL plain text → safe DOM with clickable button.wc-sref[data-see] for Strong's references (no innerHTML). */
export function renderZhDef(text, defaultLetter = 'G') {
  const src = String(text || '');
  const frag = document.createDocumentFragment();
  const refs = parseCbolStrongRefs(src, defaultLetter);
  if (!refs.length) {
    frag.append(src);
    return frag;
  }
  let cursor = 0;
  for (const r of refs) {
    if (r.index > cursor) frag.append(src.slice(cursor, r.index));
    frag.append(h('button.wc-sref.press', { type: 'button', 'data-see': r.strong, title: r.strong }, r.raw));
    cursor = r.index + r.length;
  }
  if (cursor < src.length) frag.append(src.slice(cursor));
  return frag;
}

/** External dictionary URLs for a normalized Strong's number (e.g. G2889, H7225G). */
export function extLexUrls(s) {
  if (!s) return null;
  const letter = s[0] === 'H' ? 'H' : 'G';
  const num = parseInt(s.slice(1), 10);
  if (!num) return null;
  return {
    cbol: `https://bible.fhl.net/new/s.php?N=${letter === 'H' ? 1 : 0}&k=${num}`,
    biblehub: `https://biblehub.com/${letter === 'H' ? 'hebrew' : 'greek'}/${num}.htm`,
    blb: `https://www.blueletterbible.org/lexicon/${s.toLowerCase()}/kjv/${letter === 'H' ? 'wlc' : 'tr'}/0-1/`,
    step: `https://www.stepbible.org/?q=strong=${s}`,
  };
}

function extLink(href, label, cls = '') {
  const attrs = { href, target: '_blank', rel: 'noopener noreferrer' };
  return h(cls ? `a.${cls}` : 'a', attrs, label);
}

// 🔊 speaker icon in the app's line-icon style (stroke = currentColor)
function speakerIcon() {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of ['M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z', 'M15.5 9.5a3.5 3.5 0 0 1 0 5', 'M18 7a7 7 0 0 1 0 10']) {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', d);
    svg.append(p);
  }
  return svg;
}

/** 🔊 button; taps must not reach the sheet (no drag, no close). */
function sayButton(letter, getWord) {
  const lbl = t('播放發音', 'Play pronunciation');
  const btn = h('button.wc-say.press', { type: 'button', 'aria-label': lbl, title: lbl, 'data-letter': letter }, speakerIcon());
  for (const ev of ['pointerdown', 'touchstart']) btn.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
  btn.addEventListener('click', (e) => { e.stopPropagation(); sayWord(btn, getWord); });
  if (!canSpeak(letter)) { btn.hidden = true; onVoices(() => { btn.hidden = !canSpeak(letter); }); }
  return btn;
}

function clean(str) { return String(str || '').replace(/[.,;:·’'"“”«»()\[\]—!?¶׃׀]/g, '').replace(/־$/, ''); }

/** Render etymology analysis result into safe DOM nodes (no innerHTML). */
function renderEtymologyDom(etym, lang, en) {
  const nodes = [];
  if (etym.morphemes?.length) {
    nodes.push(h('p.wc-etym-sub', en ? 'Morphological Breakdown' : '構詞拆解'));
    const ul = h('ul.wc-etym-parts', etym.morphemes.map((m) => {
      const roleLbl = m.role === 'prefix'
        ? (en ? (m.kindEn || 'Prefix') : (m.kindZh || '字首'))
        : (m.role === 'root' ? (en ? 'Root' : '字根') : (en ? 'Morpheme' : '詞素'));
      const gloss = en ? (m.en || m.zh) : (m.zh || m.en);
      return h('li.wc-etym-part',
        h('span.wc-etym-role', roleLbl),
        m.display || m.form ? h('span.wc-etym-form', { lang }, m.display || m.form) : null,
        m.translit ? h('span.wc-etym-tr', m.translit) : null,
        gloss ? h('span.wc-etym-gloss', gloss) : null,
        m.strong ? h('button.chip.press', { type: 'button', 'data-see': m.strong }, m.strong) : null,
      );
    }));
    nodes.push(ul);
  }
  if (etym.flatChain?.length) {
    nodes.push(h('p.wc-etym-sub', en ? 'Derivation Chain' : '字源脈絡'));
    const ul = h('ul.wc-etym-chain', etym.flatChain.map((n) => {
      const gloss = en ? (n.glossEn || n.glossZh) : (n.glossZh || n.glossEn);
      return h(`li.wc-etym-node.depth-${n.depth}`,
        h('span.wc-etym-arrow', { 'aria-hidden': 'true' }, n.depth === 1 ? '←' : '↳'),
        h('button.chip.press', { type: 'button', 'data-see': n.strong }, n.strong),
        n.lemma ? h('span.wc-etym-form', { lang }, n.lemma) : null,
        n.translit ? h('span.wc-etym-tr', n.translit) : null,
        gloss ? h('span.wc-etym-gloss', gloss) : null,
      );
    }));
    nodes.push(ul);
  }
  if (etym.isPrimaryRoot) {
    nodes.push(h('p.wc-etym-primary',
      h('span.wc-etym-badge', en ? 'Primary Root' : '基本字根'),
      etym.lemma ? h('span.wc-etym-form', { lang }, etym.lemma) : null,
      etym.pos ? h('span.wc-etym-gloss', etym.pos) : null,
    ));
  }
  return nodes;
}

/** Plain text summary of etymology for copy / screenshot. */
function formatEtymologyLines(etym, en) {
  if (!etym) return [];
  const lines = [];
  if (etym.morphemes?.length) {
    lines.push(en ? 'Morphological Breakdown:' : '構詞拆解：');
    for (const m of etym.morphemes) {
      const roleLbl = m.role === 'prefix'
        ? (en ? (m.kindEn || 'Prefix') : (m.kindZh || '字首'))
        : (m.role === 'root' ? (en ? 'Root' : '字根') : (en ? 'Morpheme' : '詞素'));
      const gloss = en ? (m.en || m.zh) : (m.zh || m.en);
      const pieces = [
        `[${roleLbl}]`,
        m.display || m.form,
        m.translit ? `(${m.translit})` : '',
        gloss,
        m.strong || '',
      ].filter(Boolean);
      lines.push('  ' + pieces.join(' '));
    }
  }
  if (etym.flatChain?.length) {
    lines.push(en ? 'Derivation Chain:' : '字源脈絡：');
    for (const n of etym.flatChain) {
      const indent = n.depth > 1 ? '    ↳ ' : '  ← ';
      const gloss = en ? (n.glossEn || n.glossZh) : (n.glossZh || n.glossEn);
      const pieces = [n.strong, n.lemma, n.translit ? `(${n.translit})` : '', gloss].filter(Boolean);
      lines.push(indent + pieces.join(' '));
    }
  }
  if (etym.isPrimaryRoot) {
    const pieces = [en ? 'Primary Root' : '基本字根', etym.lemma, etym.pos].filter(Boolean);
    lines.push(pieces.join(' · '));
  }
  return lines;
}

export function openWordCard({ word, strong, surface, surfaceZh = '', refKey, onClose, onNavigate, focus, verse, wordIndex, onSyntaxWord }) {
  const s = normStrong(word ? mainStrong(word) : strong);
  const lang = s?.[0] === 'H' ? 'hbo' : 'grc';
  const letter = s?.[0] || 'G';
  const en = isEn();
  const urls = extLexUrls(s);
  const parseEl = h('span', word ? (en ? (letter === 'G' ? parseMorph(word.m) : (word.parse || word.m || '')) : (word.mz || word.parse || word.pz || (letter === 'G' ? parseMorph(word.m) : ''))) : '');
  if (!en && word?.m && !(word.mz || word.parse || word.pz)) morphZh(word.m, letter).then(z => { if (z) parseEl.textContent = z; });

  const lemmaEl = h('span.wc-lemma', { lang }, word ? mainLemma(word) : '');
  const trEl = h('span.wc-translit');
  const glossEl = h('p.wc-gloss', word?.g || '');
  const zhGlossEl = h('p.wc-gloss.wc-zh', { lang: 'zh-Hant', hidden: true });

  // 1) 字首・字根・字源 (.wc-etym)
  const etymBody = h('div.wc-etym-body');
  const etymSec = h('div.wc-etym', { hidden: true },
    h('h3', t('字首・字根・字源', 'Prefix · Root · Etymology')),
    etymBody,
  );

  // 2) 中文字義 CBOL (clickable FHL link + safe clickable Strong's refs)
  const zhDefEl = h('div.wc-zhdef.clamp', { lang: 'zh-Hant' });
  const cbolSrc = urls ? h('small.wc-src', extLink(urls.cbol, 'CBOL ↗')) : h('small.wc-src', 'CBOL');
  const zhSec = h('div.wc-zhsec', { hidden: true }, h('h3', t('中文字義', 'Chinese Definition'), cbolSrc), zhDefEl);

  // 3) 英文字義 STEPBible (clickable STEPBible link)
  const loadingText = t('載入中…', 'Loading…');
  const defEl = h('div.wc-def.clamp', loadingText);
  const defFull = h('div.wc-def');
  const ed = edFor(lang);
  const stepSrc = urls
    ? h('small.wc-src', extLink(urls.step, `${ed.lexShort} · STEPBible ↗`))
    : h('small.wc-src', ed.lexShort);

  // 4) 外部字典連結列 (.wc-extlinks)
  const extLinksEl = urls ? h('div.wc-extlinks', { role: 'navigation', 'aria-label': t('外部字典連結', 'External Lexicon Links') },
    extLink(urls.cbol, t('信望愛 CBOL ↗', 'FHL CBOL ↗')),
    extLink(urls.biblehub, 'BibleHub ↗'),
    extLink(urls.blb, 'Blue Letter Bible ↗'),
    extLink(urls.step, 'STEPBible ↗'),
  ) : null;

  // 5) 恢復本註解與生命讀經 (.wc-ministry)
  const [book, chs, vs] = String(refKey || '').split('.');
  const chNum = parseInt(chs, 10);
  const vNum = parseInt(vs, 10);
  const hasVerseRef = Boolean(book && BOOK[book] && Number.isFinite(chNum) && chNum > 0 && Number.isFinite(vNum) && vNum > 0);
  const ministryBody = h('div.wc-ministry-body', h('p.wc-ministry-loading', loadingText));
  const ministrySec = hasVerseRef ? h('div.wc-ministry',
    h('h3', t('恢復本註解與生命讀經', 'Recovery Version Notes & Life-study')),
    ministryBody,
  ) : null;

  // 6) 其他出處
  const countEl = h('small.wc-count');
  const listHalf = h('ol.wc-refs');
  const listFull = h('ol.wc-refs', { start: HALF_N + 1 });
  const entryEl = h('dl.wc-entry');
  const moreEl = h('p.wc-more');

  // multi-morpheme words (Hebrew prefixes / suffixes, Greek crasis): one chip per morpheme
  const parts = word ? wordStrongs(word) : [];
  const lemmas = String(word?.l || '').split('+');
  const morphs = parts.length > 1 ? h('div.wc-morphs', parts.map((x, i) => h('button.chip.press', { type: 'button', 'data-see': x, class: `chip press${x === s ? ' on' : ''}` },
    h('span', { lang }, lemmas[i] || ''), ' ', x))) : null;

  // full section: 字典 | 句法 tabs (句法 needs the verse's words)
  const canSyntax = !!(word && verse?.w && store.manifest?.syntax?.[lang === 'hbo' ? 'hbo' : 'grc']);
  const dictPane = h('div.wc-pane', { role: 'tabpanel', id: 'wc-pane-dict', 'aria-labelledby': 'wc-tab-dict' },
    h('div.wc-h-acts', h('h3', t('字典條目', 'Lexicon Entry')), h('span.wc-acts.wc-acts-full')), defFull, entryEl,
    h('h3.wc-all-h', t('全部出處', 'All Occurrences')), listFull);
  const synPane = h('div.wc-pane', { role: 'tabpanel', id: 'wc-pane-syn', 'aria-labelledby': 'wc-tab-syn', hidden: true });
  let synLoaded = false;
  const tabs = canSyntax ? h('div.wc-tabs', { role: 'tablist', 'aria-label': t('全屏內容', 'Full-screen panels') },
    h('button#wc-tab-dict.press', { type: 'button', role: 'tab', 'aria-selected': 'true', 'aria-controls': 'wc-pane-dict' }, t('字典', 'Lexicon')),
    h('button#wc-tab-syn.press', { type: 'button', role: 'tab', 'aria-selected': 'false', 'aria-controls': 'wc-pane-syn' }, t('句法', 'Syntax'))) : null;
  const selectTab = async (name) => {
    for (const b of tabs.children) b.setAttribute('aria-selected', String(b.id === `wc-tab-${name}`));
    dictPane.hidden = name !== 'dict';
    synPane.hidden = name !== 'syn';
    if (name === 'syn' && !synLoaded) {
      synLoaded = true;
      synPane.replaceChildren(h('p.hint', t('載入句法…', 'Loading syntax…')));
      synPane.replaceChildren(await syntaxView({ lang, book, ch: chNum, n: vNum, words: verse.w, focus: wordIndex, onWord: onSyntaxWord }));
      synPane.querySelector('.syn-leaf.on')?.scrollIntoView({ block: 'center' });
    }
    if (sheet.snap !== 'full') sheet.snapTo('full');
  };

  const headword = word ? clean(word.t) : (surface || '');
  const entryP = s ? dictEntry(s) : Promise.resolve(null);
  const zhP = s ? dictZhEntry(s).catch(() => null) : Promise.resolve(null);

  let entryData = null;
  let etymData = null;
  let ministryData = null;
  let refsData = [];

  const say = sayButton(letter, async () => {
    const e = await entryP.catch(() => null);
    return { letter, surface: headword, lemma: e?.lemma || lemmaEl.textContent, translit: e?.translit || e?.xlit || '' };
  });

  // 複製 / 截圖: full card content (including etymology, full zh/en defs, ministry excerpts, lexicon entry, occurrences)
  const refR = parseKey(refKey);
  const refLbl = refR ? refShort(refR) : '';
  const defText = () => textOf(defFull) || (zhPlain(defEl) === loadingText ? '' : textOf(defEl));
  const zhDefText = () => (zhSec.hidden ? '' : textOf(zhDefEl));
  const parseText = () => [parseEl.textContent, word?.m ? `(${word.m})` : ''].filter(Boolean).join(' ');

  const cardText = () => {
    const L = [[headword, s].filter(Boolean).join(en ? ' ' : '　')];
    const lem = lemmaEl.textContent, tr = trEl.textContent;
    if (lem || tr) L.push(en ? `Lemma: ${lem}${tr ? ` (${tr})` : ''}` : `原形：${lem}${tr ? `（${tr}）` : ''}`);
    if (parseText()) L.push(en ? `Morphology: ${parseText()}` : `詞性：${parseText()}`);
    if (!zhGlossEl.hidden && zhGlossEl.textContent) L.push(en ? `Chinese: ${zhGlossEl.textContent}` : `中文：${zhGlossEl.textContent}`);
    if (glossEl.textContent) L.push(en ? `Gloss: ${glossEl.textContent}` : `簡義：${glossEl.textContent}`);
    const etymLines = formatEtymologyLines(etymData, en);
    if (etymLines.length) L.push(`${t('字首・字根・字源', 'Prefix · Root · Etymology')}：\n${etymLines.join('\n')}`);
    if (zhDefText()) L.push(en ? `Chinese Definition: ${zhDefText()}` : `中文字義：${zhDefText()}`);
    if (defText()) L.push(en ? `Definition: ${defText()}` : `英文字義：${defText()}`);
    if (ministryData && (ministryData.notes?.length || ministryData.lifeStudy?.length)) {
      const mLines = [];
      for (const n of ministryData.notes || []) mLines.push(`${n.label}：${n.excerpt}`);
      for (const ls of ministryData.lifeStudy || []) mLines.push(`${ls.label}：${ls.excerpt}`);
      if (mLines.length) L.push(`${t('恢復本註解與生命讀經', 'Recovery Version Notes & Life-study')}：\n${mLines.join('\n')}`);
    }
    if (refLbl) L.push(en ? `Reference: ${refLbl}` : `出處：${refLbl}`);
    return L.join('\n');
  };

  const cardBlocks = () => {
    const rtl = lang === 'hbo' ? 'rtl' : null;
    const lem = lemmaEl.textContent, tr = trEl.textContent;
    const b = [
      { text: headword, size: 32, font: lang, dir: rtl, lh: 1.35 },
      { text: [s, tr].filter(Boolean).join(en ? ' · ' : '　'), size: 14, font: 'serif', weight: 600, color: 'accent' },
    ];
    if (lem && lem !== headword) b.push({ text: lem, size: 19, font: lang, dir: rtl, color: 'fg2' });
    if (parseText()) b.push({ text: parseText(), size: 14, color: 'fg2' });
    if (!zhGlossEl.hidden && zhGlossEl.textContent) b.push({ text: zhGlossEl.textContent, size: 17, weight: 600, gap: 8 });
    if (glossEl.textContent) b.push({ text: glossEl.textContent, size: 15, font: 'serif' });

    // 2) 字首・字根・字源
    const etymLines = formatEtymologyLines(etymData, en);
    if (etymLines.length) {
      b.push(
        { rule: true },
        { text: t('字首・字根・字源', 'Prefix · Root · Etymology'), size: 12, font: 'ui', weight: 600, color: 'muted' },
        { text: etymLines.join('\n'), size: 14, font: 'serif' },
      );
    }

    // 3) 中文字義 (CBOL) — full, no truncation
    if (zhDefText()) {
      b.push(
        { rule: true },
        { text: t('中文字義 (CBOL)', 'Chinese Definition (CBOL)'), size: 12, font: 'ui', weight: 600, color: 'muted' },
        { text: zhDefText(), size: 15 },
      );
    }

    // 4) 英文字義 (STEPBible) — full, no truncation
    if (defText()) {
      b.push(
        { rule: true },
        { text: t('英文字義 (STEPBible)', 'English Definition (STEPBible)'), size: 12, font: 'ui', weight: 600, color: 'muted' },
        { text: defText(), size: 14, font: 'serif' },
      );
    }

    // 5) 恢復本註解與生命讀經摘錄
    if (ministryData && (ministryData.notes?.length || ministryData.lifeStudy?.length)) {
      b.push(
        { rule: true },
        { text: t('恢復本註解與生命讀經', 'Recovery Version Notes & Life-study'), size: 12, font: 'ui', weight: 600, color: 'muted' },
      );
      for (const n of ministryData.notes || []) {
        b.push({ text: n.label, size: 13, font: 'ui', weight: 600, color: 'accent', gap: 6 });
        b.push({ text: n.excerpt, size: 14, gap: 2 });
      }
      for (const ls of ministryData.lifeStudy || []) {
        b.push({ text: ls.label, size: 13, font: 'ui', weight: 600, color: 'accent', gap: 6 });
        b.push({ text: ls.excerpt, size: 14, gap: 2 });
      }
    }

    // 6) 字典條目詳情
    if (entryData) {
      const kn = en ? KNOWN_EN : KNOWN;
      const rows = Object.entries(entryData)
        .filter(([k, v]) => v != null && v !== '' && typeof v !== 'object' && k !== 'def')
        .map(([k, v]) => `${kn[k] || k}${en ? ': ' : '：'}${v}`);
      if (entryData.see?.length > 1) rows.push(`${t('其他字義', 'Related Senses')}${en ? ': ' : '：'}${entryData.see.join(', ')}`);
      const info = store.manifest?.dict?.[s?.[0]];
      if (info?.name) rows.push(`${t('來源', 'Source')}${en ? ': ' : '：'}${info.name}`);
      if (rows.length) {
        b.push(
          { rule: true },
          { text: t('字典條目', 'Lexicon Entry'), size: 12, font: 'ui', weight: 600, color: 'muted' },
          { text: rows.join('\n'), size: 13, font: 'serif', color: 'fg2' },
        );
      }
    }

    // 7) 其他出處（總處數與前 20 筆摘要）
    if (refsData.length) {
      const top20 = refsData.slice(0, HALF_N).map(k => {
        const r = parseKey(k);
        return r ? refShort(r) : k;
      });
      const summary = top20.join(en ? ', ' : '、') + (refsData.length > HALF_N ? '…' : '');
      b.push(
        { rule: true },
        { text: en ? `Other Occurrences (${refsData.length} total)` : `其他出處（共 ${refsData.length} 處）`, size: 12, font: 'ui', weight: 600, color: 'muted' },
        { text: summary, size: 13, font: 'ui', color: 'fg2' },
      );
    }

    return b;
  };

  let etymP = Promise.resolve(null);
  let ministryP = Promise.resolve(null);
  let refsP = Promise.resolve([]);
  let shooting = false;

  const doCopy = () => copyWithToast(cardText());
  const doShot = async (btn) => {
    if (shooting || btn?.dataset.busy) return;
    shooting = true;
    try {
      await Promise.race([
        Promise.allSettled([entryP, zhP, etymP, ministryP, refsP]),
        new Promise((r) => setTimeout(r, SHOT_WAIT_MS)),
      ]);
      return await shotAndShare(btn, cardBlocks(), {
        footer: [refLbl, s].filter(Boolean).join(en ? ' · ' : '　'),
        name: `${fileSafe(s || headword)}${refLbl ? '_' + fileSafe(refLbl) : ''}.png`,
        title: [headword, s].filter(Boolean).join(' '),
        maxLines: Infinity,
      });
    } finally {
      shooting = false;
    }
  };
  const acts = () => [actButton('copy', doCopy), actButton('shot', doShot)];
  dictPane.querySelector('.wc-acts-full').append(...acts());

  const root = h('div.wc', { 'data-strong': s || '' },
    h('section.wc-peek',
      h('div.wc-top',
        h('span.wc-word', { lang, dir: lang === 'hbo' ? 'rtl' : null }, headword),
        say,
        s ? h('span.wc-strong', s) : null),
      h('div.wc-sub', lemmaEl, trEl, h('span.wc-acts', acts())),
      morphs,
      word?.m ? h('p.wc-parse', parseEl, h('code', word.m)) : null,
      zhGlossEl, glossEl),
    h('section.wc-half',
      etymSec,
      zhSec,
      h('h3', t('英文字義', 'English Definition'), stepSrc), defEl,
      h('p.wc-ed', [t(`經文 ${ed.short}`, `Text: ${ed.short}`), t(`字典 ${ed.lex}`, `Lexicon: ${ed.lex}`), ed.morph].join(' · ')),
      extLinksEl,
      ministrySec,
      h('h3', t('其他出處 ', 'Other Occurrences '), countEl), listHalf, moreEl),
    h('section.wc-full', tabs, dictPane, synPane),
  );
  tabs?.addEventListener('click', (e) => { const b = e.target.closest('[role=tab]'); if (b) selectTab(b.id.slice(7)); });
  tabs?.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const next = tabs.querySelector('[aria-selected=false]');
    next.focus(); selectTab(next.id.slice(7));
  });

  root.addEventListener('click', (e) => {
    const a = e.target.closest('[data-ref]');
    if (a) { e.preventDefault(); onNavigate?.(a.dataset.ref); }
    const see = e.target.closest('[data-see]');
    if (see && see.dataset.see !== s) openWordCard({ strong: see.dataset.see, refKey, onClose, onNavigate });
    if (e.target.closest('.wc-more button')) sheet.snapTo('full');
  });

  sheet.show(root, { at: 'peek', onClose, focus });

  // Load Recovery Version footnotes & Life-study excerpts (even if no Strong's, as long as verse ref exists)
  if (hasVerseRef && ministrySec) {
    ministryP = zhP.then((z) => fetchMinistryRefs({
      book,
      ch: chNum,
      v: vNum,
      strong: s || '',
      word: surfaceZh || '',
      gloss: z?.gloss || '',
    })).then((res) => {
      ministryData = res;
      const hasItems = (res.notes?.length || 0) + (res.lifeStudy?.length || 0) > 0;
      if (hasItems) {
        const list = h('div.wc-ministry-list');
        for (const n of res.notes || []) {
          list.append(h('div.wc-ministry-item',
            h('div.wc-ministry-head',
              h('span.wc-ministry-lbl', n.label),
              n.url ? extLink(n.url, t('閱讀註解 ↗', 'Read Note ↗'), 'wc-ministry-go') : null,
            ),
            h('p.wc-ministry-quote', n.excerpt),
          ));
        }
        for (const ls of res.lifeStudy || []) {
          list.append(h('div.wc-ministry-item',
            h('div.wc-ministry-head',
              h('span.wc-ministry-lbl', ls.label),
              ls.url ? extLink(ls.url, t('閱讀生命讀經 ↗', 'Read Life-study ↗'), 'wc-ministry-go') : null,
            ),
            h('p.wc-ministry-quote', ls.excerpt),
          ));
        }
        ministryBody.replaceChildren(list);
      } else {
        const fb = res.fallback || ministryFallbackLinks(book, chNum);
        ministryBody.replaceChildren(h('div.wc-ministry-fallback',
          fb.recoveryUrl ? extLink(fb.recoveryUrl, t('網上聖經恢復本（註解）↗', 'Online Recovery Version (Notes) ↗')) : null,
          fb.lifeStudyUrl ? extLink(fb.lifeStudyUrl, t('臺灣福音書房生命讀經 ↗', 'Taiwan Gospel Book Room Life-study ↗')) : null,
        ));
      }
      return res;
    }).catch(() => {
      const fb = ministryFallbackLinks(book, chNum);
      ministryBody.replaceChildren(h('div.wc-ministry-fallback',
        fb.recoveryUrl ? extLink(fb.recoveryUrl, t('網上聖經恢復本（註解）↗', 'Online Recovery Version (Notes) ↗')) : null,
        fb.lifeStudyUrl ? extLink(fb.lifeStudyUrl, t('臺灣福音書房生命讀經 ↗', 'Taiwan Gospel Book Room Life-study ↗')) : null,
      ));
      return null;
    });
  }

  if (!s) { defEl.textContent = t('這個字沒有 Strong 編號。', 'This word has no Strong’s number.'); return; }

  zhP.then((z) => {
    if (!z) return;
    zhGlossEl.hidden = false;
    zhGlossEl.textContent = [z.m, z.gloss].filter(Boolean).join('　');
    zhSec.hidden = false;
    zhDefEl.replaceChildren(renderZhDef(z.def || z.gloss || '', letter));
    requestAnimationFrame(() => zhDefEl.classList.toggle('cut', zhDefEl.scrollHeight > zhDefEl.clientHeight + 2));
    if (!lemmaEl.textContent && z.lemma) lemmaEl.textContent = z.lemma;
  }).catch(() => {});

  // Run prefix / root / etymology analysis once zhEntry & enEntry resolve
  etymP = Promise.all([zhP, entryP.catch(() => null)]).then(([z, e]) => analyzeEtymology({
    strong: s,
    lemma: (word ? mainLemma(word) : '') || z?.lemma || e?.lemma || '',
    zhEntry: z,
    enEntry: e,
    parts,
    lemmas,
    fetchZh: dictZhEntry,
    fetchEn: dictEntry,
  })).then((res) => {
    etymData = res;
    const nodes = renderEtymologyDom(res, lang, en);
    if (nodes.length) {
      etymBody.replaceChildren(...nodes);
      etymSec.hidden = false;
    }
    return res;
  }).catch(() => null);

  refsP = entryP.then((e) => {
    if (!e) { defEl.textContent = t('字典中找不到這個編號。', 'This Strong’s number was not found in the lexicon.'); return null; }
    entryData = e;
    if (!lemmaEl.textContent) lemmaEl.textContent = e.lemma || '';
    trEl.textContent = e.translit || e.xlit || '';
    const g1 = en ? (e.gloss || word?.g || e.gloss_zh || e.zh || '') : (e.gloss_zh || e.zh || e.gloss || word?.g || '');
    glossEl.textContent = word?.g && e.gloss && plain(word.g).toLowerCase() !== e.gloss.toLowerCase()
      ? (en ? `${e.gloss} (here: ${plain(word.g)})` : `${e.gloss}（此處：${plain(word.g)}）`)
      : g1;
    const def = e.def || e.definition;
    defEl.replaceChildren(def ? renderDef(def) : (g1 || t('（無）', '(None)')));
    defFull.replaceChildren(def ? renderDef(def) : '');
    requestAnimationFrame(() => defEl.classList.toggle('cut', defEl.scrollHeight > defEl.clientHeight + 2));
    const kn = en ? KNOWN_EN : KNOWN;
    entryEl.replaceChildren(...Object.entries(e).filter(([k, v]) => v != null && v !== '' && typeof v !== 'object' && k !== 'def')
      .flatMap(([k, v]) => [h('dt', kn[k] || k), h('dd', { lang: k === 'lemma' ? lang : null }, String(v))]));
    if (e.see?.length > 1) entryEl.append(h('dt', t('其他字義', 'Related Senses')), h('dd', e.see.map(x => h('button.chip.press', { type: 'button', 'data-see': x }, x))));
    const info = store.manifest?.dict?.[s[0]];
    if (info?.name) entryEl.append(h('dt', t('來源', 'Source')), h('dd', info.name));
    return e;
  }).then((e) => occurrences(s, e?.see)).then((refs) => {
    refsData = refs || [];
    countEl.textContent = en ? `${refsData.length} total` : `共 ${refsData.length} 處`;
    const mk = (k) => {
      const r = parseKey(k);
      if (!r) return null;
      const li = h('li', h('a', { href: '#' + k, 'data-ref': k, class: k === refKey ? 'here' : null }, h('b', refShort(r)), ' ', h('span.snip', '…')));
      li._key = k;
      io.observe(li);
      return li;
    };
    listHalf.replaceChildren(...refsData.slice(0, HALF_N).map(mk).filter(Boolean));
    for (const li of [...listHalf.children].slice(0, 6)) fillSnippet(li);
    if (refsData.length > HALF_N) {
      moreEl.replaceChildren(h('button.linkbtn.press', { type: 'button' }, en ? `Show all ${refsData.length} occurrences` : `顯示全部 ${refsData.length} 處`));
      listFull.replaceChildren(...refsData.slice(HALF_N).map(mk).filter(Boolean));
    } else {
      root.querySelector('.wc-all-h').textContent = refsData.length ? t('全部出處（已全部列在上方）', 'All Occurrences (all listed above)') : t('全部出處', 'All Occurrences');
    }
    if (!refsData.length) listHalf.replaceChildren(h('li.none', t('索引中沒有其他出處。', 'No other occurrences in index.')));
    return refsData;
  });
}

// Snippets load lazily as list items scroll into view.
const io = new IntersectionObserver((entries) => {
  for (const en of entries) {
    if (!en.isIntersecting) continue;
    io.unobserve(en.target);
    fillSnippet(en.target);
  }
}, { rootMargin: '200px' });

async function fillSnippet(li) {
  const r = parseKey(li._key);
  const snip = li.querySelector('.snip');
  if (!r || !snip) return;
  const first = enabledVersions(store.translations).find(x => x.on);
  const ver = (first && versionById(first.id)) || originalFor(BOOK[r.book].testament);
  try {
    const c = await chapter(ver.id, r.book, r.ch);
    const v = c?.verses?.find(x => x.n === r.v);
    const txt = verseText(v);
    snip.textContent = txt ? (txt.length > 42 ? txt.slice(0, 42) + '…' : txt) : '';
  } catch { snip.textContent = ''; }
}
