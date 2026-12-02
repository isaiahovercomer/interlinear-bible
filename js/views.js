// Settings view, about/licence page and bookmarks/notes list.
import { settings, update, THEMES, enabledVersions, secondLineId, setSecondLine } from './settings.js';
import { store, dictInfo, DATA_BASE } from './data.js';
import { h, $ } from './util.js';
import { icon } from './icons.js';
import { SHELL_VERSION } from './version.js';
import { replayTour } from './tour.js';
import { EDITIONS, edFor, zhLexText, strongSchemeText } from './editions.js';
import { isEn, t, getLang, setLang } from './i18n.js';

/** 「原文版本」 card: one block per language (edition, basis, lexicon, morphology). */
export function editionsCard() {
  const row = (k, v) => [h('dt', k), h('dd', v)];
  return h('div.ed-card', ...Object.keys(EDITIONS).map((lang) => {
    const e = edFor(lang);
    return h('section.ed-lang', { 'data-lang': lang },
      h('h3', e.label),
      h('p.ed-name', e.name),
      h('p.ed-note', e.note),
      h('dl.ed-rows',
        ...row(t('資料', 'Source'), e.via),
        ...row(t('字典', 'Lexicon'), isEn() ? `${e.lex} (${e.lexVia})` : `${e.lex}（${e.lexVia}）`),
        ...row(t('詞形', 'Morphology'), e.morph)));
  }),
  h('dl.ed-rows.ed-common', ...row(t('編號', 'Numbers'), strongSchemeText()), ...row(t('中文', 'Chinese'), zhLexText())));
}

// ---------- settings ----------
export function renderSettings() {
  const root = $('#settings-body');
  const en = isEn();
  const themeRow = h('div.seg', { role: 'radiogroup', 'aria-label': t('主題', 'Theme') },
    Object.entries(THEMES).map(([id, th]) => h('button.press', {
      type: 'button', role: 'radio', 'data-theme': id, 'aria-checked': String(settings.theme === id),
      onclick: () => { update({ theme: id }); renderSettings(); },
    }, h('i.sw', { style: `background:${th.color}` }), en ? th.labelEn : th.label)));

  // 繁體／簡體: labels stay in their own script (data-zh-skip)
  const zhRow = h('div.seg.zh-seg', { role: 'radiogroup', 'aria-label': t('中文字體', 'Chinese Script') },
    [['hant', '繁體'], ['hans', '简体']].map(([id, label]) => h('button.press', {
      type: 'button', role: 'radio', 'data-zh': id, 'data-zh-skip': '', 'aria-checked': String((settings.zh || 'hant') === id),
      onclick: () => { update({ zh: id }); renderSettings(); },
    }, label)));

  const uiLangRow = h('div.lang-seg', { role: 'radiogroup', 'aria-label': t('介面語言', 'Interface Language') },
    [['zh', '繁體中文'], ['en', 'English']].map(([id, label]) => h('button.press', {
      type: 'button', role: 'radio', 'data-ui-lang': id, 'data-zh-skip': '', 'aria-checked': String(getLang() === id),
      onclick: () => { setLang(id); },
    }, label)));

  const slider = (key, label, min, max, step, fmt) => {
    const out = h('output', fmt(settings[key]));
    const inp = h('input', { type: 'range', min, max, step, value: settings[key], 'aria-label': label, 'data-key': key });
    inp.addEventListener('input', () => { out.textContent = fmt(+inp.value); update({ [key]: +inp.value }); });
    return h('label.slider', h('span', label), inp, out);
  };

  const list = enabledVersions(store.translations);
  const second = secondLineId(store.translations);
  const verRows = h('ol.verlist', list.map((x, i) => {
    const v = store.translations.find(tr => tr.id === x.id);
    const save = (nl) => { update({ versions: nl }); renderSettings(); };
    const tm = v.testament.length === 1 ? (v.testament[0] === 'NT' ? t('新約', 'NT') : t('舊約', 'OT')) : null;
    return h('li', { 'data-ver': x.id },
      h('label.check', h('input', { type: 'checkbox', checked: x.on, onchange: (e) => save(list.map(y => y.id === x.id ? { ...y, on: e.target.checked } : y)) }),
        h('span.vname', h('span', v.name), h('small', [v.abbr, tm, v.tok ? t('可點字', 'Tappable') : null].filter(Boolean).join(' · ')))),
      h('span.ord',
        h('button.press', { type: 'button', 'aria-label': t(`${v.abbr} 上移`, `Move ${v.abbr} up`), disabled: i === 0, onclick: () => { const nl = [...list]; [nl[i - 1], nl[i]] = [nl[i], nl[i - 1]]; save(nl); } }, '↑'),
        h('button.press', { type: 'button', 'aria-label': t(`${v.abbr} 下移`, `Move ${v.abbr} down`), disabled: i === list.length - 1, onclick: () => { const nl = [...list]; [nl[i + 1], nl[i]] = [nl[i], nl[i + 1]]; save(nl); } }, '↓')));
  }));
  const secondRow = second ? (() => {
    const v = store.translations.find(tr => tr.id === second);
    const on = list.findIndex(x => x.id === second && x.on);
    return h('label.toggle',
      h('span',
        t(`顯示${v.abbr.replace(/本$/, '')}本第二行`, `Show ${v.name} as second line`),
        h('small', t(`在第一個譯本下方加一行${v.name}${v.tok ? '（可點字對照原文）' : ''}`, `Add ${v.name} below the first translation${v.tok ? ' (tappable words)' : ''}`))),
      h('input', { type: 'checkbox', role: 'switch', 'data-key': 'secondLine', checked: on >= 0, onchange: (e) => { setSecondLine(store.translations, e.target.checked); renderSettings(); } }));
  })() : null;

  const toggle = (key, label, desc) => h('label.toggle',
    h('span', label, h('small', desc)),
    h('input', { type: 'checkbox', role: 'switch', checked: !!settings[key], 'data-key': key, onchange: (e) => update({ [key]: e.target.checked }) }));

  root.replaceChildren(
    h('h2', t('外觀', 'Appearance')), themeRow,
    h('h2#set-lang', t('介面語言', 'Interface Language')), uiLangRow,
    h('h2#set-zh', t('繁體／簡體', 'Traditional / Simplified Chinese')), zhRow,
    h('p.set-note', t('切換經文、字典、書名和介面的中文字；搜尋時繁體、簡體都可以輸入。', 'Switch Chinese characters in Scripture, lexicon, book names, and Chinese UI; both Traditional and Simplified queries work in search.')),
    slider('fontSize', t('字級', 'Font Size'), 14, 28, 1, v => `${v}px`),
    slider('lineHeight', t('行距', 'Line Height'), 1.3, 2.4, 0.05, v => v.toFixed(2)),
    h('p.preview', h('span', { lang: 'grc' }, 'Οὕτως γὰρ ἠγάπησεν ὁ θεὸς τὸν κόσμον'), h('br'),
      en ? 'For God so loved the world that He gave His only begotten Son' : '神愛世人，甚至將他的獨生子賜給他們'),
    h('h2#set-editions', t('原文版本', 'Original Text Editions')), editionsCard(),
    h('h2', t('原文行', 'Original Line')),
    toggle('showStrong', t('小字 Strong 編號', 'Inline Strong’s Numbers'), t('在每個原文字下方顯示', 'Show below each original word')),
    toggle('showMorph', t('小字詞形', 'Inline Morphology'), t('在每個原文字下方顯示詞形代碼', 'Show morphology codes below each original word')),
    toggle('hebAccents', t('希伯來文重音符號', 'Hebrew Cantillation Accents'), t('關閉時只顯示子音和母音（cantillation 隱藏）', 'Hide cantillation marks and keep consonants and vowels')),
    toggle('syntaxIcons', t('顯示句法圖示', 'Show Syntax Tree Icons'), t('有句法資料的經節，在原文行末顯示小圖示，點一下打開句法圖', 'Show a small icon at the end of original lines with syntax data to open the syntax tree')),
    h('h2', t('譯本（勾選與排序）', 'Translations (Toggle & Order)')), secondRow, verRows,
    h('h2', t('其他', 'More')),
    h('button#tour-replay.row.press', { type: 'button', onclick: replayTour }, t('重新觀看使用教學', 'Replay Tutorial'), h('span', icon('next'))),
    h('button.row.press', { type: 'button', onclick: openAbout }, t('關於', 'About'), h('span', icon('next'))),
  );
}

// ---------- about / licences ----------
function openAbout() {
  const m = store.manifest || {};
  const panel = h('section.subpage', { role: 'dialog', 'aria-label': t('關於', 'About') },
    h('header.viewhead', h('button.linkbtn.press', { type: 'button', onclick: () => { panel.classList.remove('open'); setTimeout(() => panel.remove(), 320); } }, icon('back'), t('設定', 'Settings')), h('h1', t('關於', 'About'))),
    h('div.settings',
      h('p', t('原文對照聖經 PWA：新約希臘文、舊約希伯來文。讀過的章節會留在這台裝置，沒有網路時也能閱讀。', 'Interlinear Bible PWA: Greek New Testament and Hebrew Old Testament. Chapters you have read remain cached on this device for offline reading.')),
      h('h2', t('原文版本', 'Original Text Editions')), editionsCard(),
      h('h2', t('經文與資料', 'Scripture & Data')),
      h('ul.lic', store.versions.map(v => h('li',
        h('b', isEn() ? `${v.name} (${v.abbr})` : `${v.name}（${v.abbr}）`), h('small', ` ${v.lang}${v.size ? ` · ${(v.size / 1024 / 1024).toFixed(1)} MB` : ''}`)))),
      [...['G', 'H'].map(k => dictInfo(k)), ...['G', 'H'].map(k => m.dict_zh?.[k]), ...Object.values(m.syntax || {})].filter(d => d?.name)
        .filter((d, i, a) => a.findIndex(x => x.name === d.name) === i).map(d => h('div.lic', h('b', d.name))),
      m.fixture ? h('p.notice', t('目前載入的是開發用 fixture 資料。', 'Currently loaded with development fixture data.')) : null,
      h('h2', t('字型', 'Fonts')),
      h('p', t('IL Greek（Gentium Plus 子集）、IL Hebrew（Ezra SIL 子集）。中文使用系統襯線字型。', 'IL Greek (Gentium Plus subset), IL Hebrew (Ezra SIL subset), and system serif fonts for Chinese.')),
      h('h2', t('技術資訊', 'Technical Info')),
      h('p.small', t(`App 版本 ${SHELL_VERSION} · 資料目錄 ${DATA_BASE}`, `App Version ${SHELL_VERSION} · Data Directory ${DATA_BASE}`))));
  document.body.append(panel);
  requestAnimationFrame(() => requestAnimationFrame(() => panel.classList.add('open')));
}
