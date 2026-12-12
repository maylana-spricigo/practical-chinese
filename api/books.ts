import type { VercelRequest, VercelResponse } from '@vercel/node';
import { lessonCode, parseText, TEXT_STATUSES, titleZh, type Block, type BookText, type BooksResponse, type Pattern, type TextStatus, type TextStatusRequest } from '../shared/books';
import { authorize, body, fail, isDate, MAX_ROWS, notion } from './_lib';

const TEXTS_DS = process.env.NOTION_TEXTS_DATA_SOURCE || '43110ad0-4071-8194-a353-000b9468d5da';
const PATTERNS_DS = process.env.NOTION_PATTERNS_DATA_SOURCE || 'dc2cef68-3d24-476e-a601-1c7c8e4f38a0';

// GET  /api/books              → every text (课文) and grammar structure (语法)
// GET  /api/books?text=<id>    → one text's content: lines with pinyin/English, notes, callouts
// POST /api/books { id, status, today } → set a text's Status (and Last review)
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!authorize(req, res)) return;
  try {
    if (req.method === 'POST') return await setStatus(req, res);
    const id = (req.query as Record<string, string>).text;
    res.setHeader('Cache-Control', 'no-store');
    if (id) {
      if (!/^[0-9a-f-]{32,36}$/i.test(id)) return res.status(400).json({ error: 'bad_request' });
      return res.status(200).json(parseText(id, await readBlocks(id)));
    }
    const [texts, patterns] = await Promise.all([all(TEXTS_DS), all(PATTERNS_DS)]);
    const out: BooksResponse = { texts: texts.map(toText).filter((t) => t.title), patterns: patterns.map(toPattern).filter((p) => p.p) };
    res.status(200).json(out);
  } catch (err) {
    if ((err as any)?.code === 'object_not_found') {
      return res.status(502).json({ error: 'not_shared', message: 'The app can’t see 课文 · Texts or 语法 yet. In Notion, open each database, tap ••• → Connections and add “Practical Chinese”' });
    }
    fail(res, err);
  }
}

async function setStatus(req: VercelRequest, res: VercelResponse) {
  const b = body<TextStatusRequest>(req);
  if (!b || typeof b.id !== 'string' || !TEXT_STATUSES.includes(b.status) || !isDate(b.today)) return res.status(400).json({ error: 'bad_request' });
  const review = { 'Last review': { date: { start: b.today } } };
  // Status may be a Notion "status" or a "select" property: try one, then the other.
  try {
    await notion.pages.update({ page_id: b.id, properties: { Status: { status: { name: b.status } }, ...review } as any });
  } catch {
    await notion.pages.update({ page_id: b.id, properties: { Status: { select: { name: b.status } }, ...review } as any });
  }
  res.status(200).json({ ok: true });
}

async function all(ds: string): Promise<any[]> {
  const out: any[] = [];
  let cursor: string | undefined;
  do {
    const r: any = await notion.dataSources.query({ data_source_id: ds, page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) } as any);
    for (const page of r.results) if (page.object === 'page' && 'properties' in page) out.push(page);
    cursor = r.has_more ? r.next_cursor ?? undefined : undefined;
  } while (cursor && out.length < MAX_ROWS);
  return out;
}

const text = (p: any): string => {
  const arr = p?.type === 'title' ? p.title : p?.type === 'rich_text' ? p.rich_text : null;
  return Array.isArray(arr) ? arr.map((t: any) => t.plain_text).join('').trim() : '';
};
const choice = (p: any): string => (p?.type === 'select' ? p.select?.name : p?.type === 'status' ? p.status?.name : '') || '';
const multi = (p: any): string[] => (p?.type === 'multi_select' ? p.multi_select.map((o: any) => o.name) : []);
const rel = (p: any): string[] => (p?.type === 'relation' ? p.relation.map((r: any) => r.id) : []);
const LESSON = /^[A-Z]\d+$/;

function toText(page: any): BookText {
  const p = page.properties;
  const title = text(p['Text']);
  const course = choice(p['Course']);
  const lesson = p['Lesson nº']?.type === 'number' && p['Lesson nº'].number ? p['Lesson nº'].number : null;
  const st = choice(p['Status']) as TextStatus;
  return {
    id: page.id, title, zh: titleZh(title), course, lesson, code: lessonCode(course, lesson),
    type: choice(p['Type']), status: TEXT_STATUSES.includes(st) ? st : 'Not started',
    topics: multi(p['Topic']), vocab: rel(p['Vocab']), patterns: rel(p['Patterns']),
  };
}

function toPattern(page: any): Pattern {
  const p = page.properties;
  return {
    id: page.id, p: text(p['Pattern']), py: text(p['Pinyin']), m: text(p['Meaning']), x: text(p['Explanation']),
    lessons: multi(p['Lesson']).filter((l) => LESSON.test(l)), texts: rel(p['Texts']),
  };
}

async function children(id: string): Promise<any[]> {
  const out: any[] = [];
  let cursor: string | undefined;
  do {
    const r: any = await notion.blocks.children.list({ block_id: id, page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) });
    out.push(...r.results);
    cursor = r.has_more ? r.next_cursor ?? undefined : undefined;
  } while (cursor);
  return out;
}

/** The page's blocks, simplified, with the contents of toggles (one level down). */
async function readBlocks(id: string): Promise<Block[]> {
  const raw = await children(id);
  return Promise.all(raw.map(async (b: any): Promise<Block> => {
    const v = b[b.type] ?? {};
    const toggle = b.type === 'toggle' || !!v.is_toggleable;
    const out: Block = {
      type: b.type,
      runs: (v.rich_text ?? []).map((r: any) => ({ text: r.plain_text, bold: !!r.annotations?.bold })),
      icon: b.type === 'callout' && v.icon?.type === 'emoji' ? v.icon.emoji : undefined,
      toggle,
    };
    if (toggle && b.has_children) {
      const kids = await children(b.id);
      out.children = kids.map((k: any) => ({ type: k.type, runs: (k[k.type]?.rich_text ?? []).map((r: any) => ({ text: r.plain_text, bold: !!r.annotations?.bold })) }));
    }
    return out;
  }));
}
