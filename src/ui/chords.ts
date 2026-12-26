import type { AudioEngine } from '../audio/engine';
import { CHORDS, chordMidi, QUALITIES, searchChords, type Chord } from '../music/chords';
import { midiToFreq } from '../music/notes';
import { onSettings, settings } from '../state';
import { h, segmented, svg } from './dom';

type Filter = 'open' | 'barre' | 'sevenths' | 'all';

const FRETS = 5;

function diagram(chord: Chord, leftHanded: boolean): SVGElement {
  const fretted = chord.frets.filter((f): f is number => !!f);
  const highest = Math.max(...fretted);
  const first = highest <= FRETS ? 1 : Math.min(...fretted);
  const x = (string: number): number => 24 + 16 * (leftHanded ? 5 - string : string);
  const y = (fret: number): number => 24 + 20 * (fret - first) + 10;
  const parts: string[] = [];
  for (let s = 0; s < 6; s++) parts.push(`<path d="M${x(s)} 24V${24 + 20 * FRETS}"/>`);
  for (let f = 0; f <= FRETS; f++) parts.push(`<path d="M24 ${24 + 20 * f}H104"${f === 0 && first === 1 ? ' class="nut"' : ''}/>`);
  if (first > 1) parts.push(`<text x="${leftHanded ? 123 : 5}" y="${y(first) + 4}" class="fret">${first}</text>`);
  if (chord.barre) {
    const { fret, from, to } = chord.barre;
    parts.push(`<path class="barre" d="M${x(from)} ${y(fret)}H${x(to)}"/>`);
  }
  chord.frets.forEach((fret, s) => {
    if (fret === null) parts.push(`<path class="mark" d="M${x(s) - 4} 9l8 8m0-8l-8 8"/>`);
    else if (fret === 0) parts.push(`<circle class="mark" cx="${x(s)}" cy="13" r="4.5"/>`);
    else {
      parts.push(`<circle class="dot" cx="${x(s)}" cy="${y(fret)}" r="7.5"/>`);
      if (chord.fingers[s]) parts.push(`<text class="finger" x="${x(s)}" y="${y(fret) + 3.8}">${chord.fingers[s]}</text>`);
    }
  });
  return svg(`<svg class="diagram" viewBox="-6 0 140 128" aria-hidden="true">${parts.join('')}</svg>`);
}

export function chordsView(engine: AudioEngine): { el: HTMLElement } {
  let filter: Filter = 'open';
  const grid = h('div', { class: 'grid' });
  const empty = h('p', { class: 'note' }, 'No chord matches that. Try a name like F♯m7, B flat or sus4.');
  const search = h('input', { type: 'search', placeholder: 'Search chords, e.g. F#m7', 'aria-label': 'Search chords', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'search', oninput: () => draw() });
  search.addEventListener('keydown', (e) => { if (e.key === 'Enter') search.blur(); });
  const filters = segmented<Filter>('Chord type', [['open', 'Open'], ['barre', 'Barre'], ['sevenths', '7ths'], ['all', 'All']], filter, (f) => {
    filter = f;
    search.value = '';
    filters.set(f);
    draw();
  });

  const card = (chord: Chord): HTMLElement => {
    const where = chord.kind === 'open' ? 'Open' : `Barre, fret ${chord.barre!.fret}`;
    const el = h('button', { type: 'button', class: 'chord', 'aria-label': `${chord.name}, ${QUALITIES[chord.quality].name}, ${where}. Tap to hear`, onclick: () => {
      grid.querySelector('.playing')?.classList.remove('playing');
      el.classList.add('playing');
      void engine.playNotes(chordMidi(chord).map((m) => midiToFreq(m, settings.a4)), () => el.classList.remove('playing'));
    } }, h('strong', {}, chord.name), diagram(chord, settings.leftHanded), h('small', {}, where));
    return el;
  };

  function draw(): void {
    // A search looks through everything, whatever filter is selected.
    const query = search.value.trim();
    const list = query ? searchChords(query)
      : CHORDS.filter((c) => filter === 'all' || c.kind === filter || (filter === 'sevenths' && c.quality.endsWith('7')));
    filters.classList.toggle('dim', !!query);
    grid.replaceChildren(...list.map(card));
    empty.hidden = list.length > 0;
  }

  let mirrored = settings.leftHanded;
  onSettings(() => {
    if (mirrored === settings.leftHanded) return;
    mirrored = settings.leftHanded;
    draw();
  });
  draw();
  return { el: h('section', { class: 'view chords', 'aria-label': 'Chords' }, h('h1', {}, 'Chords'), search, filters, empty, grid) };
}
