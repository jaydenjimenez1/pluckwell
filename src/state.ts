import { BUILT_IN, type Tuning } from './music/tunings';

export type Mode = 'auto' | 'manual' | 'chromatic';
export type Sensitivity = 'low' | 'normal' | 'high';

export interface Settings {
  a4: number;
  leftHanded: boolean;
  theme: 'dark' | 'light';
  sensitivity: Sensitivity;
  mode: Mode;
  tuningId: string;
  custom: Tuning[];
  bpm: number;
  meter: string;
}

export const A4_MIN = 430;
export const A4_MAX = 450;
export const LOWEST_NOTE = 23; // B0
export const HIGHEST_NOTE = 83; // B5
export const METERS = ['2/4', '3/4', '4/4', '5/4', '6/8', '7/8'];

// The app's first name. Changing this would lose everyone's saved tunings.
const KEY = 'pluckwell.settings';
const DEFAULTS: Settings = {
  a4: 440, leftHanded: false, theme: 'dark', sensitivity: 'normal', mode: 'auto',
  tuningId: 'standard', custom: [], bpm: 100, meter: '4/4',
};

const oneOf = <T>(value: unknown, options: readonly T[], fallback: T): T =>
  options.includes(value as T) ? (value as T) : fallback;
const intIn = (value: unknown, min: number, max: number, fallback: number): number =>
  Number.isInteger(value) && (value as number) >= min && (value as number) <= max ? (value as number) : fallback;

function isTuning(t: Tuning): boolean {
  return !!t && typeof t.id === 'string' && typeof t.name === 'string'
    && Array.isArray(t.strings) && t.strings.length >= 1 && t.strings.length <= 8
    && t.strings.every((m) => Number.isInteger(m) && m >= LOWEST_NOTE && m <= HIGHEST_NOTE);
}

/** Reads saved settings, replacing anything missing or damaged with its default. */
export function parseSettings(json: string | null): Settings {
  let raw: Partial<Settings> = {};
  try {
    raw = JSON.parse(json ?? '{}') ?? {};
  } catch { /* fall back to defaults */ }
  const custom = Array.isArray(raw.custom)
    ? raw.custom.filter(isTuning).map(({ id, name, strings }) => ({ id, name, strings, group: 'My tunings', flats: false, custom: true }))
    : [];
  return {
    a4: intIn(raw.a4, A4_MIN, A4_MAX, DEFAULTS.a4),
    leftHanded: raw.leftHanded === true,
    theme: oneOf(raw.theme, ['dark', 'light'] as const, DEFAULTS.theme),
    sensitivity: oneOf(raw.sensitivity, ['low', 'normal', 'high'] as const, DEFAULTS.sensitivity),
    mode: oneOf(raw.mode, ['auto', 'manual', 'chromatic'] as const, DEFAULTS.mode),
    tuningId: oneOf(raw.tuningId, [...BUILT_IN, ...custom].map((t) => t.id), DEFAULTS.tuningId),
    custom,
    bpm: intIn(raw.bpm, 30, 250, DEFAULTS.bpm),
    meter: oneOf(raw.meter, METERS, DEFAULTS.meter),
  };
}

function read(): string | null {
  try { return localStorage.getItem(KEY); } catch { return null; }
}

export const settings: Settings = parseSettings(read());

const listeners = new Set<() => void>();
export const onSettings = (fn: () => void): void => void listeners.add(fn);

export function update(change: Partial<Settings>): void {
  Object.assign(settings, change);
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* storage blocked: keep going in memory */ }
  listeners.forEach((fn) => fn());
}

export const currentTuning = (): Tuning =>
  [...BUILT_IN, ...settings.custom].find((t) => t.id === settings.tuningId) ?? BUILT_IN[0];
