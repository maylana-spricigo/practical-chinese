import { useEffect, useMemo, useState } from 'react';
import { SideNav, TabBar } from './components';
import { ART } from './illustrations';
import { streak } from './lib/history';
import { useStore } from './lib/store';
import { useWide } from './lib/wide';
import { isDue, localToday } from '../shared/srs';
import Home from './screens/Home';
import Settings from './screens/Settings';
import Flashcards from './screens/Flashcards';
import ComingSoon from './screens/ComingSoon';
import Bookshelf from './screens/Bookshelf';
import BookText from './screens/BookText';
import Dictionary from './screens/Dictionary';
import Progress from './screens/Progress';
import Match from './screens/Match';
import Sentences from './screens/Sentences';
import Partners from './screens/Partners';

const route = () => location.hash.replace(/^#\/?/, '');
export const routeParams = () => new URLSearchParams(route().split('?')[1] || '');

export function go(r: string) {
  if (route() === r) return;
  location.hash = r ? `/${r}` : '';
}

let navs = 0;
if (typeof window !== 'undefined') window.addEventListener('hashchange', () => { navs++; });
/** Back to the screen you came from (or home if the app was opened right here). */
export function back() {
  if (navs > 0) history.back(); else go('');
}

export default function App() {
  const [r, setR] = useState(route);
  useEffect(() => {
    const on = () => setR(route());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  const wide = useWide();
  const path = r.split('?')[0];
  // Games take the whole screen (a centered column on computers).
  const game = path === 'match' ? <Match /> : path === 'partners' ? <Partners /> : path === 'build' || path === 'ask' ? <Sentences key={path} game={path} />
    : path === 'flashcards' || path === 'review' ? <Flashcards key={path} mode={path === 'review' ? 'review' : 'round'} /> : null;
  if (game) return <div className={wide ? 'app focus' : 'app'}><EscHome />{game}</div>;

  const tab = path === 'settings' ? 'settings' : path === 'text' ? 'bookshelf' : path === 'dictionary' || path === 'bookshelf' || path === 'progress' ? path : 'practice';
  const screen = tab === 'practice' ? <Home /> : tab === 'dictionary' ? <Dictionary key={r} /> : tab === 'progress' ? <Progress /> : tab === 'settings' ? <Settings />
    : tab === 'bookshelf' ? (path === 'text' ? <BookText key={r} /> : <Bookshelf key={r} />) : <ComingSoon tab={tab} />;
  if (wide) return <div className="app wide"><WideNav active={tab} /><div className="wide-main">{screen}</div></div>;
  if (tab === 'settings') return <div className="app"><Settings /></div>;
  if (path === 'text') return <div className="app">{screen}</div>;
  return (
    <div className="app">
      {screen}
      <TabBar active={tab} go={go} />
    </div>
  );
}

function WideNav({ active }: { active: string }) {
  const words = useStore('words');
  const due = useMemo(() => (words.items ? words.items.filter((w) => isDue(w, localToday())).length : null), [words.items]);
  return <SideNav active={active} go={go} streak={streak()} due={due} appIcon={ART.appIcon} />;
}

/** Esc leaves a game on computers (unless a dialog is open: Esc is ignored there). */
function EscHome() {
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('[role="dialog"]')) return;
      go('');
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);
  return null;
}
