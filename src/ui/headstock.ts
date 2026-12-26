import { noteLabel } from '../music/notes';
import { pegLayout } from '../music/pegs';
import type { Tuning } from '../music/tunings';
import { h, svg } from './dom';

export interface Headstock {
  el: HTMLElement;
  show(state: { active: number | null; locked: number | null; tuned: Set<number>; sounding: number | null }): void;
}

export function headstock(tuning: Tuning, leftHanded: boolean, tap: (index: number) => void): Headstock {
  const pegs = pegLayout(tuning, leftHanded);
  const n = pegs.length;
  const lines = pegs.map((p) => {
    const slot = leftHanded ? n - 1 - p.index : p.index;
    const nutX = n === 1 ? 100 : 74 + (52 * slot) / (n - 1);
    const y = 240 - (240 * (p.row + 0.5)) / p.rows;
    const postX = p.left ? 52 : 148;
    const gauge = 1.2 + (2.4 * Math.max(0, 70 - tuning.strings[p.index])) / 45;
    return `<g class="string"><path d="M${p.left ? 0 : 200} ${y}H${postX}" class="stem"/><path d="M${nutX} 240L${postX} ${y}" class="wire" style="stroke-width:${gauge.toFixed(1)}"/></g>`;
  });
  const art = svg(`<svg viewBox="0 0 200 240" preserveAspectRatio="none" aria-hidden="true">
    <path class="wood" ${leftHanded ? 'transform="matrix(-1 0 0 1 200 0)"' : ''} d="M66 240C62 226 34 222 34 200V22C34 8 48 2 62 6L104 16L150 2C160 0 166 8 166 18V200C166 222 138 226 134 240Z"/>
    ${lines.join('')}<path class="nut" d="M66 239H134"/></svg>`);
  const groups = [...art.querySelectorAll('.string')];

  const buttons = pegs.map((p) => {
    const { name, octave } = noteLabel(tuning.strings[p.index], tuning.flats);
    const style = `${p.left ? 'left' : 'right'}:0;top:${100 - (100 * (p.row + 0.5)) / p.rows}%`;
    return h('button', { type: 'button', class: 'peg', style, 'data-note': `${name}${octave}`, onclick: () => tap(p.index) },
      h('span', {}, name, h('sub', {}, String(octave))));
  });

  return {
    el: h('div', { class: 'headstock', style: `--rows:${Math.max(...pegs.map((p) => p.rows))}` }, h('div', { class: 'art' }, art), ...buttons),
    show({ active, locked, tuned, sounding }) {
      buttons.forEach((b, i) => {
        const flags = { active: active === i, locked: locked === i, tuned: tuned.has(i), sounding: sounding === i };
        for (const [name, on] of Object.entries(flags)) {
          b.classList.toggle(name, on);
          groups[i].classList.toggle(name, on);
        }
        const notes = [flags.tuned && 'in tune', flags.locked && 'locked', flags.sounding && 'playing'].filter(Boolean);
        b.setAttribute('aria-label', [`String ${n - i}, ${b.dataset.note}`, ...notes].join(', '));
      });
    },
  };
}
