import { parseNote } from './notes';

export type Instrument = 'guitar' | 'bass' | 'ukulele';

export interface Tuning {
  id: string;
  name: string;
  group: string;
  instrument: Instrument;
  /** MIDI numbers in playing order, from the string nearest the player's face. */
  strings: number[];
  flats: boolean;
  custom?: boolean;
}

function t(id: string, name: string, group: string, instrument: Instrument, notes: string): Tuning {
  return { id, name, group, instrument, strings: notes.split(' ').map(parseNote), flats: /b/.test(notes) };
}

export const BUILT_IN: Tuning[] = [
  t('standard', 'Standard', 'Guitar', 'guitar', 'E2 A2 D3 G3 B3 E4'),
  t('drop-d', 'Drop D', 'Guitar', 'guitar', 'D2 A2 D3 G3 B3 E4'),
  t('half-down', 'Half Step Down', 'Guitar', 'guitar', 'Eb2 Ab2 Db3 Gb3 Bb3 Eb4'),
  t('full-down', 'Full Step Down', 'Guitar', 'guitar', 'D2 G2 C3 F3 A3 D4'),
  t('drop-c', 'Drop C', 'Guitar', 'guitar', 'C2 G2 C3 F3 A3 D4'),
  t('open-g', 'Open G', 'Guitar', 'guitar', 'D2 G2 D3 G3 B3 D4'),
  t('open-d', 'Open D', 'Guitar', 'guitar', 'D2 A2 D3 F#3 A3 D4'),
  t('dadgad', 'DADGAD', 'Guitar', 'guitar', 'D2 A2 D3 G3 A3 D4'),
  t('guitar-7', '7-String Standard', '7-string guitar', 'guitar', 'B1 E2 A2 D3 G3 B3 E4'),
  t('bass-4', '4-String Bass', 'Bass', 'bass', 'E1 A1 D2 G2'),
  t('bass-5', '5-String Bass', 'Bass', 'bass', 'B0 E1 A1 D2 G2'),
  t('ukulele', 'Ukulele', 'Ukulele', 'ukulele', 'G4 C4 E4 A4'),
];
