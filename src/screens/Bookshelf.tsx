import { useMemo, useState } from 'react';
import { go, routeParams } from '../App';
import { Icon } from '../components';
import { ErrorState, Loading } from '../components/states';
import { lastText, useBooks } from '../lib/books';
import { BOOK_COURSES, courseColor, shelfOrder, type BookText, type Pattern } from '../../shared/books';
import KeyPrompt from './KeyPrompt';

type View = 'books' | 'grammar';

export default function Bookshelf() {
  const books = useBooks();
  const [view, setViewState] = useState<View>(() => (routeParams().get('view') === 'grammar' ? 'grammar' : 'books'));
  const setView = (v: View) => {
    setViewState(v);
    history.replaceState(null, '', v === 'grammar' ? '#/bookshelf?view=grammar' : '#/bookshelf');
  };

  if (books.error?.status === 401) return <KeyPrompt onDone={() => void books.retry()} />;
  const data = books.data;

  return (
    <main className="screen">
      <div className="scroll shelf-scroll" style={{ padding: '24px 16px 28px', gap: 22 }}>
        <div className="shelf-head">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12 }}>
            <div>
              <h1 className="serif" style={{ margin: 0, fontSize: 34, lineHeight: 1 }}>Bookshelf</h1>
              <p className="muted" style={{ margin: '4px 0 0', fontSize: 14 }}>
                <span className="hz" style={{ fontWeight: 400 }}>书架</span> · shūjià{data ? ` · ${data.texts.length} texts` : ''}
              </p>
            </div>
            <p className="hand accent tilt" style={{ margin: '0 0 2px', fontSize: 17 }}>读一读 · have a read</p>
          </div>
          <div role="tablist" aria-label="Bookshelf view" className="shelf-switch">
            {([['books', '书', 'Books'], ['grammar', '语法', 'Grammar']] as const).map(([k, zh, en]) => (
              <button key={k} type="button" role="tab" aria-selected={view === k} onClick={() => setView(k)}>
                <span className="hz" style={{ fontSize: 17 }}>{zh}</span>
                <span style={{ fontSize: 14, fontWeight: 600 }}>{en}</span>
              </button>
            ))}
          </div>
        </div>

        {!data && !books.error && <div style={{ display: 'flex', height: 420 }}><Loading cards={false} line="dusting the shelves" sub="reading your texts" zh="找书" /></div>}
        {!data && books.error && <div style={{ display: 'flex', flexDirection: 'column', minHeight: 480, gap: 10 }}><ErrorState error={books.error} what="texts" onRetry={() => void books.retry()} /></div>}
        {data && view === 'books' && <Shelves texts={data.texts} />}
        {data && view === 'grammar' && <Grammar patterns={data.patterns} texts={data.texts} />}
      </div>
    </main>
  );
}

const open = (t: BookText) => go(`text?id=${t.id}`);
const statusLabel = (t: BookText) => (t.status === 'Studying' || t.status === 'Reviewing' ? 'Studying' : t.status === 'Mastered' ? 'Mastered' : 'Not started');

function Shelves({ texts }: { texts: BookText[] }) {
  const cont = useMemo(() => {
    const id = lastText();
    return texts.find((t) => t.id === id) ?? texts.filter((t) => t.status === 'Studying' || t.status === 'Reviewing').sort(shelfOrder)[0] ?? null;
  }, [texts]);
  const shelves = BOOK_COURSES.map((c) => ({ ...c, items: texts.filter((t) => t.course === c.name).sort(shelfOrder) })).filter((s) => s.items.length);
  const others = texts.filter((t) => !BOOK_COURSES.some((c) => c.name === t.course));

  if (!texts.length) {
    return <p className="muted" style={{ margin: 0, fontSize: 15, lineHeight: 1.45 }}>No texts yet. Add your lesson texts to 课文 · Texts in Notion and they’ll show up here.</p>;
  }
  return (
    <>
      {cont && (
        <button type="button" onClick={() => open(cont)} className="shelf-continue" aria-label={`Continue reading ${cont.title}`}>
          <span aria-hidden="true" style={{ flex: 'none', width: 44, height: 64, border: '2px solid var(--ink)', borderRadius: '5px 5px 3px 3px', background: courseColor(cont.course), display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700 }}>{cont.code}</span>
          <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3, textAlign: 'left' }}>
            <span className="muted" style={{ fontSize: 12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em' }}>{lastText() === cont.id ? 'Continue reading' : 'Pick up where you are'}</span>
            <span className="hz" style={{ fontSize: 21, lineHeight: 1.1 }}>{cont.zh}</span>
            <span className="muted" style={{ fontSize: 13 }}>{cont.title.split('·')[0].trim()}</span>
          </span>
          <span aria-hidden="true" className="hand" style={{ flex: 'none', fontSize: 22 }}>→</span>
        </button>
      )}
      <div className="shelf-grid">
        {shelves.map((s) => (
          <section key={s.name} aria-label={`${s.name} shelf`} className={s.items.length > 6 ? 'shelf shelf-wide' : 'shelf'}>
            <div className="sec-head">
              <h2 style={{ fontSize: 15, fontFamily: 'var(--sans)', fontWeight: 600 }}>
                <span className="hz" style={{ fontSize: 20 }}>{s.zh}</span> <span className="serif" style={{ fontSize: 20 }}>{s.name}</span> <span className="muted" style={{ fontWeight: 500, fontSize: 12 }}>{s.py}</span>
              </h2>
              <p>{s.items.length} {s.items.length === 1 ? 'text' : 'texts'}</p>
            </div>
            <Shelf items={s.items} color={s.color} />
          </section>
        ))}
        {others.length > 0 && (
          <section aria-label="Other texts" className="shelf shelf-wide">
            <div className="sec-head"><h2 style={{ fontSize: 20 }}>Other</h2><p>{others.length} texts</p></div>
            <Shelf items={others.sort(shelfOrder)} color="var(--paper)" />
          </section>
        )}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 16px', fontSize: 12, color: 'var(--grey)' }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Ribbon />Studying</span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Done />Mastered</span>
        <span>Set a text’s status when you open it.</span>
      </div>
    </>
  );
}

function Shelf({ items, color }: { items: BookText[]; color: string }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      <div className="shelf-row">
        {items.map((t) => {
          const st = statusLabel(t);
          return (
            <button key={t.id} type="button" className="spine" onClick={() => open(t)} aria-label={`${t.code} · ${t.zh} · ${st}`} title={`${t.title} · ${st}`} style={{ background: color, minHeight: 70 + Array.from(t.zh).length * 17 }}>
              <span style={{ fontSize: 11, fontWeight: 700, lineHeight: 1 }}>{t.code}</span>
              <span className="hz spine-title">{t.zh}</span>
              <span aria-hidden="true" style={{ height: 14, display: 'flex', alignItems: 'center' }}>{st === 'Studying' ? <Ribbon /> : st === 'Mastered' ? <Done /> : null}</span>
            </button>
          );
        })}
      </div>
      <div aria-hidden="true" style={{ height: 10, background: 'var(--ink)', borderRadius: 3 }} />
    </div>
  );
}

const Ribbon = () => <svg width="12" height="14" viewBox="0 0 12 14" fill="none" aria-hidden="true"><path d="M1.5 1 H10.5 V13 L6 9.5 L1.5 13 Z" fill="#1C1A18" /></svg>;
const Done = () => <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true"><circle cx="7" cy="7" r="6" fill="#1C1A18" /><path d="M4 7.2 L6.1 9.2 L10 5" stroke="#F3EDE3" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>;

// ---------------------------------------------------------------------------

const COURSE_CHIPS = [{ key: 'all', label: 'All', color: 'transparent' }, ...BOOK_COURSES.map((c) => ({ key: c.name, label: c.name, color: c.color }))];

function Grammar({ patterns, texts }: { patterns: Pattern[]; texts: BookText[] }) {
  const [q, setQ] = useState('');
  const [course, setCourse] = useState('all');
  const [openId, setOpenId] = useState<string | null>(null);
  const byId = useMemo(() => new Map(texts.map((t) => [t.id, t])), [texts]);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return patterns
      .map((p) => {
        const inTexts = p.texts.map((id) => byId.get(id)).filter((t): t is BookText => !!t).sort((a, b) => a.course.localeCompare(b.course) || (a.lesson || 999) - (b.lesson || 999));
        return { p, inTexts, shown: course === 'all' ? inTexts : inTexts.filter((t) => t.course === course) };
      })
      .filter((x) => course === 'all' || x.shown.length)
      .filter((x) => !s || `${x.p.p} ${x.p.py} ${x.p.m} ${x.p.x}`.toLowerCase().includes(s))
      .sort((a, b) => b.inTexts.length - a.inTexts.length || a.p.p.localeCompare(b.p.p));
  }, [patterns, byId, q, course]);

  return (
    <>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <label style={{ position: 'relative', display: 'block' }}>
          <span className="sr-only">Search structures</span>
          <span aria-hidden="true" style={{ position: 'absolute', left: 13, top: '50%', transform: 'translateY(-50%)', lineHeight: 0 }}><Icon.Search /></span>
          <input type="search" value={q} onChange={(e) => { setQ(e.target.value); setOpenId(null); }} placeholder="Search 在, 吧, “or”…" style={{ width: '100%', height: 48, padding: '0 14px 0 42px', border: '2px solid var(--ink)', borderRadius: 14, background: 'var(--paper)', fontSize: 15 }} />
        </label>
        <div className="scroll-x" role="group" aria-label="Course">
          {COURSE_CHIPS.map((c) => (
            <button key={c.key} type="button" className="pill choice" aria-pressed={course === c.key} onClick={() => { setCourse(c.key); setOpenId(null); }} style={{ minHeight: 36, padding: '0 12px', fontSize: 13 }}>
              <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: '50%', border: '1.5px solid currentColor', background: c.color }} />{c.label}
            </button>
          ))}
        </div>
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>{list.length} {list.length === 1 ? 'structure' : 'structures'} · most used first</p>
      </div>
      <div className="gram-grid">
        {list.map(({ p, shown }) => {
          const isOpen = openId === p.id;
          return (
            <article key={p.id} className="gram-card">
              <button type="button" aria-expanded={isOpen} onClick={() => setOpenId(isOpen ? null : p.id)} style={{ width: '100%', padding: '12px 14px', border: 'none', background: 'transparent', display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: 4, textAlign: 'left' }}>
                <span style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
                  <span className="hz" style={{ fontSize: 18, lineHeight: 1.25 }}>{p.p}</span>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" style={{ flex: 'none', marginTop: 3, transform: isOpen ? 'rotate(180deg)' : undefined }}><path d="M6 9 L12 15 L18 9" stroke="#1C1A18" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </span>
                {p.py && <span className="muted" style={{ fontSize: 12 }}>{p.py}</span>}
                {p.m && <span style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.3 }}>{p.m}</span>}
                {shown.length > 0 && (
                  <span style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
                    {shown.map((t) => <span key={t.id} style={{ height: 22, padding: '0 7px', border: '1.5px solid var(--ink)', borderRadius: 6, background: courseColor(t.course), display: 'flex', alignItems: 'center', fontSize: 11, fontWeight: 700 }}>{t.code}</span>)}
                  </span>
                )}
              </button>
              {isOpen && (
                <div style={{ padding: '0 14px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {p.x && <p style={{ margin: 0, paddingTop: 10, borderTop: '1.5px dashed rgba(28,26,24,0.35)', fontSize: 14, lineHeight: 1.5 }}>{p.x}</p>}
                  {shown.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <span className="accent" style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Read it in</span>
                      <span style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {shown.map((t) => (
                          <button key={t.id} type="button" onClick={() => open(t)} style={{ minHeight: 36, padding: '0 10px', border: '1.5px solid var(--ink)', borderRadius: 10, background: courseColor(t.course), display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600 }}>
                            <span style={{ fontWeight: 700 }}>{t.code}</span><span className="hz" style={{ fontWeight: 400 }}>{t.zh}</span> ›
                          </button>
                        ))}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>
      {list.length === 0 && <p className="muted" style={{ margin: 0, fontSize: 14 }}>No structures match. Try another word or course.</p>}
      <p className="muted" style={{ margin: 0, fontSize: 12, lineHeight: 1.4 }}>From 语法 in Notion. Each structure lists the texts it appears in.</p>
    </>
  );
}
