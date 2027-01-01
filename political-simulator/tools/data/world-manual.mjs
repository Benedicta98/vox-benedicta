/**
 * Kézi, forrásolt javítások a világ állam- és kormányfőinek Wikidata-kivonatához (data/people/world.json).
 * A Wikidata P35/P6 állításai helyenként késnek vagy más országkódot használnak; itt csak olyan sor áll, amelyet független ellenőrzés a megadott lapváltozatból megerősített (2027-01-01).
 * Csak név, tisztség, kezdet és vég szerepel. A people.mjs a letöltés után, a people-manual.mjs a meglévő fájlon alkalmazza (kétszer alkalmazva is ugyanazt adja).
 */
/** a Wikidata országkódja → a játék országkódja */
export const ISO_FIX = { XKS: 'KOS' };
/** [ország, tisztség, Wikidata-azonosító, kezdet, vég, forrás]: meglévő sornál a vég és a forrás frissül, különben új sor */
export const MANUAL_OFFICES = [
  ['BEN', 'hog', 'Q16669148', '2016-04-06', '2026-05-24', 'https://en.wikipedia.org/wiki/President_of_Benin?oldid=1384905426'],
  ['BEN', 'hog', 'Q24951128', '2026-05-24', null, 'https://en.wikipedia.org/wiki/President_of_Benin?oldid=1384905426'],
  ['KOS', 'hos', 'Q13036897', '2026-04-04', '2026-10-07', 'https://en.wikipedia.org/wiki/President_of_Kosovo?oldid=1391088652'],
  ['KOS', 'hos', 'Q124608726', '2026-10-07', null, 'https://en.wikipedia.org/wiki/President_of_Kosovo?oldid=1391088652'],
  ['LAO', 'hos', 'Q58323', '2021-03-22', null, 'https://en.wikipedia.org/wiki/President_of_Laos?oldid=1388907476'],
  ['LAO', 'hog', 'Q104914585', '2022-12-30', '2026-10-05', 'https://en.wikipedia.org/wiki/Prime_Minister_of_Laos?oldid=1379173201'],
  ['LAO', 'hog', 'Q25999464', '2026-10-05', null, 'https://en.wikipedia.org/wiki/Prime_Minister_of_Laos?oldid=1379173201'],
  ['NPL', 'hog', 'Q315500', '2022-12-26', '2024-07-15', 'https://en.wikipedia.org/wiki/List_of_prime_ministers_of_Nepal?oldid=1391242080'],
  ['NPL', 'hog', 'Q3195923', '2024-07-15', '2025-09-12', 'https://en.wikipedia.org/wiki/List_of_prime_ministers_of_Nepal?oldid=1391242080'],
  ['NPL', 'hog', 'Q23842116', '2025-09-12', '2026-03-27', 'https://en.wikipedia.org/wiki/List_of_prime_ministers_of_Nepal?oldid=1391242080'],
  ['NPL', 'hog', 'Q111772343', '2026-03-27', null, 'https://en.wikipedia.org/wiki/List_of_prime_ministers_of_Nepal?oldid=1391242080'],
  ['VNM', 'hog', 'Q10806940', '2021-04-05', '2026-04-07', 'https://en.wikipedia.org/wiki/Prime_Minister_of_Vietnam?oldid=1391268956'],
  ['VNM', 'hog', 'Q24254499', '2026-04-07', null, 'https://en.wikipedia.org/wiki/Prime_Minister_of_Vietnam?oldid=1391268956'],
];
/** a hivatalba lépés napjának javítása: [ország, tisztség, Wikidata-azonosító, a Wikidata napja, a helyes nap]; a kijelölés és a hivatalba lépés napja eltér */
export const MANUAL_START = [['VEN', 'hos', 'Q15081116', '2026-01-03', '2026-01-05']];
/** ügyvivők: [ország, tisztség, kezdet, megjegyzés, forrás] – a meglévő sor jelölést kap */
export const MANUAL_ACTING = [
  ['VEN', 'hos', '2026-01-05', 'megbízott elnökként, a Legfelsőbb Bíróság kijelölése alapján', 'https://en.wikipedia.org/wiki/President_of_Venezuela?oldid=1386942968'],
  ['KOS', 'hos', '2026-04-04', 'megbízott elnökként, a parlament elnökeként', 'https://en.wikipedia.org/wiki/President_of_Kosovo?oldid=1391088652'],
  ['NPL', 'hog', '2025-09-12', 'ideiglenes kormányfőként', 'https://en.wikipedia.org/wiki/List_of_prime_ministers_of_Nepal?oldid=1391242080'],
];
/** a táblában szereplő, a letöltött kivonatból hiányzó személyek alapadatai (Wikidata; x: 1 = nő) */
export const MANUAL_PEOPLE = [
  { q: 'Q111772343', n: 'Balen Shah', b: '1990-04-27', x: 0 },
  { q: 'Q124608726', n: 'Justina Shiroka Pula', b: '1953-12-20', x: 1 },
  { q: 'Q23842116', n: 'Sushila Karki', b: '1952-06-07', x: 1 },
  { q: 'Q24254499', n: 'Lê Minh Hưng', b: '1970-12-11', x: 0 },
  { q: 'Q25999464', n: 'Saleumxay Kommasith', b: '1968-10-31', x: 0 },
];
/** A javítások alkalmazása: `offices` országonkénti sorok, `people` azonosító → személy. Helyben módosít. */
export function applyManual(offices, people) {
  for (const [a, b] of Object.entries(ISO_FIX)) if (offices[a]) { offices[b] = [...(offices[b] ?? []), ...offices[a]]; delete offices[a]; }
  for (const [iso, k, q, from, to] of MANUAL_START) { const r = (offices[iso] ?? []).find((y) => y[0] === k && y[1] === q && y[2] === from); if (r) r[2] = to; }
  for (const p of MANUAL_PEOPLE) if (!people.has(p.q)) people.set(p.q, { ...p });
  for (const [iso, k, q, s, e, src] of MANUAL_OFFICES) {
    if (!people.has(q)) { console.warn('kézi sor: ismeretlen személy', iso, k, q); continue; }
    const l = (offices[iso] ??= []), r = l.find((x) => x[0] === k && x[1] === q && x[2] === s);
    if (r) { r[3] = e; r[4] = { ...(r[4] ?? {}), src }; } else l.push([k, q, s, e, { src }]);
    l.sort((a, b) => (a[2] < b[2] ? -1 : a[2] > b[2] ? 1 : a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : 1));
  }
  for (const [iso, k, s, note, src] of MANUAL_ACTING) { const r = (offices[iso] ?? []).find((x) => x[0] === k && x[2] === s); if (r) r[4] = { ...(r[4] ?? {}), act: 1, note, src }; else console.warn('kézi ügyvivő bejegyzés nem található:', iso, k, s); }
}
