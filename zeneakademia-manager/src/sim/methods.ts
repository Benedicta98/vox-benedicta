/**
 * Pedagógiai módszerek. Egy módszert a pedagógiai térben elfoglalt helye ír le; a képességekre gyakorolt hatása ebből egyetlen, átlátható
 * képlettel számolódik (fxOf), ezért a játékos saját módszere ugyanazokkal a cserearányokkal dolgozik, mint a beépítettek: ami az
 * alkotásnak és a sokoldalúságnak kedvez, az a technikai drillből vesz el időt, és fordítva. A hatások modellfeltevések.
 *
 * Az Integrált Repertoáralapú Zenetanulás (IRZ) elve: egy mű, négy nézőpont – játszom, megírom, rögtönzöm, hallom. A módszer akkor
 * hozza a többletét, ha a tanterv mind a négy nézőpontnak helyet ad (lásd synergy), és ha a tanár felkészült rá.
 */
import { clamp } from '../engine/index.ts';
import { AR, NPD, PD, SKILLS, SK } from './dims.ts';
import type { Inst, MWorld, Method, P } from './types.ts';

/** A módszer helye: [repertoár, integráltság, önállóság, alkotás, pályakép, technológia]. */
export type MPos = [number, number, number, number, number, number];
export const MDIMS = ['canon', 'integ', 'auton', 'creat', 'breadth', 'tech'] as const;
/** Hatás a képességek fejlődésére a módszer helyéből (SKILLS sorrendje; 1 = semleges). */
export function fxOf(p: readonly number[]): number[] {
  const [c, g, a, k, b, t] = p.map((x) => x - 0.5), fx = new Array(SKILLS.length).fill(1);
  fx[SK.tech] = 1 - 0.16 * k - 0.14 * b + 0.06 * t - 0.05 * g;
  fx[SK.mus] = 1 + 0.12 * g + 0.06 * a - 0.04 * b;
  fx[SK.ai] = 1 + 0.2 * g + 0.12 * c;
  fx[SK.creat] = 1 + 0.5 * k + 0.2 * a;
  fx[SK.theory] = 1 + 0.24 * g - 0.06 * a;
  fx[SK.ens] = 1 + 0.3 * b;
  fx[SK.ped] = 1 + 0.2 * b + 0.1 * g;
  fx[SK.lead] = 1 + 0.1 * a;
  fx[SK.net] = 1 - 0.2 * b + 0.12 * t;
  return fx.map((x) => Math.round(clamp(x, 0.6, 1.5) * 1000) / 1000);
}
const derive = (p: readonly number[]): Pick<Method, 'fx' | 'well' | 'stress' | 'need' | 'time'> => {
  const [, g, a, k, b] = p;
  return { fx: fxOf(p), well: Math.round((0.1 * (a - 0.5) + 0.08 * (b - 0.5)) * 1000) / 1000, stress: Math.round((0.16 * (0.5 - b) + 0.1 * (0.5 - a)) * 1000) / 1000, need: Math.round((0.38 + 0.32 * Math.max(g, k)) * 100) / 100, time: Math.round((1 + 0.2 * (g - 0.5) + 0.1 * (k - 0.5)) * 100) / 100 };
};
const B = (id: string, name: string, since: number, pos: MPos, desc: string): Method => ({ id, name, by: null, since, built: true, desc, pos, ...derive(pos) });
/** Beépített módszerek. `since`: mely évtől terjed magától; a játékos ennél korábban is bevezetheti. */
export const BUILTIN: Method[] = [
  B('master', 'Hagyományos mesteriskola', 0, [0.25, 0.25, 0.2, 0.2, 0.3, 0.3], 'A mester mintája, technikai alapozás, törzsrepertoár. Erős technika és zeneiség, kevés alkotó munka.'),
  B('kodaly', 'Elméletben megalapozott képzés', 1925, [0.3, 0.45, 0.3, 0.3, 0.55, 0.3], 'Szolfézsra, belső hallásra és közös éneklésre épülő képzés a Kodály-koncepció nyomán. Erős elmélet és hallás.'),
  B('comp', 'Versenyfelkészítő műhely', 1950, [0.2, 0.2, 0.15, 0.12, 0.14, 0.4], 'Kevés mű, hibátlanra csiszolva; a mérce a nemzetközi verseny. Kiugró technika, nagy terhelés, szűk pályakép.'),
  B('impro', 'Rögtönzésközpontú műhely', 1965, [0.7, 0.6, 0.75, 0.95, 0.75, 0.5], 'A rögtönzés és a közös zenélés a kiindulópont. Erős kreativitás és kamarakészség, gyengébb technikai drill.'),
  B('hip', 'Historikus előadói gyakorlat', 1975, [0.6, 0.6, 0.5, 0.55, 0.6, 0.4], 'Forrásokból, korabeli hangszerekből és díszítésből kiinduló munka. Erős művészi intelligencia.'),
  B('digital', 'Digitálisan támogatott gyakorlás', 2010, [0.5, 0.5, 0.6, 0.45, 0.5, 0.95], 'Felvétel, visszahallgatás, távoktatás, digitális kottatár. Megfelelő eszközpark nélkül nem működik.'),
  B('irz', 'Integrált Repertoáralapú Zenetanulás (IRZ)', 2024, [0.6, 0.9, 0.65, 0.75, 0.7, 0.55], 'Egy mű, négy nézőpont: játszom, megírom, rögtönzöm, hallom. A technika, az elmélet és az alkotás ugyanazon a művön fejlődik.'),
];
export const initMethods = (): Record<string, Method> => Object.fromEntries(BUILTIN.map((x) => [x.id, { ...x, pos: [...x.pos], fx: [...x.fx] }]));
/** Saját módszer létrehozása: a hatások a megadott helyből számolódnak. */
export function makeMethod(m: MWorld, name: string, pos: readonly number[], by: P | null, year: number, desc = ''): Method {
  const p = pos.slice(0, 6).map((x) => Math.round(clamp(x, 0, 1) * 100) / 100), id = 'm' + m.seq++;
  return (m.methods[id] = { id, name: name.trim().slice(0, 60) || 'Névtelen módszer', by: by?.id ?? null, since: year, desc: desc.slice(0, 240), pos: p, ...derive(p) });
}
/** A módszer helye a teljes pedagógiai térben (a hiányzó dimenziók semlegesek). */
export function mpos(x: Method): number[] { const v = new Array(NPD).fill(0.5); v[PD.canon] = x.pos[0]; v[PD.integ] = x.pos[1]; v[PD.auton] = x.pos[2]; v[PD.creat] = x.pos[3]; v[PD.breadth] = x.pos[4]; v[PD.tech] = x.pos[5]; return v; }
/**
 * A módszer tényleges hatása egy adott tanár kezében, adott intézményben.
 *  - felkészültség: ha a tanár pedagógiai készsége a módszer igénye alatt van, minden hatás romlik;
 *  - begyakorlottság: az új módszer első két évében a többlet csak részben jelentkezik, és átmeneti veszteség is van;
 *  - feltételek: a digitális módszerhez eszközpark kell; az integrált módszerek többlete a tantervtől függ (synergy).
 */
export function effectiveFx(x: Method, teacher: P | undefined, i: Inst, cur: readonly number[]): number[] {
  const ped = teacher ? teacher.sk[SK.ped] : 0.5, exp = teacher?.t ? clamp((teacher.t.mexp ?? 24) / 24, 0, 1) : 1, e = 0.55 + 0.45 * exp;
  const lack = Math.max(0, x.need - ped) * 0.9, dig = x.pos[5] > 0.75 ? clamp((i.infra.digital - 0.25) / 0.4, 0, 1) : 1, syn = synergy(x, cur);
  return x.fx.map((f) => clamp(1 + ((f - 1) * dig + syn) * e - (1 - e) * 0.08 - lack - (1 - dig) * 0.12, 0.5, 1.6));
}
/**
 * Az integrált módszerek feltétele: a négy nézőpontnak (játszom, megírom, rögtönzöm, hallom) helye van-e a tantervben.
 * Ha a rögtönzés, a zeneszerzés és az elmélet-hallás együtt megkapja a szükséges arányt, a módszer többletet hoz; ha nem, visszaesik.
 */
export function synergy(x: Method, cur: readonly number[]): number {
  if (x.pos[1] < 0.7) return 0; const need = 0.06, have = Math.min(cur[AR.improv] / need, cur[AR.comp] / need, cur[AR.theory] / 0.1, 1);
  return (x.pos[1] - 0.7) * (0.45 * have - 0.2);
}
/** Elérhető-e a módszer magától (az idő előrehaladtával), vagy már bevezette valaki ebben a világban. */
export const available = (m: MWorld, x: Method, year: number): boolean => x.since <= year || Object.values(m.insts).some((i) => (i.pol.methods[x.id] ?? 0) > 0);
