/**
 * Térképrétegek évszámmal: minden réteg ugyanabban az alakban adja meg egy térképi egység értékét egy adott évben. A rétegek tiszta függvények,
 * DOM nélkül; a kirajzolás a paint.ts (földgömb) és a flat.ts (síktérkép) dolga. Új réteg vagy modul: `registerLayer`.
 * Ahol a világállapot nem tárol értéket, a réteg null értéket ad: a térkép ezt „nincs adat” színnel mutatja, becslés nem kerül rá.
 */
import type { World } from '../world/types.ts';
import { type MapEvent, mapEvents, type Place, recordOf, tidy } from '../world/mapfeed.ts';
import { type EcoKey, historyOf, type Src, worldAt } from '../world/chronicle.ts';
import { REGIMES } from '../polity/dims.ts';
import { num } from '../i18n/hungarian.ts';
import { getLang, L } from '../i18n/ui.ts';
import { div, hexRgb, REG, seq } from '../ui/charts.ts';

export type C3 = [number, number, number];
export interface Cell { /** az érték a táblázathoz és a tesztekhez */ v: number | string; text: string; color: C3; src: Src }
export interface Legend { /** kategóriák: név, szín */ keys?: [string, string][]; /** folytonos skála: színfüggvény (kétpólusúnál −1…1), a két vég és a közép felirata */ scale?: { f: (k: number) => C3; a: string; b: string; m?: string; div?: boolean } }
export interface MapLayer {
  id: string; /** milyen egységeket színez; ma csak ország van */ unit: 'country'; label: () => string; note?: () => string;
  legend: (w: World, year: number) => Legend; /** azok az évek, amelyekről a rétegnek bármely egységre lehet értéke */ years: (w: World) => number[];
  value: (w: World, unit: string, year: number) => Cell | null;
}
/** Szám a felület nyelvén: magyarul tizedesvessző, angolul tizedespont. */
export const nf = (x: number, d = 0): string => (getLang() === 'en' ? x.toLocaleString('en', { minimumFractionDigits: d, maximumFractionDigits: d }).replace('-', '−') : num(x, d));
export const REGIME_EN = ['liberal democracy', 'electoral democracy', 'hybrid regime', 'competitive authoritarian', 'authoritarian dictatorship', 'totalitarian'];
export const regimeName = (i: number): string => L(REGIMES[i].short, REGIME_EN[i]);
/** „nincs adat” színe a térképen, mindkét megjelenésben */
export const NODATA: C3 = [74, 78, 86];

const LAYERS = new Map<string, MapLayer>();
export const registerLayer = (l: MapLayer): void => { LAYERS.set(l.id, l); };
export const layers = (): MapLayer[] => [...LAYERS.values()];
export const layerOf = (id: string): MapLayer => LAYERS.get(id) ?? LAYERS.get('regime')!;

const ys = (w: World, k: 'regime' | 'dem' | 'book'): number[] => historyOf(w).years.filter((y) => y.has.includes(k)).map((y) => y.y);
const at = (w: World, c: string, y: number) => worldAt(w, y)?.countries[c] ?? null;
const K = (v: number, a: number, b: number): number => Math.max(0, Math.min(1, (v - a) / (b - a)));

registerLayer({
  id: 'regime', unit: 'country', label: () => L('Rezsimtípus', 'Regime type'), note: () => L('A hatfokú besorolás a modellé, ezért a kezdőnap előtti időről nincs adat; a dokumentált múltat a demokráciaindex mutatja.', 'The six-step classification is the model’s own, so there is none before the start day; the democracy index shows the documented past.'),
  years: (w) => ys(w, 'regime'), legend: () => ({ keys: REGIMES.map((_, i): [string, string] => [regimeName(i), REG.light[i]]) }),
  value: (w, c, y) => { const r = at(w, c, y)?.regime; return r ? { v: r.v, text: regimeName(r.v), color: hexRgb(REG.light[r.v]), src: r.src } : null; },
});
registerLayer({
  id: 'dem', unit: 'country', label: () => L('Demokráciaindex', 'Democracy index'), note: () => L('A kezdőév előtt a V-Dem dokumentált mutatóiból számolva, utána a szimuláció eredménye.', 'Computed from documented V-Dem indicators before the start year; simulation result afterwards.'),
  years: (w) => ys(w, 'dem'), legend: () => ({ scale: { f: seq, a: '0', b: '100' } }),
  value: (w, c, y) => { const r = at(w, c, y)?.dem; return r ? { v: r.v, text: `${nf(r.v * 100)} ${L('pont', 'points')}`, color: seq(r.v), src: r.src } : null; },
});
registerLayer({
  id: 'party', unit: 'country', label: () => L('Vezető kormánypárt', 'Leading governing party'), note: () => L('A szín a párt saját színe; két ország azonos színe nem jelent rokonságot.', 'The colour is the party’s own; the same colour in two countries does not mean kinship.'),
  years: (w) => ys(w, 'book'), legend: () => ({ keys: [[L('a párt színe', 'party colour'), '#8a8f98'], [L('párt nélküli vezetés', 'non-party rule'), '#26282d']] }),
  value: (w, c, y) => { const r = at(w, c, y)?.party; return r ? (r.v === 'none' ? { v: '', text: L('párt nélküli vezetés', 'non-party rule'), color: hexRgb('#26282d'), src: r.src } : { v: r.v.short, text: r.v.short, color: hexRgb(/^#[0-9a-f]{6}$/i.test(r.v.color) ? r.v.color : '#8a8f98'), src: r.src }) : null; },
});
/** a gazdasági és társadalmi mutatók: név, szorzó, tizedesek, egység, skála [alsó, felső vég] */
export interface EcoDef { hu: string; en: string; k: number; dg: number; u: [string, string]; a: number; b: number; div?: 1; log?: 1 }
export const ECO: Record<EcoKey, EcoDef> = {
  growth: { hu: 'Gazdasági növekedés', en: 'Economic growth', k: 100, dg: 1, u: ['%', '%'], a: -6, b: 6, div: 1 },
  gdppc: { hu: 'GDP egy főre, vásárlóerőn', en: 'GDP per head, PPP', k: 1, dg: 1, u: [' ezer USD', 'k USD'], a: 1, b: 300, log: 1 },
  infl: { hu: 'Infláció', en: 'Inflation', k: 100, dg: 1, u: ['%', '%'], a: 0, b: 12 },
  unemp: { hu: 'Munkanélküliség', en: 'Unemployment', k: 100, dg: 1, u: ['%', '%'], a: 2, b: 18 },
  debt: { hu: 'Államadósság a GDP-hez', en: 'Public debt to GDP', k: 100, dg: 0, u: ['%', '%'], a: 10, b: 140 },
  sat: { hu: 'Elégedettség', en: 'Satisfaction', k: 1, dg: 0, u: [' pont', ' points'], a: 20, b: 75 },
  stab: { hu: 'Politikai stabilitás', en: 'Political stability', k: 100, dg: 0, u: [' pont', ' points'], a: 15, b: 95 },
  pop: { hu: 'Népesség', en: 'Population', k: 1, dg: 1, u: [' millió fő', 'M people'], a: 0.3, b: 1500, log: 1 },
};
export const ecoText = (k: EcoKey, v: number): string => { const d = ECO[k], x = v * d.k; return nf(x, d.log && Math.abs(x) >= 100 ? 0 : d.dg) + L(...d.u); };
const ecoColor = (d: EcoDef, v: number): C3 => { const x = v * d.k; return d.div ? div(Math.max(-1, Math.min(1, x / d.b))) : seq(d.log ? K(Math.log(Math.max(x, 1e-6)), Math.log(d.a), Math.log(d.b)) : K(x, d.a, d.b)); };
for (const k of ['growth', 'gdppc', 'infl', 'unemp', 'debt', 'sat', 'stab', 'pop'] as EcoKey[]) {
  const d = ECO[k], e = (x: number): string => nf(x, x < 1 && x > 0 ? 1 : 0) + L(...d.u);
  registerLayer({
    id: k, unit: 'country', label: () => L(d.hu, d.en), note: () => L('Az országsorok a világévkönyvből valók: évente egy, az év végi állapottal.', 'Country values come from the world yearbook: one row a year, as of the end of the year.'),
    years: (w) => ys(w, 'book'), legend: () => ({ scale: { f: d.div ? div : seq, a: e(d.a), b: e(d.b), ...(d.div ? { m: '0', div: true } : {}) } }),
    value: (w, c, y) => { const r = at(w, c, y)?.eco[k]; return r ? { v: r.v, text: ecoText(k, r.v), color: ecoColor(d, r.v), src: r.src } : null; },
  });
}

/**
 * Térképmodul: egy világmodul (részletes amerikai modell, fiktív település, későbbi modulok) eseményeket és állandó úti célokat ad a térképekhez ugyanabban az alakban,
 * mint a közös eseményfolyam. A modul csak olvas; az általa adott esemény `record` függvényével visszakereshető a saját naplójában.
 */
export interface MapTarget { id: string; label: string; /** jelvény a név mellett, például „fiktív” */ badge?: string; /** mire vonatkozik a hely: a jel sosem mutat pontosabbat, mint amit a modul tud */ note?: string; place: Place; /** a hozzá tartozó képernyő megnyitása */ open?: [screen: string, sub?: Record<string, unknown>] }
export interface MapModule { id: string; /** a modul eseményei a [from, to] napokból; az azonosítók előtagja a modul azonosítója */ events?: (w: World, from: number, to: number) => MapEvent[]; record?: (w: World, id: string) => unknown; targets?: (w: World) => MapTarget[] }
const MODULES = new Map<string, MapModule>();
export const registerMapModule = (m: MapModule): void => { MODULES.set(m.id, m); };
export const mapModules = (): MapModule[] => [...MODULES.values()];
/** a közös eseményfolyam és a modulok eseményei együtt */
export const allMapEvents = (w: World, from: number, to: number): MapEvent[] => tidy([...mapEvents(w, from, to), ...mapModules().flatMap((m) => m.events?.(w, from, to) ?? [])]);
export const mapTargets = (w: World): MapTarget[] => mapModules().flatMap((m) => m.targets?.(w) ?? []);
/** az esemény bejegyzése a motor vagy a modul naplójában */
export const mapRecord = (w: World, id: string): unknown => { const m = MODULES.get(id.slice(0, id.indexOf(':'))); return m ? m.record?.(w, id) ?? null : recordOf(w, id); };
