import { useEffect, useState } from 'react';
import { ApiError, DEMO, getKey } from './api';
import { read, write } from './storage';
import { localToday } from '../../shared/srs';
import type { BooksResponse, TextDetail, TextStatus } from '../../shared/books';
import { DEMO_BOOKS, DEMO_TEXT } from './demo-books';

// Texts and grammar from Notion, kept on the phone like the dictionary:
// shown at once from the last copy, refreshed in the background.

const FRESH_MS = 60_000;
interface Entry<T> { data: T | null; at: number; error: ApiError | null; loading: boolean }
const entries = new Map<string, Entry<any>>();
const inflight = new Map<string, Promise<void>>();
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { ...init, headers: { 'Content-Type': 'application/json', 'x-app-key': getKey(), ...(init?.headers || {}) } });
  } catch { throw new ApiError(0, 'offline'); }
  if (!res.ok) {
    let msg = res.statusText;
    try { const j = await res.json(); msg = j.message || j.error || msg; } catch { /* not json */ }
    throw new ApiError(res.status, msg);
  }
  return res.json() as Promise<T>;
}

function entry<T>(key: string): Entry<T> {
  let e = entries.get(key);
  if (!e) {
    const c = read<{ data: T; at: number } | null>(key, null);
    e = { data: c?.data ?? null, at: c?.at ?? 0, error: null, loading: false };
    entries.set(key, e);
  }
  return e;
}

function refresh<T>(key: string, load: () => Promise<T>, force = false): Promise<void> {
  const e = entry<T>(key);
  if (inflight.has(key)) return inflight.get(key)!;
  if (!force && e.data && Date.now() - e.at < FRESH_MS) return Promise.resolve();
  e.loading = true; e.error = null; emit();
  const p = load()
    .then((data) => { e.data = data; e.at = Date.now(); write(key, { data, at: e.at }); })
    .catch((err) => { e.error = err instanceof ApiError ? err : new ApiError(0, String(err)); })
    .finally(() => { e.loading = false; inflight.delete(key); emit(); });
  inflight.set(key, p);
  return p;
}

function useEntry<T>(key: string | null, load: () => Promise<T>) {
  const [, tick] = useState(0);
  useEffect(() => {
    const f = () => tick((n) => n + 1);
    subs.add(f);
    if (key) void refresh(key, load);
    return () => { subs.delete(f); };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const e = key ? entry<T>(key) : null;
  return {
    data: e?.data ?? null,
    error: e && !e.data ? e.error : e?.error?.status === 401 ? e.error : null,
    loading: !!e && !e.data && !e.error,
    retry: () => (key ? refresh(key, load, true) : Promise.resolve()),
  };
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const BOOKS_KEY = 'pc.cache.books';

export function useBooks() {
  return useEntry<BooksResponse>(BOOKS_KEY, async () => (DEMO ? (await wait(300), DEMO_BOOKS) : call<BooksResponse>('/api/books')));
}

export function useTextDetail(id: string | null) {
  return useEntry<TextDetail>(id ? `pc.cache.text.${id}` : null, async () => (DEMO ? (await wait(300), { ...DEMO_TEXT, id: id! }) : call<TextDetail>(`/api/books?text=${encodeURIComponent(id!)}`)));
}

/** Set a text's status: changes the shelf right away, then saves to Notion. */
export async function setTextStatus(id: string, status: TextStatus) {
  const e = entry<BooksResponse>(BOOKS_KEY);
  const before = e.data;
  if (e.data) {
    e.data = { ...e.data, texts: e.data.texts.map((t) => (t.id === id ? { ...t, status } : t)) };
    write(BOOKS_KEY, { data: e.data, at: e.at }); emit();
  }
  if (DEMO) return;
  try {
    await call('/api/books', { method: 'POST', body: JSON.stringify({ id, status, today: localToday() }) });
  } catch (err) {
    e.data = before; if (before) write(BOOKS_KEY, { data: before, at: e.at }); emit();
    throw err;
  }
}

const LAST = 'pc.lastText';
export const lastText = (): string | null => read<string | null>(LAST, null);
export const rememberText = (id: string) => write(LAST, id);

if (typeof window !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && entries.has(BOOKS_KEY)) void refresh(BOOKS_KEY, () => (DEMO ? Promise.resolve(DEMO_BOOKS) : call<BooksResponse>('/api/books'))); });
}
