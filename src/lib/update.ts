import { refresh } from './store';
import { flush, onDrained, pendingCount } from './sync';
import { read } from './storage';

declare const __BUILD_TIME__: string;
/** When this version of the app was built. */
export const BUILD_TIME: string = typeof __BUILD_TIME__ === 'string' ? __BUILD_TIME__ : '';

/** When the words were last fetched from Notion (ms), from the local copy. */
export function lastSynced(): number {
  return read<{ at?: number } | null>('pc.cache.words', null)?.at ?? 0;
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Wait until unsent answers have reached Notion (or give up after a while if offline). */
async function drain(ms: number) {
  if (!pendingCount()) return true;
  void flush();
  return Promise.race([new Promise<boolean>((r) => onDrained(() => r(true))), wait(ms).then(() => false)]);
}

/**
 * Force an update: send unsent answers, fetch words and sentences again, and
 * look for a newer version of the app. Returns 'reloading' when a new version
 * was found (the page reloads), otherwise 'current'.
 */
export async function updateApp(): Promise<{ result: 'reloading' | 'current'; unsent: number }> {
  await drain(8000);
  const unsent = pendingCount();
  await Promise.all([refresh('words', true), refresh('sentences', true)]);

  const newer = await serverIsNewer();
  const sw = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
  if (sw) {
    try { await sw.update(); } catch { /* offline: the check above decides */ }
    const incoming = sw.installing || sw.waiting;
    if (incoming) {
      // The new version takes over by itself (autoUpdate); reload once it does.
      await Promise.race([
        new Promise<void>((r) => navigator.serviceWorker.addEventListener('controllerchange', () => r(), { once: true })),
        wait(10000),
      ]);
      location.reload();
      return { result: 'reloading', unsent };
    }
  }
  // The new version may already be installed in the background while this page still runs the old one.
  if (newer) {
    location.reload();
    return { result: 'reloading', unsent };
  }
  return { result: 'current', unsent };
}

/** True when the server has a different build from the one running here. */
async function serverIsNewer(): Promise<boolean> {
  if (!BUILD_TIME) return false;
  try {
    const res = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return false;
    const { build } = (await res.json()) as { build?: string };
    return !!build && build !== BUILD_TIME;
  } catch {
    return false;
  }
}
