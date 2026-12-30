/**
 * A többforrású kutatási réteg: intézményenként gyűjtött, forrásolt tények (data/research/index.json; a tools/research/build.mjs fordítja
 * a kézzel kutatott data/research/<intézmény>.json fájlokból). Ez a réteg a dokumentált adatok elsődleges forrása; a Wikidata csak kiegészít.
 *
 * Minden adat mellett ott van: a forrás (cím, kiadó, URL, a lekérés napja), az érvényesség (from–to vagy asOf), az ellenőrzöttségi fokozat
 * (hiv: hivatalos forrás; meg: legalább két független kiadó; egy: egyetlen, nem hivatalos forrás) és az, hogy a szó szerinti idézetet
 * a program visszakereste-e a forrás letöltött szövegében (chk).
 *
 * A „dept”, „fac”, „slot”, „rank”, „major”, „majors”, „hu” és „anchor” mezők nem tények: a fordító átlátható szabályai képezik őket
 * a dokumentált megnevezésekből, hogy a játék mechanikája használni tudja az adatot. A felület a dokumentált megnevezést mutatja.
 */
import idx from '../../data/research/index.json' with { type: 'json' };
import type { Major } from '../sim/dims.ts';

export type Verif = 'hiv' | 'meg' | 'egy';
export interface RSource { id: string; url: string; title: string; pub: string; kind: string; lang: string; acc: string; date?: string; of?: string; sha?: string; got?: string }
export interface RFact { src: string[]; v: Verif; /** független kiadók száma, ha több */ ind?: number; /** az idézet megvan a forrás eltárolt szövegében */ chk?: boolean; quote?: string; note?: string; from?: string | null; to?: string | null; asOf?: string }
export interface RName extends RFact { name: string }
export interface RWho extends RFact { /** személyazonosító: Wikidata-elem, ha a név egyértelműen megfeleltethető, különben a kutatási réteg saját azonosítója */ pid: string; q?: string; name: string; /** a név az eredeti írásrendszerben */ orig?: string }
export interface RLeader extends RWho { title: string; hu?: string; acting?: boolean }
export interface ROfficer extends RWho { title: string; role: string; unit?: string; slot?: string; dept?: string; fac?: string; /** a vezetett egység tanszéki szintű (nem egy tanszék alcsoportja) */ top?: boolean; /** oktatási egység vezetője (nem múzeumé, kollégiumé, gyakorlóiskoláé) */ teach?: boolean }
export interface RUnit extends RFact { name: string; kind: string; parent?: string; majors: Major[]; dept?: string; fac?: string; /** felsőoktatás előtti vagy melletti tagozat */ pre?: boolean; /** a névben megnevezett további tanszéktípusok (például „Klavier | Dirigieren”: a billentyűs egység a karmesterképzést is megnevezi) */ hints?: string[] }
export interface RFigure extends RFact { what: string; value: number; unit?: string; year: number; scope: 'institution' | 'music'; /** a zenei képzés teljes hallgatói létszáma: a modell méretének támpontja */ anchor?: boolean;
  /** több művészeti ágat tanító intézmény teljes létszáma: csak a zenei képzés arányával átszámítva támpont */ total?: boolean; /** részadat (egy képzési szint, tagozat vagy program), nem teljes létszám */ part?: boolean; /** számított érték (a forrás két sorának összege) */ derived?: string }
export interface RTeacher extends RWho { title?: string; rank?: number; emer?: boolean; major?: Major; field: string; unit?: string; dept?: string; /** előkészítő tagozat, gyakorlóiskola oktatója: nem az egyetemi képzés tanára */ pre?: boolean }
export interface RAlum extends RWho { major?: Major }
export interface RProgram extends RFact { name: string; level: string; credits?: number; years?: number; majors?: Major[] }
export interface RMethod extends RFact { what: string; kind: string; person?: string }
export interface RHistory extends RFact { year: number; what: string; kind: string }
export interface RPartner extends RFact { name: string; kind: string; inst?: string }
export interface RConflict { what: string; a: unknown; b: unknown; resolution: string }
/** Egy valós oktató dokumentált megnyilvánulása (interjú, saját írás, mesterkurzus) vagy dokumentált szakmai gyakorlata: szó szerinti idézet az eredeti nyelven, az eredeti szövegkörnyezet leírása és magyar tartalmi összefoglaló. */
export interface RStatement { id: string; type: string; date?: string; src: string[]; v: Verif; chk?: boolean; quote: string; lang?: string; /** hol és miről szólva hangzott el */ ctx: string; hu: string; /** mely dimenziókhoz rendelte a kutatás, milyen iránnyal és erősséggel (−2 … +2) */ dims: Record<string, number> }
/** Egy dimenzió modellbecslése: a megnyilvánulásokból rögzített szabállyal számolt érték (tools/research/profil.mjs) és a kutató indoklása. */
export interface RProfDim { v: number; /** számításba vett megnyilvánulások */ n: number; /** közülük saját megnyilvánulás */ own: number; /** független kiadók */ srcs: number; /** elég az alap ahhoz, hogy a játék döntésben is használja: legalább egy saját megszólalás vagy két megnyilvánulás */ solid: boolean; grade: string; st: string[]; why: string; /** a megnyilvánulások csak ezekről a műfaji kérdésekről szólnak: a játék a dimenziót csak ezekben használja */ only?: string[] }
/** Szakmai profil: a dokumentált megnyilvánulások és a belőlük képzett modellbecslés. Amelyik dimenzió hiányzik a `dims`-ből, az ismeretlen. */
export interface RProfile { pid: string; q?: string; alias?: string[]; name: string; st: RStatement[]; dims: Record<string, RProfDim>; /** nyilvánosan megfogalmazott oktatási értékrend: rövid tételek, megnyilvánulásra hivatkozva */ values: { text: string; st: string[] }[]; gaps: string[] }
export interface RStat { facts: number; hiv: number; meg: number; egy: number; chk: number; dropped: number }
export interface RInst {
  id: string; researched: string; /** több művészeti ágat tanító intézmény: az összlétszáma nem a zenei képzésé */ mixed?: boolean; sources: RSource[]; gaps: string[]; conflicts: RConflict[]; stat: RStat;
  profiles?: RProfile[]; names: RName[]; leaders: RLeader[]; officers: ROfficer[]; units: RUnit[]; figures: RFigure[]; teachers: RTeacher[]; alumni: RAlum[]; programs: RProgram[]; methods: RMethod[]; history: RHistory[]; partners: RPartner[];
}
export type RSection = 'names' | 'leaders' | 'officers' | 'units' | 'figures' | 'teachers' | 'alumni' | 'programs' | 'methods' | 'history' | 'partners';
interface RIndex { format: string; built: string; insts: Record<string, RInst> }

export const RESEARCH = idx as unknown as RIndex;
export const RESEARCH_VERSION = `kut-${RESEARCH.built}`;
export const researchOf = (id: string): RInst | undefined => RESEARCH.insts[id];
export const researchList = (): RInst[] => Object.values(RESEARCH.insts);
const PROFILES = new Map<string, { I: RInst; p: RProfile }>();
for (const I of Object.values(RESEARCH.insts)) for (const p of I.profiles ?? []) for (const k of [p.pid, ...(p.alias ?? [])]) if (!PROFILES.has(k)) PROFILES.set(k, { I, p });
/** Egy valós személy szakmai profilja a kutatási rétegből (az azonosító a játékbeli személy `q` mezője), a forrásjegyzéket adó intézményi adatokkal együtt. */
export const profileOf = (q: string | undefined | null): { I: RInst; p: RProfile } | undefined => (q ? PROFILES.get(q) : undefined);
export const profileList = (): { I: RInst; p: RProfile }[] => [...new Set(PROFILES.values())];
const yr = (s: string | null | undefined): number | null => (typeof s === 'string' && /^\d{4}/.test(s) ? +s.slice(0, 4) : null);
const md = (s: string | null | undefined): string | null => (typeof s === 'string' && s.length >= 7 ? (s.slice(5) + '-01').slice(0, 5) : null);
export const factYear = yr;

/**
 * Érvényes-e az adat az adott év kezdőnapján (hónap-nap). A forrás ötféleképpen keltezhet:
 *  - kezdet és vég (from–to): a kettő között; a napra vagy hónapra pontos végpont a kezdőnaphoz mérve számít;
 *  - egy időpont állapota (asOf, például a mai oktatói névsor): abban az évben és a rákövetkezőben;
 *  - kezdet és egy későbbi állapot (from + asOf): a kezdettől az állapot évét követő évig (a forrás akkor még hatályosnak látta);
 *  - csak kezdet (a megszűnés nem dokumentált): a kezdettől legfeljebb „open” évig, de a kutatás napjánál nem tovább;
 *  - csak vég (a kezdet nem dokumentált): a vég előtti legfeljebb „back” évben.
 * Az „open” és a „back” modellszabály (lásd OPEN): a forrás hallgatását a játék nem tekinti korlátlan érvényességnek.
 */
export function validIn(f: RFact, y: number, researched: string, startMd = '09-01', open = Infinity, back = Infinity): boolean {
  const s = yr(f.from), e = yr(f.to), a = yr(f.asOf), R = yr(researched) ?? y;
  if (s === null && e === null) return a !== null ? y - a >= 0 && y - a <= 1 : false;
  if (s !== null && (s > y || (s === y && (md(f.from) ?? '00-00') > startMd))) return false;
  if (e !== null) return (e > y || (e === y && (md(f.to) ?? '99-99') >= startMd)) && (s !== null || e - y <= back);
  if (a !== null) return y <= a + 1;
  return y <= Math.min(R, s! + open);
}
/**
 * Meddig számol a játék a hiányosan keltezett sorral (év): [csak kezdettel dokumentált sor érvényessége, csak véggel dokumentált sor visszamenő érvényessége].
 * Tisztség: egy szokásos megbízás hossza; oktatói állás: bő évtized; szervezeti egység: egy emberöltő. A vezetői sornál nincs korlát: ott a következő dokumentált vezető zárja le.
 */
export const OPEN: Partial<Record<RSection, [number, number]>> = { officers: [4, 3], teachers: [12, 3], units: [40, 10] };
/** Érvényes-e az adott szakasz adata az adott évben (a szakasz hiányos keltezésre vonatkozó szabályával). */
export const liveIn = (I: RInst, sec: RSection, f: RFact, y: number, startMd = '09-01'): boolean => validIn(f, y, I.researched, startMd, OPEN[sec]?.[0], OPEN[sec]?.[1]);
export const sourcesOf = (I: RInst, f: RFact): RSource[] => f.src.map((id) => I.sources.find((s) => s.id === id)).filter((s): s is RSource => !!s);
export const VERIF_HU: Record<Verif, string> = { hiv: 'hivatalos forrás', meg: 'több független forrás', egy: 'egy forrás' };
export const KIND_HU: Record<string, string> = { official: 'hivatalos lap', 'official-doc': 'hivatalos dokumentum', register: 'nyilvántartás', government: 'kormányzati közlés', press: 'sajtó', journal: 'szakfolyóirat', scholarly: 'tudományos munka', encyclopedia: 'lexikon', archive: 'archivált lap', biography: 'életrajz', other: 'egyéb' };
/** Az ellenőrzöttség rövid, olvasható leírása. */
export const verifText = (f: RFact): string => `${VERIF_HU[f.v]}${f.v === 'hiv' && (f.ind ?? 1) > 1 ? ', független forrás is megerősíti' : ''}${f.chk ? '; az idézet a forrás letöltött szövegében gépileg visszakeresve' : '; gépi visszakeresés nélkül'}`;
/** Az adat érvényessége olvashatóan. */
export function periodText(f: RFact): string {
  if (f.from || f.to) return `${f.from ?? '?'}–${f.to ?? ''}`; return f.asOf ? `${f.asOf} állapota` : '';
}

/** Az intézmény dokumentált neve az adott évben (a forrás nyelvén), ha a kutatás megadja. */
export function nameIn(id: string, y: number): RName | null {
  const I = researchOf(id); if (!I) return null;
  const l = I.names.filter((n) => (yr(n.from) ?? -9999) <= y && (yr(n.to) ?? 9999) >= y).sort((a, b) => (yr(b.from) ?? -9999) - (yr(a.from) ?? -9999));
  return l[0] ?? null;
}
const RANKV: Record<Verif, number> = { hiv: 3, meg: 2, egy: 1 };
/** Az intézmény dokumentált első számú vezetője az adott év kezdőnapján. Több érvényes sor közül a megbízott vezető elé a kinevezett kerül, azután a jobb forrás, végül a későbbi kezdet. */
export function researchLeaderIn(id: string, y: number, startMd = '09-01'): { f: RLeader; i: number } | null {
  const I = researchOf(id); if (!I) return null; let best: { f: RLeader; i: number; k: number } | null = null;
  const started = (g: RLeader): boolean => { const s = yr(g.from); return s !== null && (s < y || (s === y && (md(g.from) ?? '00-00') <= startMd)); };
  I.leaders.forEach((f, i) => {
    const s = yr(f.from); if (s === null || !validIn(f, y, I.researched, startMd)) return;
    // a záró dátum nélküli sor csak addig érvényes, amíg a forrás nem nevez meg nála később hivatalba lépő vezetőt
    if (f.to == null && I.leaders.some((g) => g !== f && !g.acting && started(g) && (yr(g.from)! > s || (yr(g.from) === s && (md(g.from) ?? '00-00') > (md(f.from) ?? '00-00'))))) return;
    // sorrend: kinevezett a megbízott előtt; az adott évben (napra nem pontosan) záruló megbízás hátrébb, mint az abban az évben kezdődő; jobb forrás; végrehajtó vezető a testületi elnök előtt; későbbi kezdet
    const ending = yr(f.to) === y && md(f.to) === null ? 0 : 5e5, k = (f.acting ? 0 : 1e6) + ending + RANKV[f.v] * 1e5 + (f.hu && f.hu !== 'elnök' ? 5e4 : 0) + s; if (!best || k > best.k) best = { f, i, k };
  });
  return best ? { f: (best as { f: RLeader; i: number }).f, i: (best as { f: RLeader; i: number }).i } : null;
}
/** A legközelebbi dokumentált számadat (legfeljebb „span” év távolságra); a zenei képzésre vonatkozó érték előnyt élvez. */
export function figureNear(id: string, what: string, y: number, span = 6, anchorOnly = false): RFigure | null {
  const I = researchOf(id); if (!I) return null;
  const l = I.figures.filter((f) => f.what === what && Math.abs(f.year - y) <= span && (!anchorOnly || f.anchor)).sort((a, b) => Math.abs(a.year - y) - Math.abs(b.year - y) || (a.scope === 'music' ? -1 : 1) || RANKV[b.v] - RANKV[a.v]);
  return l[0] ?? null;
}
/** A hallgatói létszám dokumentált támpontjai évenként (évenként egy érték: a zenei képzésre vonatkozó, majd a jobb forrású az első). */
export function anchors(id: string, what = 'students'): RFigure[] {
  const I = researchOf(id); if (!I) return []; const by = new Map<number, RFigure>();
  for (const f of I.figures) { if (f.what !== what || !f.anchor) continue; const o = by.get(f.year); if (!o || (f.scope === 'music' && o.scope !== 'music') || (f.scope === o.scope && RANKV[f.v] > RANKV[o.v])) by.set(f.year, f); }
  return [...by.values()].sort((a, b) => a.year - b.year);
}
/**
 * A több művészeti ágat tanító intézmény zenei képzésének dokumentált kezdete: az első dokumentált zenei vezető hivatalba lépésének éve, ha az későbbi az intézmény
 * alapításánál (a berlini művészeti egyetem 1696-ra vezeti vissza magát, zenei főiskolája 1869-ben indult). A növekedési görbe ettől az évtől számít.
 */
export function musicStart(id: string): number | undefined {
  const I = researchOf(id); if (!I || !I.mixed) return undefined; const ys = I.leaders.map((f) => yr(f.from)).filter((x): x is number => x != null); return ys.length ? Math.min(...ys) : undefined;
}
/**
 * A modell méretének támpontjai évenként: a zenei képzés dokumentált teljes létszámai, és – a több művészeti ágat tanító intézményeknél – az egész intézmény
 * dokumentált létszámai a zenei képzés arányával átszámítva (est: becsült modellérték). Az arány: ahol ugyanarra az időszakra (legfeljebb három év eltéréssel) a zenei és
 * az összlétszám is dokumentált, a kettő hányadosa; különben a modell mai zenei létszámának (modelSize) és a legutóbbi dokumentált összlétszámnak a hányadosa, legfeljebb 1.
 */
export function sizeAnchors(id: string, modelSize: number): { year: number; value: number; f: RFigure; est?: boolean; ratio?: number }[] {
  const I = researchOf(id); if (!I) return []; const A = anchors(id), by = new Map<number, RFigure>();
  for (const f of I.figures) { if (f.what !== 'students' || !f.total) continue; const o = by.get(f.year); if (!o || RANKV[f.v] > RANKV[o.v]) by.set(f.year, f); }
  const T = [...by.values()].sort((a, b) => a.year - b.year), out: { year: number; value: number; f: RFigure; est?: boolean; ratio?: number }[] = A.map((f) => ({ year: f.year, value: f.value, f }));
  if (T.length) { let ratio = Math.min(1, modelSize / T[T.length - 1].value), gap = 4;
    for (const a of A) for (const t of T) if (Math.abs(a.year - t.year) < gap && t.value >= a.value) { gap = Math.abs(a.year - t.year); ratio = a.value / t.value; }
    for (const t of T) if (!A.some((a) => a.year === t.year)) out.push({ year: t.year, value: Math.round(t.value * ratio), f: t, est: true, ratio: Math.round(ratio * 1000) / 1000 }); }
  return out.sort((a, b) => a.year - b.year);
}
/** Az első számú vezető dokumentált címének magyar köznévi alakja az adott évben (a legutóbbi, addig megkezdett, nem megbízotti megbízás címe). */
export function headTitleIn(id: string, y: number): string | null {
  const I = researchOf(id); if (!I) return null;
  const l = I.leaders.filter((f) => f.hu && !f.acting && (yr(f.from) ?? 9999) <= y).sort((a, b) => yr(b.from)! - yr(a.from)! || (a.hu === 'elnök' ? 1 : -1));
  return l[0]?.hu ?? null;
}
/**
 * Azok a tanszéktípusok, amelyeknek az intézménynél dokumentált alapítása az adott évnél későbbi (például a jazz tanszék 1990-ben indult): a játék általános
 * tanszéke ilyenkor nem előzi meg a dokumentált alapítást. A szabály csak akkor él, ha a típus minden dokumentált egységéről tudható, hogy az adott évben nem létezett
 * (később alapították, vagy addigra megszűnt): ha a típusnak keltezetlen egysége is van (például a ma is működő zongora tanszék alapítási év nélkül), a típus megmarad.
 */
export function foundedLater(id: string, y: number): Set<string> {
  const I = researchOf(id), out = new Set<string>(); if (!I) return out;
  const U = I.units.filter((u) => u.dept && !u.pre && ['department', 'institute', 'faculty'].includes(u.kind)), maybe = (u: RUnit): boolean => (yr(u.from) ?? -9999) <= y && (yr(u.to) ?? 9999) >= y;
  for (const t of new Set(U.map((u) => u.dept!))) { const l = U.filter((u) => u.dept === t); if (l.some((u) => (yr(u.from) ?? -9999) > y) && !l.some(maybe)) out.add(t); }
  return out;
}
/** A játék két intézménye közötti dokumentált kétoldalú együttműködések az adott évben (a hálózati tagság nem az). */
export function partnersIn(id: string, y: number): RPartner[] {
  const I = researchOf(id); if (!I) return [];
  return I.partners.filter((p) => p.inst && p.kind !== 'network' && validIn(p, y, I.researched));
}
/**
 * Az adott évre dokumentált tanszékszerkezet: azok az egységek, amelyekből a játék tanszékei lesznek.
 *  - Időben: ha a forrás az adott év állapotát mutatja (asOf), az a teljes szerkezet érvényes; különben azok a keltezett egységek, amelyek az adott évben már és még léteztek
 *    (a ma is meglévő, dokumentált alapítású tanszék az alapításától; a csak alapítással dokumentált történeti egység az OPEN szabálya szerint).
 *  - Szint: a tanszék és az intézet szintje (ahol egy tanszék alá további csoportok tartoznak, a tanszék); ha ilyenből háromnál kevesebb van, a karok szintje
 *    (több intézmény a tanszékeit nevezi karnak, „faculty”-nek). Iskola, központ, igazgatási egység nem tanszék.
 *  - Írás: csak latin betűs megnevezés lesz tanszéknév; a cirill vagy japán írású szerkezet a dokumentált adatlapon olvasható, a játék ott az általános tanszékeit használja.
 */
export function structureIn(id: string, y: number): { units: RUnit[]; /** a forrás az adott év teljes szerkezetét mutatja (nem csak egyes keltezett egységeket) */ full: boolean } {
  const I = researchOf(id); if (!I) return { units: [], full: false };
  const ok = (u: RUnit): boolean => !!u.dept && !u.pre && (u.majors.length > 0 || u.dept === 'chm') && /^[\p{Script=Latin}\p{N}\p{P}\p{S}\p{Zs}]+$/u.test(u.name);
  const all = I.units.filter((u) => liveIn(I, 'units', u, y)), snapshot = all.some((u) => u.asOf && (yr(u.asOf) === y || yr(u.asOf) === y - 1)), live = (snapshot ? all.filter((u) => u.asOf) : all).filter(ok);
  const byName = new Map(live.map((u) => [u.name, u])), A = live.filter((u) => u.kind === 'department' || u.kind === 'institute');
  const anc = (u: RUnit, kinds: string[]): boolean => { let p = u.parent ? byName.get(u.parent) : undefined, n = 0; while (p && n++ < 6) { if (kinds.includes(p.kind)) return true; p = p.parent ? byName.get(p.parent) : undefined; } return false; };
  const top = A.filter((u) => !anc(u, ['department', 'institute']));
  return { units: top.length >= 3 ? top : live.filter((u) => u.kind === 'faculty' && !anc(u, ['faculty'])), full: snapshot };
}
export const unitsIn = (id: string, y: number): RUnit[] => structureIn(id, y).units;
