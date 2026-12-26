import type { AudioEngine, MicState } from '../audio/engine';
import { PitchDetector } from '../audio/pitch';
import { InTuneLatch, pickString } from '../audio/target';
import { DEFAULT_TRACKER, PitchTracker } from '../audio/tracker';
import { centsBetween, freqToMidi, midiToFreq, noteLabel } from '../music/notes';
import { currentTuning, onSettings, settings, update, type Mode } from '../state';
import { h, keepAwake, segmented, svg } from './dom';
import { headstock, type Headstock } from './headstock';
import { openTunings } from './tunings';

const GATE = { low: 0.005, normal: DEFAULT_TRACKER.gate, high: 0.0005 };
const FRAME_MS = 30;

const MESSAGES: Partial<Record<MicState, { title: string; steps: string[]; button: string }>> = {
  off: { title: 'Ready when you are', steps: ['Pluckwell listens through the microphone. Sound is analysed on this phone and never leaves it.'], button: 'Start tuning' },
  starting: { title: 'Opening the microphone', steps: ['If iPhone asks, tap Allow.'], button: '' },
  interrupted: { title: 'Listening paused', steps: ['A call, another app or the lock screen took over the microphone.'], button: 'Resume tuning' },
  denied: {
    title: 'Microphone is blocked',
    steps: ['Open the iPhone Settings app.', 'Go to Apps, then Safari, then Microphone. On older iOS, Safari is in the main list.', 'Choose Ask or Allow.', 'Close Pluckwell completely, open it again and tap Allow.'],
    button: 'Try again',
  },
  missing: { title: 'No microphone found', steps: ['Disconnect any audio accessory and try again.'], button: 'Try again' },
  unsupported: { title: 'Microphone not available', steps: ['Open Pluckwell in Safari from its https:// address.'], button: 'Try again' },
};

export function tunerView(engine: AudioEngine): { el: HTMLElement; enter(): void; leave(): void } {
  const tracker = new PitchTracker();
  const latch = new InTuneLatch();
  let detector: PitchDetector | null = null;
  let samples = new Float32Array(0);
  let target: number | null = null; // string index, or MIDI note in chromatic mode
  let locked = 0;
  let sounding: number | null = null;
  let offSince: number | null = null;
  const tuned = new Set<number>();
  let used = false;
  let visible = false;
  let raf = 0;
  let lastFrame = 0;
  let needleAt = 0;
  let needleTo = 0;
  let board: Headstock;

  const note = h('span', { class: 'note-name' });
  const octave = h('sub', {});
  const check = svg('<svg class="check" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13l5 5L20 7"/></svg>');
  const needle = h('div', { class: 'needle' });
  const cents = h('span', { class: 'cents' });
  const advice = h('strong', { class: 'advice', role: 'status' });
  const hz = h('span', { class: 'hz' });
  const ticks = Array.from({ length: 21 }, (_, i) => `<path d="M${i * 10} ${i % 5 ? 14 : 4}V${i % 5 ? 26 : 36}"/>`).join('');
  const lane = h('div', { class: 'lane', 'aria-hidden': 'true' },
    svg(`<svg viewBox="-1 0 202 40" preserveAspectRatio="none">${ticks}</svg>`),
    h('div', { class: 'slot' }), h('div', { class: 'needle-box' }, needle));
  const readout = h('div', { class: 'readout' },
    h('div', { class: 'big' }, note, octave, check), lane,
    h('div', { class: 'under' }, cents, advice, hz));

  const tuningButton = h('button', { type: 'button', class: 'tuning-button', onclick: () => openTunings(engine) });
  const reset = h('button', { type: 'button', class: 'quiet', onclick: () => { tuned.clear(); paintBoard(); } }, 'Reset');
  const boardSlot = h('div', { class: 'board' });
  const chromatic = h('div', { class: 'chromatic', 'aria-hidden': 'true' });
  const hint = h('p', { class: 'hint' });
  const modes = segmented<Mode>('Mode', [['auto', 'Auto'], ['manual', 'Manual'], ['chromatic', 'Chromatic']], settings.mode, (mode) => update({ mode }));
  const panel = h('div', { class: 'mic-panel' });
  const el = h('section', { class: 'view tuner', 'aria-label': 'Tuner' },
    h('header', { class: 'top' }, tuningButton, reset), readout, panel, boardSlot, hint, modes);

  function tapString(index: number): void {
    if (sounding === index) {
      sounding = null;
      engine.stopTone();
      return paintBoard();
    }
    if (settings.mode === 'manual' && locked !== index) {
      locked = index;
      clearReading();
      if (sounding !== null) {
        sounding = null;
        engine.stopTone();
      }
      return paintBoard();
    }
    sounding = index;
    void engine.playNotes([midiToFreq(currentTuning().strings[index], settings.a4)], () => {
      sounding = null;
      paintBoard();
    });
    clearReading();
  }

  function paintBoard(): void {
    const manual = settings.mode === 'manual';
    const active = settings.mode === 'chromatic' ? null : manual ? locked : target;
    board.show({ active, locked: manual ? locked : null, tuned, sounding });
    const all = tuned.size === currentTuning().strings.length;
    reset.hidden = settings.mode === 'chromatic' || tuned.size === 0;
    hint.textContent = sounding !== null ? 'Playing the reference tone. Tap again to stop.'
      : settings.mode === 'chromatic' ? `Play any note. A4 is ${settings.a4} Hz.`
      : all ? 'Every string is in tune.'
      : manual ? 'Tap a string to lock it. Tap it again to hear it.' : 'Tap a string to hear it.';
  }

  /** Rebuilds what depends on settings. */
  function configure(): void {
    const tuning = currentTuning();
    tuningButton.replaceChildren(h('span', {}, settings.mode === 'chromatic' ? 'Chromatic' : tuning.name), h('small', {}, settings.mode === 'chromatic' ? 'Any note' : 'Change tuning'));
    tuningButton.disabled = settings.mode === 'chromatic';
    board = headstock(tuning, settings.leftHanded, tapString);
    locked = Math.min(locked, tuning.strings.length - 1);
    chromatic.replaceChildren(...Array.from({ length: 12 }, (_, pc) => h('span', {}, noteLabel(pc).name)));
    boardSlot.replaceChildren(settings.mode === 'chromatic' ? chromatic : board.el);
    modes.set(settings.mode);
    tracker.options.gate = GATE[settings.sensitivity];
    clearReading();
  }

  let signature = '';
  onSettings(() => {
    // A new reference pitch or tuning makes earlier "in tune" marks meaningless.
    const now = JSON.stringify([settings.tuningId, currentTuning().strings, settings.a4]);
    if (now !== signature) {
      tuned.clear();
      locked = 0;
    }
    signature = now;
    configure();
  });
  signature = JSON.stringify([settings.tuningId, currentTuning().strings, settings.a4]);

  function clearReading(): void {
    tracker.reset();
    latch.reset();
    target = null;
    offSince = null;
    el.classList.remove('in-tune', 'reading', 'held');
    needleTo = 0;
    cents.textContent = '';
    hz.textContent = '';
    if (settings.mode === 'manual') showNote(currentTuning().strings[locked], currentTuning().flats);
    else {
      note.textContent = '–';
      octave.textContent = '';
    }
    advice.textContent = engine.mic === 'on' ? 'Pluck a string' : '';
    for (const chip of chromatic.children) chip.classList.remove('active');
    paintBoard();
  }

  function showNote(midi: number, flats: boolean): void {
    const n = noteLabel(midi, flats);
    note.textContent = n.name;
    octave.textContent = String(n.octave);
  }

  function showPitch(freq: number, held: boolean, now: number): void {
    const { mode, a4 } = settings;
    const tuning = currentTuning();
    let next: number;
    let midi: number;
    if (mode === 'chromatic') {
      const exact = freqToMidi(freq, a4);
      next = target !== null && Math.abs(exact - target) < 0.6 ? target : Math.round(exact);
      midi = next;
    } else {
      next = mode === 'manual' ? locked : pickString(freq, tuning.strings, a4, target);
      midi = tuning.strings[next];
    }
    if (next !== target) {
      target = next;
      latch.reset();
      offSince = null;
      [...chromatic.children].forEach((c, pc) => c.classList.toggle('active', mode === 'chromatic' && pc === midi % 12));
      paintBoard();
    }
    const off = centsBetween(freq, midiToFreq(midi, a4));
    if (!held) latch.push(off, now);
    if (mode !== 'chromatic' && !held) {
      offSince = Math.abs(off) > 8 ? offSince ?? now : null;
      const drifted = offSince !== null && now - offSince > 500 && tuned.delete(next);
      if (drifted || (latch.inTune && !tuned.has(next) && tuned.add(next))) paintBoard();
    }

    showNote(midi, mode === 'chromatic' ? false : tuning.flats);
    const rounded = Math.round(off) || 0;
    cents.textContent = `${rounded > 0 ? '+' : rounded < 0 ? '−' : ''}${Math.abs(rounded)} ${Math.abs(rounded) === 1 ? 'cent' : 'cents'}`;
    hz.textContent = `${freq.toFixed(1)} Hz`;
    const text = latch.inTune ? 'In tune' : Math.abs(off) <= 3 ? 'Hold it there' : off < 0 ? 'Tune up' : 'Tune down';
    if (advice.textContent !== text) advice.textContent = text;
    needleTo = Math.max(-50, Math.min(50, off));
    el.classList.add('reading');
    el.classList.toggle('held', held);
    el.classList.toggle('in-tune', latch.inTune);
  }

  function frame(now: number): void {
    raf = requestAnimationFrame(frame);
    const analyser = engine.analyser;
    if (engine.mic === 'on' && analyser && now - lastFrame >= FRAME_MS) {
      lastFrame = now;
      if (detector?.sampleRate !== engine.sampleRate) detector = new PitchDetector(engine.sampleRate);
      if (samples.length !== analyser.fftSize) samples = new Float32Array(analyser.fftSize);
      analyser.getFloatTimeDomainData(samples);
      const pitch = tracker.push(detector.detect(samples), now);
      if (pitch) showPitch(pitch.freq, pitch.held, now);
      else if (el.classList.contains('reading')) clearReading();
    }
    needleAt += (needleTo - needleAt) * 0.2;
    needle.style.transform = `translateX(${needleAt.toFixed(2)}%)`;
  }

  function paintMic(): void {
    const { mic } = engine;
    const message = MESSAGES[mic];
    el.classList.toggle('blocked', !!message);
    if (message) {
      const list = message.steps.length > 1;
      panel.replaceChildren(
        h('h2', {}, message.title),
        h(list ? 'ol' : 'div', {}, ...message.steps.map((s) => h(list ? 'li' : 'p', {}, s))),
        ...(message.button ? [h('button', { type: 'button', class: 'primary', onclick: () => { used = true; void engine.startMic(); } }, message.button)] : []));
    }
    if (mic !== 'tone') sounding = null;
    void keepAwake('tuner', visible && (mic === 'on' || mic === 'tone'));
    clearReading();
  }

  engine.onMic = paintMic;
  configure();
  paintMic();

  return {
    el,
    enter() {
      visible = true;
      raf = requestAnimationFrame(frame);
      if (used) void engine.startMic();
    },
    leave() {
      visible = false;
      cancelAnimationFrame(raf);
      engine.stopMic();
    },
  };
}
