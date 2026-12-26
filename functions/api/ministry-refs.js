// Cloudflare Pages Function: GET /api/ministry-refs
// Queries official recoveryversion.com.tw footnotes API and line.twgbr.org/life-study/ pages
// with 7-day edge caching (caches.default), extracting only 1-3 relevant original-language sentences.

const CACHE_TTL_SEC = 60 * 60 * 24 * 7; // 7 days
const API_CLIENT_TTL_SEC = 60 * 60 * 24; // 1 day
const MAX_EXCERPT_CHARS = 180;
const FETCH_TIMEOUT_MS = 5500;

// 66 canonical books: [osis, bookNo, zhFull, zhAbbr, chapters, lifeStudyMessages]
const BOOK_ROWS = [
  // OT (1-39)
  ['Gen', 1, '創世記', '創', 50, 120],
  ['Exod', 2, '出埃及記', '出', 40, 185],
  ['Lev', 3, '利未記', '利', 27, 64],
  ['Num', 4, '民數記', '民', 36, 53],
  ['Deut', 5, '申命記', '申', 34, 30],
  ['Josh', 6, '約書亞記', '書', 24, 15],
  ['Judg', 7, '士師記', '士', 21, 10],
  ['Ruth', 8, '路得記', '得', 4, 8],
  ['1Sam', 9, '撒母耳記上', '撒上', 31, 20],
  ['2Sam', 10, '撒母耳記下', '撒下', 24, 18],
  ['1Kgs', 11, '列王紀上', '王上', 22, 14],
  ['2Kgs', 12, '列王紀下', '王下', 25, 9],
  ['1Chr', 13, '歷代志上', '代上', 29, 8],
  ['2Chr', 14, '歷代志下', '代下', 36, 5],
  ['Ezra', 15, '以斯拉記', '拉', 10, 5],
  ['Neh', 16, '尼希米記', '尼', 13, 5],
  ['Esth', 17, '以斯帖記', '斯', 10, 3],
  ['Job', 18, '約伯記', '伯', 42, 38],
  ['Ps', 19, '詩篇', '詩', 150, 45],
  ['Prov', 20, '箴言', '箴', 31, 8],
  ['Eccl', 21, '傳道書', '傳', 12, 2],
  ['Song', 22, '雅歌', '歌', 8, 10],
  ['Isa', 23, '以賽亞書', '賽', 66, 54],
  ['Jer', 24, '耶利米書', '耶', 52, 40],
  ['Lam', 25, '耶利米哀歌', '哀', 5, 4],
  ['Ezek', 26, '以西結書', '結', 48, 27],
  ['Dan', 27, '但以理書', '但', 12, 17],
  ['Hos', 28, '何西阿書', '何', 14, 9],
  ['Joel', 29, '約珥書', '珥', 3, 7],
  ['Amos', 30, '阿摩司書', '摩', 9, 3],
  ['Obad', 31, '俄巴底亞書', '俄', 1, 1],
  ['Jonah', 32, '約拿書', '拿', 4, 1],
  ['Mic', 33, '彌迦書', '彌', 7, 4],
  ['Nah', 34, '那鴻書', '鴻', 3, 1],
  ['Hab', 35, '哈巴谷書', '哈', 3, 3],
  ['Zeph', 36, '西番雅書', '番', 3, 1],
  ['Hag', 37, '哈該書', '該', 2, 1],
  ['Zech', 38, '撒迦利亞書', '亞', 14, 15],
  ['Mal', 39, '瑪拉基書', '瑪', 4, 4],
  // NT (40-66)
  ['Matt', 40, '馬太福音', '太', 28, 72],
  ['Mark', 41, '馬可福音', '可', 16, 70],
  ['Luke', 42, '路加福音', '路', 24, 79],
  ['John', 43, '約翰福音', '約', 21, 51],
  ['Acts', 44, '使徒行傳', '徒', 28, 72],
  ['Rom', 45, '羅馬書', '羅', 16, 69],
  ['1Cor', 46, '哥林多前書', '林前', 16, 69],
  ['2Cor', 47, '哥林多後書', '林後', 13, 59],
  ['Gal', 48, '加拉太書', '加', 6, 46],
  ['Eph', 49, '以弗所書', '弗', 6, 97],
  ['Phil', 50, '腓立比書', '腓', 4, 62],
  ['Col', 51, '歌羅西書', '西', 4, 65],
  ['1Thess', 52, '帖撒羅尼迦前書', '帖前', 5, 24],
  ['2Thess', 53, '帖撒羅尼迦後書', '帖後', 3, 7],
  ['1Tim', 54, '提摩太前書', '提前', 6, 12],
  ['2Tim', 55, '提摩太後書', '提後', 4, 8],
  ['Titus', 56, '提多書', '多', 3, 6],
  ['Phlm', 57, '腓利門書', '門', 1, 2],
  ['Heb', 58, '希伯來書', '來', 13, 69],
  ['Jas', 59, '雅各書', '雅', 5, 14],
  ['1Pet', 60, '彼得前書', '彼前', 5, 34],
  ['2Pet', 61, '彼得後書', '彼後', 3, 13],
  ['1John', 62, '約翰一書', '約壹', 5, 40],
  ['2John', 63, '約翰二書', '約貳', 1, 2],
  ['3John', 64, '約翰三書', '約參', 1, 2],
  ['Jude', 65, '猶大書', '猶', 1, 5],
  ['Rev', 66, '啟示錄', '啟', 22, 66],
];

export const BOOK_META = Object.fromEntries(
  BOOK_ROWS.map(([id, no, zh, abbr, chapters, lsCount]) => [id, { id, no, zh, abbr, chapters, lsCount }]),
);

const ORIG_MARKERS = ['原文', '直譯', '希臘文', '希伯來文', '字義', '原意', '意即', '這辭', '此辭', '字根', '字首'];

function decodeEntities(s) {
  return String(s || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
}

function stripTags(html) {
  return decodeEntities(
    String(html || '')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/p>/gi, '\n')
      .replace(/<[^>]+>/g, ''),
  )
    .replace(/[ \t\r]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

/** Build search keywords from user's word and gloss strings. */
export function buildKeywords(word = '', gloss = '') {
  const raw = `${word} ${gloss}`
    .replace(/[（(][^）)]*[）)]/g, ' ')
    .split(/[\s,，、;；/／·。:：]+/)
    .map(t => t.trim())
    .filter(Boolean);
  const out = [];
  const seen = new Set();
  for (const tok of raw) {
    if (tok.length > 12) continue;
    // Allow 1-char CJK if it came from word, otherwise prefer >= 2 chars
    const isCjk = /[\u4e00-\u9fff]/.test(tok);
    if (!isCjk && tok.length < 3) continue;
    if (isCjk && tok.length < 2 && tok !== String(word || '').trim()) continue;
    const key = tok.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(tok);
    }
  }
  return out.slice(0, 8);
}

/** Score a text snippet for relevance to keywords and original-language markers. */
export function scoreText(text, keywords = []) {
  const s = String(text || '');
  if (!s) return { score: 0, kwHits: 0, origHits: 0 };
  const lower = s.toLowerCase();
  let kwHits = 0;
  for (const kw of keywords) {
    if (lower.includes(kw.toLowerCase())) kwHits++;
  }
  let origHits = 0;
  for (const mk of ORIG_MARKERS) {
    if (s.includes(mk)) origHits++;
  }
  const score = kwHits * 4 + origHits * 3 + (kwHits > 0 && origHits > 0 ? 5 : 0);
  return { score, kwHits, origHits };
}

/**
 * Extract 1-3 most relevant sentences (up to ~180 chars) from a paragraph/note.
 * Never fabricates text; returns null if nothing relevant is found.
 */
export function extractRelevantSentences(text, keywords = [], maxChars = MAX_EXCERPT_CHARS) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return null;

  // Split into sentences preserving Chinese/English sentence terminators without breaking （...。）
  const sentences = clean
    .split(/(?<=[。！？!?][）)」』”’]?)(?![）)」』”’])/)
    .map(x => x.replace(/^[）)」』”’、，；]+/, '').trim())
    .filter(Boolean);
  if (!sentences.length) return null;

  let bestIdx = -1;
  let bestScore = 0;
  let bestMeta = null;

  for (let i = 0; i < sentences.length; i++) {
    const meta = scoreText(sentences[i], keywords);
    if (meta.score > bestScore) {
      bestScore = meta.score;
      bestIdx = i;
      bestMeta = meta;
    }
  }

  if (bestIdx < 0 || bestScore <= 0) return null;

  // Expand to up to 3 contiguous sentences around bestIdx within maxChars
  const picked = [sentences[bestIdx]];
  let totalLen = sentences[bestIdx].length;

  if (bestIdx + 1 < sentences.length && picked.length < 3) {
    const next = sentences[bestIdx + 1];
    if (totalLen + next.length <= maxChars) {
      picked.push(next);
      totalLen += next.length;
    }
  }
  if (bestIdx - 1 >= 0 && picked.length < 3 && totalLen < maxChars * 0.7) {
    const prev = sentences[bestIdx - 1];
    if (totalLen + prev.length <= maxChars) {
      picked.unshift(prev);
      totalLen += prev.length;
    }
  }

  let excerpt = picked.join('');
  if (excerpt.length > maxChars) {
    excerpt = excerpt.slice(0, maxChars - 1).trimEnd() + '…';
  }
  return { excerpt, score: bestScore, kwHits: bestMeta.kwHits, origHits: bestMeta.origHits };
}

/** Estimate up to 4 candidate Life-study message numbers for a given chapter. */
export function estimateMessages(ch, chapters, lsCount) {
  const totalCh = Math.max(1, chapters || 1);
  const totalLs = Math.max(1, lsCount || 1);
  const est = ch <= 1
    ? 1
    : Math.max(1, Math.min(totalLs, Math.round(((ch - 1) / totalCh) * totalLs) + 1));
  const raw = [est, est + 1, est - 1, est + 2];
  const out = [];
  for (const n of raw) {
    if (n >= 1 && n <= totalLs && !out.includes(n)) out.push(n);
  }
  return out.slice(0, 4);
}

/** Parse a Life-study HTML page into sections with nearest #O... anchor & cleaned calibre2 paragraphs. */
export function parseLifeStudyHtml(html) {
  const src = String(html || '');
  if (!src) return { scriptureLine: '', sections: [] };

  // Remove report/feedback buttons or links inside paragraphs
  const cleaned = src
    .replace(/<button[\s\S]*?<\/button>/gi, '')
    .replace(/<input\b[^>]*>/gi, '')
    .replace(/<a[^>]*>[^<]*(?:回報|勘誤|錯誤)[^<]*<\/a>/gi, '');

  const sections = [];
  let currentAnchor = '';
  let currentHeading = '';
  let scriptureLine = '';

  const tokenRe = /<div\b[^>]*\bid=["'](O[^"']+)["'][^>]*>([\s\S]*?)<\/div>|<p\b[^>]*\bclass=["'][^"']*calibre2[^"']*["'][^>]*>([\s\S]*?)<\/p>/gi;
  for (const m of cleaned.matchAll(tokenRe)) {
    if (m[1]) {
      currentAnchor = m[1].trim();
      currentHeading = stripTags(m[2]);
    } else if (m[3]) {
      const text = stripTags(m[3]);
      if (!text) continue;
      if (!scriptureLine && /讀經[：:]/.test(text)) {
        scriptureLine = text;
        continue;
      }
      sections.push({ anchor: currentAnchor, heading: currentHeading, text });
    }
  }
  return { scriptureLine, sections };
}

/** Cached fetch using Cloudflare Edge Cache (caches.default) for 7 days. */
async function cachedFetchText(url, ctx) {
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const cacheKey = new Request(url, { method: 'GET' });
  if (cache) {
    try {
      const hit = await cache.match(cacheKey);
      if (hit) return hit.ok ? await hit.text() : null;
    } catch {}
  }

  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS) : null;
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'InterlinearBiblePWA/0.7 (+https://isaiah-hub.pages.dev)' },
      signal: ctrl?.signal,
    });
    if (!res.ok) return null;
    const text = await res.text();
    if (cache) {
      const toCache = new Response(text, {
        status: 200,
        headers: {
          'Content-Type': res.headers.get('content-type') || 'text/plain; charset=utf-8',
          'Cache-Control': `public, max-age=${CACHE_TTL_SEC}`,
        },
      });
      const putP = cache.put(cacheKey, toCache).catch(() => {});
      if (ctx?.waitUntil) ctx.waitUntil(putP);
    }
    return text;
  } catch {
    return null;
  } finally {
    if (timer != null) clearTimeout(timer);
  }
}

async function fetchRecoveryNotes(meta, ch, v, keywords, ctx) {
  const apiUrl = `https://www.recoveryversion.com.tw/api/getFootnotes?VERSION=1&chapter_code=${meta.no}&section_code=${ch}`;
  const raw = await cachedFetchText(apiUrl, ctx);
  if (!raw) return [];

  let data;
  try { data = JSON.parse(raw); } catch { return []; }
  const list = Array.isArray(data)
    ? data
    : (Array.isArray(data?.data) ? data.data : (Array.isArray(data?.footnotes) ? data.footnotes : []));

  const verseNotes = list.filter((item) => Number(item?.segment_code) === v);
  if (!verseNotes.length) return [];

  const pageUrl = `https://www.recoveryversion.com.tw/Style0A/026/read_List.php?f_BookNo=${meta.no}&f_ChapterNo=${ch}`;
  const scored = [];

  for (const item of verseNotes) {
    const body = stripTags(item.note_content || item.content || item.footnote || item.text || '');
    if (!body) continue;
    const picked = extractRelevantSentences(body, keywords);
    if (!picked) continue;
    // Require either a keyword hit or an original-language marker
    if (picked.kwHits === 0 && picked.origHits === 0) continue;
    const noteNo = item.note_num ?? item.note_no ?? item.footnote_no ?? item.sn ?? '';
    const label = `${meta.abbr}${ch}:${v}${noteNo ? ` 註${noteNo}` : ' 註解'}`;
    scored.push({
      label,
      noteNo: noteNo ? String(noteNo) : '',
      excerpt: picked.excerpt,
      url: pageUrl,
      _score: picked.score,
    });
  }

  scored.sort((a, b) => b._score - a._score);
  return scored.slice(0, 3).map(({ _score, ...rest }) => rest);
}

async function fetchLifeStudyExcerpts(meta, ch, v, keywords, ctx) {
  const candidates = estimateMessages(ch, meta.chapters, meta.lsCount);
  const pages = await Promise.all(candidates.map(async (n) => {
    const url = `https://line.twgbr.org/life-study/${meta.no}_${n}.html`;
    const html = await cachedFetchText(url, ctx);
    return html ? { n, url, html } : null;
  }));

  const scored = [];
  const chRe = new RegExp(`(?:^|[^0-9])(?:第)?${ch}(?:章|[:：])`);
  const chVerseRe = new RegExp(`(?:^|[^0-9])${ch}[:：]${v}(?:[^0-9]|$)`);

  for (const page of pages) {
    if (!page) continue;
    const { scriptureLine, sections } = parseLifeStudyHtml(page.html);
    const inScripture = scriptureLine && (chVerseRe.test(scriptureLine) || chRe.test(scriptureLine));

    let bestForMsg = null;
    for (const sec of sections) {
      const picked = extractRelevantSentences(sec.text, keywords);
      if (!picked) continue;
      // Require stronger evidence in Life-study: either both keyword + orig marker, or keyword + chapter match
      if (picked.kwHits === 0 && picked.origHits === 0) continue;
      if (picked.kwHits === 0 && !inScripture) continue;
      const bonus = (inScripture ? 3 : 0) + (chVerseRe.test(sec.text) ? 4 : 0);
      const total = picked.score + bonus;
      if (!bestForMsg || total > bestForMsg._score) {
        bestForMsg = {
          label: `${meta.zh}生命讀經 第${page.n}篇`,
          messageNo: page.n,
          heading: sec.heading || '',
          excerpt: picked.excerpt,
          url: sec.anchor ? `${page.url}#${sec.anchor}` : page.url,
          _score: total,
        };
      }
    }
    if (bestForMsg) scored.push(bestForMsg);
  }

  scored.sort((a, b) => b._score - a._score);
  return scored.slice(0, 2).map(({ _score, ...rest }) => rest);
}

function jsonResponse(payload, status = 200, maxAge = API_CLIENT_TTL_SEC) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': status === 200 ? `public, max-age=${maxAge}` : 'no-store',
    },
  });
}

export async function onRequestGet(context) {
  const reqUrl = new URL(context.request.url);
  const book = reqUrl.searchParams.get('book') || '';
  const ch = parseInt(reqUrl.searchParams.get('ch') || '', 10);
  const v = parseInt(reqUrl.searchParams.get('v') || '', 10);
  const strong = reqUrl.searchParams.get('strong') || '';
  const word = reqUrl.searchParams.get('word') || '';
  const gloss = reqUrl.searchParams.get('gloss') || '';

  const meta = BOOK_META[book];
  if (!meta || !Number.isFinite(ch) || ch < 1 || !Number.isFinite(v) || v < 1) {
    return jsonResponse({ ok: false, error: 'Invalid book, ch, or v parameter.' }, 400);
  }

  const fallback = {
    recoveryUrl: `https://www.recoveryversion.com.tw/Style0A/026/read_List.php?f_BookNo=${meta.no}&f_ChapterNo=${ch}`,
    lifeStudyUrl: `https://line.twgbr.org/life-study/${meta.no}.html`,
  };

  const keywords = buildKeywords(word, gloss);
  const [notes, lifeStudy] = await Promise.all([
    fetchRecoveryNotes(meta, ch, v, keywords, context),
    fetchLifeStudyExcerpts(meta, ch, v, keywords, context),
  ]);

  return jsonResponse({
    ok: true,
    book: meta.id,
    bookNo: meta.no,
    ch,
    v,
    strong,
    notes,
    lifeStudy,
    fallback,
  });
}
