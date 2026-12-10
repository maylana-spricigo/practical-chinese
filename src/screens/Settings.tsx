import { useState } from 'react';
import { back } from '../App';
import { Icon, SectionHead } from '../components';
import { DEFAULT_LABEL } from '../lib/settings';
import { BUILD_TIME, lastSynced, updateApp } from '../lib/update';
import { useStore } from '../lib/store';

const day = (iso: string) => (iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'this version');
function ago(ms: number) {
  if (!ms) return 'not synced yet';
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 1) return 'synced just now';
  if (m < 60) return `synced ${m} min ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `synced ${h} h ago` : `synced ${Math.round(h / 24)} d ago`;
}

export default function Settings() {
  const words = useStore('words');
  const [up, setUp] = useState<'idle' | 'busy' | 'done' | 'offline'>('idle');
  const [unsent, setUnsent] = useState(0);

  const run = async () => {
    if (up === 'busy') return;
    setUp('busy');
    try {
      const r = await updateApp();
      setUnsent(r.unsent);
      setUp(navigator.onLine ? 'done' : 'offline');
    } catch {
      setUp('offline');
    }
  };

  const version = `Version from ${day(BUILD_TIME)}`;
  const count = words.items ? ` · ${words.items.length} words` : '';
  const rows = {
    idle: ['Update app', `${version} · words ${ago(lastSynced())}`, 'Update'],
    busy: ['Updating…', 'Getting the newest version and your words from Notion', 'Wait'],
    done: ['Up to date', `${version}${count} ${ago(lastSynced())}${unsent ? ` · ${unsent} answers still waiting to send` : ''}`, 'Done'],
    offline: ['You’re offline', 'Connect to the internet and try again — nothing you learned is lost', 'Retry'],
  }[up];

  return (
    <main className="screen">
      <div className="scroll pad" style={{ gap: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: -12 }}>
          <button type="button" className="icon-btn" aria-label="Back" onClick={back}><Icon.Back /></button>
          <p className="hand accent tilt" style={{ margin: 0, fontSize: 17 }}>the app itself</p>
        </div>

        <header style={{ background: 'var(--sage)', border: '2px solid var(--ink)', borderRadius: 22, padding: '20px 18px 20px 22px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <h1 className="serif" style={{ margin: 0, fontSize: 32, lineHeight: 1 }}>Settings</h1>
            <p style={{ margin: 0, fontSize: 14, fontWeight: 500 }}><span className="hz" style={{ fontWeight: 400 }}>设置</span> · shèzhì</p>
          </div>
          <svg width="80" height="67" viewBox="0 0 96 80" fill="none" aria-hidden="true" style={{ flex: 'none' }}>
            <rect x="8" y="8" width="72" height="64" rx="10" fill="#F8F3EA" stroke="#1C1A18" strokeWidth="2.4" />
            <path d="M20 26 H68 M20 40 H68 M20 54 H68" stroke="#1C1A18" strokeWidth="2.4" strokeLinecap="round" />
            <circle cx="34" cy="26" r="6" fill="#EE6A2C" stroke="#1C1A18" strokeWidth="2.4" />
            <circle cx="56" cy="40" r="6" fill="#F2BAC0" stroke="#1C1A18" strokeWidth="2.4" />
            <circle cx="28" cy="54" r="6" fill="#1C1A18" stroke="#1C1A18" strokeWidth="2.4" />
          </svg>
        </header>

        <section className="sec" aria-labelledby="app-h">
          <SectionHead id="app-h" title="App" zh="更新" py="gēngxīn" />
          <div style={{ background: 'var(--paper)', border: '2px solid var(--ink)', borderRadius: 14, padding: '12px 12px 12px 14px', display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 }} aria-live="polite">
              <span style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.2 }}>{rows[0]}</span>
              <span className="muted" style={{ fontSize: 12, lineHeight: 1.3 }}>{rows[1]}</span>
            </div>
            <button type="button" onClick={() => void run()} disabled={up === 'busy'}
              style={{ flex: 'none', minHeight: 44, padding: '0 14px', borderRadius: 10, border: '2px solid var(--ink)', background: up === 'done' ? 'var(--sage)' : 'var(--paper)', display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap' }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true" className={up === 'busy' ? 'spin' : undefined}><path d="M20 12 A8 8 0 1 1 17.6 6.3" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" /><path d="M18.5 2.5 V7 H14" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
              {rows[2]}
            </button>
          </div>
        </section>

        <section className="sec" aria-labelledby="gm-h">
          <SectionHead id="gm-h" title="Game settings" zh="游戏设置" py="yóuxì shèzhì" />
          <div style={{ background: 'var(--paper)', border: '1.5px dashed var(--ink)', borderRadius: 14, padding: '12px 14px', display: 'flex', alignItems: 'flex-start', gap: 12 }}>
            <span aria-hidden="true" style={{ flex: 'none', width: 40, height: 40, borderRadius: 10, border: '2px solid var(--ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--cream)' }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M4 7 H20 M4 17 H20" stroke="#1C1A18" strokeWidth="2.2" strokeLinecap="round" /><circle cx="9" cy="7" r="2.6" fill="#EE6A2C" stroke="#1C1A18" strokeWidth="2" /><circle cx="15" cy="17" r="2.6" fill="#F2BAC0" stroke="#1C1A18" strokeWidth="2" /></svg>
            </span>
            <p style={{ margin: 0, fontSize: 13, lineHeight: 1.45 }}>
              Lessons, topic, difficulty, round length and help options are set <b>inside each game</b>: tap the sliders button at the top while playing. Each game remembers its own. A game you haven’t set up starts at <b>All lessons · {DEFAULT_LABEL}</b>.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
