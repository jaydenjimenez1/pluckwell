import './styles.css';
import { AudioEngine } from './audio/engine';
import { onSettings, settings } from './state';
import { chordsView } from './ui/chords';
import { h, svg } from './ui/dom';
import { metronomeView } from './ui/metronome';
import { settingsView } from './ui/settings';
import { tunerView } from './ui/tuner';

interface View { el: HTMLElement; enter?(): void; leave?(): void }

const engine = new AudioEngine();
const icon = (body: string): SVGElement => svg(`<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`);

const metronome = metronomeView(engine);
const tuner = tunerView(engine);
engine.onSuspend = () => metronome.stop();

const tabs: { name: string; icon: string; view: View }[] = [
  { name: 'Tuner', icon: '<path d="M12 3v18M4 9v6M8 7v10M16 7v10M20 9v6"/>', view: tuner },
  { name: 'Metronome', icon: '<path d="M8 3h8l4 18H4zM12 16l7-11M6 16h12"/>', view: metronome },
  { name: 'Chords', icon: '<path d="M5 4v17M12 4v17M19 4v17M5 4h14M5 12h14M5 20h14"/><circle cx="12" cy="8" r="1.5" fill="currentColor"/><circle cx="5" cy="16" r="1.5" fill="currentColor"/>', view: chordsView(engine) },
  { name: 'Settings', icon: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="3"/><circle cx="8" cy="17" r="3"/>', view: settingsView() },
];

const main = h('main', {});
const buttons = tabs.map((t, i) => h('button', { type: 'button', onclick: () => select(i) }, icon(t.icon), t.name));
let current = -1;

function select(index: number): void {
  if (index === current) return;
  tabs[current]?.view.leave?.();
  // The tuner would hear the clicks, so the metronome stops there. It keeps going on other tabs.
  if (tabs[index].view === tuner) metronome.stop();
  current = index;
  main.replaceChildren(tabs[index].view.el);
  main.scrollTop = 0;
  buttons.forEach((b, i) => (i === index ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  tabs[index].view.enter?.();
}

function applyTheme(): void {
  document.documentElement.dataset.theme = settings.theme;
  document.querySelector('meta[name="theme-color"]')!.setAttribute('content', settings.theme === 'dark' ? '#17131c' : '#f6f1e7');
}

document.body.append(main, h('nav', { 'aria-label': 'Sections' }, ...buttons));
applyTheme();
onSettings(applyTheme);
select(0);

// iOS ignores user-scalable=no in Safari tabs, so stop pinch zoom here too.
document.addEventListener('gesturestart', (e) => e.preventDefault());

if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register('./sw.js');
