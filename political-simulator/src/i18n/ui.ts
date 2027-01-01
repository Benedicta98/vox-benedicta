/** A felület nyelve. Kulcs a magyar szöveg; hiányzó fordításnál a magyar marad. Új nyelv: egy újabb szótár. */
export type Lang = 'hu' | 'en';
const EN: Record<string, string> = {
  'Világ': 'World', 'Saját ország': 'Home country', 'Politikai karrier': 'Political career', 'Önkormányzatok': 'Local government', 'Társadalom': 'Society', 'Politikusok': 'Politicians', 'Kapcsolati háló': 'Relationship network', 'Meridián TV': 'Meridián TV', 'Történelmi archívum': 'Historical archive', 'Sandbox': 'Sandbox', 'Világkrónika': 'World chronicle', 'Beállítások': 'Settings',
  'Föld': 'Globe', 'Ország': 'Country', 'Iroda': 'Office', 'Párt': 'Party', 'Parlament': 'Parliament', 'Kormány': 'Government', 'Gazdaság': 'Economy', 'Diplomácia': 'Diplomacy', 'Szereplők': 'People', 'Tévé': 'TV', 'Archívum': 'Archive', 'Beállítás': 'Settings', 'Több': 'More', 'Homokozó': 'Sandbox',
  'Új játszma': 'New game', 'Folytatás': 'Continue', 'Betöltés': 'Load', 'Mentés': 'Save', 'Mentések': 'Saves', 'Adatok és források': 'Data and sources', 'Indítás': 'Start', 'Vissza': 'Back', 'Tovább': 'Next', 'Mégse': 'Cancel', 'Bezárás': 'Close', 'Játékmód': 'Mode', 'Kiindulópont': 'Starting point', 'Karakter': 'Character',
  'Valóságalapú': 'Reality-based', 'Alternatív történelem': 'Alternative history', 'Megfigyelő': 'Observer', 'Szünet': 'Pause', 'Indul': 'Play', 'Következő hét': 'Next week', 'Következő esemény': 'Next event', 'Hét lezárása': 'End week',
  'Növekedés': 'Growth', 'Infláció': 'Inflation', 'Munkanélküliség': 'Unemployment', 'Államadósság': 'Public debt', 'Hiány': 'Deficit', 'Reálbér': 'Real wages', 'Elégedettség': 'Satisfaction', 'Támogatottság': 'Support', 'Kormány elfogadottsága': 'Government approval', 'Népesség': 'Population', 'Alapkamat': 'Policy rate', 'GDP': 'GDP',
  'Döntések': 'Decisions', 'Teendők': 'Actions', 'Hírek': 'News', 'Kabinetfőnök': 'Chief of staff', 'Áttekintés': 'Overview', 'Régiók': 'Regions', 'Intézmények': 'Institutions', 'Javaslatok': 'Bills', 'Új javaslat': 'New bill', 'Képviselőház': 'Chamber', 'Kabinet': 'Cabinet', 'Költségvetés': 'Budget', 'Eszközök': 'Policies', 'Program': 'Programme', 'Kampány': 'Campaign', 'Koalíció': 'Coalition', 'Viszonyok': 'Relations', 'Szerződések': 'Treaties', 'Választások': 'Elections', 'Kormányok': 'Governments', 'Törvények': 'Laws', 'Események': 'Events', 'Adások': 'Broadcasts', 'Idővonal': 'Timeline', 'Ágak': 'Branches', 'Megjelenítés': 'Graphics', 'Hang': 'Sound', 'Nyelv': 'Language', 'Játékmenet': 'Gameplay', 'Befolyás': 'Influence', 'Politikai tőke': 'Political capital', 'Heti idő': 'Weekly time', 'Rangsor': 'Ranking', 'Keresés': 'Search', 'Mandátumok': 'Seats', 'Következő választás': 'Next election', 'Táblázat': 'Table', 'Diagram': 'Chart',
};
let lang: Lang = 'hu'; export const setLang = (l: Lang): void => { lang = l; }; export const getLang = (): Lang => lang;
export const t = (s: string): string => (lang === 'en' ? EN[s] ?? s : s);
/**
 * Kétnyelvű szöveg a hívás helyén: a magyar az alap, az angol közvetlenül mellette áll. Paraméteres mondatnál mindkét változat saját sablon:
 * a magyar ragozó és névelőző segédek csak a magyar változatban szerepelnek, az angol a nyers értékekből épül. Magyar nyelven a kimenet változatlan.
 */
export const L = (hu: string, en: string): string => (lang === 'en' ? en : hu);
