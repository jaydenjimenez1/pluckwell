import type { AudioEngine } from '../audio/engine';
import { BPM_MAX, BPM_MIN, clampBpm, Metronome, TapTempo } from '../audio/metronome';
import { METERS, settings, update } from '../state';
import { h, keepAwake, segmented } from './dom';

export function metronomeView(engine: AudioEngine): { el: HTMLElement; enter(): void; leave(): void; stop(): void } {
  const metronome = new Metronome(engine);
  const tapper = new TapTempo();
  let raf = 0;
  let starting = false;

  const value = h('output', { class: 'bpm' });
  const slider = h('input', { type: 'range', min: BPM_MIN, max: BPM_MAX, 'aria-label': 'Tempo', oninput: () => setBpm(slider.valueAsNumber) });
  const dots = h('div', { class: 'beats', 'aria-hidden': 'true' });
  const step = (by: number, name: string): HTMLElement =>
    h('button', { type: 'button', class: 'step', 'aria-label': name, onclick: () => setBpm(settings.bpm + by) }, by > 0 ? `+${by}` : `−${-by}`);
  const play = h('button', { type: 'button', class: 'primary play', onclick: () => void toggle() }, 'Start');
  const meters = segmented('Time signature', METERS.map((m): [string, string] => [m, m]), settings.meter, setMeter);

  function setBpm(bpm: number): void {
    metronome.bpm = clampBpm(bpm);
    value.textContent = String(metronome.bpm);
    slider.value = String(metronome.bpm);
    slider.style.setProperty('--fill', `${((metronome.bpm - BPM_MIN) / (BPM_MAX - BPM_MIN)) * 100}%`);
    if (metronome.bpm !== settings.bpm) update({ bpm: metronome.bpm });
  }

  function setMeter(meter: string): void {
    metronome.beats = Number(meter.split('/')[0]);
    meters.set(meter);
    dots.replaceChildren(...Array.from({ length: metronome.beats }, () => h('i', {})));
    if (meter !== settings.meter) update({ meter });
  }

  async function toggle(): Promise<void> {
    if (starting) return;
    if (metronome.running) return stop();
    starting = true;
    const ready = await engine.startClicks();
    starting = false;
    if (!ready || document.hidden) return;
    metronome.start();
    play.textContent = 'Stop';
    void keepAwake('metronome', true);
  }

  function stop(): void {
    metronome.stop();
    play.textContent = 'Start';
    void keepAwake('metronome', false);
  }

  function frame(): void {
    raf = requestAnimationFrame(frame);
    const time = engine.now - engine.latency;
    const at = metronome.running ? metronome.beatAt(time) : null;
    [...dots.children].forEach((dot, i) => {
      const on = at?.beat === i;
      dot.classList.toggle('on', on);
      (dot as HTMLElement).style.transform = on ? `scale(${1 + 0.35 * Math.max(0, 1 - (time - at!.time) / 0.18)})` : '';
    });
  }

  const el = h('section', { class: 'view metronome', 'aria-label': 'Metronome' },
    h('h1', {}, 'Metronome'), dots,
    h('div', { class: 'tempo' }, value, h('span', {}, 'BPM')),
    slider,
    h('div', { class: 'steps' }, step(-5, 'Slower by 5'), step(-1, 'Slower by 1'), step(1, 'Faster by 1'), step(5, 'Faster by 5')),
    meters,
    h('div', { class: 'actions' },
      h('button', { type: 'button', class: 'secondary', onpointerdown: (e: Event) => {
        const bpm = tapper.tap(e.timeStamp);
        if (bpm) setBpm(bpm);
      } }, 'Tap tempo'), play));

  setBpm(settings.bpm);
  setMeter(settings.meter);
  return {
    el,
    stop,
    enter: () => { raf = requestAnimationFrame(frame); },
    leave: () => cancelAnimationFrame(raf),
  };
}
