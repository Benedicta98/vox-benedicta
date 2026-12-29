/**
 * Valós politikusok dokumentált adatai. Forrás: Wikidata (CC0), a körzeti mandátumoknál az NVI hivatalos eredménye,
 * egyes pártelnöki adatoknál sajtóforrás (a rekordban jelölve). Csak tény szerepel itt: név, születési dátum, tisztség és ideje.
 * A játékbeli paraméterek (ismertség, készségek) külön, a model.ts-ben készülnek, és nem tényállítások.
 */
import huJson from '../../data/people/hu.json' with { type: 'json' };
import worldJson from '../../data/people/world.json' with { type: 'json' };
import histJson from '../../data/hu/history/people.json' with { type: 'json' };

/** [fajta, kezdet, vég, …]: mp: ciklus, frakció, körzet, meta | lead: párt, meta | min/dpm: cím | oth: szöveg */
export type Rec = [string, string, string | null, ...unknown[]];
export interface RecMeta { src?: string; co?: boolean; y?: boolean; approx?: boolean; note?: string; manual?: boolean; fix?: string }
export interface Person { q: string; n: string; en?: string; an?: string; b?: string; d?: string; x?: 0 | 1; img?: string; wiki?: string; o: Rec[] }
interface HuFile { status: string; source: string; url: string; retrieved: string; note: string; terms: Record<string, [string, string | null]>; checks: Record<string, { districts: number; matched: number; moved: string[]; alias: string[]; added: string[] }>; people: Person[] }
interface WorldFile { status: string; source: string; url: string; retrieved: string; offices: Record<string, [string, string, string, string | null, { act?: 1; note?: string; src?: string }?][]>; people: Omit<Person, 'o'>[] }
export const HU = huJson as unknown as HuFile;
export const WORLD = worldJson as unknown as WorldFile;

const byQ = new Map<string, Person>();
for (const p of WORLD.people) byQ.set(p.q, { ...p, o: [] });
for (const p of HU.people) byQ.set(p.q, p);
/** Az 1990–2010 között megválasztott Országgyűlések dokumentált személyei (történelmi kezdőpontok; forrás: Wikidata). Aki a mai adatbázisban is szerepel, ott a teljes pályájával marad. */
export const HIST_PEOPLE = (histJson as unknown as { people: Person[] }).people;
for (const p of HIST_PEOPLE) if (!byQ.has(p.q)) byQ.set(p.q, p);
export const person = (q?: string | null): Person | undefined => (q ? byQ.get(q) : undefined);
export const isReal = (x: { q?: string } | null | undefined): boolean => !!x?.q;

export const on = (r: Rec, d: string): boolean => r[1] <= d && (!r[2] || r[2] > d);
export const meta = (r: Rec): RecMeta => (r[0] === 'mp' ? r[6] : r[0] === 'lead' ? r[4] : typeof r[3] === 'object' ? r[3] : undefined) as RecMeta ?? {};
/** Az adott napon a megadott tisztséget betöltők. */
export const holders = (kind: string, d: string, list: Person[] = HU.people): { p: Person; r: Rec }[] => { const l: { p: Person; r: Rec }[] = []; for (const p of list) for (const r of p.o) if (r[0] === kind && on(r, d)) l.push({ p, r }); return l; };
/** A képviselő adott napi mandátumsora; ha több átfedő sor van, a frakcióhoz tartozó az érvényes. */
export const seatOf = (p: Person, d: string): Rec | undefined => { const l = p.o.filter((r) => r[0] === 'mp' && on(r, d)); return l.find((r) => r[4] !== 'FUGG') ?? l[0]; };
/** Pártelnökök az adott napon; a csak évre pontos adatot elhagyja, ha van pontos. */
export const chairs = (party: string, d: string, list?: Person[]): { p: Person; r: Rec }[] => { const l = holders('lead', d, list).filter((x) => x.r[3] === party), exact = l.filter((x) => !meta(x.r).y); return (exact.length ? exact : l).sort((a, b) => (a.r[1] < b.r[1] ? -1 : a.r[1] > b.r[1] ? 1 : a.p.n.localeCompare(b.p.n, 'hu'))); };

export const GROUP_HU: Record<string, string> = { FIDESZ: 'Fidesz', KDNP: 'KDNP', JOBBIK: 'Jobbik', MSZP: 'MSZP', LMP: 'LMP', PM: 'Párbeszéd', DK: 'DK', MOM: 'Momentum', MH: 'Mi Hazánk', TISZA: 'Tisza', MKKP: 'MKKP', FUGG: 'független', EGYUTT: 'Együtt', LIB: 'Liberálisok' };
// a 2011 előtti Országgyűlések frakciói (történelmi kezdőpontok)
Object.assign(GROUP_HU, { MDF: 'MDF', SZDSZ: 'SZDSZ', FKGP: 'FKGP', MIEP: 'MIÉP', EKGP: 'EKGP', MDNP: 'MDNP' });
const yr = (s: string | null): string => (s ? s.slice(0, 4) : '');
const span = (r: Rec): string => { const a = r[1], b = r[2], y = meta(r).y; return y ? `${yr(a)}–${yr(b)}` : `${a.replace(/-/g, '. ')}. – ${b ? b.replace(/-/g, '. ') + '.' : ''}`; };
/** Egy pályaállomás olvasható leírása: [tisztség, időszak, forrás]. */
const COUNTY_HU: Record<string, string> = { BU: 'Budapest', BA: 'Baranya', BK: 'Bács-Kiskun', BE: 'Békés', BZ: 'Borsod-Abaúj-Zemplén', CS: 'Csongrád-Csanád', FE: 'Fejér', GS: 'Győr-Moson-Sopron', HB: 'Hajdú-Bihar', HE: 'Heves', JN: 'Jász-Nagykun-Szolnok', KE: 'Komárom-Esztergom', NO: 'Nógrád', PE: 'Pest', SO: 'Somogy', SZ: 'Szabolcs-Szatmár-Bereg', TO: 'Tolna', VA: 'Vas', VE: 'Veszprém', ZA: 'Zala' };
/** Körzetkód → olvasható név, pl. BU02 → „Budapest 2. sz. körzet". */
/** A kisbetűs kód a 2011 előtti, 176 körzetes beosztás körzete (pl. bu01). */
export const districtName = (c: string): string => (c[0] >= 'a' ? `${c.slice(0, 2) === 'cs' ? 'Csongrád' : COUNTY_HU[c.slice(0, 2).toUpperCase()] ?? c.slice(0, 2)} ${+c.slice(2)}. sz. körzet (2011 előtti beosztás)` : `${COUNTY_HU[c.slice(0, 2)] ?? c.slice(0, 2)} ${+c.slice(2)}. sz. körzet`);
/** Betöltött életév az adott napon (éééé-hh-nn), ha a születési dátum ismert. */
let names: Set<string> | null = null;
/** A személyi adatbázisokban (mai és történelmi magyar politikusok, a világ vezetői) szereplő valós személyek neve, minden ismert névalakkal: kitalált szereplő ilyen nevet ne kapjon. */
export const realNames = (): Set<string> => (names ??= new Set([...HU.people, ...HIST_PEOPLE, ...WORLD.people].flatMap((p) => [p.n, (p as Person).an, p.en].filter((x): x is string => !!x))));
/** A személy dokumentált tisztségei közül azok, amelyek a megadott napig megkezdődtek (történelmi kezdőpontnál a későbbi pálya nem jelenhet meg tényként). */
export const recordsUntil = (p: Person, d: string): Rec[] => p.o.filter((r) => r[1] <= d);
export const ageOn = (p: Person, d: string): number | null => (p.b ? +d.slice(0, 4) - +p.b.slice(0, 4) - (d.slice(5) < p.b.slice(5) ? 1 : 0) : null);
export function describeRec(r: Rec): [string, string, string] {
  const m = meta(r), src = m.src ? 'sajtóforrás' : m.manual ? 'sajtóforrás' : r[0] === 'mp' && (r[3] === '2022' || r[3] === '2026') && r[5] ? 'Wikidata, NVI' : 'Wikidata';
  switch (r[0]) {
    case 'mp': return [`országgyűlési képviselő (${GROUP_HU[r[4] as string] ?? 'frakció nélkül'}${r[5] ? `, ${districtName(r[5] as string)}` : ', listáról'})`, span(r), src];
    case 'lead': return [`${m.co ? 'társelnök' : 'pártelnök'} (${GROUP_HU[r[3] as string] ?? r[3]})`, span(r), src];
    case 'pm': return ['miniszterelnök', span(r), src]; case 'pres': return ['köztársasági elnök', span(r), src]; case 'spk': return ['az Országgyűlés elnöke', span(r), src]; case 'lmayor': return ['Budapest főpolgármestere', span(r), src];
    case 'cb': return ['a Magyar Nemzeti Bank elnöke', span(r), src]; case 'pg': return ['legfőbb ügyész', span(r), src]; case 'cc': return ['az Alkotmánybíróság elnöke', span(r), src]; case 'sc': return ['a Kúria elnöke', span(r), src]; case 'sao': return ['az Állami Számvevőszék elnöke', span(r), src];
    default: return [String(r[3] ?? ''), span(r), src];
  }
}
/** A világ állam- és kormányfői az adott napon. */
export interface Leaders { hos?: Person; hog?: Person; /** ügyvivő (hivatalból, ideiglenesen eljáró) tisztségviselő: a megjegyzés szövege */ hosActing?: string; hogActing?: string; /** a forrásban ugyanarra a napra több lezáratlan bejegyzés áll: a legutóbb kezdődő szerepel, de az adat bizonytalan */ hosDoubt?: boolean; hogDoubt?: boolean }
/**
 * A d napon hivatalban lévő állam- és kormányfő. Ha a forrás több bejegyzést ad ugyanarra a napra (a Wikidata gyakran nem zárja le az elődöt),
 * a záródátummal rendelkező bejegyzés előnyt élvez a lezáratlannal szemben, azonos esetben a később kezdődő számít.
 */
export function leadersAt(iso: string, d: string): Leaders {
  const o: Leaders = {};
  for (const k of ['hos', 'hog'] as const) {
    const c = (WORLD.offices[iso] ?? []).filter((r) => r[0] === k && r[2] <= d && (!r[3] || r[3] > d) && person(r[1])); if (!c.length) continue;
    const closed = c.filter((r) => r[3]), best = (closed.length ? closed : c).reduce((a, b) => (b[2] >= a[2] ? b : a)), open = c.filter((r) => !r[3]).length;
    o[k] = person(best[1]); const act = best[4]?.act ? best[4].note ?? 'ügyvivő' : undefined; if (act) o[k === 'hos' ? 'hosActing' : 'hogActing'] = act; if (open > 1 || (closed.length && open)) o[k === 'hos' ? 'hosDoubt' : 'hogDoubt'] = true;
  }
  return o;
}
