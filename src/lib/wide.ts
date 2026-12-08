import { useEffect, useState } from 'react';

/** Computer-size screen: sidebar instead of tab bar, side panels instead of bottom sheets. */
export const WIDE_QUERY = '(min-width: 1000px)';
const mq = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(WIDE_QUERY) : null);

export function useWide(): boolean {
  const [wide, setWide] = useState(() => !!mq()?.matches);
  useEffect(() => {
    const m = mq();
    if (!m) return;
    const on = () => setWide(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return wide;
}

/** Keyboard shortcuts on computers. Ignored while typing in a field. */
export function useKeys(map: Record<string, (e: KeyboardEvent) => void>, deps: unknown[]) {
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      // Enter and Space on a focused button or link belong to that button.
      if (t && (t.tagName === 'BUTTON' || t.tagName === 'A') && (e.key === 'Enter' || e.key === ' ')) return;
      if (document.querySelector('[role="dialog"]') && e.key !== 'Escape') return;
      const f = map[e.key] ?? map[e.key.toLowerCase()];
      if (f) { e.preventDefault(); f(e); }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
}
