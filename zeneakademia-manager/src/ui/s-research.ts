/**
 * A kutatási réteg megjelenítése: az intézmény dokumentált adatai forrással, dátummal, érvényességgel és ellenőrzöttségi fokozattal.
 * Három dolog különül el mindenütt: a dokumentált tény (a forrás szövege szerint), a modell leképezése (melyik játékbeli fogalomnak felel meg),
 * és a szimuláció eseményei (ezek nem itt, hanem a krónikában szerepelnek).
 */
import { profilesTab } from './s-profile.ts';
import { box, empty, grid, h, kv, note, sec, tag, tbl, type Child, type V } from './kit.ts';
import { who } from './view.ts';
import { KIND_HU, VERIF_HU, factYear, periodText, liveIn, researchOf, sizeAnchors, sourcesOf, unitsIn, validIn, verifText, type RFact, type RInst, type RSection, type RWho } from '../data/research.ts';
import { DEPTS, MAJOR_HU } from '../sim/dims.ts';
import { modelOf } from '../sim/inst.ts';
import { num } from '../engine/index.ts';
import type { App } from './app.ts';
import type { Inst } from '../sim/types.ts';

const FIG_HU: Record<string, string> = { students: 'hallgatók', teaching_staff: 'oktatók', staff_total: 'összes munkatárs', intl_students: 'külföldi hallgatók', intl_share_pct: 'külföldi hallgatók aránya', applicants: 'jelentkezők', admitted: 'felvettek', budget: 'költségvetés', tuition: 'tandíj' };
const UNIT_HU: Record<string, string> = { faculty: 'kar', department: 'tanszék', institute: 'intézet', division: 'részleg', school: 'iskola', centre: 'központ', other: 'egység' };
const ROLE_HU: Record<string, string> = { vice: 'rektorhelyettes', dean: 'dékán', head: 'egységvezető', chancellor: 'kancellár', provost: 'tanulmányi vezető (provost)', registrar: 'tanulmányi hivatal vezetője', finance: 'gazdasági vezető', library: 'könyvtárvezető', senate: 'szenátus', other: 'egyéb tisztség' };
const LEVEL_HU: Record<string, string> = { 'pre-college': 'előkészítő', bachelor: 'alapképzés', master: 'mesterképzés', doctoral: 'doktori képzés', diploma: 'diplomaképzés', postgraduate: 'posztgraduális képzés', other: 'egyéb képzés' };
const METHOD_HU: Record<string, string> = { method: 'módszer', reform: 'reform', curriculum: 'tanterv', requirement: 'követelmény' };
const HIST_HU: Record<string, string> = { founding: 'alapítás', rename: 'névváltás', merger: 'összevonás', status: 'jogállás', building: 'épület', reform: 'reform', leadership: 'vezetőváltás', closure: 'megszűnés', other: 'egyéb' };
const PARTNER_HU: Record<string, string> = { network: 'hálózati tagság', exchange: 'csereprogram', bilateral: 'kétoldalú megállapodás', 'joint-program': 'közös képzés', other: 'egyéb együttműködés' };
export const RESEARCH_TABS: [string, string][] = [['lead', 'Vezetők és névsor'], ['org', 'Szerkezet és létszám'], ['edu', 'Képzés és módszerek'], ['hist', 'Történet és kapcsolatok'], ['prof', 'Szakmai profilok'], ['src', 'Források és hiányok']];

/** Forrásmegjelölés egy adathoz: lenyitható sor a forrás címével, kiadójával, hivatkozásával, a lekérés napjával, az idézettel és az ellenőrzöttséggel. */
export function srcLine(I: RInst, f: RFact): V {
  const S = sourcesOf(I, f), pubs = S.map((s) => s.pub).filter((x, k, l) => l.indexOf(x) === k);
  return h('details', { class: 'src' }, h('summary', null, tag(VERIF_HU[f.v], f.v === 'egy' ? '' : 'doc', verifText(f)), f.chk ? tag('idézet ellenőrizve', 'doc', 'A szó szerinti idézetet a program visszakereste a forrás letöltött szövegében.') : null, ' ', pubs.join('; ')),
    S.map((s, k) => h('p', { key: k }, h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, s.title), ` – ${s.pub} (${KIND_HU[s.kind] ?? s.kind}); lekérve: ${s.acc}${s.date ? `; a forrás kelte: ${s.date}` : ''}`)),
    f.quote ? h('blockquote', null, `„${f.quote}”`) : null, f.note ? h('p', { class: 'note' }, f.note) : null);
}
const fact = (I: RInst, f: RFact, k: number, main: Child, val: Child, sub?: Child): V => h('div', { key: k, class: 'rf' }, kv(main, val, sub), srcLine(I, f));
const LATE = (): V => tag('a kezdőév utáni valós adat', '', 'A szimuláció a kezdőnaptól a saját útját járja: ez a valós adat tájékoztatásul szerepel, a játék történetében nem feltétlenül következik be.');
const more = (a: App, key: string, n: number, lim: number): Child => (n > lim ? h('p', { class: 'note' }, `…és további ${n - lim}. `, h('button', { type: 'button', class: 'pl', onclick: () => a.set(key, lim + 80) }, 'Továbbiak')) : null);

/** Az intézmény dokumentált adatlapja a kutatási rétegből (a „lead” fül a hívónál marad: az a vezetők és a névsor régi nézete, kutatott forrásjelöléssel). */
export function researchBody(a: App, i: Inst, tab: string, y0: number): Child {
  const I = researchOf(i.id); if (!I) return empty('Ehhez az intézményhez még nem készült többforrású kutatás: a dokumentált adatok a Wikidatából valók.');
  const m = a.m!, byQ = new Map<string, string>(); for (const p of Object.values(m.people)) if (p.q) byQ.set(p.q, p.id);
  const nm = (w: RWho): Child => [byQ.has(w.pid) ? who(a, byQ.get(w.pid)) : w.name, w.orig ? h('span', { class: 'mut', title: w.q ? 'A név a forrás írásmódjával.' : 'A név a forrás írásmódjával; a latin betűs alak ennek átírása.' }, ` (${w.orig})`) : null], late = (f: RFact): boolean => (factYear(f.from) ?? factYear(f.asOf) ?? -1) > y0, per = (f: RFact): Child => [periodText(f) || '–', late(f) ? [' ', LATE()] : null];
  if (tab === 'org') { const U = new Set(unitsIn(i.id, y0).filter((u) => i.depts.some((d) => d.doc && d.name.split(' / ').includes(u.name)))), A = new Map(sizeAnchors(i.id, modelOf(i.id)?.size ?? 0).map((x) => [x.f, x])), lim = a.get<number>('r-lim-u', 60);
    return grid(
      sec('Az intézmény nevei', I.names.length ? box('doc', 'A források szerint', I.names.map((f, k) => fact(I, f, k, f.name, per(f)))) : empty('A kutatás nem rögzített névváltozatot.')),
      sec('Tisztségviselők', I.officers.length ? [box('doc', `${I.officers.length} dokumentált tisztség`, I.officers.map((f, k) => fact(I, f, k, nm(f), per(f), `${f.title}${f.unit ? `, ${f.unit}` : ''} · ${ROLE_HU[f.role] ?? f.role}`))),
        note('A rektorhelyettesek, dékánok és egységvezetők közül a kezdőévre dokumentáltak a játékban is betöltik a tisztséget; a kancellár, a gazdasági és a könyvtári vezető nem oktató, ők csak itt szerepelnek. A rektorhelyettesi terület és a kar a játék modelljének fogalma: a program a dokumentált címből képezi le.')] : empty('A kutatás nem talált további megnevezett tisztségviselőt.')),
      sec('Szervezeti egységek', I.units.length ? [box('doc', `${I.units.length} dokumentált egység`, I.units.slice(0, lim).map((f, k) => fact(I, f, k, f.name, per(f), [`${UNIT_HU[f.kind] ?? f.kind}${f.parent ? ` · ${f.parent}` : ''}`, f.majors.length ? ` · a játék szakjai közül: ${f.majors.map((x) => MAJOR_HU[x]).join(', ')}` : '', U.has(f) ? [' ', tag('a kezdőnapon tanszék a játékban', 'doc')] : null])), more(a, 'r-lim-u', I.units.length, lim)),
        note(`A kezdőnapon a játék tanszékei a ${y0}. évre dokumentált, szakokhoz köthető egységek (jelölve). A szakok hozzárendelése, a felvételi helyekből való részesedés és a kar modellérték; amit dokumentált egység nem fed le, azt a játék általános tanszékei viszik (${DEPTS.length} sablon).`)] : empty('A kutatás nem rögzített szervezeti egységet.')),
      sec('Létszámok és számadatok', I.figures.length ? [box('doc', 'Dokumentált számadatok', I.figures.map((f, k) => fact(I, f, k, `${f.year}: ${FIG_HU[f.what] ?? f.what}`, `${num(f.value)}${f.what === 'intl_share_pct' ? '%' : f.unit ? ' ' + f.unit : ''}`, [f.scope === 'music' ? 'csak a zenei képzés' : 'az egész intézmény', f.part ? ' · részadat (egy képzési szint, tagozat vagy program)' : '', f.derived ? ' · számított összeg (az összeadandók külön sorokban)' : '',
          A.has(f) ? [' ', A.get(f)!.est ? tag(`átszámítva támpont: ${num(A.get(f)!.value)} fő`, 'sim', `Becsült modellérték: az egész intézmény dokumentált létszáma a zenei képzés arányával (${Math.round(A.get(f)!.ratio! * 100)}%) átszámítva. Az arány a zenei és a teljes létszám dokumentált hányadosa, ennek híján a modell mai becslése.`) : tag('a kezdőlétszám támpontja', 'doc', 'A játék a kezdőlétszám becslését ehhez a dokumentált értékhez igazítja.')] : null]))),
        note('A játék kezdőlétszáma modellérték: két dokumentált támpont között egyenes arányú átmenet, az első előtt és az utolsó után a növekedési görbe adja. Támpont a zenei képzés teljes hallgatói létszáma; a több művészeti ágat tanító intézmények összlétszáma csak a zenei képzés arányával átszámítva (becsült értékként jelölve); a részadat nem támpont.')] : empty('A kutatás nem talált évhez kötött létszámadatot: a kezdőlétszám modellbecslés.')));
  }
  if (tab === 'edu') return grid(
    sec('Képzések', I.programs.length ? box('doc', `${I.programs.length} dokumentált képzés`, I.programs.map((f, k) => fact(I, f, k, f.name, per(f), `${LEVEL_HU[f.level] ?? f.level}${f.years ? ` · ${num(f.years)} év` : ''}${f.credits ? ` · ${num(f.credits)} kredit` : ''}`))) : empty('A kutatás nem rögzített képzést.')),
    sec('Módszerek, reformok, követelmények', I.methods.length ? [box('doc', `${I.methods.length} dokumentált tétel`, I.methods.map((f, k) => fact(I, f, k, f.what, per(f), `${METHOD_HU[f.kind] ?? f.kind}${f.person ? ` · ${f.person}` : ''}`))),
      note('Ezek a forrásokban leírt intézményi módszerek és reformok. A játék pedagógiai irányai és a szereplők nézetei modellértékek: valós személyhez a program nem rendel forrás nélküli pedagógiai álláspontot.')] : empty('A kutatás nem rögzített dokumentált módszert vagy reformot.')));
  if (tab === 'prof') return profilesTab(a, I, byQ);
  if (tab === 'hist') { const lim = a.get<number>('r-lim-a', 80);
    return grid(
      sec('Intézménytörténet', I.history.length ? box('doc', 'Dokumentált események', I.history.map((f, k) => fact(I, f, k, `${f.year}${f.to ? `–${f.to}` : ''}`, HIST_HU[f.kind] ?? f.kind, [f.what, f.year > y0 ? [' ', LATE()] : null]))) : empty('A kutatás nem rögzített történeti eseményt.')),
      sec('Nemzetközi kapcsolatok', I.partners.length ? [box('doc', `${I.partners.length} dokumentált kapcsolat`, I.partners.map((f, k) => fact(I, f, k, f.name, per(f), [PARTNER_HU[f.kind] ?? f.kind, f.inst && m.insts[f.inst] ? ` · a játékban: ${m.insts[f.inst].short}` : '']))),
        note('A játék két intézménye közötti, a kezdőévre dokumentált kétoldalú együttműködés a kezdőnapon partnerségként szerepel; a hálózati tagság tájékoztató adat.')] : empty('A kutatás nem rögzített nemzetközi kapcsolatot.')),
      sec('Nevezetes növendékek', I.alumni.length ? [box('doc', `${I.alumni.length} név`, h('p', null, I.alumni.slice(0, lim).map((f, k) => [k ? ', ' : '', nm(f)])), more(a, 'r-lim-a', I.alumni.length, lim)),
        note('Csak olyan egykori növendékek, akiket az intézmény maga vagy lexikon név szerint, nyilvánosan megnevez. Ma tanuló hallgatók adatait a játék nem gyűjti.')] : empty('A kutatás nem rögzített növendéknevet.')));
  }
  const K: Record<string, number> = {}; for (const s of I.sources) K[s.kind] = (K[s.kind] ?? 0) + 1;
  return grid(
    sec('A kutatás összegzése', box('doc', `${I.stat.facts} forrásolt adat`, kv('A kutatás napja', I.researched), kv('Hivatalos forrásból', num(I.stat.hiv), 'intézményi lap vagy dokumentum, nyilvántartás, kormányzati közlés'), kv('Több független forrásból', num(I.stat.meg)), kv('Egyetlen, nem hivatalos forrásból', num(I.stat.egy)),
      kv('Gépileg visszakeresett idézet', `${num(I.stat.chk)} adat`, 'a szó szerinti idézet megvan a forrás letöltött szövegében'), kv('Források', num(I.sources.length), Object.entries(K).map(([k, n]) => `${KIND_HU[k] ?? k}: ${n}`).join(' · '))),
      note('Elsőbbségi sorrend: hivatalos forrás, több független forrás, egy forrás, végül a Wikidata. Ahol a kutatás megnevez valakit vagy valamit, a játék azt használja; a Wikidata csak a hiányokat tölti ki.')),
    sec('Amit a kutatás nem talált meg', I.gaps.length ? box('mod', 'Hiányok', h('ul', { class: 'ul' }, I.gaps.map((g, k) => h('li', { key: k }, g)))) : empty('A kutatás nem jelzett hiányt.'),
      I.conflicts.length ? box('mod', 'Ellentmondások a források között', I.conflicts.map((c, k) => h('div', { key: k }, kv(c.what, '', [String(typeof c.a === 'string' ? c.a : JSON.stringify(c.a)), ' ↔ ', String(typeof c.b === 'string' ? c.b : JSON.stringify(c.b))]), h('p', { class: 'note' }, `Döntés: ${c.resolution}`)))) : null,
      note('A hiányzó szereplőket és adatokat generált karakterek és modellbecslések pótolják; ezek a felületen „generált”, illetve „modell” jelölést viselnek.')),
    h('section', { class: 'sec zfull' }, h('h3', null, 'Források jegyzéke'), tbl(['Jel', 'Forrás', 'Kiadó', 'Fajta', 'Lekérve', 'Ujjlenyomat'], I.sources.map((s) => [s.id, h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, s.title), s.pub, KIND_HU[s.kind] ?? s.kind, s.acc, s.sha ?? '–'])),
      note('A megjegyzésekben, a hiányoknál és az ellentmondásoknál zárójelben álló jel (például s7) ennek a jegyzéknek a „Jel” oszlopára utal. Az ujjlenyomat a letöltött forrás SHA-256 összegének eleje: ezzel a szöveggel vetette össze a program az idézeteket. Az archivált weblapok (web.archive.org) ebből a környezetből nem voltak elérhetők.')));
}
/** Érvényes-e a kutatott adat a játék kezdőévében (a felület jelöléseihez). */
export const liveAt = (I: RInst, f: RFact, y0: number, sec?: RSection): boolean => (sec ? liveIn(I, sec, f, y0) : validIn(f, y0, I.researched));
