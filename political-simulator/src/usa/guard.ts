/**
 * Tartalmi őr: a valós személyt érintő naplóbejegyzések szövegeinek ellenőrzése. A program valós személyről nem állít betegséget, halált, életkort, botrányt, vádat,
 * visszaélést, alkalmasságot, személyiségvonást, nézeteltérést, idézetet vagy ígéretet; a valós személyt megnevező bejegyzés kizárólag a log.ts rögzített sablonjaiból áll,
 * az okok pedig számszerű választási és intézményi tények. Ez a lista az egyetlen hely, ahol a tiltott szótövek állnak (a tesztek is innen veszik).
 * A tövek szó eleji egyezést néznek (így a „négyéves” vagy a „félidős” nem akad fenn az „éves”, illetve az „idős” tövön).
 */
const STEMS = [
  'beteg', 'egészségi', 'egészsége', 'elhunyt', 'halál', 'halott', 'meghal', 'kór', 'idős(?!z)', 'öreg', 'éves', 'életkor', 'fárad', 'kiég',
  'botrány', 'gyanú', 'vád', 'bűn', 'korrup', 'visszaél', 'plágium', 'csalás', 'csalt', 'lop', 'hazug', 'hazud', 'részeg', 'alkalmatlan', 'gyenge', 'tehetség', 'becsvágy', 'karizm',
  'indulat', 'lobban', 'makacs', 'ambíci', 'hiú', 'nézeteltérés', 'menesztés', 'megbukott', 'visszalép', 'lemond', 'kizár(?!ólag)', 'vizsgál', 'nyomoz', 'visszahív', 'átlép', 'átül',
  'szakad', 'szakít', 'bírál', 'támad', 'ígér', 'szerint', 'kijelent', 'nyilatkoz', 'mondta', 'vallom', 'vallott', 'beismer', 'elmozdít', 'felfügg', 'letartózt', 'elítél',
  'per(?![a-záéíóöőúüű])', 'peres', 'perbe', 'perel',
];
const LETTER = 'a-záéíóöőúüűA-ZÁÉÍÓÖŐÚÜŰ';
/** A tiltott tövek kifejezése (szó eleji egyezés) és az idézőjelek. */
export const BAD = new RegExp(`(?<![${LETTER}])(?:${STEMS.join('|')})|["„”“»«]`, 'i');

/** A szöveg első tiltott részlete, vagy null. */
export function badIn(text: string): string | null {
  const m = BAD.exec(text); return m ? m[0] : null;
}
/** Több szöveg ellenőrzése: az első találat `szöveg → részlet` alakban, vagy null. */
export function badInAll(texts: readonly (string | undefined)[]): string | null {
  for (const t of texts) { if (!t) continue; const b = badIn(t); if (b) return `${t} → ${b}`; }
  return null;
}
/** Szigorú mód: a tesztek bekapcsolják, ekkor a sértő bejegyzés hibát dob; élesben a bejegyzés szövege semlegesre cserélődik, és a `log.bad` számláló nő. */
let strict = false;
export const setStrict = (v: boolean): void => { strict = v; };
export const isStrict = (): boolean => strict;
