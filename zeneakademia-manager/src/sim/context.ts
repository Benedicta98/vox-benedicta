/**
 * Országkörnyezet: amit a politika és a gazdaság ad a zenei intézményeknek (kormány, kulturális és felsőoktatási költségvetés, infláció,
 * autonómia, kulturális szabadság, nemzetközi nyitottság, a fiatal korosztály létszáma, országok közti viszony).
 *
 * Ez az integrációs felület egyik oldala. Önálló módban az itt lévő kis modell lépteti (stepOwnContext); összekapcsolt módban a
 * GPS 2.0 világából töltődik (src/link/gps.ts), és ez a modell nem fut. A szimuláció többi része csak a Ctx mezőit olvassa,
 * ezért nem tudja, melyik forrásból származnak.
 *
 * Kiinduló értékek: az 1990 utáni kezdőpontokon az autonómia és a szabadság a V-Dem mutatóiból származik (dokumentált), korábban
 * korszakonkénti modellfeltevés. A gazdasági nagyságrendek (bér, normatíva, tandíj) minden országban modellfeltevések.
 */
import { clamp, ymd } from '../engine/index.ts';
import vdemMini from '../../data/ctx/vdem-mini.json' with { type: 'json' };
import { chron, rngOf } from './core.ts';
import type { Ctx, Iso, MWorld } from './types.ts';

/** Országonkénti pénzügyi nagyságrendek (millió helyi pénznem/év, mai árszinten). Modellfeltevések, nem dokumentált intézményi adatok. */
export interface Econ { cur: string; /** átlagos oktatói bérköltség */ wage: number; /** tandíj a költségtérítéses hallgatónak */ fee: number; /** az állami fenntartás súlya 0…1 */ state: number; /** magánadományozás hajlandósága */ donors: number; /** átlagos jegyár */ ticket: number; /** a fiatal korosztály éves változása */ youth: number; name: string }
export const ECON: Record<string, Econ> = {
  HUN: { name: 'Magyarország', cur: 'Ft', wage: 9.6, fee: 3.2, state: 0.82, donors: 0.25, ticket: 0.0055, youth: -0.006 },
  AUT: { name: 'Ausztria', cur: '€', wage: 0.086, fee: 0.0016, state: 0.9, donors: 0.3, ticket: 0.000035, youth: -0.002 },
  DEU: { name: 'Németország', cur: '€', wage: 0.082, fee: 0.001, state: 0.9, donors: 0.3, ticket: 0.00003, youth: -0.003 },
  GBR: { name: 'Egyesült Királyság', cur: '£', wage: 0.068, fee: 0.021, state: 0.35, donors: 0.75, ticket: 0.00003, youth: 0.001 },
  USA: { name: 'Egyesült Államok', cur: '$', wage: 0.118, fee: 0.055, state: 0.05, donors: 1.3, ticket: 0.00004, youth: 0.002 },
  FRA: { name: 'Franciaország', cur: '€', wage: 0.07, fee: 0.0007, state: 0.92, donors: 0.25, ticket: 0.000028, youth: 0 },
  RUS: { name: 'Oroszország', cur: '₽', wage: 1.7, fee: 0.55, state: 0.85, donors: 0.2, ticket: 0.0022, youth: -0.004 },
  FIN: { name: 'Finnország', cur: '€', wage: 0.074, fee: 0.001, state: 0.93, donors: 0.2, ticket: 0.00003, youth: -0.003 },
  POL: { name: 'Lengyelország', cur: 'zł', wage: 0.145, fee: 0.03, state: 0.86, donors: 0.2, ticket: 0.00009, youth: -0.007 },
  CZE: { name: 'Csehország', cur: 'Kč', wage: 0.92, fee: 0.16, state: 0.86, donors: 0.2, ticket: 0.0005, youth: -0.004 },
  JPN: { name: 'Japán', cur: '¥', wage: 9.2, fee: 0.54, state: 0.6, donors: 0.35, ticket: 0.0045, youth: -0.009 },
};
export const econOf = (iso: Iso): Econ => ECON[iso] ?? { name: iso, cur: '€', wage: 0.07, fee: 0.004, state: 0.7, donors: 0.3, ticket: 0.00003, youth: -0.002 };
export const countryName = (iso: Iso): string => econOf(iso).name;
/** Az oktatói bérek vásárlóereje országonként (1 = a mintában szereplő országok közepe): ettől függ, mennyire vonzó egy külföldi állás. Modellfeltevés. */
export const RICH: Record<string, number> = { USA: 1.3, AUT: 1.15, DEU: 1.15, GBR: 1.1, FIN: 1.1, FRA: 1.05, JPN: 1.05, CZE: 0.8, POL: 0.76, HUN: 0.72, RUS: 0.62 };
export const richOf = (iso: Iso): number => RICH[iso] ?? 0.9;

interface VdemMini { source: string; cite: string; license: string; y0: number; y1: number; vars: string[]; rows: Record<string, number[][]> }
const VDEM = vdemMini as unknown as VdemMini;
export const VDEM_INFO = { source: VDEM.source, cite: VDEM.cite, license: VDEM.license, y0: VDEM.y0, y1: VDEM.y1 };
/** Korszakonkénti kiinduló értékek 1990 előttre: [ország, mettől, autonómia, szabadság, nyitottság]. Modellfeltevés a korszak államrendjéről. */
const ERAS: [Iso, number, number, number, number][] = [
  ['HUN', 1800, 0.45, 0.5, 0.6], ['HUN', 1919, 0.4, 0.4, 0.45], ['HUN', 1944, 0.15, 0.12, 0.2], ['HUN', 1945, 0.35, 0.4, 0.4], ['HUN', 1949, 0.1, 0.12, 0.15], ['HUN', 1963, 0.2, 0.25, 0.3], ['HUN', 1980, 0.3, 0.35, 0.45],
  ['AUT', 1800, 0.5, 0.5, 0.65], ['AUT', 1934, 0.25, 0.25, 0.35], ['AUT', 1938, 0.05, 0.05, 0.1], ['AUT', 1945, 0.6, 0.65, 0.6], ['AUT', 1955, 0.75, 0.8, 0.75],
  ['DEU', 1800, 0.5, 0.5, 0.6], ['DEU', 1919, 0.65, 0.7, 0.65], ['DEU', 1933, 0.05, 0.05, 0.1], ['DEU', 1945, 0.5, 0.55, 0.5], ['DEU', 1949, 0.75, 0.8, 0.75],
  ['RUS', 1800, 0.3, 0.3, 0.5], ['RUS', 1917, 0.1, 0.15, 0.2], ['RUS', 1929, 0.04, 0.05, 0.08], ['RUS', 1956, 0.1, 0.15, 0.2], ['RUS', 1986, 0.3, 0.4, 0.45],
  ['POL', 1800, 0.3, 0.35, 0.45], ['POL', 1918, 0.55, 0.55, 0.55], ['POL', 1939, 0.02, 0.03, 0.05], ['POL', 1945, 0.12, 0.15, 0.2], ['POL', 1956, 0.22, 0.28, 0.3], ['POL', 1981, 0.2, 0.22, 0.3],
  ['CZE', 1800, 0.45, 0.5, 0.6], ['CZE', 1918, 0.7, 0.75, 0.7], ['CZE', 1939, 0.03, 0.04, 0.06], ['CZE', 1945, 0.45, 0.5, 0.45], ['CZE', 1948, 0.08, 0.1, 0.15], ['CZE', 1969, 0.08, 0.1, 0.18],
  ['FRA', 1800, 0.55, 0.65, 0.7], ['FRA', 1940, 0.15, 0.15, 0.2], ['FRA', 1945, 0.7, 0.8, 0.75], ['GBR', 1800, 0.75, 0.75, 0.75], ['USA', 1800, 0.8, 0.75, 0.7],
  ['FIN', 1800, 0.5, 0.55, 0.55], ['FIN', 1918, 0.7, 0.75, 0.65], ['JPN', 1800, 0.35, 0.35, 0.4], ['JPN', 1931, 0.1, 0.1, 0.15], ['JPN', 1946, 0.6, 0.7, 0.6], ['JPN', 1960, 0.72, 0.8, 0.7],
];
/** Az ország kiinduló környezete a kezdőévben. */
export function initCtx(m: MWorld, iso: Iso, year: number): Ctx {
  const r = rngOf(m, 'ctx:' + iso), row = VDEM.rows[iso], yi = Math.min(VDEM.y1, year) - VDEM.y0; let auton = 0.6, freedom = 0.65, open = 0.6, doc: number | undefined;
  if (row && yi >= 0 && row[yi]) { const v = row[yi]; auton = clamp(0.5 * v[0] + 0.5 * v[1], 0.03, 0.97); freedom = clamp(0.5 * v[2] + 0.5 * v[3], 0.03, 0.97); open = clamp(0.25 + 0.6 * freedom, 0, 1); doc = VDEM.y0 + yi; }
  else { const e = ERAS.filter((x) => x[0] === iso && x[1] <= year).pop(); if (e) { auton = e[2]; freedom = e[3]; open = e[4]; } }
  return { iso, gov: 1, govSince: m.day - r.int(100, 1200), cult: r.range(-0.3, 0.3), edu: r.range(-0.3, 0.3), lib: clamp(freedom + r.range(-0.1, 0.1), 0.05, 0.95), infl: 0.03, growth: 0.02, price: 1, cultB: 1, eduB: 1, auton, freedom, open, youth: 1, src: 'own', ...(doc ? { doc } : {}) };
}
export const relKey = (a: Iso, b: Iso): string => (a < b ? a + '|' + b : b + '|' + a);
/** Két ország viszonya −100…100 (azonos országnál 100). */
export const relation = (m: MWorld, a: Iso, b: Iso): number => (a === b ? 100 : m.rel[relKey(a, b)] ?? 20);
/** Kiinduló viszonyok: a szabadság szintjének közelsége közelít, a nagy eltérés távolít. Modellfeltevés. */
export function initRelations(m: MWorld): void {
  const l = Object.keys(m.ctx);
  for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { const a = m.ctx[l[i]], b = m.ctx[l[j]]; m.rel[relKey(a.iso, b.iso)] = Math.round(clamp(45 - 110 * Math.abs(a.freedom - b.freedom), -70, 70)); }
}
const REFORMS: [string, number, number, number][] = [ // szöveg, autonómia, felsőoktatási keret, kulturális keret
  ['A kormány alapítványi fenntartásba adja az állami művészeti egyetemeket; a kuratórium tagjait a kormány jelöli ki.', -0.16, 0.06, 0],
  ['Új felsőoktatási törvény erősíti a szenátusok jogkörét, és a rektorválasztást a testületekre bízza.', 0.14, 0, 0],
  ['Teljesítményalapú finanszírozás lép életbe: a normatíva egy része a végzettek elhelyezkedésétől függ.', -0.03, -0.05, 0],
  ['Kulturális alap jön létre a hangversenyélet és a tehetséggondozás támogatására.', 0, 0.02, 0.12],
  ['Megszorító csomag: a kulturális és a felsőoktatási kiadásokat is csökkentik.', 0, -0.1, -0.12],
  ['A kormány bérrendezési programot hirdet a felsőoktatásban.', 0, 0.1, 0],
  ['Szigorodnak a külföldi hallgatók és vendégoktatók beutazási szabályai.', -0.02, 0, 0],
  ['Az állam ösztöndíjprogramot indít külföldi hallgatóknak, és bővíti a csereprogramokat.', 0.02, 0.03, 0.02],
];
/**
 * Az önálló mód környezeti modellje (havonta). Kis, szándékosan egyszerű modell: infláció és növekedés visszahúzó véletlen bolyongása,
 * négyévente választás lehetséges kormányváltással, a költségvetési keretek igazodása a kormány irányához és a konjunktúrához,
 * ritka oktatáspolitikai reformok, lassú demográfiai trend, az országok közti viszonyok lassú mozgása és ritka megromlása.
 */
export function stepOwnContext(m: MWorld): void {
  const t = ymd(m.day);
  for (const c of Object.values(m.ctx)) {
    if (c.src !== 'own') continue; const r = rngOf(m, 'ctx:' + c.iso), E = econOf(c.iso);
    c.infl = clamp(c.infl + 0.07 * (0.03 - c.infl) + r.n(0, 0.0035), -0.01, 0.4); if (r.bool(0.006)) c.infl += r.range(0.03, 0.1);
    c.growth = clamp(c.growth + 0.1 * (0.02 - c.growth) + r.n(0, 0.005), -0.08, 0.08); if (r.bool(0.007)) c.growth -= r.range(0.03, 0.07);
    c.price *= 1 + c.infl / 12;
    // választás: az ország saját négyéves ritmusában, tavasszal
    if (t.m === 4 && (t.y + c.iso.charCodeAt(0) + c.iso.charCodeAt(2)) % 4 === 0) {
      const tired = clamp((m.day - c.govSince) / 365 / 12, 0, 0.5), pChange = c.freedom < 0.3 ? 0.04 : 0.3 + tired + (c.growth < 0 ? 0.2 : 0);
      if (r.bool(pChange)) {
        c.gov++; c.govSince = m.day; c.cult = clamp(r.n(0, 0.4), -1, 1); c.edu = clamp(r.n(0, 0.4), -1, 1); c.lib = clamp(0.6 * c.lib + 0.4 * r.range(0.15, 0.9), 0.05, 0.95);
        chron(m, 'ctx', `${E.name}: kormányváltás. Az új kormány ${c.cult > 0.25 ? 'növelni ígéri a kulturális kiadásokat' : c.cult < -0.25 ? 'takarékosságot hirdet a kultúrában' : 'nem tervez nagy változást a kultúra finanszírozásában'}${c.lib < 0.35 ? ', és szorosabb állami felügyeletet akar az egyetemek felett' : c.lib > 0.7 ? ', és az egyetemi önállóság híve' : ''}.`, { w: 0.55 });
        if (r.bool(0.45)) reform(m, c, r.weighted(REFORMS, (x) => (x[1] < 0 ? 1.4 - c.lib : x[1] > 0 ? 0.4 + c.lib : 1) * (x[2] + x[3] < 0 ? (c.growth < 0.01 ? 1.6 : 0.6) : 1))!);
      }
    } else if (r.bool(0.004)) reform(m, c, r.weighted(REFORMS, (x) => (x[1] < 0 ? 1.4 - c.lib : 0.6 + c.lib))!);
    // a keretek reálértéke: a kormány iránya, a konjunktúra és az infláció mögötti lemaradás
    const lag = Math.max(0, c.infl - 0.04) * 1.4, tC = clamp(1 + 0.22 * c.cult + 2.2 * (c.growth - 0.02) - lag, 0.5, 1.5), tE = clamp(1 + 0.18 * c.edu + 1.8 * (c.growth - 0.02) - lag, 0.55, 1.45);
    c.cultB += (tC - c.cultB) / 30; c.eduB += (tE - c.eduB) / 30;
    c.freedom = clamp(c.freedom + (0.2 + 0.7 * c.lib - c.freedom) / 90 + r.n(0, 0.002), 0.02, 0.98);
    c.auton = clamp(c.auton + (0.15 + 0.75 * c.lib - c.auton) / 240, 0.02, 0.98);
    c.open = clamp(c.open + (0.2 + 0.7 * c.freedom - c.open) / 60, 0.02, 0.98);
    c.youth = clamp(c.youth * (1 + E.youth / 12 + r.n(0, 0.0006)), 0.4, 1.8);
  }
  // viszonyok: lassú visszatérés a rendszerek közelségéből adódó szinthez, ritka megromlás és enyhülés
  const r = rngOf(m, 'ctx:rel');
  for (const k of Object.keys(m.rel)) {
    const [a, b] = k.split('|'), A = m.ctx[a], B = m.ctx[b]; if (!A || !B || A.src !== 'own' || B.src !== 'own') continue;
    const base = clamp(45 - 110 * Math.abs(A.freedom - B.freedom), -70, 70); let v = m.rel[k] + (base - m.rel[k]) / 40 + r.n(0, 0.8);
    if (r.bool(0.0012)) { v -= r.range(25, 55); chron(m, 'ctx', `Megromlott ${E2(a)} és ${E2(b)} viszonya; a kulturális együttműködések nehezebbé válnak.`, { w: 0.5 }); }
    m.rel[k] = Math.round(clamp(v, -100, 100) * 10) / 10;
  }
}
const E2 = (iso: Iso): string => econOf(iso).name;
function reform(m: MWorld, c: Ctx, x: [string, number, number, number]): void {
  c.auton = clamp(c.auton + x[1], 0.02, 0.98); c.eduB = clamp(c.eduB + x[2], 0.5, 1.5); c.cultB = clamp(c.cultB + x[3], 0.5, 1.5); if (/beutazási/.test(x[0])) c.open = clamp(c.open - 0.12, 0.02, 0.98); if (/csereprogram/.test(x[0])) c.open = clamp(c.open + 0.08, 0.02, 0.98);
  c.reform = [m.day, x[0]]; chron(m, 'ctx', `${econOf(c.iso).name}: ${x[0]}`, { w: 0.6 });
}
