import { A4_MAX, A4_MIN, settings, update, type Sensitivity } from '../state';
import { h, segmented } from './dom';

export function settingsView(): { el: HTMLElement } {
  const a4 = h('output', {});
  const slider = h('input', { type: 'range', min: A4_MIN, max: A4_MAX, 'aria-label': 'A4 reference pitch', oninput: () => setA4(slider.valueAsNumber) });
  const reset = h('button', { type: 'button', class: 'quiet', onclick: () => setA4(440) }, 'Reset to 440');

  function setA4(hz: number): void {
    const next = Math.max(A4_MIN, Math.min(A4_MAX, hz));
    a4.textContent = `${next} Hz`;
    slider.value = String(next);
    slider.style.setProperty('--fill', `${((next - A4_MIN) / (A4_MAX - A4_MIN)) * 100}%`);
    reset.disabled = next === 440;
    if (next !== settings.a4) update({ a4: next });
  }

  const left = h('input', { type: 'checkbox', class: 'switch', role: 'switch', onchange: () => update({ leftHanded: left.checked }) });
  left.checked = settings.leftHanded;
  const theme = segmented<'dark' | 'light'>('Theme', [['dark', 'Dark'], ['light', 'Light']], settings.theme, (v) => { update({ theme: v }); theme.set(v); });
  const mic = segmented<Sensitivity>('Microphone sensitivity', [['low', 'Low'], ['normal', 'Normal'], ['high', 'High']], settings.sensitivity, (v) => { update({ sensitivity: v }); mic.set(v); });

  setA4(settings.a4);
  return {
    el: h('section', { class: 'view settings', 'aria-label': 'Settings' },
      h('h1', {}, 'Settings'),
      h('div', { class: 'setting' },
        h('div', { class: 'split' }, h('h2', {}, 'Reference pitch (A4)'), a4),
        h('div', { class: 'row' },
          h('button', { type: 'button', class: 'step', 'aria-label': 'Lower by 1 Hz', onclick: () => setA4(settings.a4 - 1) }, '−'),
          slider,
          h('button', { type: 'button', class: 'step', 'aria-label': 'Raise by 1 Hz', onclick: () => setA4(settings.a4 + 1) }, '+')),
        reset),
      h('label', { class: 'setting split' },
        h('div', {}, h('h2', {}, 'Left-handed'), h('p', {}, 'Mirrors the headstock and chord diagrams.')), left),
      h('div', { class: 'setting' }, h('h2', {}, 'Theme'), theme),
      h('div', { class: 'setting' }, h('h2', {}, 'Microphone sensitivity'),
        h('p', {}, 'Use High if quiet notes are missed, Low if the room is noisy.'), mic),
      h('p', { class: 'note' }, 'Pluckwell is free. It has no ads, accounts or tracking. Your settings and custom tunings are stored only on this device.')),
  };
}
