import { useCallback, useEffect, useMemo, useState } from 'react';
import { go, routeParams } from '../App';
import { Icon } from '../components';
import { ErrorState, Loading } from '../components/states';
import { rememberText, setTextStatus, useBooks, useTextDetail } from '../lib/books';
import { read, write } from '../lib/storage';
import { speak } from '../lib/speak';
import { patchWord, useStore } from '../lib/store';
import { enqueue } from '../lib/sync';
import WordPopover, { STATUS_BG, STATUS_LINE } from '../components/WordPopover';
import { localToday, manualStatus } from '../../shared/srs';
import { useWide } from '../lib/wide';
import { BOOK_COURSES, courseColor, TEXT_STATUSES, tokenize, type Pattern, type TextDetail, type TextStatus } from '../../shared/books';
import type { Word } from '../../shared/types';
import type { Status } from '../../shared/srs';
import KeyPrompt from './KeyPrompt';

type Tab = 'text' | 'patterns' | 'notes' | 'words';
const PUNCT = /^[，。！？、；：…—“”‘’（）《》.,!?;:)\]]+/;

export default function BookText() {
  const id = routeParams().get('id');
  const wide = useWide();
  const books = useBooks();
  const detail = useTextDetail(id);
  const words = useStore('words');
  const [tab, setTab] = useState<Tab>(wide ? 'patterns' : 'text');
  const [opt, setOptState] = useState(() => read('pc.opt.reader.v2', { py: false, en: false }));
  const setOpt = (patch: Partial<typeof opt>) => setOptState((o) => { const n = { ...o, ...patch }; write('pc.opt.reader.v2', n); return n; });
  const [saveErr, setSaveErr] = useState(false);

  useEffect(() => { if (id) rememberText(id); }, [id]);
  useEffect(() => { if (wide && tab === 'text') setTab('patterns'); }, [wide]); // eslint-disable-line react-hooks/exhaustive-deps

  const meta = books.data?.texts.find((t) => t.id === id) ?? null;
  const patterns = useMemo(() => (meta && books.data ? books.data.patterns.filter((p) => meta.patterns.includes(p.id)) : []), [meta, books.data]);
  const vocab = useMemo(() => {
    if (!meta || !words.items) return [];
    const ids = new Set(meta.vocab.map((v) => v.replace(/-/g, '')));
    return words.items.filter((w) => ids.has(w.id.replace(/-/g, '')));
  }, [meta, words.items]);

  if (books.error?.status === 401 || detail.error?.status === 401) return <KeyPrompt onDone={() => { void books.retry(); void detail.retry(); }} />;
  if (!id) { go('bookshelf'); return null; }

  const d = detail.data;
  const course = BOOK_COURSES.find((c) => c.name === meta?.course);
  const numbered = !!meta?.lesson;
  const changeStatus = (s: TextStatus) => { setSaveErr(false); setTextStatus(meta!.id, s).catch(() => setSaveErr(true)); };

  const TABS: { key: Tab; zh: string; en: string; n?: number }[] = [
    ...(wide ? [] : [{ key: 'text' as Tab, zh: '课文', en: 'Text' }]),
    { key: 'patterns', zh: '语法', en: 'Patterns', n: patterns.length },
    { key: 'notes', zh: '注释', en: 'Notes', n: d?.notes.length },
    { key: 'words', zh: '词语', en: 'Words', n: meta?.vocab.length },
  ];

  const head = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <button type="button" onClick={() => go('bookshelf')} style={{ minHeight: 44, border: 'none', background: 'transparent', padding: 0, display: 'flex', alignItems: 'center', gap: 6, fontSize: 14, fontWeight: 600 }}><Icon.Back />Bookshelf</button>
        {meta && <span className="pill" style={{ height: 28, background: courseColor(meta.course), fontSize: 12, fontWeight: 700 }}>{course && <span className="hz" style={{ fontWeight: 400 }}>{course.zh}</span>}{meta.title.split('·')[0].trim()}</span>}
      </div>
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}>
          <h1 className="hz book-title" style={{ margin: 0, fontSize: 30, lineHeight: 1.1 }}>{meta?.zh ?? '…'}</h1>
          {(d?.titlePy || d?.titleEn) && <p className="muted" style={{ margin: 0, fontSize: 14 }}>{[d.titlePy, d.titleEn].filter(Boolean).join(' · ')}</p>}
        </div>
        {wide && numbered && <PractiseBtn code={meta!.code} />}
      </div>
      {meta && (
        <div role="radiogroup" aria-label="Your status for this text" style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
          {TEXT_STATUSES.map((s) => (
            <button key={s} type="button" role="radio" aria-checked={meta.status === s} className="pill choice" onClick={() => changeStatus(s)} style={{ minHeight: 32, padding: '0 10px', fontSize: 12 }}>{s}</button>
          ))}
          {saveErr && <span role="alert" className="accent" style={{ fontSize: 12, fontWeight: 600 }}>Couldn’t save to Notion. Try again.</span>}
        </div>
      )}
    </div>
  );

  const body = !d && !detail.error
    ? <div style={{ display: 'flex', height: 360 }}><Loading cards={false} line="opening the book" sub="reading the text" zh="打开书" /></div>
    : !d
      ? <div style={{ display: 'flex', flexDirection: 'column', minHeight: 420, gap: 10 }}><ErrorState error={detail.error} what="text" onRetry={() => void detail.retry()} /></div>
      : null;

  const textPane = d && <TextPane d={d} opt={opt} setOpt={setOpt} words={words.items ?? []} />;
  const side = d && (
    <>
      {tab === 'patterns' && <Patterns list={patterns} />}
      {tab === 'notes' && <Notes d={d} />}
      {tab === 'words' && <Words list={vocab} total={meta?.vocab.length ?? 0} loading={!words.items} code={numbered ? meta!.code : null} />}
    </>
  );
  const tabs = (
    <div role="tablist" aria-label="Lesson sections" className="book-tabs" style={{ gridTemplateColumns: `repeat(${TABS.length}, minmax(0, 1fr))` }}>
      {TABS.map((t) => (
        <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}>
          <span className="hz" style={{ fontSize: 16, lineHeight: 1.1 }}>{t.zh}</span>
          <span className="muted" style={{ fontSize: 11, fontWeight: 600 }}>{t.en}{t.n ? ` ${t.n}` : ''}</span>
        </button>
      ))}
    </div>
  );

  if (wide) {
    return (
      <main className="screen" style={{ flexDirection: 'row' }}>
        <div className="scroll" style={{ padding: '28px 36px 32px 40px', gap: 16, flex: 1, minWidth: 0 }}>
          {head}
          {body ?? textPane}
        </div>
        <aside style={{ flex: 'none', width: 400, borderLeft: '2px solid var(--ink)', background: 'var(--paper)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          <div style={{ flex: 'none', padding: '12px 16px 0', borderBottom: '2px solid var(--ink)' }}>{tabs}</div>
          <div className="scroll" style={{ padding: 16, gap: 14 }}>{body ? null : side}</div>
        </aside>
      </main>
    );
  }

  return (
    <main className="screen">
      <div style={{ flex: 'none', padding: '14px 16px 0', borderBottom: '2px solid var(--ink)', display: 'flex', flexDirection: 'column', gap: 12 }}>
        {head}
        {tabs}
      </div>
      <div className="scroll" style={{ padding: '16px 16px 24px', gap: 16 }}>
        {body ?? (tab === 'text' ? textPane : side)}
      </div>
      {numbered && (
        <div style={{ flex: 'none', padding: '10px 16px calc(14px + var(--safe-bottom))', borderTop: '2px solid var(--ink)', background: 'var(--cream)' }}>
          <PractiseBtn code={meta!.code} full />
        </div>
      )}
    </main>
  );
}

function PractiseBtn({ code, full }: { code: string; full?: boolean }) {
  return (
    <button type="button" className="btn" onClick={() => go(`flashcards?lesson=${encodeURIComponent(code)}`)} style={{ flex: 'none', width: full ? '100%' : undefined, background: 'var(--orange)', borderRadius: 14, minHeight: full ? 52 : 48 }}>
      Practise this lesson <span aria-hidden="true">→</span>
    </button>
  );
}

function TextPane({ d, opt, setOpt, words }: { d: TextDetail; opt: { py: boolean; en: boolean }; setOpt: (p: Partial<{ py: boolean; en: boolean }>) => void; words: Word[] }) {
  const all = d.parts.flatMap((p) => p.lines.map((l) => l.zh)).join('');
  const [shown, setShown] = useState<Record<number, boolean>>({});
  const [lineOpen, setLineOpen] = useState<Record<string, boolean>>({});
  const [sel, setSel] = useState<{ key: string; el: HTMLElement; hz: string } | null>(null);
  // The dictionary by hanzi, for splitting lines into tappable words.
  const dict = useMemo(() => { const m = new Map<string, Word>(); for (const w of words) if (w.hz && !m.has(w.hz)) m.set(w.hz, w); return m; }, [words]);
  const longest = useMemo(() => Math.min(8, Math.max(1, ...Array.from(dict.keys(), (k) => Array.from(k).length))), [dict]);
  const close = useCallback(() => setSel(null), []);
  const selWord = sel ? dict.get(sel.hz) : undefined;
  const setStatus = (w: Word, s: Status) => {
    if (w.status === s) return;
    const today = localToday();
    enqueue({ type: 'status', id: w.id, status: s, today });
    patchWord(w.id, { status: s, ...manualStatus(s, today) });
  };
  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <button type="button" className="pill choice" aria-pressed={opt.py} onClick={() => setOpt({ py: !opt.py })} style={{ minHeight: 40, padding: '0 14px', fontSize: 13 }}>Pinyin</button>
        <button type="button" className="pill choice" aria-pressed={opt.en} onClick={() => setOpt({ en: !opt.en })} style={{ minHeight: 40, padding: '0 14px', fontSize: 13 }}>English</button>
        <button type="button" className="pill" onClick={() => speak(all)} style={{ marginLeft: 'auto', minHeight: 40, padding: '0 14px', fontSize: 13, background: 'var(--paper)', borderWidth: 2 }}>
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M3 1.8 L12 7 L3 12.2 Z" fill="#1C1A18" /></svg>Play all
        </button>
      </div>
      {dict.size > 0 && (
        <div style={{ margin: '-4px 0 0', display: 'flex', flexDirection: 'column', gap: 6 }}>
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>Tap a word for its pinyin, meaning and status.</p>
          <p className="muted" style={{ margin: 0, display: 'flex', flexWrap: 'wrap', gap: '4px 14px', fontSize: 12 }}>
            {(['New', 'Learning', 'Known'] as const).map((s) => (
              <span key={s} style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span aria-hidden="true" style={{ width: 18, borderBottom: `2px dotted ${STATUS_LINE[s]}` }} />{s}</span>
            ))}
          </p>
        </div>
      )}
      {d.hints.map((h, i) => <p key={i} style={{ margin: 0, padding: '10px 12px', border: '1.5px dashed var(--ink)', borderRadius: 12, background: 'var(--paper)', fontSize: 14, lineHeight: 1.45 }}>{h}</p>)}
      {d.parts.map((p, i) => (
        <section key={i} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {p.title && <h2 className="serif" style={{ margin: '0 0 4px', fontSize: 18 }}>Part {p.title}</h2>}
          {p.lines.map((l, j) => {
            const key = `${i}-${j}`;
            const open = !!lineOpen[key];
            const canTranslate = !!(l.py || l.en);
            return (
              <div key={j} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '8px 0', borderBottom: '1.5px dashed rgba(28,26,24,0.3)' }}>
                {l.who && <span aria-hidden="true" className="who">{l.who}</span>}
                <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
                  <span className="hz book-line" lang="zh-Hans" style={{ fontWeight: 400, fontSize: 20, lineHeight: 1.6 }}>
                    {l.who && <span className="sr-only">{l.who}: </span>}
                    {(() => {
                      const toks = tokenize(l.zh, (w) => dict.has(w), longest);
                      // Punctuation right after a word stays on the same line as the word.
                      const lead = (s: string) => s.match(PUNCT)?.[0] ?? '';
                      return toks.map((k, n) => {
                        if (!k.w) {
                          const prev = toks[n - 1];
                          const text = prev?.w ? k.t.slice(lead(k.t).length) : k.t;
                          return text ? <span key={n}>{text}</span> : null;
                        }
                        const id = `${key}-${n}`;
                        const on = sel?.key === id;
                        const st = dict.get(k.t)?.status;
                        const next = toks[n + 1];
                        const tail = next && !next.w ? lead(next.t) : '';
                        const btn = (
                          <button type="button" className="tok" aria-expanded={on} aria-haspopup="dialog"
                            style={{ borderBottomColor: st ? STATUS_LINE[st] : undefined, background: on && st ? STATUS_BG[st] : undefined }}
                            onClick={(e) => setSel(on ? null : { key: id, el: e.currentTarget, hz: k.t })}>{k.t}</button>
                        );
                        return tail ? <span key={n} style={{ whiteSpace: 'nowrap' }}>{btn}{tail}</span> : <span key={n}>{btn}</span>;
                      });
                    })()}
                  </span>
                  {(opt.py || open) && l.py && <span className="muted book-py" style={{ fontSize: 13, lineHeight: 1.35 }}>{l.py}</span>}
                  {(opt.en || open) && l.en && <span className="book-en" style={{ fontFamily: 'var(--serif)', fontStyle: 'italic', fontSize: 15, lineHeight: 1.35 }}>{l.en}</span>}
                </div>
                {canTranslate && (
                  <button type="button" aria-pressed={open} onClick={() => setLineOpen((s) => ({ ...s, [key]: !open }))} aria-label="Translate this line" title="Translate this line" className="line-btn">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 8 L11 14 M4 14 L10 8 L12 5 M2 5 H14 M7 2 H8 M22 22 L17 12 L12 22 M14 18 H20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  </button>
                )}
                <button type="button" onClick={() => speak(l.zh)} aria-label={`Listen: ${l.zh}`} style={{ flex: 'none', width: 44, height: 44, border: 'none', background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon.Speaker size={20} /></button>
              </div>
            );
          })}
        </section>
      ))}
      {d.loose && opt.py && d.pinyin.length > 0 && <Block title="Pinyin" lines={d.pinyin} />}
      {d.loose && opt.en && d.english.length > 0 && <Block title="English" lines={d.english} italic />}
      {d.extras.map((x, i) => (
        <div key={i} style={{ border: '2px solid var(--ink)', borderRadius: 14, background: 'var(--paper)' }}>
          <button type="button" aria-expanded={!!shown[i]} onClick={() => setShown((s) => ({ ...s, [i]: !s[i] }))} style={{ width: '100%', minHeight: 48, padding: '0 14px', border: 'none', background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, fontSize: 14, fontWeight: 600, textAlign: 'left' }}>
            {x.title}
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" style={{ flex: 'none', transform: shown[i] ? 'rotate(180deg)' : undefined }}><path d="M6 9 L12 15 L18 9" stroke="#1C1A18" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
          {shown[i] && <div style={{ padding: '0 14px 14px', display: 'flex', flexDirection: 'column', gap: 6 }}>{x.lines.map((t, k) => <p key={k} style={{ margin: 0, fontSize: 14, lineHeight: 1.45 }}>{t}</p>)}</div>}
        </div>
      ))}
      {d.corrected && <p className="muted" style={{ margin: 0, fontSize: 12, lineHeight: 1.45 }}><strong>Corrected from the original:</strong> {d.corrected}</p>}
      {sel && selWord && <WordPopover anchor={sel.el} word={selWord} onClose={close} onStatus={(s) => setStatus(selWord, s)} />}
    </>
  );
}

function Block({ title, lines, italic }: { title: string; lines: string[]; italic?: boolean }) {
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: '12px 14px', border: '1.5px solid var(--ink)', borderRadius: 14, background: 'var(--paper)' }}>
      <h2 className="serif" style={{ margin: 0, fontSize: 16 }}>{title}</h2>
      {lines.map((t, i) => <p key={i} style={{ margin: 0, fontSize: italic ? 15 : 14, lineHeight: 1.45, fontFamily: italic ? 'var(--serif)' : undefined, fontStyle: italic ? 'italic' : undefined, color: italic ? undefined : 'var(--grey)' }}>{t}</p>)}
    </section>
  );
}

function Patterns({ list }: { list: Pattern[] }) {
  if (!list.length) return <p className="muted" style={{ margin: 0, fontSize: 14, lineHeight: 1.45 }}>No structures linked to this text yet. Link them in the Patterns column in Notion.</p>;
  return (
    <>
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>Structures this text uses, from 语法 in Notion.</p>
      {list.map((g) => (
        <article key={g.id} style={{ background: 'var(--cream)', border: '2px solid var(--ink)', borderRadius: 16, padding: 14, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <h2 className="hz" style={{ margin: 0, fontSize: 19, lineHeight: 1.25 }}>{g.p}</h2>
          {g.py && <span className="muted" style={{ fontSize: 12 }}>{g.py}</span>}
          {g.m && <span style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.3 }}>{g.m}</span>}
          {g.x && <span style={{ fontSize: 13, lineHeight: 1.5 }}>{g.x}</span>}
        </article>
      ))}
      <button type="button" onClick={() => go('bookshelf?view=grammar')} style={{ alignSelf: 'flex-start', minHeight: 44, border: 'none', background: 'transparent', padding: 0, fontSize: 14, fontWeight: 600, textDecoration: 'underline' }}>All structures ›</button>
    </>
  );
}

function Notes({ d }: { d: TextDetail }) {
  if (!d.notes.length && !d.tip) return <p className="muted" style={{ margin: 0, fontSize: 14, lineHeight: 1.45 }}>No notes for this text yet. Add a “注释 · Notes” section to the page in Notion.</p>;
  return (
    <>
      {d.tip && <p style={{ margin: 0, padding: '10px 12px', border: '1.5px solid var(--ink)', borderRadius: 12, background: 'var(--pink)', fontSize: 14, lineHeight: 1.45 }}><strong>Tip · </strong>{d.tip}</p>}
      <ol style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 12 }}>
        {d.notes.map((n, i) => (
          <li key={i} style={{ display: 'flex', gap: 12, paddingBottom: 12, borderBottom: '1.5px dashed rgba(28,26,24,0.3)' }}>
            <span aria-hidden="true" className="hand accent" style={{ flex: 'none', fontSize: 20, lineHeight: 1.2 }}>{i + 1}</span>
            <span style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              {n.zh && <button type="button" onClick={() => speak(n.zh)} aria-label={`Listen: ${n.zh}`} className="hz" style={{ alignSelf: 'flex-start', border: 'none', background: 'transparent', padding: 0, fontSize: 20, lineHeight: 1.2, textAlign: 'left' }}>{n.zh}</button>}
              <span style={{ fontSize: 14, lineHeight: 1.45 }}>{n.rest}</span>
            </span>
          </li>
        ))}
      </ol>
      {d.notesFooter && <p className="hand muted" style={{ margin: 0, fontSize: 15 }}>Notes by Claude from the text — check them against the book.</p>}
    </>
  );
}

function Words({ list, total, loading, code }: { list: Word[]; total: number; loading: boolean; code: string | null }) {
  if (!total) return <p className="muted" style={{ margin: 0, fontSize: 14 }}>No words linked to this text yet.</p>;
  return (
    <>
      {loading && <p className="muted" style={{ margin: 0, fontSize: 14 }}>Loading your dictionary…</p>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
        {list.map((w) => (
          <button key={w.id} type="button" onClick={() => speak(w.hz)} aria-label={`${w.hz}, ${w.py}, ${w.en}. Listen`} style={{ minHeight: 64, padding: '8px 10px', border: '2px solid var(--ink)', borderRadius: 12, background: 'var(--paper)', display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 2, textAlign: 'left' }}>
            <span className="hz" style={{ fontSize: 18, lineHeight: 1.15 }}>{w.hz}</span>
            <span className="muted" style={{ fontSize: 12, lineHeight: 1.25 }}>{w.py} · {w.en}</span>
          </button>
        ))}
      </div>
      {code && <button type="button" onClick={() => go(`dictionary?lesson=${encodeURIComponent(code)}`)} style={{ alignSelf: 'flex-start', minHeight: 44, border: 'none', background: 'transparent', padding: 0, fontSize: 14, fontWeight: 600, textDecoration: 'underline' }}>{code} words in the Dictionary ›</button>}
    </>
  );
}

