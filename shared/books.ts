// Bookshelf: lesson texts (课文 · Texts) and grammar structures (语法) from Notion.

export type TextStatus = 'Not started' | 'Studying' | 'Reviewing' | 'Mastered';
export const TEXT_STATUSES: TextStatus[] = ['Not started', 'Studying', 'Reviewing', 'Mastered'];

export const BOOK_COURSES = [
  { name: 'Integrated', zh: '综合', py: 'zōnghé', color: 'var(--pink)' },
  { name: 'Speaking', zh: '口语', py: 'kǒuyǔ', color: 'var(--sage)' },
  { name: 'Reading', zh: '阅读', py: 'yuèdú', color: 'var(--paper)' },
  { name: 'Workplace', zh: '职场', py: 'zhíchǎng', color: 'var(--orange)' },
] as const;
export const courseColor = (letterOrName: string) =>
  BOOK_COURSES.find((c) => c.name[0] === letterOrName[0])?.color ?? 'var(--paper)';

/** One row of 课文 · Texts. */
export interface BookText {
  id: string;
  /** Full Notion title, e.g. "Workplace 12 · 名片和微信". */
  title: string;
  /** The Chinese part of the title: "名片和微信". */
  zh: string;
  course: string;
  lesson: number | null;
  /** Lesson code as in the dictionary's Lesson column: "W12". Just the course letter when there's no number. */
  code: string;
  type: string;
  status: TextStatus;
  topics: string[];
  vocab: string[];
  patterns: string[];
}

/** One row of 语法. */
export interface Pattern {
  id: string;
  p: string;
  py: string;
  m: string;
  x: string;
  /** Lesson codes only (S6, W12…). */
  lessons: string[];
  texts: string[];
}

export interface BooksResponse { texts: BookText[]; patterns: Pattern[] }

export interface TextLine { who?: string; zh: string; py?: string; en?: string }
export interface TextPart { title?: string; lines: TextLine[] }
export interface TextNote { zh: string; rest: string }
export interface TextDetail {
  id: string;
  /** Title in pinyin and English, from the first bold line of the Pinyin / English toggles. */
  titlePy?: string;
  titleEn?: string;
  parts: TextPart[];
  /** True when pinyin/English couldn't be matched line by line: shown as whole blocks instead. */
  loose: boolean;
  pinyin: string[];
  english: string[];
  /** Callouts inside the text (e.g. ❓ “try the blanks first”). */
  hints: string[];
  /** Other toggles, e.g. suggested answers. */
  extras: { title: string; lines: string[] }[];
  corrected?: string;
  tip?: string;
  notes: TextNote[];
  notesFooter?: string;
}

export interface TextStatusRequest { id: string; status: TextStatus; today: string }

// ---------------------------------------------------------------------------
// Turning a page's blocks into a TextDetail. The server simplifies Notion blocks to this shape.

export interface Run { text: string; bold?: boolean }
export interface Block {
  type: string; // paragraph, heading_2, heading_3, toggle, numbered_list_item, bulleted_list_item, callout…
  runs: Run[];
  icon?: string;
  toggle?: boolean;
  children?: Block[];
}

const plain = (b: Block) => b.runs.map((r) => r.text).join('');
const allBold = (b: Block) => b.runs.length > 0 && b.runs.every((r) => r.bold || !r.text.trim());
const PART = /^\s*(\d+)\s*[.．、]\s*$/;
const WHO = /^\s*([A-Z甲乙丙丁])\s*[：:]\s*/;

function lines(blocks: Block[]): { part?: string; text: string }[] {
  const out: { part?: string; text: string }[] = [];
  let n = 0;
  for (const b of blocks) {
    const t = plain(b);
    if (!t.trim()) continue;
    if (b.type === 'numbered_list_item') { n++; out.push({ text: `${n}. ${t.trim()}` }); continue; }
    n = 0;
    const m = t.match(PART);
    if (m) { out.push({ part: m[1], text: '' }); continue; }
    t.split('\n').map((x) => x.trim()).filter(Boolean).forEach((x) => out.push({ text: x }));
  }
  return out;
}

export function parseText(id: string, blocks: Block[]): TextDetail {
  const d: TextDetail = { id, parts: [], loose: false, pinyin: [], english: [], hints: [], extras: [], notes: [] };
  let section: 'before' | 'text' | 'notes' | 'other' = 'before';
  const textBlocks: Block[] = [];
  let py: Block[] = [];
  let en: Block[] = [];
  const noteBlocks: Block[] = [];

  for (const b of blocks) {
    const t = plain(b).trim();
    if (b.type === 'heading_1' || b.type === 'heading_2' || (b.type === 'heading_3' && !b.toggle)) {
      section = /注释|notes/i.test(t) ? 'notes' : /课文/.test(t) ? 'text' : 'other';
      continue;
    }
    if (b.toggle || b.type === 'toggle') {
      const kids = b.children ?? [];
      if (/^pinyin/i.test(t)) py = kids;
      else if (/^english/i.test(t)) en = kids;
      else d.extras.push({ title: t, lines: lines(kids).filter((l) => !l.part).map((l) => l.text) });
      continue;
    }
    if (b.type === 'callout') {
      if (b.icon === '✏️') d.corrected = t.replace(/^corrigido:\s*/i, '');
      else if (b.icon === '💡') d.tip = t;
      else if (section !== 'notes') d.hints.push(t);
      continue;
    }
    if (section === 'notes') { noteBlocks.push(b); continue; }
    if (section === 'text' || section === 'before') textBlocks.push(b);
  }

  // A bold first line in the toggles is the title's pinyin / English.
  const title = (bs: Block[]) => (bs.length && allBold(bs[0]) && !PART.test(plain(bs[0])) ? plain(bs.shift()!).trim() : undefined);
  py = py.slice(); en = en.slice();
  d.titlePy = title(py);
  d.titleEn = title(en);

  const hz = lines(textBlocks);
  const pyL = lines(py).filter((l) => !l.part);
  const enL = lines(en).filter((l) => !l.part);
  const hzCount = hz.filter((l) => !l.part).length;
  const matchPy = pyL.length === hzCount;
  const matchEn = enL.length === hzCount;
  d.loose = (pyL.length > 0 && !matchPy) || (enL.length > 0 && !matchEn);
  if (!matchPy) d.pinyin = pyL.map((l) => l.text);
  if (!matchEn) d.english = enL.map((l) => l.text);

  let k = 0;
  let cur: TextPart = { lines: [] };
  const strip = (s: string | undefined) => (s ? s.replace(WHO, '') : s);
  for (const l of hz) {
    if (l.part) { if (cur.lines.length || cur.title) d.parts.push(cur); cur = { title: l.part, lines: [] }; continue; }
    const who = l.text.match(WHO)?.[1];
    cur.lines.push({
      who,
      zh: who ? l.text.replace(WHO, '') : l.text,
      py: matchPy ? (who ? strip(pyL[k].text) : pyL[k].text) : undefined,
      en: matchEn ? (who ? strip(enL[k].text) : enL[k].text) : undefined,
    });
    k++;
  }
  if (cur.lines.length || cur.title) d.parts.push(cur);

  for (const b of noteBlocks) {
    if (b.type === 'numbered_list_item' || b.type === 'bulleted_list_item') {
      const i = b.runs.findIndex((r) => r.bold && r.text.trim());
      const zh = i >= 0 ? b.runs[i].text.trim() : '';
      const rest = b.runs.filter((_, j) => j !== i).map((r) => r.text).join('').trim();
      d.notes.push({ zh, rest });
    } else {
      const t = plain(b).trim();
      if (t) d.notesFooter = t;
    }
  }
  return d;
}

/** "Workplace 12 · 名片和微信" → "名片和微信". */
export function titleZh(title: string): string {
  const i = title.lastIndexOf('·');
  return (i >= 0 ? title.slice(i + 1) : title).trim();
}

export function lessonCode(course: string, lesson: number | null): string {
  const letter = course ? course[0].toUpperCase() : '?';
  return lesson ? `${letter}${lesson}` : letter;
}

const RANK: Record<TextStatus, number> = { Studying: 0, Reviewing: 0, 'Not started': 1, Mastered: 2 };
/** On a shelf: studying first, then not started, then mastered; then by lesson (unnumbered last). */
export function shelfOrder(a: BookText, b: BookText): number {
  return RANK[a.status] - RANK[b.status] || (a.lesson || 999) - (b.lesson || 999) || a.title.localeCompare(b.title);
}

export interface Token { t: string; w: boolean }
/**
 * Splits a line into dictionary words, longest match first; everything else
 * (punctuation, names, words not in the dictionary) stays as plain text.
 */
export function tokenize(s: string, has: (w: string) => boolean, longest = 6): Token[] {
  const chars = Array.from(s);
  const out: Token[] = [];
  let i = 0;
  while (i < chars.length) {
    let hit = '';
    for (let n = Math.min(longest, chars.length - i); n >= 1; n--) {
      const w = chars.slice(i, i + n).join('');
      if (/\p{Script=Han}/u.test(w) && has(w)) { hit = w; i += n; break; }
    }
    if (hit) { out.push({ t: hit, w: true }); continue; }
    const last = out[out.length - 1];
    if (last && !last.w) last.t += chars[i]; else out.push({ t: chars[i], w: false });
    i++;
  }
  return out;
}
