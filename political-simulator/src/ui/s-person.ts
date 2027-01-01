/**
 * A politikusi adatlap közös elemei és a külföldi vezető lapja. Ugyanaz a felépítés szolgálja a magyar valós és kitalált szereplőt, a külföldi
 * vezetőt és az amerikai tisztségviselőt: fejléc (licencelt kép vagy monogram, eredetjelölés), összefoglaló, karrier-idővonal, tisztségek,
 * választások, párt és irány, kapcsolatok, nemzedék, szimulált élettörténet.
 * Valós személyhez arcot, jellemvonást, álláspontot nem rendel: a színpadon is a fényképe vagy a monogramja áll (personStage).
 */
import type { App } from '../app/app.ts';
import type { Page } from './shell.ts';
import type { Party, World } from '../world/types.ts';
import { type Child, h, type V } from './vdom.ts';
import { btn, dot, empty, face, kv, note, num, pct, row, sec, stat, tabs } from './kit.ts';
import { esc } from './charts.ts';
import { type Lane, lanes, type Prov, prov, provLine } from './blocks.ts';
import { isNarrow } from './layout.ts';
import { openNet } from './s-net.ts';
import { ideoLink, openIdeo } from './s-ideo.ts';
import { pickCountry } from './s-world.ts';
import { goPerson } from './s-usa-kit.ts';
import { getLang, L } from '../i18n/ui.ts';
import { cap } from '../i18n/hungarian.ts';
import { fmtDate, iso, ymd } from '../core/calendar.ts';
import { AXES, D } from '../polity/dims.ts';
import { dimEnd, dimName } from './dim-names.ts';
import { many } from '../i18n/plural.ts';
import { type EliteRow, elitesOf, lightFactions } from '../polity/view.ts';
import { partyStanceOfReal, stanceOfReal } from '../polity/stances.ts';
import { ageOn, person as personOf } from '../people/db.ts';
import { creditOf, portraitOf } from '../people/portraits.ts';
import { careerLine, type Cohort, foreignElections, foreignLife, foreignMarks, type Led, lifeFrom, type Office, partyPath, reigns, type Station, type Tally, tally, type Who } from '../people/life.ts';
import { ROW } from '../world/data.ts';
import { isNation, usPlay } from '../usa/util.ts';
import { officeBrief } from '../usa/view.ts';

export const day = (d: number): string => fmtDate(d, getLang(), true);
export const none = (): string => L('nincs adat', 'no data');
/** az ország neve a felület nyelvén */
const landName = (c: string): string => { const r = ROW.get(c); return r ? L(r.hu, r.en) : c; };
const yrs = (d: number): string => { const y = d / 365.25; const m = Math.max(1, Math.round(d / 30.4)); return y < 1 ? L(`${m} hónap`, `${m} ${many(m, 'month')}`) : L(`${num(y, 1)} év`, `${num(y, 1)} ${many(+y.toFixed(1), 'year')}`); };
export const OFFICE = (k: Office): string => ({ head: L('államfő', 'head of state'), pm: L('kormányfő', 'head of government'), min: L('miniszter', 'minister'), lead: L('pártelnök', 'party leader'), mp: L('képviselő', 'member of parliament'), oth: L('más tisztség', 'other office') })[k];

// ---------- fejléc ----------
export interface Head { name: string; q?: string | null; real: boolean; color?: string; /** a név is látsszon (ha a lap címe nem a név), a kért alakban */ title?: string; role: Child; party?: Child; born?: Child; /** a jelvény után álló rövid mondat */ label?: string; acts?: Child }
/** Fejléc: kép vagy monogram, tisztség, párt, életkor és az eredetjelölés. */
export function personHead(o: Head): V {
  return h('header', { class: 'phd' }, face(o.name, o.q, o.color), h('div', null, o.title ? h('h3', null, o.title) : null, h('p', { class: 'ro' }, o.role), h('p', { class: 'li2' }, [o.party, o.born].filter(Boolean).map((x, i) => h('span', { key: i }, x))),
    h('p', { class: 'li2' }, o.real ? prov('doc', L('valós személy', 'real person')) : [prov('sim'), h('span', null, L('kitalált szereplő', 'fictional character'))], o.label ? h('small', null, o.label) : null)), o.acts ? h('div', { class: 'acts' }, o.acts) : null);
}
/** A kép kötelező forrásmegjelölése. */
export const photoCredit = (q?: string | null): V | null => { const p = portraitOf(q); return p ? note(L('A fénykép forrása: ', 'Photo: '), h('a', { href: p.page, target: '_blank', rel: 'noopener' }, p.author), ' · ', p.licUrl ? h('a', { href: p.licUrl, target: '_blank', rel: 'noopener' }, p.lic) : p.lic, L(' · Wikimedia Commons; kivágott, átméretezett változat.', ' · Wikimedia Commons; cropped and resized.')) : null; };
/** A lap fülei; más személyre lépve mindig az áttekintés nyílik meg. */
export type PTab = 'sum' | 'car' | 'pol' | 'rel';
export function personTab<T extends string = PTab>(a: App, who: string): T | PTab { if (a.ui['ppl.for'] !== who) { a.ui['ppl.for'] = who; a.ui['ppl.tab'] = 'sum'; } return a.v<T | PTab>('ppl.tab', 'sum'); }
export const personTabs = (a: App, cur: string): V => tabs<PTab>([['sum', L('Áttekintés', 'Overview')], ['car', L('Pálya', 'Career')], ['pol', L('Politika', 'Politics')], ['rel', L('Kapcsolatok', 'Relations')]], cur as PTab, (v) => a.set('ppl.tab', v));

// ---------- karrier-idővonal és tisztségek ----------
/** Egy állomás ideje: ahol a kezdet vagy a vég nincs tárolva, azt kimondja. */
export function span(s: Station): string {
  const d = (x: number): string => (s.y ? String(ymd(x).y) : day(x));
  const a = s.from === null ? L('kezdete: nincs adat', 'start: no data') : s.held ? L('a kezdőnapon már hivatalban', 'already in office on the start day') : d(s.from);
  const b = s.now ? L('ma is', 'still in office') : s.to === null ? (s.src === 'doc' ? L('vége: nincs adat a forrásban', 'end: no data in the source') : L('vége: nincs adat', 'end: no data')) : s.open ? L('a kezdőnapon is tartott', 'ongoing on the start day') : s.late ? L(`legkésőbb ${d(s.to)}`, `${d(s.to)} at the latest`) : d(s.to);
  return `${a} – ${b}`;
}
/** A karrier-idővonal: soronként egy tisztségfajta, telt sáv a dokumentált, szaggatott a szimulált megbízatás. Ahol a vég nem ismert, ott csak a kezdet jele áll: sáv időtartamot állítana. */
const loose = (s: Station): boolean => s.to === null && !s.now;
export function careerView(w: World, st: Station[], colorOf: (s: Station) => string | undefined = () => undefined, /** saját sávnevek; ilyenkor a sávok a `lane` kulcsa szerint válnak szét */ names?: (k: Office, lane: string) => string): V {
  const C = careerLine(st, w.day, names ?? OFFICE, !!names), title = L('Karrier-idővonal', 'Career line');
  if (!C) return sec(title, empty(st.length ? L('A megbízatásainak nincs tárolt kezdete, ezért nem rajzolható fel.', 'No start dates are stored, so the line cannot be drawn.') : L('Nincs adat betöltött tisztségről.', 'No data on offices held.')));
  const doc = st.some((s) => s.src === 'doc'), sim = st.some((s) => s.src === 'sim'), rows = C.lanes.map((l): Lane => ({ key: l.key, name: l.name, tip: l.st.map((s) => `<b>${esc(cap(s.t))}</b>${esc(span(s))} · ${s.src === 'doc' ? L('dokumentált', 'documented') : L('szimuláció', 'simulation')}`).slice(0, 8).join('<br>') + (l.st.length > 8 ? `<br>${L(`és további ${l.st.length - 8}`, `and ${l.st.length - 8} more`)}` : ''),
    segs: l.st.filter((s) => !loose(s)).map((s) => { const c = colorOf(s); return { from: s.from!, to: s.to ?? w.day, kind: s.src, ...(c ? { color: c } : {}), ...(s.late ? { past: true } : {}) }; }), marks: l.st.filter(loose).map((s) => ({ at: s.from!, kind: s.src })) }));
  const drawn = C.lanes.flatMap((l) => l.st), more = [drawn.some(loose) ? L('Rombusz: csak a tisztség kezdete ismert, a végéről nincs adat.', 'Diamond: only the start of the office is known; there is no data on its end.') : '', drawn.some((s) => s.late && !loose(s)) ? L('Halványabb sáv: a vége a legkésőbbi lehetséges nap.', 'Paler bar: it ends on the latest possible day.') : ''].filter(Boolean).map((x) => ' ' + x).join('');
  return sec([title, doc ? prov('doc') : null, sim ? prov('sim') : null], lanes(rows, { from: C.from, to: C.to, label: title, ticks: 5, marks: w.start > C.from && w.start < C.to ? [{ day: w.start, label: L('kezdőnap', 'start day') }] : [] }),
    note(doc ? (sim ? L('Telt sáv: forrásból vett tisztség a kezdőnapig (szaggatott függőleges vonal). Szaggatott keretű sáv: szimuláció.', 'Solid bar: sourced office up to the start day (dashed vertical line). Dashed bar: simulation.') : L('Telt sáv: forrásból vett tisztség, legfeljebb a játék kezdőnapjáig.', 'Solid bar: sourced office, up to the start day of the game.')) : L('Minden sáv szimulált megbízatás.', 'Every bar is a simulated term.'), more, C.hidden ? ` ${L(`${C.hidden} megbízatásnak nincs tárolt kezdete: az csak a tisztségek listájában áll.`, `${C.hidden} ${many(C.hidden, 'term has', 'terms have')} no stored start and ${many(C.hidden, 'appears', 'appear')} only in the list of offices.`)}` : ''));
}
/** Név: gomb, ha van adatlapja, egyébként sima szöveg. */
export const whoName = (a: App, x: Who): Child => (x.gone ? x.name : h('button', { type: 'button', class: 'plk', onclick: () => a.go('people', { actor: x.id, pq: '', fl: '' }) }, x.name));
export const GONE = (): string => L('a részletes adatlap már nem érhető el', 'the detailed profile is no longer available');
/** A betöltött tisztségek, a legújabb elöl, az elődökkel és az utódokkal. */
export function officeList(a: App, st: Station[], extra?: Child): V {
  const l = [...st].reverse(), gone = l.some((s) => s.prev?.gone || s.next?.gone);
  return sec(L('Betöltött tisztségek', 'Offices held'), l.length ? h('div', { class: 'pof' }, l.map((s, i) => h('div', { key: i, class: provLine(s.src) }, h('div', null, h('b', null, cap(s.t)), h('small', null, span(s), s.source ? ` · ${L('forrás', 'source')}: ${s.source}` : ''),
    s.prev || s.next ? h('small', null, s.prev ? [L('elődje: ', 'predecessor: '), whoName(a, s.prev)] : null, s.prev && s.next ? ' · ' : null, s.next ? [L('utódja: ', 'successor: '), whoName(a, s.next)] : null) : null), prov(s.src)))) : empty(L('Nincs adat betöltött tisztségről.', 'No data on offices held.')),
    gone ? note(cap(L('a hivatkozás nélküli neveknél ', 'for names without a link, ')) + GONE() + '.') : null, extra ?? null);
}
/** Az összefoglaló csempéi a megbízatásokból: hányszor és mennyi ideig, a dokumentált és a szimulált idő külön. */
export const tallyStats = (T: Tally[]): V[] => T.filter((t) => t.k !== 'oth' && t.k !== 'mp').slice(0, 3).map((t) => stat(cap(OFFICE(t.k)), t.n > 1 ? L(`${t.n} alkalommal`, `${t.n} times`) : L('egy alkalommal', 'once'), [t.doc ? `${yrs(t.doc)} ${L('dokumentált', 'documented')}` : '', t.sim ? `${yrs(t.sim)} ${L('szimuláció', 'simulation')}` : '', t.gap ? L('hiányos adat', 'incomplete data') : ''].filter(Boolean).join(' · '), { key: t.k }));

// ---------- választások, irány, nemzedék ----------
const KIND = (k: string): string => (k === 'ep' ? L('európai parlamenti', 'European Parliament') : L('parlamenti', 'parliamentary'));
/** A pártja eredményei a vezetése alatt; a személyre szóló szavazatszám nincs tárolva. */
export function ledView(l: Led[], everLed: boolean): V {
  return sec(L('Választási eredmények', 'Election results'), l.length ? h('div', { class: 'pof' }, [...l].reverse().map((e, i) => h('div', { key: i, class: provLine(e.src) }, h('div', null, h('b', null, `${ymd(e.day).y}, ${KIND(e.kind)}`), h('small', null, dot(e.color), `${e.party} · ${day(e.day)}${e.first ? L(' · első hely', ' · first place') : ''}`)), h('span', { class: 'e' }, h('b', null, e.share === null ? none() : pct(e.share)), h('small', null, e.seats === null ? L('mandátum: nincs adat', 'seats: no data') : L(`${e.seats} mandátum (összesen ${e.total})`, `${e.seats} of ${e.total} ${many(e.total, 'seat')}`)), prov(e.src))))) : empty(everLed ? L('A vezetése alatt nem volt tárolt országos választás.', 'No stored national election took place under this leadership.') : L('Nem vezetett pártot, ezért pártelnöki választási mérlege nincs.', 'Never led a party, so there is no record as leader.')),
    note(L('A pártja országos listás eredménye azokon a választásokon, amelyeken ő volt az elnök. Saját, személyre szóló szavazatszám: nincs adat.', 'National list results of the party while this person led it. Personal vote counts: no data.')));
}
/** A párt irányának változása a vezetése alatt: négy tengely, a tárolt éves pillanatképekből. */
export function pathView(w: World, P: { short: string; ideo?: Party['ideo'] } | undefined, from: number | null, to: number | null, more?: Child): V {
  const pts = P && from !== null ? partyPath(w, P, from, to) : [], title = [L('A párt iránya a vezetése alatt', 'The party’s line under this leadership'), pts.length ? prov('sim') : null];
  const own = note(L('Ez a párt irányvonala, nem a személy álláspontja. A személyek álláspontjának változását a játék nem tárolja: nincs adat.', 'This is the line of the party, not of the person. How a person’s own position changed is not stored: no data.'));
  if (pts.length < 2) return sec(title, empty(from === null ? L('Pártelnöki időszak híján nincs adat.', 'No term as party leader, so no data.') : L('Erről az időszakról nincs elég tárolt adat.', 'Too little stored data for this period.')), own, more ?? null);
  const d0 = pts[0].d, d1 = pts[pts.length - 1].d, X = (d: number): number => 4 + ((d - d0) / Math.max(1, d1 - d0)) * 232, Y = (v: number): number => 40 - v * 36;
  return sec(title, h('div', { class: 'pax' }, AXES.map((k) => { const j = D[k], a = pts[0].v[j], b = pts[pts.length - 1].v[j], dv = Math.round((b - a) * 100); return h('div', { key: k }, h('span', null, h('b', null, dimName(k)), h('small', null, `0 ${dimEnd(k, false)} · 100 ${dimEnd(k, true)}`)),
    h('svg', { viewBox: '0 0 240 44', role: 'img', preserveAspectRatio: 'none', 'aria-label': `${dimName(k)}: ${num(a * 100)} → ${num(b * 100)}` }, h('line', { x1: 4, x2: 236, y1: 22, y2: 22, class: 'gr' }), h('path', { d: pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.d).toFixed(1)} ${Y(p.v[j]).toFixed(1)}`).join(''), class: 'pvs' })),
    h('span', { class: 'e' }, h('b', null, `${num(a * 100)} → ${num(b * 100)}`), h('small', null, dv ? L(`${dv > 0 ? '+' : '−'}${Math.abs(dv)} pont`, `${dv > 0 ? '+' : '−'}${Math.abs(dv)} ${many(Math.abs(dv), 'point')}`) : L('változatlan', 'unchanged')))); })),
    note(`${P!.short}, ${day(d0)} – ${day(d1)}: ${L(`${pts.length} tárolt pillanatkép; a vonal ezeket köti össze.`, `${pts.length} stored snapshots, joined by the line.`)}`), own, more ?? null);
}
/** „1970-es évek”, „1980-as évek”: a toldalék a számnév hangrendjét követi. */
export const decade = (d: number): string => L(`${d}-${d % 1000 === 0 || [10, 40, 50, 70, 90].includes(d % 100) ? 'es' : 'as'} évek`, `${d}s`);
/** Nemzedék: a születési évtized helye a ma aktív politikusok között. */
export function cohortView(c: Cohort | null, home: boolean): V {
  const title = L('Nemzedék', 'Generation'); if (!c) return sec(title, empty(home ? L('A születési éve nem ismert, ezért nem sorolható nemzedékhez.', 'Birth year unknown, so no generation can be given.') : none()));
  const mx = Math.max(1, ...c.decades.map((x) => x[1]));
  return sec([title, prov('sim')], kv(L('Születési évtizede', 'Decade of birth'), decade(c.dec)), c.total ? h('div', { class: 'pco', role: 'img', 'aria-label': c.decades.map(([d, n]) => `${d}: ${n}`).join(', ') }, c.decades.map(([d, n]) => h('div', { key: d, class: d === c.dec ? 'on' : '' }, h('b', null, n), h('i', { style: `height:${Math.round((n / mx) * 44) + 2}px` }), h('small', null, d)))) : null,
    note(c.total ? L(`A ma aktív ${c.total} nyilvántartott politikus születési évtized szerint; ${c.n} közülük az ő nemzedéke. Az ismeretlen születési évűek kimaradnak.`, `The ${c.total} registered active ${many(c.total, 'politician')} by decade of birth; ${c.n} ${many(c.n, 'belongs', 'belong')} to this generation. Unknown birth years are left out.`) : none()));
}
/** Áramlatok egy pártban: súly és hűség. */
export const currentsView = (title: string, l: { name: string; share: number; loyalty: number; head?: Child; own?: boolean }[], text: string): V => sec([title, l.length ? prov('sim') : null], l.length ? l.map((f, i) => h('div', { key: i, class: `pcu${f.own ? ' on' : ''}` }, row([cap(f.name), f.own ? h('b', null, L(' · az ő áramlata', ' · own current')) : null], f.share, pct(f.share, 0)), h('small', null, L(`hűség a vezetéshez: ${num(f.loyalty * 100)}`, `loyalty to the leadership: ${num(f.loyalty * 100)}`), f.head ? [' · ', f.head] : null))) : empty(none()), note(text));

// ---------- a színpad kártyája ----------
export interface Subject { name: string; q?: string | null; real: boolean; role: string; color?: string; born?: string }
/** Kit mutat most az adatlap. Az `actor` elsőbbséget élvez, utána a szereplő nélküli képviselő, végül a külföldi vezető. */
export function subjectOf(a: App): Subject | null {
  const w = a.w; if (!w || !(a.screen === 'people' || (a.screen === 'world' && worldPerson(a)))) return null; const n = w.nation, id = a.v('actor', ''), q = a.v('pq', ''), fl = a.v('fl', '');
  if (id) { const x = n.actors[id], P = x && n.parties.find((p) => p.id === x.party); return x ? { name: x.name, q: x.q, real: !!x.q, role: cap(x.role) + (P ? ` · ${P.short}` : ''), ...(P ? { color: P.color } : {}) } : null; }
  if (q) { const D = personOf(q), m = n.mps.find((x) => x.q === q), P = n.parties.find((p) => p.id === m?.party); return D ? { name: D.n, q, real: true, role: L('Országgyűlési képviselő', 'Member of parliament') + (P ? ` · ${P.short}` : ''), ...(P ? { color: P.color } : {}) } : null; }
  const f = fl ? foreignOf(w, fl) : null; return f ? { name: f.name, q: f.row?.q, real: f.real, role: `${f.row?.roleName ? cap(f.row.roleName) : L('Korábbi vezető', 'Former leader')} · ${landName(f.c)}` } : null;
}
/** Generált arc csak kitalált szereplőnek jár: a színpadon valós személy és külföldi vezető helyén kártya áll. */
export const hasFigure = (w: World, id: string): boolean => { const x = w.nation.actors[id]; return !!x && !x.q; };
/** A színpad: a licencelt kép vagy a monogram kártyán. Kitalált szereplőnél null, ott a 3D-alak látszik. */
export function personStage(a: App): V | null {
  const s = subjectOf(a); if (!s || (a.v('actor', '') && !s.real)) return null; const p = portraitOf(s.q);
  return h('div', { class: 'pcd', key: 'pcd' }, h('div', null, face(s.name, s.q, s.color), h('div', null, h('h3', null, s.name), h('p', null, s.role), h('p', null, s.real ? prov('doc', L('valós személy', 'real person')) : [prov('sim'), ' ', L('kitalált szereplő', 'fictional character')]),
    h('small', null, p ? `${L('Kép', 'Photo')}: ${creditOf(p)}` : s.real ? L('Szabad licencű fénykép nincs; a játék valós személyhez nem készít arcképet.', 'No freely licensed photo; the game never generates a face for a real person.') : L('Külföldi vezetőről a játék nem tárol arcképet.', 'No portrait is stored for foreign leaders.')))));
}

// ---------- külföldi vezető ----------
interface Foreign { c: string; name: string; real: boolean; row: EliteRow | null }
/** `fl`: az ország kódja és a szereplő azonosítója vagy (törölt szereplőnél) a neve: `FRA|e12`, `FRA|~Név`. */
function foreignOf(w: World, fl: string): Foreign | null {
  const i = fl.indexOf('|'), c = fl.slice(0, i), id = fl.slice(i + 1); if (!w.countries[c]) return null;
  const r = elitesOf(w, c).find((x) => (id[0] === '~' ? x.name === id.slice(1) : x.id === id)); return r ? { c, name: r.name, real: r.real, row: r } : id[0] === '~' ? { c, name: id.slice(1), real: false, row: null } : null;
}
/** Amerikai játékban a Politikusok képernyő az amerikai lapé, ezért ott a külföldi vezető a Világ képernyőn nyílik meg. */
export const goForeign = (a: App, c: string, id: string): void => { a.go(usPlay(a.w!) ? 'world' : 'people', { fl: `${c}|${id}`, actor: '', pq: '', ...(usPlay(a.w!) ? { sel: c } : {}) }); a.onScreen(); };
/** A Világ képernyőn megnyitott külföldi vezető lapja (csak amerikai játékban). */
export const worldPerson = (a: App): Page | null => { const fl = a.v<string>('fl', ''); return fl && usPlay(a.w!) && fl.startsWith(a.v('sel', '') + '|') ? foreignPage(a, fl) : null; };
/** Egy ország vezetőjének neve hivatkozásként, ha van adatlapja: a játszott országé a saját szereplője, az amerikai modellé a tisztségviselő kártyája. */
export function leaderLink(a: App, c: string, seat: 'hog' | 'hos', name: string): Child {
  const w = a.w!, go = (f: () => void): V => h('button', { type: 'button', class: 'plk', onclick: f }, name);
  if (c === 'USA' && w.us) { const b = officeBrief(w.us, 'P'); return b?.h.id && b.h.n === name ? go(() => goPerson(a, b.h.id)) : name; }
  if (isNation(w, c)) { const id = seat === 'hog' ? w.nation.government?.pm : w.nation.president.actor; return id && w.nation.actors[id]?.name === name ? go(() => a.go('people', { actor: id, pq: '', fl: '' })) : name; }
  const E = w.countries[c]?.elite, p = E?.p[E[seat] ?? '']; return p?.name === name ? go(() => goForeign(a, c, p.id)) : name;
}
const names = (q: { src: { hu: string }[] }): string => cap(q.src.map((e) => e.hu).join(', '));
/** A külföldi vezető lapja. */
export function foreignPage(a: App, fl: string): Page | null {
  const w = a.w!, f = foreignOf(w, fl); if (!f) return null; const { c, row: x } = f, C = w.countries[c], land = landName(c), cur = personTab(a, 'f|' + fl);
  const back = btn(land, () => { a.ui.fl = ''; a.go('world', { sel: c }); pickCountry(a, c); }, { small: true, kind: 'quiet', ico: 'left' });
  const P = C.parties.find((p) => p.id === x?.party), per = personOf(x?.q), st = x ? foreignLife(w, c, x.id) : [], from0 = x ? lifeFrom(w, c, x.id, st) : -Infinity, E = foreignElections(w, c, f.name, st).filter((e) => e.day >= from0), R = reigns(w, c, f.name).filter((r) => r.from >= (x ? ymd(from0).y : 0)), marks = x ? foreignMarks(w, c, x.id) : [];
  const reign = R.map((r) => (r.to === null ? L(`${r.from} óta`, `since ${r.from}`) : r.from === r.to ? String(r.from) : `${r.from}–${r.to}`)).join(', '), head = personHead({ name: f.name, q: x?.q, real: f.real, color: P?.color, role: [x?.roleName ? cap(x.roleName) : L('Korábbi vezető', 'Former leader'), ' · ', land], party: P ? [dot(P.color), P.short] : null,
    born: per?.b ? `${L(`született: ${per.b.replace(/-/g, '. ')}.`, `born: ${per.b}`)} (${ageOn(per, iso(w.day))} ${L('éves', 'years old')})` : x?.age ? (x.role === 'X' ? L(`született: ${ymd(w.day).y - x.age}`, `born: ${ymd(w.day).y - x.age}`) : L(`${x.age} éves`, `aged ${x.age}`)) : L('születési év: nincs adat', 'birth year: no data'), label: f.real ? L('a kezdőnapon dokumentált tisztségviselő', 'documented office-holder on the start day') : undefined });
  const book = sec([L('Az ország élén, az évkönyv szerint', 'Leading the country, from the yearbook'), R.length ? prov('sim') : null], R.length ? R.map((r, i) => kv(r.to === null ? L(`${r.from} óta`, `since ${r.from}`) : r.from === r.to ? String(r.from) : `${r.from}–${r.to}`, [r.prev ? `${L('elődje', 'predecessor')}: ${r.prev}` : L('elődje: nincs adat', 'predecessor: no data')], r.next ? ` ${L('utódja', 'successor')}: ${r.next}` : undefined)) : empty(w.yb ? L('Az évkönyvben nem szerepel: nem ő vezette az országot egyik év végén sem.', 'Not in the yearbook: did not lead the country at the end of any year.') : L('Ebben a mentésben nincs évkönyv: nincs adat.', 'This save has no yearbook: no data.')),
    R.length ? note(L('Az évkönyv az évek végén hivatalban lévő vezetőt őrzi; az éven belüli rövid megbízatás nem látszik benne.', 'The yearbook keeps the leader in office at each year’s end; shorter terms do not appear.')) : null);
  const elog = x ? (C.elite?.log ?? []).filter((e) => e.a?.includes(x.id)) : [], plog = (C.pol?.log ?? []).filter((e) => e.d >= from0 && e.t.includes(f.name) && !elog.some((q) => q.d === e.d)), story = [...elog.map((e) => ({ d: e.d, t: e.t, why: e.why })), ...plog.map((e) => ({ d: e.d, t: e.t, why: e.why })), ...marks.filter((m) => !elog.some((e) => e.d === m.d)).map((m) => ({ d: m.d, t: cap(m.t) + (m.party ? ` (${m.party})` : ''), why: [] as string[] }))].sort((p, q) => q.d - p.d);
  const gap = note(L('A motor szereplőnként az utolsó öt pályaállomást, országonként a legutóbbi eseményeket őrzi; a régebbiekről nincs adat.', 'The engine keeps the last five career steps per person and recent events per country; there is no data on older ones.'));
  const tell = (l: typeof story, why = true): Child => (l.length ? h('div', { class: 'list' }, l.map((e, i) => h('div', { key: i, class: 'li' }, h('span', { class: 'm' }, h('b', null, e.t), h('small', null, day(e.d)), why && e.why.length ? h('small', { class: 'why' }, `${L('Okok', 'Causes')}: ${e.why.join('; ')}.`) : null)))) : empty(L('Nincs róla megőrzött esemény.', 'No stored event mentions this person.')));
  const lead = st.filter((s) => s.k === 'lead' && s.from !== null).at(-1), LP = lead ? C.parties.find((p) => p.id === (lead.party ?? x?.party)) : undefined, el = x ? C.elite?.p[x.id]?.el : undefined;
  const body = (): Child => {
    if (!x) return [note(`${L('Erről a személyről csak a neve és a hivatali évei maradtak meg', 'Only the name and the years in office remain')}; ${GONE()}.`), book, E.length ? elections() : null];
    if (cur === 'car') return [officeList(a, st, gap), book, sec([L('Szimulált élettörténet', 'Simulated life story'), prov('sim')], tell(story), gap)];
    if (cur === 'pol') return [elections(), P ? currentsView(L(`Áramlatok a pártjában (${P.short})`, `Currents in the party (${P.short})`), lightFactions(w, c, P.id).map((q) => ({ name: q.name, share: q.share, loyalty: q.loyalty, own: !x.real && q.head?.id === x.id, head: q.head ? `${q.head.name}, ${L('kitalált szereplő', 'fictional character')}` : null })), x.real ? L('Valós személyhez a játék nem rendel áramlatot.', 'The game never assigns a real person to a current.') : L('A súly az áramlat aránya a párton belül.', 'The weight is the current’s share within the party.')) : sec(L('Párt és áramlatok', 'Party and currents'), empty(x.real ? L('Valós személyhez a játék nem rendel pártállást: nincs adat.', 'The game assigns no party to a real person: no data.') : L('Nincs pártja.', 'No party.'))),
      pathView(w, LP, lead ? lead.from : null, lead ? lead.to : null, P?.ideo ? h('p', null, ideoLink(a, 'sys', L('A párt és az ország intézményei', 'The party and the country’s institutions'), c, P.id)) : null), profile(x)];
    if (cur === 'rel') return [sec(L('Kapcsolati háló', 'Network'), empty(L('Külföldi vezetők személyes kapcsolatait a játék nem tárolja: nincs adat.', 'Personal relations of foreign leaders are not stored: no data.')), h('div', { class: 'acts' }, btn(L('Az ország a kapcsolati hálóban', 'The country in the network'), () => openNet(a, 'world', c), { small: true, ico: 'net' }), btn(L('Az ország szereplői', 'Figures of the country'), () => openIdeo(a, 'sys', c), { small: true, ico: 'people' }))), peers(x)];
    const T = tally(st, w.day); return [h('div', { class: 'stats duo' }, tallyStats(T), stat(L('Az ország élén', 'Leading the country'), reign || none(), L('évkönyv, az évek végén', 'yearbook, at year’s end')), stat(L('Választások a hivatalában', 'Elections in office'), E.length ? num(E.length) : none(), L('a megőrzött archívumból', 'from the stored archive'))),
      careerView(w, st, (s) => (s.k === 'lead' ? C.parties.find((p) => p.id === s.party)?.color : undefined)), sec([L('Legutóbbi események', 'Latest events'), story.length ? prov('sim') : null], tell(story.slice(0, 3), false)), h('div', { class: 'acts' }, btn(land, () => { a.go('world', { sel: c }); pickCountry(a, c); }, { small: true, ico: 'globe' })), photoCredit(x.q)];
  };
  const elections = (): V => sec(L('Választási eredmények', 'Election results'), E.length ? h('div', { class: 'pof' }, [...E].reverse().map((e, i) => { const s = e.seats, k = P && s?.find((z) => z[0] === P.short), sh = P && e.shares?.find((z) => z[0] === P.short), from: Prov = e.sim ? 'sim' : e.est ? 'none' : 'doc'; return h('div', { key: i, class: provLine(from) }, h('div', null, h('b', null, `${e.noday ? L('a napja nincs betöltve', 'date not loaded') : day(e.day)} · ${e.kind === 'head' ? L('államfőválasztás', 'presidential election') : e.kind === 'upper' ? L('felsőház', 'upper house') : L('parlamenti választás', 'parliamentary election')}`), h('small', null, e.kind === 'head' ? e.note ?? '' : `${L('kormányoldal', 'government side')}${e.govEst ? L(' (becslés)', ' (estimate)') : ''}: ${e.gov || none()}`), k ? h('small', null, `${P!.short}: ${k[1]} ${L('mandátum', many(k[1], 'seat'))}`) : sh ? h('small', null, `${P!.short}: ${pct(sh[1])}`) : null), prov(from, from === 'none' ? L('becslés', 'estimate') : undefined)); })) : empty(none()),
    el ? kv(L('Mérlege pártelnökként', 'Record as party leader'), L(`${el[0]} siker, ${el[1]} vereség`, `${el[0]} ${many(el[0], 'success', 'successes')}, ${el[1]} ${many(el[1], 'defeat')}`), prov('sim')) : null, note(L('Azok a választások, amelyek után ő vezette a kormányt vagy lett államfő. Az archívum országonként 30 sort őriz, a régebbiek kiestek.', 'Elections after which this person led the government or became head of state. The archive keeps 30 rows per country.')));
  const profile = (r: EliteRow): Child => { if (r.real) { const own = stanceOfReal(r.q), ctx = partyStanceOfReal(r.q); return sec([L('Dokumentált besorolás', 'Documented classification'), own || ctx ? prov('doc') : null], own ? kv(L('A személyé', 'Of the person'), names(own), L(' forrás: Wikidata', ' source: Wikidata')) : null, ctx ? kv(ctx.party.former ? L('Legutóbbi pártjáé', 'Of the last party') : L('A pártjáé', 'Of the party'), names(ctx), ` ${ctx.party.name}; Wikidata`) : null, own || ctx ? null : empty(none()), note(L('Valós személyhez a játék nem rendel jellemvonást, saját álláspontot és stílust.', 'The game assigns no traits, positions or style to a real person.'))); }
    return [sec([L('Saját álláspontja ma', 'Own position today'), prov('sim')], r.pos ? AXES.map((k, j) => row(dimName(k), r.pos![j], `${num(r.pos![j] * 100)}`)) : empty(none()), note('0: ' + AXES.map((k) => dimEnd(k, false)).join(', ') + '; 100: ' + AXES.map((k) => dimEnd(k, true)).join(', ') + L('. Mai modellérték; a korábbi értékeket a játék nem őrzi.', '. Today’s model value; earlier values are not stored.'))), r.traits.length ? sec([L('Jellemzői', 'Traits'), prov('sim')], r.traits.map((t) => row(t.name, t.v, num(t.v * 100)))) : null]; };
  const peers = (r: EliteRow): Child => { const l = elitesOf(w, c).filter((q) => q.id !== r.id && q.role !== 'X' && (q.hog || q.hos || (!!r.party && q.party === r.party))).slice(0, 8), dec = r.age ? Math.floor((ymd(w.day).y - r.age) / 10) * 10 : 0, same = dec ? elitesOf(w, c).filter((q) => q.role !== 'X' && q.age && Math.floor((ymd(w.day).y - q.age) / 10) * 10 === dec).length : 0;
    return [sec(L('Az ország vezetői és párttársai', 'National leaders and party colleagues'), l.length ? h('div', { class: 'list' }, l.map((q) => h('button', { key: q.id, type: 'button', class: 'li', onclick: () => goForeign(a, c, q.id) }, face(q.name, q.q, C.parties.find((p) => p.id === q.party)?.color), h('span', { class: 'm' }, h('b', null, q.name), h('small', null, [q.roleName, q.partyShort].filter(Boolean).join(' · '))), prov(q.real ? 'doc' : 'sim', q.real ? L('valós személy', 'real person') : undefined)))) : empty(none())),
      sec(L('Nemzedék', 'Generation'), dec ? kv(L('Születési évtizede', 'Decade of birth'), decade(dec), L(` az ország nyilvántartott szereplői közül ${same} fő ebből az évtizedből`, ` ${same} registered ${many(same, 'figure')} of the country ${many(same, 'is', 'are')} from this decade`)) : empty(L('A születési éve nem ismert: nincs adat.', 'Birth year unknown: no data.')))]; };
  return { title: f.name, ...(isNarrow() ? {} : { sub: `${x?.roleName ? cap(x.roleName) + ' · ' : ''}${land}` }), right: back, ...(x ? { tabs: personTabs(a, cur) } : {}), body: [head, h('div', { key: cur }, body())] };
}
