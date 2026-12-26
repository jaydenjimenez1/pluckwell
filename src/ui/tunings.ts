import type { AudioEngine } from '../audio/engine';
import { midiToFreq, noteLabel } from '../music/notes';
import { BUILT_IN, type Instrument, type Tuning } from '../music/tunings';
import { currentTuning, HIGHEST_NOTE, LOWEST_NOTE, settings, update } from '../state';
import { h, segmented, sheet } from './dom';

const label = (midi: number, flats: boolean): string => {
  const n = noteLabel(midi, flats);
  return `${n.name}${n.octave}`;
};

export function openTunings(engine: AudioEngine): void {
  const pick = (id: string): void => { update({ tuningId: id }); dialog.close(); };
  const row = (t: Tuning): HTMLElement => h('div', { class: 'row' },
    h('button', { type: 'button', class: 'tuning', 'aria-pressed': t.id === settings.tuningId, onclick: () => pick(t.id) },
      h('strong', {}, t.name),
      h('span', {}, t.strings.map((m) => noteLabel(m, t.flats).name).join(' '))),
    !!t.custom && h('button', { type: 'button', class: 'quiet', 'aria-label': `Edit ${t.name}`, onclick: () => { dialog.close(); editTuning(engine, t); } }, 'Edit'));

  const all = [...settings.custom, ...BUILT_IN];
  const groups = [...new Set(all.map((t) => t.group))];
  const dialog = sheet('Tunings',
    h('button', { type: 'button', class: 'secondary wide', onclick: () => { dialog.close(); editTuning(engine); } }, 'New custom tuning'),
    ...groups.map((g) => h('section', {}, h('h3', {}, g), ...all.filter((t) => t.group === g).map(row))));
}

function editTuning(engine: AudioEngine, existing?: Tuning): void {
  const base = existing ?? currentTuning();
  let strings = [...base.strings];
  let instrument: Instrument = base.instrument;

  const name = h('input', { type: 'text', maxlength: 30, placeholder: 'e.g. Rainy Sunday', autocomplete: 'off', enterkeyhint: 'done' });
  name.value = existing?.name ?? '';
  const error = h('p', { class: 'error', role: 'alert' });
  const list = h('div', { class: 'editor' });
  const shape = segmented<Instrument>('Instrument', [['guitar', 'Guitar'], ['bass', 'Bass'], ['ukulele', 'Ukulele']], instrument, (v) => {
    instrument = v;
    shape.set(v);
  });

  const draw = (): void => {
    list.replaceChildren(...strings.map((midi, i) => {
      const step = (by: number) => () => {
        strings[i] = Math.max(LOWEST_NOTE, Math.min(HIGHEST_NOTE, strings[i] + by));
        draw();
      };
      const s = `string ${strings.length - i}`;
      return h('div', { class: 'row' },
        h('button', { type: 'button', class: 'step', 'aria-label': `Lower ${s}`, onclick: step(-1) }, '−'),
        h('button', { type: 'button', class: 'pitch', 'aria-label': `Hear ${s}, ${label(midi, false)}`, onclick: () => void engine.playNotes([midiToFreq(midi, settings.a4)]) }, label(midi, false)),
        h('button', { type: 'button', class: 'step', 'aria-label': `Raise ${s}`, onclick: step(1) }, '+'),
        h('button', { type: 'button', class: 'quiet', 'aria-label': `Remove ${s}`, disabled: strings.length === 1, onclick: () => { strings.splice(i, 1); draw(); } }, 'Remove'));
    }));
    add.disabled = strings.length >= 8;
  };
  const add = h('button', { type: 'button', class: 'secondary wide', onclick: () => {
    strings = [...strings, Math.min(HIGHEST_NOTE, strings[strings.length - 1] + 5)];
    draw();
  } }, 'Add string');

  const save = (): void => {
    const title = name.value.trim();
    if (!title) {
      error.textContent = 'Give the tuning a name first.';
      name.focus();
      return;
    }
    const tuning: Tuning = { id: existing?.id ?? `custom-${Date.now()}`, name: title, group: 'My tunings', instrument, strings, flats: false, custom: true };
    update({ custom: [...settings.custom.filter((t) => t.id !== tuning.id), tuning], tuningId: tuning.id });
    dialog.close();
  };

  const remove = h('button', { type: 'button', class: 'danger wide', onclick: () => {
    if (!remove.dataset.sure) {
      remove.dataset.sure = '1';
      remove.textContent = 'Tap again to delete';
      return;
    }
    const custom = settings.custom.filter((t) => t.id !== existing!.id);
    update({ custom, tuningId: settings.tuningId === existing!.id ? 'standard' : settings.tuningId });
    dialog.close();
  } }, 'Delete tuning');

  const dialog = sheet(existing ? 'Edit tuning' : 'New tuning',
    h('label', { class: 'field' }, 'Name', name), error, shape,
    h('p', { class: 'note' }, 'Lowest string first. Tap a note to hear it.'),
    list, add,
    h('button', { type: 'button', class: 'primary wide', onclick: save }, 'Save tuning'),
    !!existing && remove);
  draw();
}
