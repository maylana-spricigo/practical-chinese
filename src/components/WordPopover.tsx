import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { go } from '../App';
import { Icon } from '../components';
import { speak } from '../lib/speak';
import type { Word } from '../../shared/types';
import type { Status } from '../../shared/srs';

export const STATUS_BG: Record<Status, string> = { New: 'var(--orange)', Learning: 'var(--pink)', Known: 'var(--sage)' };
/** Darker shades of the status colours, for the dotted line under a word in a text (the light ones vanish on cream). */
export const STATUS_LINE: Record<Status, string> = { New: '#D2541A', Learning: '#C9607A', Known: '#5E7350' };
const EDGE = 16; // keep this far from the screen's edges
const GAP = 10; // between the word and the pop-up

interface Place { left: number; top: number; arrow: number; above: boolean }

/**
 * A word's pinyin, meaning and status, next to the word that was tapped.
 * Opens below the word, or above it when there isn't room below; shifts sideways to stay on screen.
 * Closes on Escape, a tap elsewhere, scrolling or resizing.
 */
export default function WordPopover({ anchor, word, onClose, onStatus }: { anchor: HTMLElement; word: Word; onClose: () => void; onStatus: (s: Status) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<Place | null>(null);

  useLayoutEffect(() => {
    const pop = ref.current;
    if (!pop) return;
    const a = anchor.getBoundingClientRect();
    const { width: w, height: h } = pop.getBoundingClientRect();
    const vw = window.innerWidth, vh = window.innerHeight;
    const below = vh - a.bottom - GAP - EDGE, aboveRoom = a.top - GAP - EDGE;
    const above = h > below && aboveRoom > below;
    const center = a.left + a.width / 2;
    const left = Math.max(EDGE, Math.min(center - w / 2, vw - EDGE - w));
    const top = above ? Math.max(EDGE, a.top - GAP - h) : a.bottom + GAP;
    setPlace({ left, top, above, arrow: Math.max(16, Math.min(center - left, w - 16)) });
  }, [anchor, word]);

  useLayoutEffect(() => {
    const away = (e: Event) => {
      const t = e.target as Node;
      if (ref.current?.contains(t) || anchor.contains(t)) return;
      onClose();
    };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { onClose(); anchor.focus(); } };
    const opened = Date.now();
    // Scrolling the page moves the word away from its pop-up, so close it (but not for a scroll the tap itself caused).
    const scroll = (e: Event) => { if (Date.now() - opened > 250 && !ref.current?.contains(e.target as Node)) onClose(); };
    document.addEventListener('pointerdown', away, true);
    document.addEventListener('keydown', key);
    window.addEventListener('scroll', scroll, true);
    window.addEventListener('resize', onClose);
    return () => {
      document.removeEventListener('pointerdown', away, true);
      document.removeEventListener('keydown', key);
      window.removeEventListener('scroll', scroll, true);
      window.removeEventListener('resize', onClose);
    };
  }, [anchor, onClose]);

  return createPortal(
    <div ref={ref} role="dialog" aria-label={`${word.hz}, ${word.py}`} className="word-pop"
      style={{ left: place?.left ?? -9999, top: place?.top ?? 0, visibility: place ? 'visible' : 'hidden' }}>
      <span aria-hidden="true" className={place?.above ? 'word-pop-arrow down' : 'word-pop-arrow'} style={{ left: (place?.arrow ?? 20) - 7 }} />
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1, overflowWrap: 'anywhere' }}>
          <span className="hz" lang="zh-Hans" style={{ fontSize: 24, lineHeight: 1.15 }}>{word.hz}</span>
          <span style={{ fontSize: 15, fontWeight: 600 }}>{word.py}</span>
          <span className="muted" style={{ fontSize: 13 }}>{word.en}</span>
        </div>
        <button type="button" onClick={() => speak(word.hz)} aria-label={`Listen: ${word.hz}`} className="word-pop-btn" style={{ background: 'var(--pink)' }}><Icon.Speaker size={18} /></button>
        <button type="button" onClick={() => { onClose(); go(`dictionary?q=${encodeURIComponent(word.hz)}`); }} aria-label={`Open ${word.hz} in the Dictionary`} title="Open in Dictionary" className="word-pop-btn">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M14 4 H20 V10 M20 4 L11 13 M18 14 V19 C18 19.6 17.6 20 17 20 H5 C4.4 20 4 19.6 4 19 V7 C4 6.4 4.4 6 5 6 H10" stroke="#1C1A18" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      </div>
      <div role="radiogroup" aria-label="Your status for this word" className="word-pop-status">
        {(['New', 'Learning', 'Known'] as const).map((s) => (
          <button key={s} type="button" role="radio" aria-checked={word.status === s} onClick={() => onStatus(s)}>
            <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: '50%', border: '1.5px solid var(--ink)', background: STATUS_BG[s] }} />{s}
          </button>
        ))}
      </div>
    </div>,
    document.body,
  );
}
