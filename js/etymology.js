// Pure Greek & Hebrew prefix / root / etymology recursive analyzer.
// No DOM or browser globals required — safe to import in both browser and Node tests.

/** Normalize Strong's number: G25 → G0025, H1a → H0001a */
export function normStrong(s) {
  const m = /^([GH])0*(\d+)([A-Za-z]?)$/i.exec(String(s || '').trim());
  return m ? m[1].toUpperCase() + m[2].padStart(4, '0') + m[3] : null;
}

/** Fold Greek text: strip accents/breathings, lowercase, final sigma → σ */
export function foldGreek(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/ς/g, 'σ')
    .replace(/[’'ʼ\-]/g, '');
}

/** Strip Hebrew vowel points (niqqud), cantillation marks, and punctuation */
export function stripHebrewPoints(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0591-\u05c7]/g, '')
    .replace(/[\/\-־\s]/g, '');
}

// ~33 common Greek prepositional, inseparable, and compounding prefixes (Traditional Chinese uses「藉著」).
export const GREEK_PREFIXES = [
  { id: 'pro', display: 'πρό-', forms: ['προ'], translit: 'pro-', strong: 'G4253', zh: '在…之前／預先', en: 'before / fore-' },
  { id: 'ana', display: 'ἀνά-', forms: ['ανα', 'αν'], translit: 'ana-', strong: 'G0303', zh: '向上／再', en: 'up / again' },
  { id: 'anti', display: 'ἀντί-', forms: ['αντι', 'αντ', 'ανθ'], translit: 'anti-', strong: 'G0473', zh: '相對／代替', en: 'against / instead of' },
  { id: 'apo', display: 'ἀπό-', forms: ['απο', 'απ', 'αφ'], translit: 'apo-', strong: 'G0575', zh: '離開／從…出來', en: 'away from / off' },
  { id: 'dia', display: 'διά-', forms: ['δια', 'δι'], translit: 'dia-', strong: 'G1223', zh: '穿過／藉著', en: 'through / by means of' },
  { id: 'eis', display: 'εἰς-', forms: ['εισ'], translit: 'eis-', strong: 'G1519', zh: '進入', en: 'into / unto' },
  { id: 'ek', display: 'ἐκ-/ἐξ-', forms: ['εκ', 'εξ'], translit: 'ek- / ex-', strong: 'G1537', zh: '出來／出於', en: 'out of / from' },
  { id: 'en', display: 'ἐν-', forms: ['εν', 'εμ', 'εγ', 'ελ'], translit: 'en-', strong: 'G1722', zh: '在…裡面', en: 'in / within' },
  { id: 'epi', display: 'ἐπί-', forms: ['επι', 'επ', 'εφ'], translit: 'epi-', strong: 'G1909', zh: '在…之上／向著', en: 'upon / over / toward' },
  { id: 'kata', display: 'κατά-', forms: ['κατα', 'κατ', 'καθ'], translit: 'kata-', strong: 'G2596', zh: '向下／照著', en: 'down / according to' },
  { id: 'meta', display: 'μετά-', forms: ['μετα', 'μετ', 'μεθ'], translit: 'meta-', strong: 'G3326', zh: '同／在…之後／轉變', en: 'with / after / change' },
  { id: 'para', display: 'παρά-', forms: ['παρα', 'παρ'], translit: 'para-', strong: 'G3844', zh: '在…旁邊', en: 'beside / alongside' },
  { id: 'peri', display: 'περί-', forms: ['περι'], translit: 'peri-', strong: 'G4012', zh: '周圍／關於', en: 'around / concerning' },
  { id: 'pros', display: 'πρός-', forms: ['προσ'], translit: 'pros-', strong: 'G4314', zh: '向著／附加', en: 'toward / in addition to' },
  { id: 'syn', display: 'σύν-', forms: ['συν', 'συμ', 'συγ', 'συλ', 'συσ', 'συ'], translit: 'syn-', strong: 'G4862', zh: '一同／聯合', en: 'together with / united' },
  { id: 'hyper', display: 'ὑπέρ-', forms: ['υπερ'], translit: 'hyper-', strong: 'G5228', zh: '超越／為著', en: 'over / beyond / on behalf of' },
  { id: 'hypo', display: 'ὑπό-', forms: ['υπο', 'υπ', 'υφ'], translit: 'hypo-', strong: 'G5259', zh: '在…之下', en: 'under / beneath' },
  { id: 'amphi', display: 'ἀμφί-', forms: ['αμφι', 'αμφ'], translit: 'amphi-', strong: 'G0297', zh: '兩旁／周圍', en: 'on both sides / around' },
  { id: 'a-priv', display: 'ἀ-/ἀν-', forms: ['αν', 'α'], translit: 'a- / an-', strong: null, zh: '否定／無', en: 'not / without (privative)' },
  { id: 'eu', display: 'εὐ-', forms: ['ευ'], translit: 'eu-', strong: 'G2095', zh: '善／美', en: 'good / well' },
  { id: 'dys', display: 'δυσ-', forms: ['δυσ'], translit: 'dys-', strong: null, zh: '困難／不良', en: 'hard / bad / ill' },
  { id: 'auto', display: 'αὐτο-', forms: ['αυτο', 'αυτ'], translit: 'auto-', strong: 'G0846', zh: '自己', en: 'self' },
  { id: 'pan', display: 'παν-/παντ-', forms: ['παντο', 'παντ', 'παν', 'παμ'], translit: 'pan- / pant-', strong: 'G3956', zh: '一切／全', en: 'all / every' },
  { id: 'poly', display: 'πολυ-', forms: ['πολυ'], translit: 'poly-', strong: 'G4183', zh: '多／豐富', en: 'many / much' },
  { id: 'pseudo', display: 'ψευδο-', forms: ['ψευδο', 'ψευδ'], translit: 'pseudo-', strong: 'G5571', zh: '假／偽', en: 'false / pseudo-' },
  { id: 'philo', display: 'φιλο-', forms: ['φιλο', 'φιλ'], translit: 'philo-', strong: 'G5384', zh: '愛', en: 'loving / friend of' },
  { id: 'theo', display: 'θεο-', forms: ['θεο', 'θε'], translit: 'theo-', strong: 'G2316', zh: '神', en: 'God / divine' },
  { id: 'archi', display: 'ἀρχι-', forms: ['αρχι', 'αρχ'], translit: 'archi-', strong: 'G0746', zh: '為首／首領', en: 'chief / first / ruler' },
  { id: 'homo', display: 'ὁμο-', forms: ['ομο', 'ομ'], translit: 'homo-', strong: 'G3674', zh: '相同', en: 'same / together' },
  { id: 'hetero', display: 'ἑτερο-', forms: ['ετερο', 'ετερ'], translit: 'hetero-', strong: 'G2087', zh: '另一種', en: 'other / different' },
  { id: 'allelo', display: 'ἀλληλο-', forms: ['αλληλο', 'αλληλ'], translit: 'allelo-', strong: 'G0240', zh: '彼此／互相', en: 'one another / mutual' },
  { id: 'kako', display: 'κακο-', forms: ['κακο', 'κακ'], translit: 'kako-', strong: 'G2556', zh: '惡／壞', en: 'evil / bad' },
  { id: 'agatho', display: 'ἀγαθο-', forms: ['αγαθο', 'αγαθ'], translit: 'agatho-', strong: 'G0018', zh: '良善', en: 'good' },
];

// 7 Hebrew inseparable prefixes / conjunction / definite article (Traditional Chinese uses「藉著」).
export const HEBREW_PREFIXES = [
  { strong: 'H9001', consonant: 'ב', display: 'בְּ-', translit: 'be-', zh: '在…裡面／藉著', en: 'in / with / by', kindZh: '不可分介系詞', kindEn: 'Inseparable preposition' },
  { strong: 'H9002', consonant: 'כ', display: 'כְּ-', translit: 'ke-', zh: '如／照著', en: 'like / as / according to', kindZh: '不可分介系詞', kindEn: 'Inseparable preposition' },
  { strong: 'H9003', consonant: 'ל', display: 'לְ-', translit: 'le-', zh: '向／給／為著', en: 'to / for / toward', kindZh: '不可分介系詞', kindEn: 'Inseparable preposition' },
  { strong: 'H9004', consonant: 'ה', display: 'הַ-', translit: 'ha-', zh: '這／那', en: 'the (definite article)', kindZh: '定冠詞', kindEn: 'Definite article' },
  { strong: 'H9005', consonant: 'מ', display: 'מִ-', translit: 'mi-', zh: '從／出於', en: 'from / out of', kindZh: '介系詞字首', kindEn: 'Preposition prefix' },
  { strong: 'H9006', consonant: 'ש', display: 'שֶׁ-', translit: 'she-', zh: '那…的', en: 'that / which / who', kindZh: '關係字首', kindEn: 'Relative prefix' },
  { strong: 'H9007', consonant: 'ו', display: 'וְ-', translit: 'we-', zh: '和／並', en: 'and / also', kindZh: '連接詞', kindEn: 'Conjunction' },
];

const GREEK_BY_STRONG = new Map(GREEK_PREFIXES.filter(p => p.strong).map(p => [p.strong, p]));
const GREEK_BY_FORM = new Map();
for (const p of GREEK_PREFIXES) {
  for (const f of p.forms) {
    // Prefer specific prepositions over bare 'αν' (a-priv vs ana-) when exact segment matches
    if (!GREEK_BY_FORM.has(f)) GREEK_BY_FORM.set(f, p);
  }
}

const HEBREW_BY_STRONG = new Map(HEBREW_PREFIXES.map(p => [p.strong, p]));
const HEBREW_BY_CONSONANT = new Map(HEBREW_PREFIXES.map(p => [p.consonant, p]));

/** Look up a Greek prefix by Strong's number (e.g. 'G4253'). */
export function greekPrefixByStrong(strong) {
  const s = normStrong(strong);
  return (s && GREEK_BY_STRONG.get(s.slice(0, 5))) || null;
}

/** Look up a Greek prefix by an isolated Greek segment (e.g. 'πρό' or 'ἀν'). */
export function greekPrefixBySegment(seg) {
  const folded = foldGreek(seg);
  if (!folded) return null;
  if (folded === 'αν') {
    // Distinguish ἀν- (alpha privative) from ἀνά- (ana-): in hyphenated forms, 'αν' before vowel is usually privative
    return GREEK_PREFIXES.find(p => p.id === 'a-priv') || GREEK_BY_FORM.get(folded);
  }
  return GREEK_BY_FORM.get(folded) || null;
}

/** Look up a Hebrew prefix by lemma consonant first (handles TAHOT vs CBOL H90xx numbering), then by Strong's code. */
export function hebrewPrefixFor({ strong, lemma } = {}) {
  const cons = stripHebrewPoints(lemma);
  if (cons && cons.length === 1 && HEBREW_BY_CONSONANT.has(cons)) {
    return HEBREW_BY_CONSONANT.get(cons);
  }
  const s = normStrong(strong);
  if (s && HEBREW_BY_STRONG.has(s.slice(0, 5))) {
    return HEBREW_BY_STRONG.get(s.slice(0, 5));
  }
  return null;
}

/**
 * Parse Strong's number references from CBOL Chinese definition text.
 * Matches explicit G/H numbers (e.g. G0025, H4057) and contextual bare numbers
 * after Chinese keywords (源自 4267、源自 4253 與 1097、從 1234、來自 1234、見 1234、參 1234、與 1097、+2596).
 * Avoids false positives on verse numbers (13:1), TDNT/TWOT numbers, or KJV counts.
 *
 * Returns an array of { strong, raw, index, length, kind } sorted by index.
 */
export function parseCbolStrongRefs(text, defaultLetter = 'G') {
  const src = String(text || '');
  if (!src) return [];
  const letter = String(defaultLetter || 'G').toUpperCase() === 'H' ? 'H' : 'G';
  const out = [];
  const occupied = [];

  const overlaps = (start, end) => occupied.some(([a, b]) => start < b && end > a);
  const addMatch = (start, end, raw, strong, kind) => {
    if (!strong || overlaps(start, end)) return;
    occupied.push([start, end]);
    out.push({ strong, raw, index: start, length: end - start, kind });
  };

  // 1. Contextual derivation / cross-reference chains, e.g.:
  //    "源自 4253 與 1097", "可能源自 2865 的字根", "從 1234", "來自 G0575", "見 1234", "參見 1234", "參 G5368"
  const chainRe = /(可能源自|源自|來自|從|由|參見|參考|見|參|比較|對照|相當於|與|和|及|\+)\s*([GH]?\d{1,5}[A-Za-z]?)(?![:\d])(?:\s*(?:與|和|及|、|,|，|\+)\s*([GH]?\d{1,5}[A-Za-z]?)(?![:\d]))*/g;
  for (const m of src.matchAll(chainRe)) {
    const kw = m[1];
    const kind = /^(可能源自|源自|來自|從|由)$/.test(kw) ? 'derivation' : 'ref';
    const full = m[0];
    const baseIdx = m.index;
    // Extract each number token inside this matched phrase
    const numRe = /[GH]?\d{1,5}[A-Za-z]?/g;
    for (const nm of full.matchAll(numRe)) {
      const token = nm[0];
      const numVal = parseInt(token.replace(/^[GH]/i, ''), 10);
      if (!numVal || numVal > 9999) continue;
      // Guard against verse references like "13:1" or "3:18" immediately following
      const absStart = baseIdx + nm.index;
      const absEnd = absStart + token.length;
      if (src[absEnd] === ':') continue;
      const withLetter = /^[GH]/i.test(token) ? token : letter + token;
      const strong = normStrong(withLetter);
      addMatch(absStart, absEnd, token, strong, kind);
    }
  }

  // 2. Any remaining explicit Strong's codes like G0025, H4057
  const explicitRe = /\b([GH]\d{1,5}[A-Za-z]?)\b/g;
  for (const m of src.matchAll(explicitRe)) {
    const token = m[1];
    const strong = normStrong(token);
    addMatch(m.index, m.index + token.length, token, strong, 'ref');
  }

  out.sort((a, b) => a.index - b.index);
  return out;
}

/**
 * Extract only parent derivation Strong's numbers from the etymology header of a CBOL definition.
 */
export function extractDerivationRefs(zhDef, defaultLetter = 'G', selfStrong = null) {
  const src = String(zhDef || '');
  if (!src) return [];
  // CBOL derivation is in the first line / before TDNT or TWOT or KJV block
  const header = src.split(/\r?\n/)[0].split(/;\s*(?:TDNT|TWOT)/i)[0];
  const selfBase = normStrong(selfStrong)?.slice(0, 5);
  const refs = parseCbolStrongRefs(header, defaultLetter);
  const seen = new Set();
  const parents = [];
  for (const r of refs) {
    if (r.kind !== 'derivation') continue;
    const base = r.strong.slice(0, 5);
    if (base === selfBase || seen.has(base)) continue;
    seen.add(base);
    parents.push(r.strong);
  }
  return parents;
}

/**
 * Extract hyphenated Greek headword from STEPBible dictEn.def (e.g. "<b>πρό-γνωσις</b>").
 */
export function extractHyphenatedGreek(enDef) {
  const src = String(enDef || '');
  if (!src) return null;
  const tagRe = /<(?:b|i)>([^<]{2,60})<\/(?:b|i)>/gi;
  for (const m of src.matchAll(tagRe)) {
    const inner = m[1].trim();
    if (inner.includes('-') && /[\u0370-\u03ff\u1f00-\u1fff]/.test(inner)) {
      // Take the first token if there are trailing commas or glosses
      const word = inner.split(/[,;\s]/)[0].trim();
      if (word.includes('-') && word.split('-').every(Boolean)) return word;
    }
  }
  return null;
}

/** Extract Strong's numbers from STEPBible enEntry.derivation (fallback if CBOL has none). */
function extractEnDerivationRefs(enEntry, defaultLetter, selfStrong) {
  const src = String(enEntry?.derivation || '');
  if (!src) return [];
  const selfBase = normStrong(selfStrong)?.slice(0, 5);
  const seen = new Set();
  const out = [];
  for (const m of src.matchAll(/\b([GH]0*\d+[A-Za-z]?)\b/gi)) {
    const s = normStrong(m[1]);
    if (!s) continue;
    const base = s.slice(0, 5);
    if (base === selfBase || seen.has(base)) continue;
    seen.add(base);
    out.push(s);
  }
  return out;
}

/**
 * Pure async etymology analyzer.
 *
 * @param {object} opts
 * @param {string} opts.strong - Strong's number (e.g. 'G4268', 'H7225G')
 * @param {string} [opts.lemma] - Headword lemma
 * @param {object|null} [opts.zhEntry] - CBOL entry for this word
 * @param {object|null} [opts.enEntry] - STEPBible entry for this word
 * @param {Array<string|{strong:string,lemma?:string}>} [opts.parts] - Multi-morpheme parts (e.g. Hebrew prefixes + root)
 * @param {string[]} [opts.lemmas] - Optional parallel array of lemmas matching string `parts`
 * @param {(s:string)=>Promise<object|null>} [opts.fetchZh] - Async loader for parent CBOL entries
 * @param {(s:string)=>Promise<object|null>} [opts.fetchEn] - Async loader for parent STEPBible entries
 * @param {number} [opts.maxDepth=2] - Max recursion depth for derivation chain
 */
export async function analyzeEtymology({
  strong,
  lemma = '',
  zhEntry = null,
  enEntry = null,
  parts = [],
  lemmas = [],
  fetchZh = null,
  fetchEn = null,
  maxDepth = 2,
} = {}) {
  const s = normStrong(strong);
  const letter = s ? s[0] : 'G';
  const lang = letter === 'H' ? 'hbo' : 'grc';
  const headLemma = lemma || zhEntry?.lemma || enEntry?.lemma || '';
  const pos = zhEntry?.m || enEntry?.m || enEntry?.pos || '';

  const safeFetchZh = async (code) => {
    if (!fetchZh || !code) return null;
    try { return await fetchZh(code); } catch { return null; }
  };
  const safeFetchEn = async (code) => {
    if (!fetchEn || !code) return null;
    try { return await fetchEn(code); } catch { return null; }
  };

  // 1. Recursive derivation chain (up to maxDepth = 2)
  const visited = new Set(s ? [s.slice(0, 5)] : []);

  async function buildParents(parentCodes, depth) {
    if (!parentCodes.length || depth > maxDepth) return [];
    const nodes = await Promise.all(parentCodes.map(async (code) => {
      const norm = normStrong(code);
      if (!norm) return null;
      const base = norm.slice(0, 5);
      if (visited.has(base)) return null;
      visited.add(base);

      const [z, e] = await Promise.all([safeFetchZh(norm), safeFetchEn(norm)]);
      const prefixInfo = lang === 'grc' ? greekPrefixByStrong(norm) : null;
      const nodeLemma = z?.lemma || e?.lemma || (prefixInfo ? prefixInfo.display.replace(/-$/, '') : '');
      const nodeTranslit = e?.translit || e?.xlit || z?.translit || (prefixInfo ? prefixInfo.translit.replace(/-$/, '') : '');
      const nodeGlossZh = z?.gloss || prefixInfo?.zh || '';
      const nodeGlossEn = e?.gloss || prefixInfo?.en || '';
      const nodePos = z?.m || e?.m || e?.pos || '';

      let subParents = [];
      if (depth < maxDepth) {
        let nextCodes = extractDerivationRefs(z?.def, norm[0], norm);
        if (!nextCodes.length) nextCodes = extractEnDerivationRefs(e, norm[0], norm);
        if (nextCodes.length) subParents = await buildParents(nextCodes, depth + 1);
      }

      return {
        depth,
        strong: norm,
        lemma: nodeLemma,
        translit: nodeTranslit,
        glossZh: nodeGlossZh,
        glossEn: nodeGlossEn,
        pos: nodePos,
        prefixInfo,
        parents: subParents,
      };
    }));
    return nodes.filter(Boolean);
  }

  let rootParentCodes = extractDerivationRefs(zhEntry?.def, letter, s);
  if (!rootParentCodes.length) rootParentCodes = extractEnDerivationRefs(enEntry, letter, s);
  const chain = await buildParents(rootParentCodes, 1);

  // Flatten chain into ordered layers for easy rendering / screenshot / copy
  const flatChain = [];
  const collectFlat = (nodes) => {
    for (const n of nodes) {
      flatChain.push(n);
      if (n.parents?.length) collectFlat(n.parents);
    }
  };
  collectFlat(chain);

  // 2. Morpheme & Prefix breakdown
  const morphemes = [];
  const prefixes = [];
  let hyphenated = null;

  if (lang === 'hbo' && Array.isArray(parts) && parts.length > 1) {
    // Multi-morpheme Hebrew word: list each morpheme's role
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      const pStrong = normStrong(typeof p === 'string' ? p : p?.strong);
      const pLemma = (typeof p === 'object' && p?.lemma) || lemmas[i] || '';
      const isMain = pStrong && s && pStrong === s;
      const hb = !isMain ? hebrewPrefixFor({ strong: pStrong, lemma: pLemma }) : null;
      if (hb) {
        prefixes.push(hb);
        morphemes.push({
          role: 'prefix',
          form: pLemma || hb.display,
          display: hb.display,
          translit: hb.translit,
          strong: pStrong || hb.strong,
          zh: hb.zh,
          en: hb.en,
          kindZh: hb.kindZh,
          kindEn: hb.kindEn,
        });
      } else {
        morphemes.push({
          role: isMain ? 'root' : 'morpheme',
          form: pLemma || (isMain ? headLemma : ''),
          display: pLemma || (isMain ? headLemma : (pStrong || '')),
          translit: isMain ? (enEntry?.translit || enEntry?.xlit || zhEntry?.translit || '') : '',
          strong: pStrong,
          zh: isMain ? (zhEntry?.gloss || '') : '',
          en: isMain ? (enEntry?.gloss || '') : '',
        });
      }
    }
  } else if (lang === 'grc') {
    // Check STEPBible hyphenated Greek form first (e.g. <b>πρό-γνωσις</b>)
    hyphenated = extractHyphenatedGreek(enEntry?.def);
    if (hyphenated) {
      const segs = hyphenated.split('-').filter(Boolean);
      let idx = 0;
      while (idx < segs.length - 1) {
        const hit = greekPrefixBySegment(segs[idx]);
        if (!hit) break;
        prefixes.push(hit);
        morphemes.push({
          role: 'prefix',
          form: segs[idx] + '-',
          display: hit.display,
          translit: hit.translit,
          strong: hit.strong,
          zh: hit.zh,
          en: hit.en,
        });
        idx++;
      }
      if (prefixes.length > 0) {
        const rest = segs.slice(idx).join('');
        // Try to match the root segment to a non-prefix node in flatChain
        const rootNode = flatChain.find(n => !n.prefixInfo && n.lemma) || null;
        morphemes.push({
          role: 'root',
          form: rest,
          display: rest,
          translit: rootNode?.translit || '',
          strong: rootNode?.strong || null,
          zh: rootNode?.glossZh || '',
          en: rootNode?.glossEn || '',
        });
      }
    }

    // If no hyphenated form yielded prefixes, infer from prefix Strong's numbers in derivation chain
    if (!prefixes.length && flatChain.length) {
      const seenPre = new Set();
      for (const n of flatChain) {
        if (n.prefixInfo && !seenPre.has(n.prefixInfo.id)) {
          seenPre.add(n.prefixInfo.id);
          prefixes.push(n.prefixInfo);
          morphemes.push({
            role: 'prefix',
            form: n.lemma ? n.lemma + '-' : n.prefixInfo.display,
            display: n.prefixInfo.display,
            translit: n.prefixInfo.translit,
            strong: n.prefixInfo.strong,
            zh: n.prefixInfo.zh,
            en: n.prefixInfo.en,
          });
        }
      }
      if (prefixes.length) {
        const rootNodes = flatChain.filter(n => !n.prefixInfo);
        // Prefer deepest non-prefix root (e.g. G1097 γινώσκω over intermediate G4267 προγινώσκω)
        const bestRoot = rootNodes.sort((a, b) => b.depth - a.depth)[0];
        if (bestRoot) {
          morphemes.push({
            role: 'root',
            form: bestRoot.lemma || bestRoot.strong,
            display: bestRoot.lemma || bestRoot.strong,
            translit: bestRoot.translit,
            strong: bestRoot.strong,
            zh: bestRoot.glossZh,
            en: bestRoot.glossEn,
          });
        }
      }
    }
  }

  const isPrimaryRoot = morphemes.length === 0 && chain.length === 0;

  return {
    strong: s,
    lang,
    lemma: headLemma,
    pos,
    isPrimaryRoot,
    hyphenated,
    morphemes,
    prefixes,
    chain,
    flatChain,
  };
}
