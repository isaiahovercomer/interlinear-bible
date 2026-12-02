// Original-language text editions, lexicons and morphology actually used by the data build.
// Verified against the STEPBible-Data file headers (commit 5de0a47) — see DATA_SOURCES.md §1, §2, §2a, §5c.
// Version names only (no licence text); everything is rendered with h() / textContent.
import { isEn, t } from './i18n.js';

export const EDITIONS = {
  grc: {
    label: '希臘文新約',
    labelEn: 'Greek New Testament',
    short: 'NA28',
    shortEn: 'NA28',
    name: 'Nestle-Aland 第 28 版（NA28）',
    nameEn: 'Nestle-Aland 28th Edition (NA28)',
    note: 'NA28 未收的少數經節（如羅 16:24）採 Scrivener 1894 公認經文（TR）',
    noteEn: 'A few verses not in NA28 (e.g. Rom. 16:24) use Scrivener 1894 Textus Receptus (TR)',
    via: 'STEPBible TAGNT',
    lex: 'Abbott-Smith 希臘文字典',
    lexEn: 'Abbott-Smith Greek Lexicon',
    lexShort: 'Abbott-Smith',
    lexVia: 'TBESG',
    morph: 'TAGNT 詞形',
    morphEn: 'TAGNT Morphology',
  },
  hbo: {
    label: '希伯來文舊約',
    labelEn: 'Hebrew Old Testament',
    short: '列寧格勒抄本',
    shortEn: 'Leningrad Codex',
    name: '列寧格勒抄本（Leningrad Codex）',
    nameEn: 'Leningrad Codex (WLC)',
    note: '依 WLC 4.20 與 BHS 校訂，採 Qere 讀法',
    noteEn: 'Edited from WLC 4.20 and BHS, using Qere readings',
    via: 'STEPBible TAHOT',
    lex: 'BDB 希伯來文字典（節本）',
    lexEn: 'Abridged BDB Hebrew Lexicon',
    lexShort: 'BDB',
    lexVia: 'TBESH',
    morph: 'ETCBC 詞形',
    morphEn: 'ETCBC Morphology',
  },
};
export const ZH_LEX = 'CBOL 中文 Strong 字典（信望愛）';
export const ZH_LEX_EN = 'CBOL Chinese Strong’s Lexicon (FHL)';
export const STRONG_SCHEME = 'Extended Strong 編號（STEPBible）';
export const STRONG_SCHEME_EN = 'Extended Strong’s Numbers (STEPBible)';

export const edFor = (lang) => {
  const e = EDITIONS[lang === 'hbo' ? 'hbo' : 'grc'];
  if (!isEn()) return e;
  return {
    ...e,
    label: e.labelEn,
    short: e.shortEn,
    name: e.nameEn,
    note: e.noteEn,
    lex: e.lexEn,
    morph: e.morphEn,
  };
};
export const zhLexText = () => t(ZH_LEX, ZH_LEX_EN);
export const strongSchemeText = () => t(STRONG_SCHEME, STRONG_SCHEME_EN);
/** One-line caption for a chapter's original text, e.g. 「原文：Nestle-Aland 第 28 版（NA28）」. */
export const chapterCaption = (lang) => t(`原文：${EDITIONS[lang === 'hbo' ? 'hbo' : 'grc'].name}`, `Original: ${EDITIONS[lang === 'hbo' ? 'hbo' : 'grc'].nameEn}`);
