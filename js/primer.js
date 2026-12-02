// 原文入門 tab: a beginner's primer for Greek and Hebrew (docs/DESIGN.md §8).
// All text comes from js/primer-data.js and is set as text nodes (h() / textContent), never innerHTML.
// 🔊: the word card's pronunciation (js/speech.js: system voice first, else the on-device engine prompt).
import { GREEK, HEBREW, GREEK_EN, HEBREW_EN } from './primer-data.js';
import { sayWord } from './speech.js';
import { h, $ } from './util.js';
import { refLabel } from './ref.js';
import { edFor } from './editions.js';
import { copyWithToast, actButton } from './shot.js';
import { isEn, t } from './i18n.js';

const KEY = 'il.primer.lang';
let navigate = () => {};
let built = false;

export function initPrimer({ onNavigate }) { navigate = onNavigate; }

const G = (t) => h('span', { lang: 'grc' }, t);
const He = (t) => h('span', { lang: 'hbo', dir: 'rtl' }, t);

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

/** What to say: Greek → the word itself; Hebrew → pointed word (system voice) + STEP transliteration (engine). */
const wordG = (w) => () => ({ letter: 'G', surface: w, lemma: w });
const wordH = (heb, say) => () => ({ letter: 'H', surface: heb, lemma: heb, translit: say });

function sayBtn(label, getWord) {
  const b = h('button.pr-say.press', { type: 'button', 'aria-label': label, title: label }, speakerIcon());
  b.addEventListener('click', () => sayWord(b, getWord));
  return b;
}

function section(id, title, ...kids) {
  return h(`section#${id}.pr-sec`, { 'aria-labelledby': `${id}-h` }, h(`h2#${id}-h`, title), ...kids);
}
const p = (t) => h('p', t);
const list = (items, tag = 'ol') => h(tag, ...items.map(t => h('li', t)));
function table(rows, lang) {
  return h('dl.pr-rows', ...rows.flatMap(([a, b]) => [h('dt', { lang, dir: lang === 'hbo' ? 'rtl' : null }, a), h('dd', b)]));
}

// ---------- letters ----------
function greekLetter([up, lo, name, roman, tr, sound]) {
  const b = h('button.pr-letter.press', { type: 'button', 'aria-label': t(`${up} ${lo}，${roman}，音譯 ${tr}，${sound}。點一下聽名稱`, `${up} ${lo}, ${roman}, transliteration ${tr}, ${sound}. Tap to hear name`) },
    h('span.pr-glyph', { lang: 'grc', 'aria-hidden': 'true' }, `${up} ${lo}`),
    h('span.pr-name', { 'aria-hidden': 'true' }, roman),
    h('span.pr-tr', { 'aria-hidden': 'true' }, tr),
    h('span.pr-sound', { 'aria-hidden': 'true' }, sound));
  b.addEventListener('click', () => sayWord(b, wordG(name)));
  return b;
}
function hebrewLetter([glyph, fin, , roman, tr, sound, say, heb]) {
  const b = h('button.pr-letter.press', { type: 'button', 'aria-label': t(`${glyph}${fin ? `，字尾 ${fin}` : ''}，${roman}，音譯 ${tr}，${sound}。點一下聽名稱`, `${glyph}${fin ? `, final ${fin}` : ''}, ${roman}, transliteration ${tr}, ${sound}. Tap to hear name`) },
    h('span.pr-glyph', { lang: 'hbo', dir: 'rtl', 'aria-hidden': 'true' }, glyph),
    fin ? h('span.pr-final', { 'aria-hidden': 'true' }, t('字尾 ', 'Final '), h('span', { lang: 'hbo' }, fin)) : null,
    h('span.pr-name', { 'aria-hidden': 'true' }, roman),
    h('span.pr-tr', { 'aria-hidden': 'true' }, tr),
    h('span.pr-sound', { 'aria-hidden': 'true' }, sound));
  b.addEventListener('click', () => sayWord(b, wordH(heb, say)));
  return b;
}

// ---------- worked example ----------
function example(ex, lang) {
  const heb = lang === 'hbo';
  const words = ex.words.map((w) => h('li.pr-ex-word',
    h('div.pr-ex-head',
      h('span.pr-ex-w', { lang, dir: heb ? 'rtl' : null }, w.w),
      h('span.pr-ex-gloss', w.gloss),
      sayBtn(t(`播放 ${w.read}`, `Play ${w.read}`), heb ? wordH(w.w, w.say) : wordG(w.w))),
    h('p.pr-step', h('b', t('① 字母', '1. Letters')), heb ? t('（由右往左）', ' (right to left)') : ''),
    h('ol.pr-parts', { dir: heb ? 'rtl' : 'ltr' },
      ...w.parts.map(([g, tr]) => h('li', h('span.pr-part-g', { lang }, g), h('span.pr-part-t', { dir: 'ltr' }, tr)))),
    h('p.pr-step', h('b', t('② 音節', '2. Syllables'))),
    h('p.pr-syl', { lang, dir: heb ? 'rtl' : null }, w.syl.join(' · ')),
    h('p.pr-step', h('b', t('③ 讀音 ', '3. Reading ')), h('span.pr-read', w.read))));
  const go = h('button.pr-go.press', { type: 'button' }, t(`到${refLabel(ex.ref)} 讀經 →`, `Open ${refLabel(ex.ref)} →`));
  go.addEventListener('click', () => navigate(ex.ref));
  const copyTxt = () => [ex.words.map(w => w.w).join(' '), t(`讀作：${ex.whole}`, `Reading: ${ex.whole}`),
    ...ex.words.map(w => `${w.w}  ${w.read}  ${w.gloss}`), isEn() ? `${ex.label} “${ex.meaning}…”` : `${ex.label}「${ex.meaning}……」`].join('\n');
  return [
    h('div.pr-ex-acts', actButton('copy', () => copyWithToast(copyTxt()))),
    h('p.pr-ex-verse', { lang, dir: heb ? 'rtl' : null }, ex.words.map(w => w.w).join(' ')),
    h('p.pr-ex-mean', isEn() ? `${ex.label} “${ex.meaning}…” | Read as: ` : `${ex.label}「${ex.meaning}……」｜全句讀作：`, h('span.pr-read', ex.whole)),
    h('ol.pr-ex', ...words),
    go,
  ];
}

// ---------- quiz ----------
function quiz(letters, lang, glyphOf, optOf) {
  const box = h('div.pr-quiz');
  const live = h('p.pr-quiz-live', { role: 'status', 'aria-live': 'polite' });
  const score = h('p.pr-quiz-score');
  let right = 0, total = 0, answer = -1;
  const pick = (n, not) => { const s = new Set([not]); while (s.size < n + 1) s.add(Math.floor(Math.random() * letters.length)); s.delete(not); return [...s]; };
  function next() {
    answer = Math.floor(Math.random() * letters.length);
    const opts = [answer, ...pick(3, answer)].sort(() => Math.random() - 0.5);
    const card = h('div.pr-quiz-card', { lang, dir: lang === 'hbo' ? 'rtl' : null, 'data-key': String(answer), 'aria-label': t('這是哪個字母？', 'Which letter is this?') }, glyphOf(letters[answer]));
    const optsEl = h('div.pr-quiz-opts', { role: 'group', 'aria-label': t('選項', 'Choices') }, ...opts.map(k => {
      const b = h('button.pr-opt.press', { type: 'button', 'data-key': String(k) }, optOf(letters[k]));
      b.addEventListener('click', () => choose(b, k, optsEl));
      return b;
    }));
    const nextBtn = h('button.pr-next.press', { type: 'button', hidden: true }, t('下一題', 'Next'));
    nextBtn.addEventListener('click', () => { next(); box.querySelector('.pr-opt')?.focus(); });
    box.replaceChildren(card, optsEl, live, score, nextBtn);
    live.textContent = '';
    score.textContent = total ? t(`答對 ${right} / ${total}`, `Score ${right} / ${total}`) : t('點選這個字母的名稱', 'Tap the name of this letter');
  }
  function choose(b, k, optsEl) {
    if (optsEl.dataset.done) return;
    optsEl.dataset.done = '1';
    total++;
    const ok = k === answer;
    if (ok) right++;
    for (const o of optsEl.children) {
      o.disabled = true;
      if (+o.dataset.key === answer) o.classList.add('right');
    }
    if (!ok) b.classList.add('wrong');
    live.textContent = ok ? t('答對了！', 'Correct!') : t(`再想想：正確答案是 ${optOf(letters[answer])}`, `Not quite — the answer is ${optOf(letters[answer])}`);
    score.textContent = t(`答對 ${right} / ${total}`, `Score ${right} / ${total}`);
    const nb = box.querySelector('.pr-next');
    nb.hidden = false;
    nb.focus();
  }
  next();
  return box;
}

const edNote = (lang) => {
  const e = edFor(lang);
  return h('p.pr-ed', h('b', t(`本 App 的${e.label}`, `${e.label} in this app: `)), isEn() ? `${e.name}. ${e.note}.` : `${e.name}，${e.note}。`);
};

// ---------- the two languages ----------
function greekPage() {
  const en = isEn();
  const g = en ? GREEK_EN : GREEK;
  return [
    h('p.pr-intro', g.intro),
    edNote('grc'),
    section('pr-g-alpha', t('1. 字母表', '1. Alphabet'),
      p(t('大寫｜小寫，下面是名稱、音譯和讀音。點字母聽名稱。', 'Upper | lower case, with name, transliteration, and sound. Tap any letter to hear its name.')),
      h('div.pr-grid', ...g.letters.map(greekLetter))),
    section('pr-g-diph', t('2. 雙母音', '2. Diphthongs'),
      p(t('兩個母音連在一起唸成一個音：', 'Two vowels pronounced together as a single sound:')),
      h('dl.pr-rows', ...g.diphthongs.flatMap(([a, tr, s]) => [h('dt', { lang: 'grc' }, a), h('dd', h('i', tr), en ? '  ' : '　', s)]))),
    section('pr-g-marks', t('3. 讀音記號', '3. Reading Marks'),
      h('dl.pr-rows.pr-marks', ...g.marks.flatMap(([a, n, txt]) => [h('dt', { lang: 'grc' }, a), h('dd', h('b', n), en ? ': ' : '：', txt)])),
      h('p.hint', g.breathingNote)),
    section('pr-g-syl', t('4. 音節', '4. Syllables'), list(g.syllables)),
    section('pr-g-struct', t('5. 字的結構', '5. Word Structure'), ...g.structure.map(s => h('div.pr-card', h('h3', s.title), p(s.text), s.rows ? table(s.rows, 'grc') : null))),
    section('pr-g-ex', t('6. 實例：一步步拼讀', '6. Worked Example: Step-by-Step'), ...example(g.example, 'grc')),
    section('pr-g-quiz', t('7. 字母小測驗', '7. Alphabet Quiz'), quiz(g.letters, 'grc', (l) => `${l[0]} ${l[1]}`, (l) => (en ? `${l[3]} (${l[4]})` : `${l[3]}（${l[4]}）`))),
  ];
}

function hebrewPage() {
  const en = isEn();
  const x = en ? HEBREW_EN : HEBREW;
  return [
    h('p.pr-intro', x.intro),
    edNote('hbo'),
    section('pr-h-rtl', t('1. 由右往左', '1. Right to Left'), list(x.rtl, 'ul'),
      h('div.pr-rtl-demo', { 'aria-hidden': 'true' },
        h('span.pr-arrow', '←'), h('span', { lang: 'hbo', dir: 'rtl' }, 'בְּרֵאשִׁית בָּרָא אֱלֹהִים'), h('span.pr-arrow', t('開始', 'Start')))),
    section('pr-h-alpha', t('2. 子音字母', '2. Consonant Alphabet'),
      p(t('22 個子音，從右上開始讀。點字母聽名稱。', '22 consonants, read starting from top right. Tap any letter to hear its name.')),
      h('div.pr-grid.pr-grid-he', { dir: 'rtl' }, ...x.letters.map(hebrewLetter)),
      h('p.hint', x.finals),
      h('h3', t('容易看錯的字母', 'Look-Alike Letters')),
      table(x.lookalikes, 'hbo')),
    section('pr-h-dagesh', t('3. 字母中的點（dagesh）', '3. Dot Inside Letters (Dagesh)'), ...x.dagesh.map(d => h('div.pr-card', h('h3', d.title), p(d.text)))),
    section('pr-h-vowels', t('4. 母音記號（niqqud）', '4. Vowel Points (Niqqud)'),
      p(t('用 מ（m）示範位置；表中由上到下依 a、e、i、o、u 五類排列。', 'Shown on מ (m) to illustrate placement, grouped by a, e, i, o, u.')),
      h('div.pr-vtable', { role: 'table', 'aria-label': t('希伯來文母音表', 'Hebrew vowel table') },
        h('div.pr-vrow.pr-vhead', { role: 'row' }, ...(en ? ['Mark', 'Name', 'Length', 'Sound'] : ['記號', '名稱', '長短', '讀音']).map(txt => h('span', { role: 'columnheader' }, txt))),
        ...x.vowels.map(([m, n, , len, tr, s]) => h('div.pr-vrow', { role: 'row' },
          h('span.pr-vm', { role: 'cell', lang: 'hbo', dir: 'rtl' }, m),
          h('span', { role: 'cell' }, n),
          h('span', { role: 'cell' }, len),
          h('span', { role: 'cell' }, h('i', tr), ' ', s)))),
      h('p.hint', x.vowelNote),
      h('div.pr-card', h('h3', t('Shewa ְ：唸或不唸？', 'Shewa ְ: Vocal or Silent?')),
        p(x.shewa.note),
        h('p', h('b', t('要唸（有聲）：', 'Pronounced (Vocal):'))), list(x.shewa.vocal, 'ul'),
        h('p', h('b', t('不唸（無聲）：', 'Not pronounced (Silent):'))), list(x.shewa.silent, 'ul'))),
    section('pr-h-more', t('5. 其他記號', '5. Other Marks'), ...x.more.map(m => h('div.pr-card', h('h3', m.title),
      m.sample ? h('p.pr-sample', { lang: 'hbo', dir: 'rtl' }, m.sample) : null, p(m.text)))),
    section('pr-h-syl', t('6. 音節', '6. Syllables'), list(x.syllables)),
    section('pr-h-struct', t('7. 字的結構', '7. Word Structure'), ...x.structure.map(s => h('div.pr-card', h('h3', s.title), p(s.text), s.rows ? table(s.rows, 'hbo') : null))),
    section('pr-h-ex', t('8. 實例：一步步拼讀', '8. Worked Example: Step-by-Step'), ...example(x.example, 'hbo')),
    section('pr-h-quiz', t('9. 字母小測驗', '9. Alphabet Quiz'), quiz(x.letters, 'hbo', (l) => l[0].split(' ')[0], (l) => (en ? `${l[3]} (${l[4]})` : `${l[3]}（${l[4]}）`))),
  ];
}

const PAGES = {
  grc: { label: () => t('希臘文', 'Greek'), native: 'Ἑλληνικά', build: greekPage },
  hbo: { label: () => t('希伯來文', 'Hebrew'), native: 'עברית', build: hebrewPage },
};

function show(lang) {
  for (const [k, pg] of Object.entries(PAGES)) {
    const on = k === lang;
    pg.tab.setAttribute('aria-selected', String(on));
    pg.tab.tabIndex = on ? 0 : -1;
    pg.panel.hidden = !on;
  }
  try { localStorage.setItem(KEY, lang); } catch {}
}

/** Build once (on first visit to the tab); later visits keep scroll position and quiz state. */
export function renderPrimer() {
  if (built) return;
  built = true;
  const root = $('#primer-body');
  const tabs = h('div.pr-switch', { role: 'tablist', 'aria-label': t('選擇語言', 'Choose language') });
  const panels = [];
  for (const [k, pg] of Object.entries(PAGES)) {
    pg.tab = h(`button#pr-tab-${k}.press`, { type: 'button', role: 'tab', 'aria-controls': `pr-panel-${k}`, 'data-lang': k },
      h('span', pg.label()), h('span.pr-native', { lang: k, dir: k === 'hbo' ? 'rtl' : null }, pg.native));
    pg.tab.addEventListener('click', () => show(k));
    pg.panel = h(`div#pr-panel-${k}.pr-panel`, { role: 'tabpanel', 'aria-labelledby': `pr-tab-${k}`, tabindex: '0' }, ...pg.build());
    tabs.append(pg.tab);
    panels.push(pg.panel);
  }
  tabs.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const k = $('[aria-selected="true"]', tabs)?.dataset.lang === 'grc' ? 'hbo' : 'grc';
    show(k);
    PAGES[k].tab.focus();
  });
  root.replaceChildren(tabs, ...panels);
  let lang = 'grc';
  try { if (localStorage.getItem(KEY) === 'hbo') lang = 'hbo'; } catch {}
  show(lang);
}

export function refreshPrimerLang() {
  if (!built) return;
  built = false;
  renderPrimer();
}
