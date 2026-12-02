// Robinson morphology code → 繁體中文 / English morphology parse (NT).
// The pipeline may already ship a Chinese parse; parseMorph() is the fallback (and English parse).
import { isEn } from './i18n.js';

const POS = {
  N: '名詞', A: '形容詞', T: '冠詞', P: '人稱代名詞', R: '關係代名詞', C: '相互代名詞', D: '指示代名詞',
  K: '相關代名詞', I: '疑問代名詞', X: '不定代名詞', Q: '相關疑問代名詞', F: '反身代名詞', S: '所有格代名詞', V: '動詞',
};
const POS_EN = {
  N: 'Noun', A: 'Adjective', T: 'Article', P: 'Personal Pronoun', R: 'Relative Pronoun', C: 'Reciprocal Pronoun', D: 'Demonstrative Pronoun',
  K: 'Correlative Pronoun', I: 'Interrogative Pronoun', X: 'Indefinite Pronoun', Q: 'Correlative/Interrogative Pronoun', F: 'Reflexive Pronoun', S: 'Possessive Pronoun', V: 'Verb',
};
const WORD = {
  ADV: '副詞', CONJ: '連接詞', COND: '條件連接詞', PREP: '介系詞', PRT: '質詞', 'PRT-N': '否定質詞', 'PRT-I': '疑問質詞',
  INJ: '感嘆詞', HEB: '希伯來文音譯（不變格）', ARAM: '亞蘭文音譯（不變格）', 'ADV-N': '否定副詞', 'ADV-I': '疑問副詞',
  'CONJ-N': '否定連接詞', 'N-PRI': '專有名詞（不變格）', 'A-NUI': '數詞（不變格）', 'N-LI': '字母（不變格）', 'N-OI': '名詞（不變格）',
};
const WORD_EN = {
  ADV: 'Adverb', CONJ: 'Conjunction', COND: 'Conditional Conjunction', PREP: 'Preposition', PRT: 'Particle', 'PRT-N': 'Negative Particle', 'PRT-I': 'Interrogative Particle',
  INJ: 'Interjection', HEB: 'Hebrew Transliterated (Indeclinable)', ARAM: 'Aramaic Transliterated (Indeclinable)', 'ADV-N': 'Negative Adverb', 'ADV-I': 'Interrogative Adverb',
  'CONJ-N': 'Negative Conjunction', 'N-PRI': 'Proper Noun (Indeclinable)', 'A-NUI': 'Numeral (Indeclinable)', 'N-LI': 'Letter (Indeclinable)', 'N-OI': 'Noun (Indeclinable)',
};
const CASE = { N: '主格', G: '屬格', D: '與格', A: '受格', V: '呼格' };
const CASE_EN = { N: 'Nominative', G: 'Genitive', D: 'Dative', A: 'Accusative', V: 'Vocative' };
const NUM = { S: '單數', P: '複數' };
const NUM_EN = { S: 'Singular', P: 'Plural' };
const GEN = { M: '陽性', F: '陰性', N: '中性' };
const GEN_EN = { M: 'Masculine', F: 'Feminine', N: 'Neuter' };
const TENSE = { P: '現在', I: '未完成', F: '未來', A: '不定過去', R: '完成', L: '過去完成', X: '無時態' };
const TENSE_EN = { P: 'Present', I: 'Imperfect', F: 'Future', A: 'Aorist', R: 'Perfect', L: 'Pluperfect', X: 'No Tense' };
const VOICE = { A: '主動', M: '關身', P: '被動', E: '關身或被動', D: '關身異態', O: '被動異態', N: '關身或被動異態', Q: '不及物', X: '無語態' };
const VOICE_EN = { A: 'Active', M: 'Middle', P: 'Passive', E: 'Middle/Passive', D: 'Middle Deponent', O: 'Passive Deponent', N: 'Middle/Passive Deponent', Q: 'Intransitive', X: 'No Voice' };
const MOOD = { I: '直說語氣', S: '假設語氣', O: '祈願語氣', M: '命令語氣', N: '不定詞', P: '分詞', R: '命令式分詞' };
const MOOD_EN = { I: 'Indicative', S: 'Subjunctive', O: 'Optative', M: 'Imperative', N: 'Infinitive', P: 'Participle', R: 'Imperative Participle' };
const SUFFIX = {
  C: '比較級', S: '最高級', N: '否定', I: '疑問', P: '人名', L: '地名', T: '稱號', G: '族名', ATT: '阿提卡形', K: '縮合形', ABB: '縮寫', LI: '字母',
};
const SUFFIX_EN = {
  C: 'Comparative', S: 'Superlative', N: 'Negative', I: 'Interrogative', P: 'Person', L: 'Location', T: 'Title', G: 'Group', ATT: 'Attic', K: 'Crasis', ABB: 'Abbreviated', LI: 'Letter',
};

function cng(s, en) { // e.g. NSM / 2NS / ASF
  const out = [];
  let i = 0;
  if (/[123]/.test(s[0])) {
    out.push(en ? ['1st Person', '2nd Person', '3rd Person'][+s[0] - 1] : `第${'一二三'[+s[0] - 1]}人稱`);
    i = 1;
  }
  const C = en ? CASE_EN : CASE, N = en ? NUM_EN : NUM, G = en ? GEN_EN : GEN;
  if (C[s[i]]) out.push(C[s[i]]);
  if (N[s[i + 1]]) out.push(N[s[i + 1]]);
  if (G[s[i + 2]]) out.push(G[s[i + 2]]);
  return out;
}

export function parseMorph(code) {
  if (!code) return '';
  const en = isEn();
  const sep = en ? ' · ' : '・';
  const W = en ? WORD_EN : WORD, P = en ? POS_EN : POS, T = en ? TENSE_EN : TENSE, V = en ? VOICE_EN : VOICE, M = en ? MOOD_EN : MOOD, S = en ? SUFFIX_EN : SUFFIX, N = en ? NUM_EN : NUM;
  code = code.trim().toUpperCase();
  if (W[code]) return W[code];
  const parts = code.split('-');
  const head = parts[0];
  if (head === 'V') {
    const out = [en ? 'Verb' : '動詞'];
    let tvm = parts[1] || '';
    let second = '';
    if (tvm[0] === '2') { second = en ? '2nd ' : '第二'; tvm = tvm.slice(1); }
    if (T[tvm[0]]) out.push(en ? (second + T[tvm[0]]) : (second + T[tvm[0]] + '式'));
    if (V[tvm[1]]) out.push(V[tvm[1]]);
    if (M[tvm[2]]) out.push(M[tvm[2]]);
    const pn = parts[2];
    if (pn) {
      if (/^[123][SP]$/.test(pn)) out.push(en ? `${['1st', '2nd', '3rd'][+pn[0] - 1]} Person ${N[pn[1]]}` : `第${'一二三'[+pn[0] - 1]}人稱${N[pn[1]]}`);
      else out.push(...cng(pn, en));
    }
    for (const s of parts.slice(3)) if (S[s]) out.push(S[s]);
    return out.join(sep);
  }
  if (P[head]) {
    const out = [P[head]];
    if (parts[1]) {
      if (W[`${head}-${parts[1]}`]) return W[`${head}-${parts[1]}`];
      out.push(...cng(parts[1], en));
    }
    for (const s of parts.slice(2)) if (S[s]) out.push(S[s]);
    return out.join(sep);
  }
  if (W[head]) {
    const extra = parts.slice(1).map(s => S[s]).filter(Boolean);
    return [W[head], ...extra].join(sep);
  }
  return code;
}
