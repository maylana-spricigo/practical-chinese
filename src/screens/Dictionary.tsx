import { useEffect, useMemo, useRef, useState } from 'react';
import { routeParams } from '../App';
import { Icon, Sheet } from '../components';
import { ErrorState, Loading } from '../components/states';
import { speak } from '../lib/speak';
import { patchWord, useStore } from '../lib/store';
import { enqueue } from '../lib/sync';
import { useKeys, useWide } from '../lib/wide';
import { localToday, manualStatus, type Status } from '../../shared/srs';
import { TOPICS, type Word } from '../../shared/types';
import { COURSES, isLessonCode, lessonList } from '../../shared/rounds';
import KeyPrompt from './KeyPrompt';

/** How many word cards to draw at a time. */
const PAGE = 50;
const fmt = (n: number) => n.toLocaleString('en');

const STATUS_BG: Record<Status, string> = { New: 'var(--orange)', Learning: 'var(--pink)', Known: 'var(--sage)' };
const norm = (x: string) => x.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, '');
const SORTS = [
  { id: 'newest', name: 'Newest first', desc: 'last added on top' },
  { id: 'oldest', name: 'Oldest first', desc: 'first added on top' },
  { id: 'pinyin', name: 'Pinyin A–Z', desc: 'ā, á, ǎ, à together' },
  { id: 'forgot', name: 'Most forgotten', desc: 'tricky words first' },
] as const;
type SortId = (typeof SORTS)[number]['id'];
const TOPIC_LIST = [...TOPICS].sort((a, b) => a.name.localeCompare(b.name));
const zhOf = (t: string) => TOPICS.find((x) => x.name === t)?.zh ?? '';
const BOOK_ZH: Record<string, string> = Object.fromEntries(COURSES.map((c) => [c.name, c.zh]));
const PREFIX: Record<string, string> = { I: 'Integrated', S: 'Speaking', W: 'Workplace', R: 'Reading' };
const ORDER = COURSES.map((c) => c.name);
const rank = (n: string) => (ORDER.includes(n) ? ORDER.indexOf(n) : 99);
/** How many topics show before "See all". */
const TOPIC_LIMIT = 6;

/** Lessons in your dictionary, grouped: course books first, then each book's lessons (I1…, S1…, W1…). */
function lessonRows(all: string[]): { name: string; items: string[] }[] {
  const books = all.filter((l) => !isLessonCode(l)).sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  const groups = new Map<string, string[]>();
  all.filter(isLessonCode).forEach((l) => { const g = PREFIX[l[0]] ?? l[0]; groups.set(g, [...(groups.get(g) ?? []), l]); });
  const rows = [...groups.entries()].sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0])).map(([name, items]) => ({ name, items }));
  return books.length ? [{ name: 'Course books', items: books }, ...rows] : rows;
}
const added = (iso?: string) => iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

interface Filters {
  sort: SortId; setSort: (s: SortId) => void;
  status: 'all' | Status; setStatus: (s: 'all' | Status) => void;
  topic: string; setTopic: (t: string) => void;
  lessons: string[]; toggleLesson: (l: string) => void;
  rows: { name: string; items: string[] }[];
}

export default function Dictionary() {
  const store = useStore('words');
  const words = store.items;
  const wide = useWide();
  const [q, setQ] = useState(() => routeParams().get('q') || '');
  const [topic, setTopic] = useState(() => routeParams().get('topic') || 'all');
  const [status, setStatus] = useState<'all' | Status>('all');
  const [lessons, setLessons] = useState<string[]>(() => routeParams().getAll('lesson'));
  const toggleLesson = (l: string) => setLessons((cur) => (cur.includes(l) ? cur.filter((x) => x !== l) : [...cur, l]));
  const [sort, setSort] = useState<SortId>('newest');
  const [sheet, setSheet] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const search = useRef<HTMLInputElement>(null);

  const list = useMemo(() => {
    if (!words) return [];
    const nq = norm(q.trim());
    const ws = words.filter((w) =>
      (topic === 'all' || w.topics.includes(topic)) &&
      (status === 'all' || w.status === status) &&
      (!lessons.length || (w.lessons ?? []).some((l) => lessons.includes(l))) &&
      (!nq || w.hz.includes(q.trim()) || norm(w.py).includes(nq) || w.en.toLowerCase().includes(q.trim().toLowerCase())));
    const created = (w: Word) => w.created ?? '';
    if (sort === 'newest') ws.sort((a, b) => created(b).localeCompare(created(a)));
    else if (sort === 'oldest') ws.sort((a, b) => created(a).localeCompare(created(b)));
    else if (sort === 'pinyin') ws.sort((a, b) => norm(a.py).localeCompare(norm(b.py)) || a.py.localeCompare(b.py));
    else ws.sort((a, b) => b.timesForgot - a.timesForgot || created(b).localeCompare(created(a)));
    return ws;
  }, [words, q, topic, status, lessons, sort]);

  // Only part of the list is drawn; more cards are added as you scroll near the end.
  const [limit, setLimit] = useState(PAGE);
  useEffect(() => { setLimit(PAGE); }, [q, topic, status, lessons, sort]);
  const scroller = useRef<HTMLDivElement>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const more = list.length > limit;
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !more) return;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) setLimit((n) => n + PAGE); }, { root: scroller.current, rootMargin: '600px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [more, limit, list]);
  const shown = more ? list.slice(0, limit) : list;

  // On a computer the word panel is always there: show the first word until you pick one.
  const shownId = wide ? (openId && list.some((w) => w.id === openId) ? openId : list[0]?.id ?? null) : openId;
  const open = words?.find((w) => w.id === shownId) ?? null;
  const move = (d: number) => {
    if (!list.length) return;
    const i = list.findIndex((w) => w.id === shownId);
    const j = Math.max(0, Math.min(list.length - 1, (i < 0 ? 0 : i) + d));
    const next = list[j];
    if (j >= limit) setLimit(j + PAGE);
    setOpenId(next.id);
    requestAnimationFrame(() => document.getElementById(`w-${next.id}`)?.scrollIntoView({ block: 'nearest' }));
  };
  useKeys(wide ? {
    '/': () => search.current?.focus(),
    ArrowDown: () => move(1), ArrowUp: () => move(-1),
    p: () => open && speak(open.hz),
  } : {}, [wide, list, shownId, open]);
  useEffect(() => { if (!wide) return; const f = (e: KeyboardEvent) => { if (e.key === 'Escape' && document.activeElement === search.current) search.current?.blur(); }; window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, [wide]);

  if (store.error?.status === 401) return <KeyPrompt onDone={() => void store.retry()} />;

  const known = words?.filter((w) => w.status === 'Known').length ?? 0;
  const nFilters = (topic !== 'all' ? 1 : 0) + (status !== 'all' ? 1 : 0) + (lessons.length ? 1 : 0);
  const clearAll = () => { setTopic('all'); setStatus('all'); setLessons([]); setSort('newest'); };
  const sortName = SORTS.find((s) => s.id === sort)!.name;
  const rows = words ? lessonRows(lessonList(words)) : [];
  const filters: Filters = { sort, setSort, status, setStatus, topic, setTopic, lessons, toggleLesson, rows };

  const setWordStatus = (w: Word, s: Status) => {
    if (w.status === s) return;
    const today = localToday();
    enqueue({ type: 'status', id: w.id, status: s, today });
    patchWord(w.id, { status: s, ...manualStatus(s, today) });
  };

  const header = (
    <div className="dict-head" style={{ flex: 'none', padding: '24px 16px 12px', display: 'flex', flexDirection: 'column', gap: 12, borderBottom: '2px solid var(--ink)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12 }}>
        <div>
          <h1 className="serif" style={{ margin: 0, fontSize: wide ? 38 : 34, lineHeight: 1 }}>Dictionary</h1>
          <p className="muted" style={{ margin: '4px 0 0', fontSize: 14 }}><span className="hz" style={{ fontWeight: 400 }}>词典</span> · cídiǎn</p>
        </div>
        {wide && <SearchBox q={q} setQ={setQ} inputRef={search} wide />}
        {words && <p className="hand accent tilt" style={{ margin: '0 0 2px', fontSize: 17, whiteSpace: 'nowrap' }}>{words.length} words · {known} known</p>}
      </div>
      {!wide && (
        <div style={{ display: 'flex', gap: 8 }}>
          <SearchBox q={q} setQ={setQ} inputRef={search} />
          <button type="button" onClick={() => setSheet(true)} aria-label={`Sort and filter: ${sortName}${nFilters ? `, ${nFilters} filters` : ''}`} style={{ position: 'relative', flex: 'none', width: 48, height: 48, borderRadius: 12, border: '2px solid var(--ink)', background: nFilters ? 'var(--ink)' : 'var(--paper)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon.Filter color={nFilters ? '#F3EDE3' : '#1C1A18'} />
            {nFilters > 0 && <span aria-hidden="true" style={{ position: 'absolute', top: -8, right: -8, minWidth: 22, height: 22, padding: '0 5px', borderRadius: 999, border: '2px solid var(--ink)', background: 'var(--orange)', fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{nFilters}</span>}
          </button>
        </div>
      )}
      {!wide && (
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, minHeight: 28 }}>
          <button type="button" onClick={() => setSheet(true)} className="pill" style={{ height: 28, background: 'transparent' }}>↕ {sortName}</button>
          {topic !== 'all' && <button type="button" onClick={() => setTopic('all')} aria-label={`Remove filter ${topic}`} className="pill" style={{ height: 28, background: 'var(--ink)', color: 'var(--cream)' }}><span className="hz">{zhOf(topic)}</span> {topic} <Icon.X size={8} /></button>}
          {status !== 'all' && <button type="button" onClick={() => setStatus('all')} aria-label={`Remove filter ${status}`} className="pill" style={{ height: 28, background: 'var(--ink)', color: 'var(--cream)' }}>{status} <Icon.X size={8} /></button>}
          {lessons.length > 0 && <button type="button" onClick={() => setLessons([])} aria-label={`Remove filter lessons ${lessons.join(', ')}`} className="pill" style={{ height: 28, background: 'var(--ink)', color: 'var(--cream)' }}>{lessons.join(' + ')} <Icon.X size={8} /></button>}
        </div>
      )}
    </div>
  );

  const wordList = words && (
    <div ref={scroller} className="scroll" style={{ padding: wide ? '4px 20px 24px' : '0 16px 16px' }}>
      {list.length > 0 && (
        <p className="muted" aria-live="polite" style={{ margin: wide ? '18px 12px 10px' : '18px 0 10px', fontSize: 13 }}>
          Showing {fmt(shown.length)} of {fmt(list.length)} {list.length === 1 ? 'word' : 'words'}
        </p>
      )}
      {shown.map((w) => {
        const on = wide && w.id === shownId;
        const codes = (w.lessons ?? []).filter(isLessonCode).join(' · ');
        return (
          <button key={w.id} id={`w-${w.id}`} type="button" onClick={() => setOpenId(w.id)} aria-pressed={wide ? on : undefined} aria-label={`${w.hz}, ${w.py}, ${w.en}, ${w.status}`}
            style={wide
              ? { width: '100%', display: 'flex', alignItems: 'flex-start', gap: 14, padding: 12, marginTop: 4, border: `2px solid ${on ? 'var(--ink)' : 'transparent'}`, borderRadius: 14, background: on ? 'var(--paper)' : 'transparent', textAlign: 'left' }
              : { width: '100%', display: 'flex', alignItems: 'flex-start', gap: 12, padding: '12px 0', border: 'none', borderBottom: '1.5px dashed rgba(28,26,24,0.35)', background: 'transparent', textAlign: 'left' }}>
            <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span lang="zh-Hans" className="hz" style={{ fontSize: wide ? 24 : 26, lineHeight: 1.15, overflowWrap: 'anywhere' }}>{w.hz}</span>
              <span style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8, rowGap: 2 }}>
                <span className="accent" style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.2 }}>{w.py}</span>
                <span style={{ fontSize: 15, lineHeight: 1.25 }}>{w.en}</span>
              </span>
            </span>
            <span style={{ flex: 'none', marginTop: 4, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
              <span className="pill" style={{ background: STATUS_BG[w.status], fontSize: 11, padding: '3px 9px' }}>{w.status}</span>
              {wide && codes && <span className="muted" style={{ fontSize: 12 }}>{codes}</span>}
            </span>
          </button>
        );
      })}
      {more && (
        <div ref={sentinel} style={{ padding: '16px 0', display: 'flex', justifyContent: 'center' }}>
          <button type="button" onClick={() => setLimit((n) => n + PAGE)} className="pill" style={{ minHeight: 40, padding: '0 16px', fontSize: 13, background: 'transparent' }}>Show {fmt(Math.min(PAGE, list.length - limit))} more</button>
        </div>
      )}
      {list.length === 0 && (
        <div style={{ padding: '48px 12px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, textAlign: 'center' }}>
          <p className="hz" style={{ margin: 0, fontSize: 40 }}>空</p>
          <p className="serif" style={{ margin: 0, fontSize: 22 }}>No words found</p>
          <p className="muted" style={{ margin: 0, fontSize: 14 }}>{words.length ? 'Try another spelling, or clear the filters.' : 'Add words to the 词典 database in Notion.'}</p>
          {words.length > 0 && <button type="button" className="btn" style={{ marginTop: 6, minHeight: 44, fontSize: 18 }} onClick={() => { clearAll(); setQ(''); }}>Clear filters</button>}
        </div>
      )}
    </div>
  );

  const loading = store.loading && <div style={{ flex: 1, display: 'flex', padding: 16 }}><Loading cards={false} line="opening your dictionary" sub="reading every word" zh="打开词典" /></div>;
  const failed = !words && store.error && <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: 16, gap: 10 }}><ErrorState error={store.error} onRetry={() => void store.retry()} /></div>;

  if (wide) {
    return (
      <main className="screen">
        {header}
        {loading}{failed}
        {words && (
          <div style={{ flex: 1, minHeight: 0, display: 'flex' }}>
            <aside aria-label="Sort and filter" className="scroll" style={{ flex: 'none', width: 260, borderRight: '1.5px dashed rgba(28,26,24,0.45)', padding: '18px 18px 24px 24px', gap: 20 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <h2 className="serif" style={{ margin: 0, fontSize: 20, lineHeight: 1 }}>Filters</h2>
                <button type="button" onClick={clearAll} style={{ border: 'none', background: 'transparent', padding: '4px 0', fontSize: 12, fontWeight: 600, textDecoration: 'underline' }}>Reset</button>
              </div>
              <FilterControls f={filters} compact />
            </aside>
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>{wordList}</div>
            <aside aria-label="Word details" className="scroll" style={{ flex: 'none', width: 380, borderLeft: '2px solid var(--ink)', padding: '20px 24px', gap: 14 }}>
              {open ? <WordCard w={open} onStatus={(s) => setWordStatus(open, s)} footer="↑ ↓ to move · P to listen" /> : <p className="muted" style={{ margin: 0 }}>Pick a word to see it here.</p>}
            </aside>
          </div>
        )}
      </main>
    );
  }

  return (
    <main className="screen">
      {header}
      {loading}{failed}
      {wordList}

      {sheet && words && (
        <Sheet label="Sort and filter" onClose={() => setSheet(false)}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 className="serif" style={{ margin: 0, fontSize: 24, lineHeight: 1 }}>Sort &amp; filter</h2>
            <button type="button" onClick={clearAll} style={{ minHeight: 36, padding: '0 4px', border: 'none', background: 'transparent', fontSize: 13, fontWeight: 600, textDecoration: 'underline' }}>Reset</button>
          </div>
          <FilterControls f={filters} />
          <button type="button" className="btn btn-dark" onClick={() => setSheet(false)}>Show {list.length} {list.length === 1 ? 'word' : 'words'}</button>
        </Sheet>
      )}

      {open && (
        <div className="backdrop" onClick={(e) => { if (e.target === e.currentTarget) setOpenId(null); }}>
          <div className="sheet" role="dialog" aria-modal="true" aria-label="Word details" style={{ height: '88%', maxHeight: '88%', padding: '16px 16px calc(24px + var(--safe-bottom))' }}>
            <WordCard w={open} onStatus={(s) => setWordStatus(open, s)} />
            <button type="button" className="btn btn-dark" style={{ flexShrink: 0 }} onClick={() => setOpenId(null)}>Done</button>
          </div>
        </div>
      )}
    </main>
  );
}

function SearchBox({ q, setQ, inputRef, wide }: { q: string; setQ: (v: string) => void; inputRef: React.RefObject<HTMLInputElement | null>; wide?: boolean }) {
  return (
    <label style={{ flex: 1, minWidth: 0, maxWidth: wide ? 460 : undefined, marginLeft: wide ? 'auto' : undefined, height: wide ? 46 : 48, border: '2px solid var(--ink)', borderRadius: 12, background: 'var(--paper)', display: 'flex', alignItems: 'center', gap: 10, padding: '0 12px' }}>
      <Icon.Search />
      <input ref={inputRef} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search hanzi, pinyin or English" aria-label="Search words" style={{ flex: 1, minWidth: 0, border: 'none', outline: 'none', background: 'transparent', fontSize: 15 }} />
      {wide && <kbd className="kbd muted" style={{ fontSize: 11 }}>/</kbd>}
    </label>
  );
}

/** Sort, status, lesson and topic choices. Long lists start short with a "See all" link. */
function FilterControls({ f, compact }: { f: Filters; compact?: boolean }) {
  const [allLessons, setAllLessons] = useState(false);
  const [allTopics, setAllTopics] = useState(false);
  const label = compact
    ? { margin: 0, fontSize: 12, fontWeight: 700, letterSpacing: 0.6, textTransform: 'uppercase' as const, color: 'var(--grey)' }
    : null;
  const chip = { height: compact ? 32 : 36, fontSize: compact ? 12.5 : 13, borderRadius: 999, borderWidth: 1.5 };
  const more = (on: boolean, set: (v: boolean) => void) => (
    <button type="button" aria-expanded={on} onClick={() => set(!on)} style={{ alignSelf: 'flex-start', minHeight: compact ? 32 : 36, padding: '0 2px', border: 'none', background: 'transparent', fontSize: compact ? 12.5 : 13, fontWeight: 600, textDecoration: 'underline' }}>{on ? 'Show fewer' : 'See all'}</button>
  );
  const head = (title: string, zh: string, py: string) => compact
    ? <p style={label!}>{title} <span className="hz" style={{ fontWeight: 400, textTransform: 'none', letterSpacing: 0 }}>{zh}</span></p>
    : <div className="sec-head"><h2 style={{ fontSize: 19 }}>{title}</h2><p><span className="hz" style={{ fontWeight: 400 }}>{zh}</span> · {py}</p></div>;

  // Collapsed: the course books (the first row), plus any lesson you picked. Topics: the first few, plus the one picked.
  const rows = allLessons ? f.rows : f.rows.map((r, k) => ({ ...r, items: k === 0 ? r.items : r.items.filter((l) => f.lessons.includes(l)) })).filter((r) => r.items.length);
  const lessonsHidden = f.rows.reduce((n, r) => n + r.items.length, 0) > rows.reduce((n, r) => n + r.items.length, 0);
  const topicsAll = [{ name: 'all', zh: '全部', label: 'All' }, ...TOPIC_LIST.map((t) => ({ ...t, label: t.name }))];
  const topics = allTopics ? topicsAll : topicsAll.filter((t, k) => k <= TOPIC_LIMIT || t.name === f.topic);

  return (
    <>
      <section className="sec" style={{ gap: compact ? 8 : 10 }}>
        {head('Sort by', '排序', 'páixù')}
        <div role="radiogroup" aria-label="Sort by" style={compact ? { display: 'flex', flexDirection: 'column', gap: 4 } : { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
          {SORTS.map((o) => (
            <button key={o.id} type="button" role="radio" className="choice" aria-checked={f.sort === o.id} onClick={() => f.setSort(o.id)}
              style={compact
                ? { height: 34, padding: '0 10px', borderRadius: 9, borderWidth: 1.5, borderColor: f.sort === o.id ? 'var(--ink)' : 'transparent', background: f.sort === o.id ? 'var(--ink)' : 'transparent', display: 'flex', alignItems: 'center', fontSize: 13, fontWeight: 600, textAlign: 'left' }
                : { minHeight: 52, padding: '8px 12px', borderRadius: 12, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'center', gap: 2, textAlign: 'left' }}>
              <span style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.1 }}>{o.name}</span>
              {!compact && <span style={{ fontSize: 12, lineHeight: 1.2, opacity: 0.8 }}>{o.desc}</span>}
            </button>
          ))}
        </div>
      </section>
      <section className="sec" style={{ gap: compact ? 8 : 10 }}>
        {head('Status', '状态', 'zhuàngtài')}
        {compact ? (
          <div role="radiogroup" aria-label="Status" style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {(['all', 'New', 'Learning', 'Known'] as const).map((s) => (
              <button key={s} type="button" role="radio" className="pill choice" aria-checked={f.status === s} onClick={() => f.setStatus(s)} style={chip}>
                {s !== 'all' && <span aria-hidden="true" style={{ width: 9, height: 9, borderRadius: '50%', border: '1.5px solid currentColor', background: STATUS_BG[s] }} />}{s === 'all' ? 'All' : s}
              </button>
            ))}
          </div>
        ) : (
          <div role="radiogroup" aria-label="Status" className="seg" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>
            {(['all', 'New', 'Learning', 'Known'] as const).map((s) => (
              <button key={s} type="button" role="radio" aria-checked={f.status === s} onClick={() => f.setStatus(s)} style={{ height: 42, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontSize: 13, fontWeight: 600 }}>
                {s !== 'all' && <span aria-hidden="true" style={{ width: 9, height: 9, borderRadius: '50%', border: '1.5px solid currentColor', background: STATUS_BG[s] }} />}
                {s === 'all' ? 'All' : s}
              </button>
            ))}
          </div>
        )}
      </section>
      {f.rows.length > 0 && (
        <section className="sec" style={{ gap: compact ? 8 : 10 }}>
          {compact ? head('Lesson', '课', 'kè') : <div className="sec-head"><h2 style={{ fontSize: 19 }}>Lesson <span style={{ fontWeight: 500, fontSize: 13, color: 'var(--grey)', fontFamily: 'var(--sans)' }}><span className="hz" style={{ fontWeight: 400 }}>课</span> · kè</span></h2><p>{f.lessons.length ? `${f.lessons.length} selected · any of them` : 'pick one or more'}</p></div>}
          {rows.map((r) => (
            <div key={r.name} role="group" aria-label={r.name} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {!compact && <p style={{ margin: 0, fontSize: 12, fontWeight: 700, letterSpacing: 0.6, textTransform: 'uppercase', color: 'var(--grey)' }}>{r.name}</p>}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: compact ? 5 : 6 }}>
                {r.items.map((l) => (
                  <button key={l} type="button" className="pill choice" aria-pressed={f.lessons.includes(l)} onClick={() => f.toggleLesson(l)} style={{ ...chip, minWidth: compact ? 38 : 44, justifyContent: 'center' }}>
                    {BOOK_ZH[l] && <span className="hz" style={{ fontSize: 14 }}>{BOOK_ZH[l]}</span>}{l}
                  </button>
                ))}
              </div>
            </div>
          ))}
          {(lessonsHidden || allLessons) && more(allLessons, setAllLessons)}
        </section>
      )}
      <section className="sec" style={{ gap: compact ? 8 : 10 }}>
        {compact ? head('Topic', '类别', 'lèibié') : <div className="sec-head"><h2 style={{ fontSize: 19 }}>Topic</h2><p>A–Z</p></div>}
        <div role="group" aria-label="Topic" style={{ display: 'flex', flexWrap: 'wrap', gap: compact ? 5 : 6 }}>
          {topics.map((t) => (
            <button key={t.name} type="button" className="pill choice" aria-pressed={f.topic === t.name} onClick={() => f.setTopic(t.name)} style={chip}>
              <span className="hz" style={{ fontSize: 14 }}>{t.zh}</span>{t.label}
            </button>
          ))}
        </div>
        {more(allTopics, setAllTopics)}
      </section>
    </>
  );
}

/** The word, like the back of a flashcard, plus its status. */
function WordCard({ w, onStatus, footer }: { w: Word; onStatus: (s: Status) => void; footer?: string }) {
  return (
    <>
      <div style={{ flex: footer ? 'none' : 1, flexShrink: 0, background: 'var(--paper)', border: '2px solid var(--ink)', borderRadius: 24, padding: '18px 20px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="pill" style={{ background: STATUS_BG[w.status] }}>{w.status}</span>
          <button type="button" onClick={() => speak(w.hz)} aria-label="Play pronunciation" style={{ width: 48, height: 48, borderRadius: '50%', border: '2px solid var(--ink)', background: 'var(--orange)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon.Speaker /></button>
        </div>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: '6px 14px', flexWrap: 'wrap' }}>
          <p lang="zh-Hans" className="hz" style={{ margin: 0, fontSize: w.hz.length > 5 ? 42 : w.hz.length > 3 ? 52 : 60, lineHeight: 1, overflowWrap: 'anywhere' }}>{w.hz}</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, paddingBottom: 4 }}>
            <p className="accent" style={{ margin: 0, fontSize: 24, fontWeight: 600, lineHeight: 1 }}>{w.py}</p>
            <p className="serif" style={{ margin: 0, fontSize: 22, lineHeight: 1.1 }}>{w.en}</p>
          </div>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {w.pos && <span className="pill">{w.pos}</span>}
          {w.mw && <span className="pill">measure word <span className="hz" style={{ fontWeight: 400 }}>{w.mw}</span></span>}
          {w.topics.map((t) => <span key={t} className="pill"><span className="hz" style={{ fontWeight: 400 }}>{zhOf(t)}</span> {t}</span>)}
          {(w.lessons ?? []).map((l) => <span key={l} className="pill" style={{ borderStyle: 'dashed' }}>{l}</span>)}
        </div>
        {w.ex && (
          <>
            <svg width="100%" height="8" viewBox="0 0 318 8" preserveAspectRatio="none" fill="none" aria-hidden="true"><path d="M2 5 C80 2 160 6 316 3" stroke="#1C1A18" strokeWidth="1.5" strokeLinecap="round" strokeDasharray="2 6" /></svg>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <p className="hand accent" style={{ margin: 0, fontSize: 17 }}>example</p>
                <button type="button" onClick={() => speak(w.ex)} className="pill" style={{ minHeight: 36, background: 'transparent', fontSize: 13 }}><Icon.Speaker size={16} /> listen</button>
              </div>
              <p lang="zh-Hans" className="hz" style={{ margin: 0, fontSize: 22, lineHeight: 1.3 }}>{w.ex}</p>
              {w.exPy && <p className="muted" style={{ margin: 0, fontSize: 14, lineHeight: 1.3 }}>{w.exPy}</p>}
              {w.exEn && <p style={{ margin: 0, fontSize: 15, lineHeight: 1.3 }}>{w.exEn}</p>}
            </div>
          </>
        )}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flexShrink: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <p className="serif" style={{ margin: 0, fontSize: 18 }}>Status</p>
          <p className="muted" style={{ margin: 0, fontSize: 12 }}>{w.created ? `added ${added(w.created)} · ` : ''}synced with Notion</p>
        </div>
        <div role="radiogroup" aria-label="Word status" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
          {(['New', 'Learning', 'Known'] as const).map((s) => (
            <button key={s} type="button" role="radio" className="choice" aria-checked={w.status === s} onClick={() => onStatus(s)} style={{ height: 44, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontSize: 14, fontWeight: 600 }}>
              <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: '50%', border: '1.5px solid currentColor', background: STATUS_BG[s] }} />{s}
            </button>
          ))}
        </div>
        {footer && <p className="muted" style={{ margin: 0, fontSize: 12 }}>{footer}</p>}
      </div>
    </>
  );
}
