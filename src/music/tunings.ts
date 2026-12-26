import { parseNote } from './notes';

export interface Tuning {
  id: string;
  name: string;
  group: string;
  /** MIDI numbers in playing order, from the string nearest the player's face. */
  strings: number[];
  flats: boolean;
  custom?: boolean;
}

function t(id: string, name: string, group: string, notes: string): Tuning {
  return { id, name, group, strings: notes.split(' ').map(parseNote), flats: /b/.test(notes) };
}

export const BUILT_IN: Tuning[] = [
  t('standard', 'Standard', 'Guitar', 'E2 A2 D3 G3 B3 E4'),
  t('drop-d', 'Drop D', 'Guitar', 'D2 A2 D3 G3 B3 E4'),
  t('half-down', 'Half Step Down', 'Guitar', 'Eb2 Ab2 Db3 Gb3 Bb3 Eb4'),
  t('full-down', 'Full Step Down', 'Guitar', 'D2 G2 C3 F3 A3 D4'),
  t('c-sharp-standard', 'C♯ Standard', 'Guitar', 'C#2 F#2 B2 E3 G#3 C#4'),
  t('c-standard', 'C Standard', 'Guitar', 'C2 F2 Bb2 Eb3 G3 C4'),
  t('drop-c-sharp', 'Drop C♯', 'Guitar', 'C#2 G#2 C#3 F#3 A#3 D#4'),
  t('drop-c', 'Drop C', 'Guitar', 'C2 G2 C3 F3 A3 D4'),
  t('open-g', 'Open G', 'Guitar', 'D2 G2 D3 G3 B3 D4'),
  t('open-d', 'Open D', 'Guitar', 'D2 A2 D3 F#3 A3 D4'),
  t('dadgad', 'DADGAD', 'Guitar', 'D2 A2 D3 G3 A3 D4'),
  t('guitar-7', '7-String Standard', '7-string guitar', 'B1 E2 A2 D3 G3 B3 E4'),
];
