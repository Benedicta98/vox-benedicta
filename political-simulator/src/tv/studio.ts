/**
 * Egységes stúdiókiadás: a Meridián bármely műsora (Program) ugyanabban a szerkezetben kerül ki a külső stúdiónak
 * (Unreal). A formátum a stúdióhíd szerződését követi (format: gps-studio, version: 1), kind: 'program'; a megszólalások
 * (cues) mezői megegyeznek a választási műsorokéval, a grafikák adatai (chart) és a felolvasandó szöveg (say) új, elhagyható mezők.
 *
 * Két névváltozat készül ugyanabból a szimulált állapotból:
 *  - 'real': a játékon belüli műsor. A valós személyek és pártok neve megmarad; a kiadás előírja az állandó, jól látható
 *    SZIMULÁCIÓ feliratot (source.permanent), és valós személy sem szereplőként, sem megszólalóként nincs benne.
 *  - 'fictional': nyilvános videóhoz. Minden valós személy és minden valós párt neve kitalált névre cserélődik; a kiadás
 *    csak akkor készül el, ha az ellenőrzés egyetlen ismert valós nevet sem talál benne.
 *
 * A motort csak olvassa: a fiktív változat a világ másolatán dolgozik.
 */
import type { Actor, Nation, World } from '../world/types.ts';
import { Rng, seedState } from '../core/rng.ts';
import { iso } from '../core/calendar.ts';
import { makeName, poolOf } from '../actors/names.ts';
import { ROW } from '../world/data.ts';
import { rag, the } from '../i18n/hungarian.ts';
import { GROUP_HU, HIST_PEOPLE, HU, WORLD } from '../people/db.ts';
import { BLOC_HU, DOCS } from '../local/data.ts';
import { speakable } from '../audio/hungarian-g2p.ts';
import { CHANNEL, type Cast, type Gfx, type Line, type Program, type ProgramKind } from './rundown.ts';
import { GENRES, program } from './programs.ts';

export const FORMAT = 'gps-studio', VERSION = 1;
export type NameMode = 'real' | 'fictional';
export type DataStatus = 'simulated' | 'documented' | 'test';
export interface Source {
  engine: string; scenario: string; seed: string; status: DataStatus; label: string; note: string;
  /** a felirat a műsor teljes hossza alatt, jól láthatóan a képen marad */ permanent: boolean;
  /** 'real': játékon belüli műsor valós nevekkel; 'fictional': minden személy és párt neve kitalált */ names: NameMode;
  /** nyilvános videóba csak a fiktív szereplős változat való */ publicExport: boolean;
}
export interface PartyInfo { id: string; name: string; short: string; color: string }
/** voice: a gépi felolvasás beállítása; nem létező személy hangja, valós személy hangját a kiadás nem utánozza */
export interface Person { name: string; role: string; sex: 'f' | 'm'; age: number; host: boolean; partyId: string; voice: { id: string; pitch: number; rate: number } }
export type Screen = 'title' | 'cards' | 'bars' | 'seats' | 'map' | 'quote' | 'line' | 'vote';
export interface Card { label: string; value: string; note: string }
export interface ChartRow { label: string; color: string; value: number; delta: number | null }
/** a grafika adatai a megjelenítendő egységben; a kártyák ugyanezt szövegesen is tartalmazzák */
export interface Chart {
  kind: 'line' | 'bars' | 'seats' | 'vote' | 'map'; title: string; note: string; unit: string;
  /** vonaldiagram: havi értékek és az első pont dátuma */ points?: number[]; from?: string;
  rows?: ChartRow[]; total?: number; majority?: number;
  /** több vonal: a többi sor neve, színe és havi értékei (az első a `points`) */ series?: { label: string; color: string; points: number[] }[];
  vote?: { yes: number; no: number; abstain: number; need: number; total: number; passed: boolean };
  /** térkép: régió → szín, jelmagyarázattal */ fill?: Record<string, string>; legend?: { label: string; color: string; count: number }[];
}
export interface Cue {
  t: number; dur: number; speaker: number; /** a képernyőre írható szöveg */ text: string; /** felolvasásra előkészített szöveg: a számok és a jelek kiírva */ say: string;
  lowerName: string; lowerRole: string; screen: Screen; title: string; sub: string; cards: Card[]; chart: Chart | null;
  fullscreen: boolean; camera: string; place: string;
}
export interface StudioShow {
  format: typeof FORMAT; version: number; kind: 'program'; genre: ProgramKind; source: Source;
  channel: string; title: string; date: string; duration: number; set: string;
  parties: PartyInfo[]; cast: Person[]; cues: Cue[]; ticker: string[];
}

const r4 = (x: number): number => Math.round(x * 1e4) / 1e4, r2 = (x: number): number => Math.round(x * 100) / 100;
/** ennyi karakter hangzik el másodpercenként a magyar bemondói tempóban (a híd értéke) */
export const SPEECH = 14.5;
const pc = (v: number): string => `${(v * 100).toFixed(1).replace('.', ',')}%`, sgn = (v: number): string => `${v >= 0 ? '+' : '−'}${Math.abs(v * 100).toFixed(1).replace('.', ',')}`;

function chartOf(g: Gfx): Chart | null {
  switch (g.k) {
    case 'line': return { kind: 'line', title: g.title, note: g.note ?? '', unit: g.unit, points: g.v.map((x) => r4(x * g.scale)), from: iso(g.from) };
    case 'lines': { const [a, ...b] = g.series, P = (v: number[]): number[] => v.map((x) => r4(x * g.scale)); return { kind: 'line', title: g.title, note: [`${a.name}${b.length ? ` (és ${b.map((q) => q.name).join(', ')})` : ''}`, g.note].filter(Boolean).join(' · '), unit: g.unit, points: P(a.v), from: iso(g.from), series: b.map((q) => ({ label: q.name, color: q.color, points: P(q.v) })) }; }
    case 'cmp': return { kind: 'bars', title: g.title, note: `${g.b}; változás ehhez képest: ${g.a}${g.note ? ` · ${g.note}` : ''}`, unit: g.unit, rows: g.rows.filter((r) => r[3] !== null).map(([label, color, a, b]) => ({ label, color, value: g.unit === '%' ? r2(b! * 100) : r4(b!), delta: a === null ? null : g.unit === '%' ? r2((b! - a) * 100) : r4(b! - a) })) };
    case 'bars': return { kind: 'bars', title: g.title, note: g.note ?? '', unit: g.unit, rows: g.rows.map(([label, color, v, d]) => ({ label, color, value: g.unit === '%' ? r2(v * 100) : r4(v), delta: d === undefined ? null : g.unit === '%' ? r2(d * 100) : r4(d) })) };
    case 'seats': return { kind: 'seats', title: g.title, note: g.note ?? '', unit: 'mandátum', rows: g.rows.map(([label, color, v]) => ({ label, color, value: v, delta: null })), total: g.total, majority: g.maj };
    case 'vote': return { kind: 'vote', title: g.title, note: '', unit: 'szavazat', vote: { yes: g.yes, no: g.no, abstain: g.abstain, need: g.need, total: g.total, passed: g.ok } };
    case 'map': return { kind: 'map', title: g.title, note: g.note ?? '', unit: '', fill: g.fill, legend: g.legend.map(([label, color, count]) => ({ label, color, count })) };
    default: return null;
  }
}
function screenOf(g: Gfx | undefined, last: Screen): { screen: Screen; title: string; sub: string; cards: Card[]; chart: Chart | null } {
  if (!g) return { screen: last === 'vote' || last === 'quote' ? 'title' : last, title: '', sub: '', cards: [], chart: null };
  const chart = chartOf(g);
  switch (g.k) {
    case 'title': return { screen: 'title', title: g.title, sub: g.sub ?? '', cards: [], chart };
    case 'head': return { screen: 'title', title: g.title, sub: `${g.topic} · ${g.date}`, cards: [], chart };
    case 'cards': return { screen: 'cards', title: g.title, sub: '', cards: g.rows.map(([label, value, note]) => ({ label, value, note })), chart };
    case 'quote': return { screen: 'quote', title: g.name, sub: g.role, cards: [{ label: g.name, value: g.text, note: g.role }], chart };
    case 'bars': return { screen: 'bars', title: g.title, sub: g.note ?? '', cards: g.rows.slice(0, 6).map(([a, , v, d]) => ({ label: a, value: g.unit === '%' ? pc(v) : String(Math.round(v * 100) / 100).replace('.', ','), note: d === undefined ? (g.unit === '%' ? '' : g.unit) : `${sgn(d)} pont` })), chart };
    case 'seats': return { screen: 'seats', title: g.title, sub: g.note ?? '', cards: g.rows.slice(0, 8).map(([a, , v]) => ({ label: a, value: String(v), note: 'mandátum' })), chart };
    case 'lines': return { screen: 'line', title: g.title, sub: g.note ?? '', cards: g.series.map((s) => ({ label: s.name, value: `${(s.v.at(-1)! * g.scale).toFixed(1).replace('.', ',')}${g.unit === '%' ? '%' : ''}`, note: g.unit === '%' ? '' : g.unit })), chart };
    case 'cmp': return { screen: 'bars', title: g.title, sub: chart!.note, cards: g.rows.filter((r) => r[3] !== null).slice(0, 6).map(([a, , x, v]) => ({ label: a, value: g.unit === '%' ? pc(v!) : String(Math.round(v! * 10) / 10).replace('.', ','), note: x === null ? '' : `${g.a}: ${g.unit === '%' ? pc(x) : String(Math.round(x * 10) / 10).replace('.', ',')}` })), chart };
    case 'cabinet': return { screen: 'cards', title: g.title, sub: g.note ?? '', cards: [{ label: g.pm.post, value: g.pm.name, note: `${g.pm.party} · ${g.pm.since}` }, ...g.posts.map((p) => ({ label: p[0], value: p[1], note: `${p[2]} · ${p[4]}${p[5] ? ' · új' : ''}` }))], chart };
    case 'year': return { screen: 'cards', title: g.title, sub: g.note ?? '', cards: g.rows.map((r) => ({ label: iso(r[0]), value: r[2], note: g.lanes[r[1]] })), chart };
    case 'map': return { screen: 'map', title: g.title, sub: g.note ?? '', cards: g.legend.slice(0, 8).map(([label, , k]) => ({ label, value: String(k), note: '' })), chart };
    case 'line': { const p = chart?.points ?? [], a = p[0], b = p[p.length - 1], f = (x: number): string => (g.unit === '%' ? x.toFixed(1) : String(Math.round(x * 10) / 10)).replace('.', ','); return { screen: 'line', title: g.title, sub: g.note ?? '', cards: p.length ? [{ label: 'Most', value: `${f(b)}${g.unit === '%' ? '%' : ''}`, note: g.unit === '%' ? '' : g.unit }, { label: 'Az időszak elején', value: `${f(a)}${g.unit === '%' ? '%' : ''}`, note: chart?.from ?? '' }] : [], chart }; }
    case 'vote': return { screen: 'vote', title: g.title, sub: g.ok ? 'elfogadva' : 'elutasítva', cards: [{ label: 'Igen', value: String(g.yes), note: `szükséges: ${g.need}` }, { label: 'Nem', value: String(g.no), note: '' }, { label: 'Tartózkodott', value: String(g.abstain), note: '' }], chart };
    default: return { screen: last, title: '', sub: '', cards: [], chart: null };
  }
}
/** kameraajánlás, a híd szabályával: nyitás nagytotálban, teljes képernyős grafika alatt a fal, egyébként a beszélő */
function cameraFor(l: Line, i: number, prev: string, guest: boolean): string {
  if (i === 0) return 'CAM_CRANE';
  const pool = l.full ? ['CAM_WALL', 'CAM_WIDE'] : l.to !== undefined ? ['CAM_TWO', guest ? 'CAM_ANALYST' : 'CAM_ANCHOR'] : guest ? ['CAM_ANALYST', 'CAM_TWO'] : i % 4 === 3 ? ['CAM_JIB', 'CAM_ANCHOR'] : ['CAM_ANCHOR', 'CAM_CLOSE'];
  return pool.find((c) => c !== prev) ?? pool[0];
}
const PLACE: Record<string, string> = { news: 'studio', debate: 'studio', interview: 'studio', press: 'press', square: 'square', hq: 'hq', parliament: 'parliament' };
const voiceOf = (c: Cast, i: number): Person['voice'] => ({ id: `${c.sex ? 'f' : 'm'}${i + 1}`, pitch: Math.round((c.sex ? 218 : 124) - (c.age - 40) * (c.sex ? 0.6 : 0.45) + ((c.look % 7) - 3) * 2.5), rate: r2(1 + (((c.look >> 3) % 5) - 2) * 0.015) });

// ───────────────────────── valós nevek: felismerés és csere ─────────────────────────

const LETTER = /[A-Za-zÀ-ÖØ-öø-ÿŐőŰű]/, LOWER = /^[a-záéíóöőúüű]+/, LONG: Record<string, string> = { a: 'á', e: 'é' };
type Case = Parameters<typeof rag>[1];
const SUFFIX: [RegExp, Case][] = [[/^(t|ot|et|öt|at)$/, 't'], [/^(nak|nek)$/, 'nak'], [/^(val|vel)$/, 'val'], [/^(ból|ből)$/, 'bol'], [/^(ról|ről)$/, 'rol'], [/^(tól|től)$/, 'tol'], [/^(hoz|hez|höz)$/, 'hoz'], [/^(nál|nél)$/, 'nal'], [/^(ra|re)$/, 'ra'], [/^(ba|be)$/, 'ba'], [/^(ban|ben)$/, 'ban'], [/^(n|on|en|ön)$/, 'n'], [/^ért$/, 'ert'], [/^ig$/, 'ig'], [/^ként$/, 'kent']];
/** a rag esete; a -val/-vel hasonult alakját (Viktorral, Péterrel) a szó utolsó mássalhangzójából ismeri fel */
function caseOf(s: string, word: string): Case | null {
  for (const [re, c] of SUFFIX) if (re.test(s)) return c;
  const m = /^(cs|dz|gy|ly|ny|sz|ty|zs|[bcdfghjklmnprstvz])(al|el)$/.exec(s); return m && word.toLowerCase().endsWith(m[1]) ? 'val' : null;
}
/** a név ragozott alakja a szövegben: [a teljes találat hossza, a rag] vagy null */
function matchAt(text: string, i: number, name: string, strict = false): [number, string, boolean] | null {
  const base = name.slice(0, -1), lastCh = name[name.length - 1]; if (!text.startsWith(base, i)) return null;
  const c = text[i + base.length], long = c !== lastCh; if (long && LONG[lastCh] !== c) return null;
  let j = i + name.length; const hy = text[j] === '-' ? 1 : 0, m = LOWER.exec(text.slice(j + hy, j + hy + 8)), suf = m && !LETTER.test(text[j + hy + m[0].length] ?? '') ? m[0] : '';
  if (suf && strict && !caseOf(suf, name) && !/^(é|ék|i|es|os|ös)$/.test(suf)) return null;
  if (suf) j += hy + suf.length; else if (long || LETTER.test(text[j] ?? '') || /\d/.test(text[j] ?? '') || (strict && hy && LETTER.test(text[j + 1] ?? ''))) return null;
  return [j - i, suf, !!hy && !!suf];
}
const inflect = (to: string, suf: string, from: string, hy = false): string => { if (!suf) return to; const c = caseOf(suf, from); return c ? rag(to, c) : suf === 'é' || suf === 'ék' ? to.replace(/a$/, 'á').replace(/e$/, 'é') + suf : to + (hy ? '-' : '') + suf; };

/** A csereszabályok egy készlete: személyek (az első szó szerint indexelve) és pártnevek (hossz szerint csökkenő sorrendben). */
export interface Renamer { people: Map<string, [string, string][]>; parties: [string, string][]; }
/** A szöveg minden ismert nevét kicseréli; a ragot az új névhez igazítja, a névelőt is. `hits`: ide kerülnek a találatok (az ellenőrzéshez). */
export function rename(text: string, R: Renamer, hits?: string[]): string {
  if (!text) return text;
  let out = '', i = 0; const n = text.length;
  const put = (len: number, suf: string, from: string, to: string, hy = false): void => {
    hits?.push(from); const neu = inflect(to, suf, from, hy), m = /(^|[^A-Za-zÀ-ÿŐőŰű])([Aa])(z?) („?)$/.exec(out);
    if (m && !/\s(a|az) $/i.test(out.slice(0, -m[0].length + m[1].length) + ' ')) { const art = the(neu) === 'az' ? 'z' : ''; out = out.slice(0, out.length - m[0].length) + m[1] + m[2] + art + ' ' + m[4]; }
    out += neu; i += len;
  };
  outer: while (i < n) {
    const ch = text[i], prev = i ? text[i - 1] : ' ';
    if (LETTER.test(ch) && !LETTER.test(prev) && prev !== '-') {
      for (const [from, to] of R.parties) { if (text.charCodeAt(i) !== from.charCodeAt(0) || (COMMON.has(from) && /(^|[.!?:»„(]\s*)$/.test(out))) continue; const m = matchAt(text, i, from, true); if (m) { put(m[0], m[1], from, to, m[2]); continue outer; } }
      let e = i; while (e < n && text[e] !== ' ' && text[e] !== '\u00a0') e++;
      const cand = R.people.get(text.slice(i, e)) ?? R.people.get(text.slice(i, e).replace(/[.,;:!?)”"]+$/, ''));
      if (cand) for (const [from, to] of cand) { const m = matchAt(text, i, from); if (m) { put(m[0], m[1], from, to, m[2]); continue outer; } }
    }
    out += ch; i++;
  }
  return out;
}

const TREES = ['Tölgy', 'Hárs', 'Kőris', 'Platán', 'Juhar', 'Bükk', 'Fenyő', 'Éger', 'Szil', 'Gyertyán', 'Nyír', 'Fűz', 'Cser', 'Berkenye', 'Gesztenye', 'Mandula', 'Cédrus', 'Ciprus', 'Boróka', 'Galagonya', 'Bodza', 'Akác', 'Babér', 'Magnólia', 'Mogyoró', 'Szeder', 'Áfonya', 'Kökény', 'Levendula', 'Rozmaring', 'Zsálya', 'Kakukkfű', 'Menta', 'Sáfrány', 'Nárcisz', 'Jácint', 'Írisz', 'Dália', 'Kamilla', 'Borsmenta'];
const STONES = ['Gránit', 'Bazalt', 'Kvarc', 'Opál', 'Achát', 'Jáspis', 'Topáz', 'Borostyán', 'Korall', 'Márvány', 'Obszidián', 'Türkiz', 'Ónix', 'Ametiszt', 'Gránát', 'Kalcit', 'Pirit', 'Dolomit', 'Andezit', 'Homokkő'];
const NOUNS = ['Szövetség', 'Mozgalom', 'Unió', 'Fórum', 'Kör', 'Társulás'], PALETTE = ['#d8a13a', '#6d8fe8', '#4fb3a1', '#d4688f', '#9a6fd0', '#c2784f', '#8fae4a', '#5fa8d3', '#b9a26b', '#e07b53', '#7fb8a6', '#a58bd6'];
/** köznévként is gyakori pártnevek: mondat elején nem tekintjük pártnévnek */
const COMMON = new Set(['Együtt', 'Párbeszéd', 'Momentum', 'Liberálisok']);
/** nem pártok: ezeket a jelölőcsoport-neveket a csere nem érinti */
const NOT_PARTY = new Set(['független', 'Független', 'Helyi szervezet', 'Ellenzéki összefogás', 'Jelölő nincs betöltve', 'Egyéb', 'Other', 'egyéb']);

let REAL: { names: Map<string, 0 | 1 | undefined>; iso: Map<string, string> } | null = null;
/** minden ismert valós személy neve (a politikus-adatbázis, a világ vezetői, a hivatalos önkormányzati eredmények polgármesterei) */
function realPeople(): NonNullable<typeof REAL> {
  if (REAL) return REAL;
  const names = new Map<string, 0 | 1 | undefined>(), isoOf = new Map<string, string>(), add = (s: string | undefined, x?: 0 | 1): void => { const t = s?.trim(); if (t && (t.includes(' ') || t.length >= 5) && !names.has(t)) names.set(t, x); };
  for (const p of [...HU.people, ...HIST_PEOPLE]) { add(p.n, p.x); add(p.an, p.x); add(p.en, p.x); }
  const qIso = new Map<string, string>(); for (const [c, l] of Object.entries(WORLD.offices)) for (const o of l) qIso.set(o[1], c);
  for (const p of WORLD.people) { add(p.n, p.x); add(p.en, p.x); const c = qIso.get(p.q); if (c) { isoOf.set(p.n, c); if (p.en) isoOf.set(p.en, c); } }
  for (const d of DOCS) for (const r of d.rows) if (r?.pm) add(String(r.pm[0]));
  return (REAL = { names, iso: isoOf });
}

/**
 * A fiktív szereplős változat csereszabályai egy világhoz: minden valós személy és minden valós párt kitalált nevet kap.
 * A nevek a világ magjából következnek (ugyanahhoz a világhoz mindig ugyanazok), és egyik sem egyezik ismert valós névvel.
 */
export function fictionalNames(w: World): { home: Renamer; all: Renamer; check: Renamer; partyColor: Record<string, string> } {
  const RP = realPeople(), n = w.nation, used = new Set<string>(RP.names.keys()), pool = poolOf(w.focus, ROW.get(w.focus)?.sub ?? '');
  const people = new Map<string, [string, string][]>(), extra = new Map<string, 0 | 1 | undefined>();
  // a világ állapotában tárolt további valós nevek (például a kezdőnap utáni adatból)
  for (const a of Object.values(n.actors)) if (a.q && !RP.names.has(a.name)) extra.set(a.name, a.sex);
  for (const m of n.mps) if (m.q && !RP.names.has(m.name)) extra.set(m.name, undefined);
  for (const c of Object.values(w.countries)) { if (c.leaderQ && !RP.names.has(c.leader)) { extra.set(c.leader, undefined); RP.iso.set(c.leader, c.id); } if (c.headQ && c.head && !RP.names.has(c.head)) { extra.set(c.head, undefined); RP.iso.set(c.head, c.id); } }
  const addPerson = (real: string, sex: 0 | 1 | undefined): void => {
    const r = new Rng(seedState(`${w.seed}/fikt/${real}`)), c = RP.iso.get(real), to = makeName(r, c ? poolOf(c, ROW.get(c)?.sub ?? '') : pool, sex ?? (r.bool(0.3) ? 1 : 0), used); used.add(to);
    const key = real.split(' ')[0], l = people.get(key) ?? []; l.push([real, to]); l.sort((a, b) => b[0].length - a[0].length); people.set(key, l);
  };
  for (const [nm, x] of RP.names) addPerson(nm, x); for (const [nm, x] of extra) { used.add(nm); addPerson(nm, x); }
  // pártok: a hazai pártok fanevet, a külföldiek ásványnevet kapnak; a név semmilyen politikai irányt nem sugall
  const r = new Rng(seedState(`${w.seed}/fikt/partok`)), trees = [...TREES], home = new Map<string, string>(), partyColor: Record<string, string> = {}; for (let i = trees.length - 1; i > 0; i--) { const j = r.int(0, i); [trees[i], trees[j]] = [trees[j], trees[i]]; }
  let k = 0; const tree = (): string => trees[k++ % trees.length] + (k > trees.length ? ` ${Math.ceil(k / trees.length)}` : ''), alias = (from: string | undefined, to: string): void => { if (from && from.length > 1 && !NOT_PARTY.has(from) && !home.has(from)) home.set(from, to); };
  for (const p of [...n.parties].filter((x) => x.real).sort((a, b) => (a.id < b.id ? -1 : 1))) { const t = tree(), full = `${t} ${NOUNS[r.int(0, NOUNS.length - 1)]}`; alias(p.name, full); alias(p.short, t); partyColor[p.id] = PALETTE[(k - 1) % PALETTE.length]; if (p.short.includes('–')) for (const part of p.short.split('–')) alias(part.trim(), tree()); }
  for (const s of [...Object.values(GROUP_HU), ...Object.values(BLOC_HU)]) alias(s, tree());
  const foreign = new Map<string, string>();
  for (const c of Object.values(w.countries).sort((a, b) => (a.id < b.id ? -1 : 1))) { if (c.id === w.focus) continue; let j = Math.floor(new Rng(seedState(`${w.seed}/fikt/${c.id}`)).f() * STONES.length); const taken = new Set<string>();
    for (const p of c.parties) { if (!p.documented || NOT_PARTY.has(p.short) || home.has(p.name) || home.has(p.short)) continue; const old = (foreign.get(p.name) ?? foreign.get(p.short))?.split(' ')[0]; let s = old ?? STONES[j++ % STONES.length]; for (let q = 0; !old && taken.has(s) && q < STONES.length; q++) s = STONES[j++ % STONES.length]; taken.add(s);
      if (!foreign.has(p.name)) foreign.set(p.name, `${s} Párt`); if (!foreign.has(p.short)) foreign.set(p.short, s); } }
  const sorted = (m: Map<string, string>): [string, string][] => [...m].sort((a, b) => b[0].length - a[0].length || (a[0] < b[0] ? -1 : 1));
  // az ellenőrzéshez: a hazai pártok mind, a külföldiek közül azok, amelyek neve nem téveszthető össze köznévvel
  const check = sorted(new Map([...[...foreign].filter(([k]) => k.length >= 7 || k.includes(' ')), ...home]));
  return { home: { people, parties: sorted(home) }, all: { people, parties: sorted(new Map([...foreign, ...home])) }, check: { people, parties: check }, partyColor };
}

/** A világ másolata, amelyben minden valós személy és párt neve kitalált. A motor állapotát nem érinti. */
export function fictionalWorld(w: World): { world: World; names: ReturnType<typeof fictionalNames> } {
  const N = fictionalNames(w), f = JSON.parse(JSON.stringify(w)) as World, n = f.nation, H = (s: string): string => rename(s, N.home), A = (s: string): string => rename(s, N.all);
  for (const a of Object.values(n.actors)) { a.name = H(a.name); a.role = H(a.role); delete a.q; delete a.ageEst; for (const m of a.mem as unknown as { text?: string }[]) if (typeof m.text === 'string') m.text = H(m.text); }
  for (const p of n.parties) { if (N.partyColor[p.id]) p.color = N.partyColor[p.id]; p.name = H(p.name); p.short = H(p.short); p.real = false; }
  for (const m of n.mps) { m.name = H(m.name); delete m.q; }
  for (const c of n.cons) if (c.mp) { c.mp.name = H(c.mp.name); delete c.mp.q; }
  for (const g of n.regions) if (g.head) g.head.name = H(g.head.name);
  for (const x of n.news) { const fx = x.topic === 'world' || x.topic === 'diplomacy' ? A : H; x.title = fx(x.title); x.body = fx(x.body); }
  for (const x of n.chron ?? []) { x.text = H(x.text); if (x.why) x.why = x.why.map(H); } // az okok szövegében is szerepelhet párt- vagy személynév
  for (const x of Object.values(n.because ?? {})) x.w = x.w.map(H);
  for (const b of n.bills) b.title = H(b.title);
  for (const e of n.elections) for (const key of Object.keys(e.names ?? {})) { const v = e.names[key]; e.names[key] = [H(v[0]), N.partyColor[key] && /^#/.test(v[1]) ? N.partyColor[key] : H(v[1])]; }
  for (const v of n.byel ?? []) v.name = H(v.name);
  for (const v of n.vacant ?? []) v.name = H(v.name);
  for (const c of Object.values(f.countries)) { c.leader = A(c.leader); delete c.leaderQ; delete c.leaderActing; delete c.leaderDoubt; if (c.head) c.head = A(c.head); delete c.headQ; delete c.headActing; delete c.headDoubt;
    if (c.elite) { for (const a of Object.values(c.elite.p)) if (a.q) { a.name = A(a.name); delete a.q; a.born = 0; } for (const e of c.elite.log) { e.t = A(e.t); e.why = e.why.map(A); } } // a szereplők között a valós tisztségviselők is kitalált nevet kapnak
    if (c.id !== f.focus) for (const p of c.parties) { p.name = A(p.name); p.short = A(p.short); } else for (const p of c.parties) { p.name = H(p.name); p.short = H(p.short); } }
  if (f.local) { for (const key of Object.keys(f.local.names)) f.local.names[+key] = H(f.local.names[+key]); if (f.local.capital) f.local.capital.name = H(f.local.capital.name); }
  return { world: f, names: N };
}

/** a kiadás minden szövegmezőjén végigmegy */
function mapStrings<T>(x: T, fn: (s: string) => string, skip = new Set(['format', 'kind', 'genre', 'screen', 'camera', 'place', 'set', 'color', 'id', 'partyId', 'engine', 'scenario', 'seed', 'status', 'names', 'date', 'from', 'unit', 'channel'])): T {
  if (typeof x === 'string') return fn(x) as unknown as T; if (Array.isArray(x)) return x.map((y) => mapStrings(y, fn, skip)) as unknown as T;
  if (x && typeof x === 'object') { const o: Record<string, unknown> = {}; for (const [k, v] of Object.entries(x as Record<string, unknown>)) o[k] = skip.has(k) ? v : k === 'fill' ? v : mapStrings(v, fn, skip); return o as T; }
  return x;
}
/** a kiadásban maradt ismert valós nevek (személyek és hazai pártok); üres lista, ha a fiktív változat tiszta */
export function leaks(show: StudioShow, R: Renamer): string[] { const hits: string[] = []; mapStrings({ ...show, source: null }, (s) => rename(s, R, hits)); return [...new Set(hits)]; }

export interface StudioOptions { names?: NameMode }
/** A műsor stúdiókiadása a megadott világból. A fiktív változathoz a `fictionalShow()` való: az a világ másolatából dolgozik. */
export function buildStudioShow(w: World, prog: Program, o: StudioOptions = {}): StudioShow {
  const n = w.nation, names = o.names ?? 'real', guest = (i: number): boolean => !prog.cast[i]?.host, ids = new Set<string>();
  const cues: Cue[] = []; let t = 2, last: Screen = 'title', cam = '';
  prog.lines.forEach((l, i) => { const g = screenOf(l.g, last), dur = r2(Math.max(2.4, l.text.length / SPEECH + 0.7)), who = prog.cast[l.who]; last = g.screen; cam = cameraFor(l, i, cam, guest(l.who));
    cues.push({ t: r2(t), dur, speaker: l.who, text: l.text, say: speakable(l.text), lowerName: l.lower?.[0] ?? who?.name ?? '', lowerRole: l.lower?.[1] ?? who?.role ?? '', ...g, fullscreen: !!l.full, camera: cam, place: PLACE[l.set ?? prog.set] ?? 'studio' }); t += dur; });
  const partyOf = (c: Cast): string => { const a: Actor | undefined = c.actor ? n.actors[c.actor] : undefined, id = a?.party ?? n.parties.find((p) => p.active && c.role.endsWith(`· ${p.short}`))?.id ?? ''; if (id) ids.add(id); return id; };
  const cast: Person[] = prog.cast.map((c, i) => ({ name: c.name, role: c.role, sex: c.sex ? 'f' : 'm', age: c.age, host: !!c.host, partyId: c.host ? '' : partyOf(c), voice: voiceOf(c, i) }));
  for (const p of n.parties) if (p.active && (n.support[p.id] ?? 0) > 0.02) ids.add(p.id);
  const parties: PartyInfo[] = [...ids].sort().map((id) => { const p = n.parties.find((x) => x.id === id)!; return { id, name: p.name, short: p.short, color: p.color }; });
  const source: Source = { engine: 'political-simulator', scenario: w.scenario, seed: w.seed, status: 'simulated', label: 'SZIMULÁCIÓ', permanent: true, names, publicExport: names === 'fictional',
    note: names === 'fictional' ? 'Szimulált műsor kitalált szereplőkkel: a valós személyek és pártok nevét a kiadás kitalált névre cserélte. Nem előrejelzés, nem valós hír és nem valós eredmény.' : 'Szimulált, játékon belüli műsor. A szereplő személyek és pártok valós neve mellett a SZIMULÁCIÓ feliratnak a műsor teljes hossza alatt látszania kell. Nem előrejelzés, nem valós hír és nem valós eredmény. Nyilvános videóhoz a fiktív szereplős változat való.' };
  return { format: FORMAT, version: VERSION, kind: 'program', genre: prog.kind, source, channel: CHANNEL, title: prog.title, date: iso(prog.day), duration: Math.ceil(t + 2), set: prog.set, parties, cast, cues, ticker: prog.ticker };
}

/**
 * A fiktív szereplős változat: a műsor a világ kitalált nevekkel átírt másolatából készül, a kész kiadáson még egyszer
 * végigmegy a csere (a máshol tárolt nevek miatt), és a végén ellenőrzés fut. Ha ismert valós név maradna benne, hibát dob.
 */
export function fictionalShow(w: World, make: (f: World) => Program | null): StudioShow | null {
  const { world, names } = fictionalWorld(w), prog = make(world); if (!prog) return null;
  const raw = buildStudioShow(world, prog, { names: 'fictional' }), show = mapStrings(raw, (s) => rename(s, names.home));
  for (const c of show.cues) c.say = speakable(c.text);
  // a pártok belső azonosítója is elárulná az eredetit: semleges sorszámot kapnak
  const pid = new Map(show.parties.map((p, i) => [p.id, `p${i + 1}`])); for (const p of show.parties) p.id = pid.get(p.id)!; for (const c of show.cast) if (c.partyId) c.partyId = pid.get(c.partyId) ?? '';
  const left = leaks(show, names.check); if (left.length) throw new Error(`A fiktív szereplős kiadásban valós név maradt: ${left.slice(0, 5).join(', ')}`);
  return show;
}

/** Egységes belépő: műfaj és névváltozat → stúdiókiadás (null, ha a műfajhoz most nincs miből műsort készíteni). */
export function studioShow(w: World, kind: ProgramKind, o: StudioOptions & { year?: number } = {}): StudioShow | null {
  if (!GENRES.some((g) => g.kind === kind)) throw new Error(`Ehhez a műfajhoz nincs egységes kiadás: ${kind}`);
  if (o.names === 'fictional') return fictionalShow(w, (f) => program(f, kind, { year: o.year }));
  const prog = program(w, kind, { year: o.year }); return prog ? buildStudioShow(w, prog, { names: 'real' }) : null;
}
export const studioFileName = (s: StudioShow): string => `meridian-${s.genre}-${s.date}${s.source.names === 'fictional' ? '-fiktiv' : ''}.json`;
export type { Nation };
