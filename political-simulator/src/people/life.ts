/**
 * Egy politikus életútja az állapotból: tisztségek kezdettel és véggel, elődök és utódok, a vezetése alatti választások, a pártja iránya, nemzedéke.
 * Tiszta olvasófüggvények, DOM nélkül. Két forrás van, és minden állomásnál ott áll, melyikből való:
 *   doc – a kezdőnap előtti, forrásból vett tisztség (people/db.ts); ha igazoltan tartott a kezdőnapon, ott ér véget, mert ami utána van, az már nem dokumentum;
 *   sim – a politikai krónikából, a kormány és a pártok állapotából kiolvasott megbízatás.
 * Amit az állapot nem őriz, ott `null` áll; a modul nem becsül. Régen kilépett szereplőket a motor töröl: a nevük a krónika szövegéből olvasható ki.
 */
import type { Actor, Chron, ElectRec, ElectionRecord, Nation, Party, World } from '../world/types.ts';
import { dayOf, iso, parseDay } from '../core/calendar.ts';
import { POSTS, type PostId } from '../gov/policies.ts';
import { chairs, describeRec, GROUP_HU, holders, HU, leadersAt, meta, type Person, type Rec, recordsUntil, WORLD } from './db.ts';
import { GROUPS, HISTORIC, personIn } from './seed.ts';
import { CAREER } from '../polity/elite.ts';
import { archiveOf } from '../world/archive.ts';
import { leadersOf, revOf } from '../world/chronicle.ts';

export type Src = 'doc' | 'sim';
export type Office = 'head' | 'pm' | 'min' | 'lead' | 'mp' | 'oth';
/** `from` null: a kezdete nincs tárolva; `to` null: ma is tart (`now`), vagy a vége nincs tárolva. */
export interface Station {
  k: Office; /** a sáv kulcsa: azonos kulcs egy sávba kerül */ lane: string; /** a tisztség neve */ t: string;
  from: number | null; to: number | null; now: boolean; src: Src;
  /** a kezdőnapon már folyamatban volt: a `from` a kezdőnap, nem a hivatalba lépés */ held?: boolean;
  /** a `to` a legkésőbbi lehetséges nap: a pontos vége nincs tárolva */ late?: boolean;
  /** a forrás csak évre pontos */ y?: boolean;
  /** dokumentált megbízatás, amely igazoltan tartott a kezdőnapon: a `to` a kezdőnap, nem a vége. A forrásban lezáratlan, de nem igazolt sor vége ismeretlen (`to` null) */ open?: boolean;
  party?: string; /** dokumentált sornál a forrás neve */ source?: string;
  prev?: Who; next?: Who;
}
/** Egy név a krónikából; `gone`: az adatlapja már nincs meg. */
export interface Who { id: string; name: string; gone: boolean }
/** Egy tisztség betöltője egy időszakban. */
export interface Spell { id: string; from: number | null; to: number | null; now: boolean; held?: boolean; late?: boolean }

// ---------- nevek a krónikából ----------
const PAT: Partial<Record<Chron['kind'], RegExp>> = {
  gov: /^Megalakult (.+?) kormánya(?:: |$)/, pm: /^(.+?) az új kormányfő(?:, elődje (.+))?$/, head: /^(.+?) az új (?!kormányfő)/,
  leader: /^.+?: (.+?) az új pártelnök(?:, elődje (.+?))?(?:; nemzedékváltás)?$/, minister: /^.+?: (.+?) (?:váltja (.+) minisztert|az új miniszter)$/,
  founded: /\(elnök: (.+)\)$/, split: /\(elnök: (.+)\)$/,
};
interface Offices { key: string; names: Map<string, Who>; pm: Spell[]; head: Spell[]; lead: Map<string, Spell[]>; min: (Spell & { post: string })[] }
const memo = new WeakMap<World, Offices>();

type Post = Offices['min'][0];
/**
 * A miniszterek megbízatásai. A krónika a tárcák élén történt cseréket írja le, a kormányalakításkor kinevezettek névsorát nem. Ha ugyanaz a párt alakít újra
 * kormányt, a motor a jól teljesítő minisztereit megtartja, a többit bejegyzés nélkül lecseréli (formation.ts: formGovernment). Az ilyen napok a `same` listába
 * kerülnek, és csak későbbi adat (a következő csere megnevezett elődje, a hivatalban lévők névsora) dönti el, ki maradt; ami nem dönthető el, annak a napja nincs megadva.
 */
function ministersOf(w: World, C: Chron[], first: number): Post[] {
  const n = w.nation, out: Post[] = [], open = new Map<string, Post>(), heir = (id: string | undefined, d: number): string | undefined => { for (let p = n.parties.find((x) => x.id === id); p; p = n.parties.find((x) => x.id === p!.into)) if (p.active || (p.ended ?? Infinity) > d) return p.id; return undefined; };
  // a kormányt vezető párt: a lezárt kormányok sora rövid nevet őriz; ha az már nem azonosítható, `null` áll, és a folytonosság nem ismert
  const s0 = n.govs?.length ? n.govs[0].parties[0] : undefined; let lead: string | null | undefined = n.govs?.length ? (s0 ? n.parties.find((p) => p.short === s0)?.id ?? null : undefined) : n.government?.parties[0], since = first, same: number[] = [];
  const shut = (post: string, d: number, late: boolean): void => { const s = open.get(post); if (s) { s.to = d; s.now = false; if (late) s.late = true; open.delete(post); } };
  const start = (post: string, id: string, d: number | null): Post => { const s: Post = { post, id, from: d === null ? null : Math.max(d, w.start), to: null, now: false, ...(d !== null && d < w.start ? { held: true } : {}) }; open.set(post, s); out.push(s); return s; };
  /** az újraalakítások napjai, amelyeken a tárca élén bejegyzés nélkül változhatott a személy */
  const quiet = (post: string, d: number): number[] => { const s = open.get(post); return same.filter((x) => x <= d && (!s || s.from === null || x > s.from)); };
  /** a tárcát a `d` napon már bejegyzés nélkül érkezett utód vezette: a nyitott megbízatás legkésőbb az utolsó szóba jövő újraalakításkor véget ért */
  const lost = (post: string, d: number): void => { const q = quiet(post, d); shut(post, q.length ? q[q.length - 1] : d, true); };
  for (const c of C) {
    if (c.kind === 'gov' && c.day !== since) {
      // ha a korábbi vezető párt már nem azonosítható, a folytonosság sem zárható ki: a nap ilyenkor is csak egy lehetséges csere napja
      const was = lead ? heir(lead, c.day) : undefined, kept = lead === null || (!!lead && (!was || was === c.party));
      if (kept) same.push(c.day); else { for (const k of [...open.keys()]) shut(k, c.day, quiet(k, c.day).length > 0); same = []; }
      since = c.day; lead = c.party;
    } else if (c.kind === 'minister' && c.actors?.[0]) {
      const post = c.text.slice(0, c.text.indexOf(': ')), old = / váltja /.test(c.text) ? c.actors[1] : undefined, cur = open.get(post);
      if (old && cur?.id !== old) { // az előd bejegyzés nélkül, kormányalakításkor került a tárca élére: ha csak egy ilyen nap jöhet szóba, az a kezdete
        const q = quiet(post, c.day), d = cur ? (q.length === 1 ? q[0] : null) : same.length ? null : since; lost(post, c.day); start(post, old, d);
      }
      shut(post, c.day, !old); start(post, c.actors[0], c.day);
    } else if (c.kind === 'reshuffle') {
      const P = /\((.+)\)$/.exec(c.text)?.[1].split(', ') ?? []; if (P.length !== c.actors?.length) continue;
      P.forEach((post, i) => { const q = post.charAt(0).toUpperCase() + post.slice(1); shut(q, c.day, true); start(q, c.actors![i], c.day); });
    }
  }
  for (const m of n.government?.ministers ?? []) {
    const post = POSTS[m.post as PostId] ?? m.post, s = open.get(post), on = !!s && s.id === m.actor && !(s.from !== null && m.since > s.from && same.includes(m.since));
    if (!on) { if (same.includes(m.since)) lost(post, m.since); else shut(post, m.since, true); }
    const q = on ? s! : start(post, m.actor, m.since); q.now = true; q.to = null; open.delete(post);
  }
  for (const k of [...open.keys()]) shut(k, w.day, true); // ma betöltetlen tárca: a legutóbbi ismert vezetője valamikor máig távozott
  return out;
}

/** A játszott ország tisztségeinek betöltői időrendben, azonosítóval. */
export function officesOf(w: World): Offices {
  const n = w.nation, C = n.chron ?? [], key = `${revOf(w)}|${C.length}`, hit = memo.get(w); if (hit?.key === key) return hit;
  const names = new Map<string, Who>(), learn = (id: string | undefined, name: string | undefined): void => { if (id && name && !names.has(id)) names.set(id, { id, name: n.actors[id]?.name ?? name, gone: !n.actors[id] }); };
  for (const g of n.govs ?? []) learn(g.actor, g.pm);
  for (const c of C) { const m = PAT[c.kind]?.exec(c.text); if (m) { learn(c.actors?.[0], m[1]); learn(c.actors?.[1], m[2]); } }
  const o: Offices = { key, names, pm: [], head: [], lead: new Map(), min: [] };
  const put = (l: Spell[], id: string | undefined, d: number): void => { const p = l[l.length - 1]; if (!id || p?.id === id) return; if (p) { p.to = d; p.now = false; } l.push({ id, from: Math.max(d, w.start), to: null, now: true, ...(d <= w.start ? { held: true } : {}) }); };
  // kormányfő: a lezárt kormányok sora csak az utolsó kormányfőt őrzi, a ciklus közbeni váltást a krónika
  const g0 = n.govs?.[0] ?? (n.government ? { actor: n.government.pm, since: n.government.since } : null), G = C.filter((c) => c.kind === 'gov' || c.kind === 'pm'), e0 = G.find((c) => c.kind === 'pm' || c.day !== g0?.since);
  if (g0) put(o.pm, e0?.kind === 'pm' && e0.actors?.[1] ? e0.actors[1] : g0.actor, g0.since);
  for (const c of G) put(o.pm, c.actors?.[0], c.day);
  const last = o.pm[o.pm.length - 1]; if (last && last.id !== n.government?.pm) { last.now = false; last.to = null; }
  // államfő
  const H = C.filter((c) => c.kind === 'head'); put(o.head, H.length ? H[0].actors?.[1] : n.president.actor, H.length ? w.start : n.president.since); for (const c of H) put(o.head, c.actors?.[0], c.day);
  // pártelnökök; a párt irányváltásának bejegyzése (polity/ideology.ts) is `leader` fajtájú, de nem nevez meg személyt: az nem vezetőváltás
  for (const p of n.parties) {
    const l: Spell[] = [], E = C.filter((c) => c.party === p.id && ((c.kind === 'leader' && !!c.actors?.length) || c.kind === 'founded' || c.kind === 'split')), a = E[0];
    if (!a || a.kind === 'leader') put(l, a ? a.actors?.[1] : p.leader, w.start);
    for (const c of E) put(l, c.actors?.[0], c.day);
    const z = l[l.length - 1]; if (z && !p.active) { z.now = false; z.to = p.ended ?? null; } if (l.length) o.lead.set(p.id, l);
  }
  o.min = ministersOf(w, C, g0?.since ?? w.start);
  memo.set(w, o); return o;
}
/** Egy szereplő neve, akkor is, ha az adatlapja már törlődött; null, ha a krónika szövege sem őrzi. */
export function nameOf(w: World, id: string | undefined): Who | null { if (!id) return null; const a = w.nation.actors[id]; return a ? { id, name: a.name, gone: false } : officesOf(w).names.get(id) ?? null; }
/** Egy krónikabejegyzés azon szereplői, akiknek az adatlapja már nincs meg (a név, ha a szöveg őrzi). */
export function goneIn(w: World, c: Chron): string[] { return [...new Set((c.actors ?? []).filter((id) => !w.nation.actors[id]).map((id) => nameOf(w, id)?.name).filter((x): x is string => !!x && c.text.includes(x)))]; }

// ---------- dokumentált állomások ----------
const DOC: Record<string, [Office, string]> = { mp: ['mp', 'mp'], lead: ['lead', 'lead'], pm: ['pm', 'pm'], pres: ['head', 'head'], min: ['min', 'min'], dpm: ['min', 'dpm'] };
/** közjogi tisztségek, amelyeknek egyszerre egy betöltőjük van: a kezdőnapi állapot ezeket ugyanebből a sorból tölti fel (people/seed.ts) */
const SOLE = new Set(['pm', 'pres', 'spk', 'cb', 'pg', 'cc', 'sao']);
/**
 * Igazoltan tartott-e a tisztség a kezdőnapon. A forrás sok régi megbízatást nem zár le, ezért a hiányzó vég önmagában nem bizonyíték: igazolt az a sor, amelynek a
 * vége a kezdőnap utáni, vagy amelyből a kezdőnapi állapot felépült (ülésező Országgyűlés tagja, kormánytag, közjogi tisztségviselő, a játékban szereplő párt elnöke).
 */
export function heldAtStart(w: World, p: Person, r: Rec): boolean {
  if (r[2]) return parseDay(r[2]) > w.start; const d = iso(w.start), L = HISTORIC[w.scenario]?.people ?? HU.people, term = HU.terms[String(r[3])], g = String(r[3]);
  if (r[0] === 'min' || r[0] === 'dpm') return true;
  if (r[0] === 'mp') return !!term && term[0] <= d && (!term[1] || term[1] > d);
  if (r[0] === 'lead') return g !== 'FUGG' && !!GROUPS[w.scenario]?.[g] && chairs(g, d, L).some((x) => x.p.q === p.q && x.r[1] === r[1]);
  const h = SOLE.has(r[0]) ? holders(r[0], d, L) : []; return h.length === 1 && h[0].p.q === p.q && h[0].r[1] === r[1];
}
/** A forrásból vett tisztségek a kezdőnapig; ami a kezdőnapon igazoltan tartott, ott ér véget (`open`), a forrásban lezáratlan, nem igazolt sor vége ismeretlen. */
export function docStations(w: World, p: Person): Station[] {
  return recordsUntil(p, iso(w.start)).map((r: Rec): Station => {
    const [t, , source] = describeRec(r), [k, lane] = DOC[r[0]] ?? ['oth', r[0] === 'oth' ? 'oth:' + t : r[0]], open = heldAtStart(w, p, r), to = open ? w.start : r[2] ? parseDay(r[2]) : null;
    return { k, lane: k === 'lead' ? 'lead:' + String(r[3]) : lane, t, from: parseDay(r[1]), to, now: false, src: 'doc', source, ...(open ? { open: true } : {}), ...(meta(r).y || (r[1].endsWith('-01-01') && (!r[2] || r[2].endsWith('-01-01'))) ? { y: true } : {}), ...(k === 'lead' ? { party: GROUP_HU[r[3] as string] ?? String(r[3]) } : {}) };
  }).sort((a, b) => a.from! - b.from!);
}
/** A világ állam- és kormányfőinek dokumentált megbízatásai egy országban. A lezáratlan sor csak akkor tartott igazoltan a kezdőnapon, ha a kezdőnapi tisztségviselő (leadersAt) ez a személy. */
function docWorld(w: World, c: string, q: string): Station[] {
  const at = leadersAt(c, iso(w.start)), l = (WORLD.offices[c] ?? []).filter((x) => x[1] === q && parseDay(x[2]) <= w.start);
  return l.map((x): Station => {
    const k: Office = x[0] === 'hos' ? 'head' : 'pm', last = !l.some((y) => y !== x && y[0] === x[0] && (y[2] > x[2] || (!!y[3] && parseDay(y[3]) > w.start)));
    const open = x[3] ? parseDay(x[3]) > w.start : last && (x[0] === 'hos' ? at.hos : at.hog)?.q === q;
    return { k, lane: k, t: k === 'head' ? 'államfő' : 'kormányfő', from: parseDay(x[2]), to: open ? w.start : x[3] ? parseDay(x[3]) : null, now: false, src: 'doc', source: 'Wikidata', ...(open ? { open: true } : {}) };
  }).sort((a, b) => a.from! - b.from!);
}

// ---------- a játszott ország szereplője ----------
const near = (w: World, l: Spell[], i: number): Pick<Station, 'prev' | 'next'> => { const p = nameOf(w, l[i - 1]?.id), q = nameOf(w, l[i + 1]?.id); return { ...(p ? { prev: p } : {}), ...(q ? { next: q } : {}) }; };
const cut = (s: Spell): Pick<Station, 'from' | 'to' | 'now' | 'held' | 'late'> => ({ from: s.from, to: s.to, now: s.now, ...(s.held ? { held: true } : {}), ...(s.late ? { late: true } : {}) });
/** A szimulált megbízatások. `title`: az államfő és a kormányfő megnevezése az országban. */
export function simStations(w: World, id: string): Station[] {
  const n = w.nation, O = officesOf(w), I = w.countries[w.focus]?.inst, o: Station[] = [], a = n.actors[id];
  O.head.forEach((s, i) => { if (s.id === id) o.push({ k: 'head', lane: 'head', t: I?.head.title ?? 'államfő', src: 'sim', ...cut(s), ...near(w, O.head, i) }); });
  O.pm.forEach((s, i) => { if (s.id === id) o.push({ k: 'pm', lane: 'pm', t: I?.pmTitle ?? 'miniszterelnök', src: 'sim', ...cut(s), ...near(w, O.pm, i) }); });
  for (const [pid, l] of O.lead) l.forEach((s, i) => { if (s.id === id) { const p = n.parties.find((x) => x.id === pid)!; o.push({ k: 'lead', lane: 'lead:' + pid, t: `pártelnök (${p.short})`, src: 'sim', party: pid, ...cut(s), ...near(w, l, i) }); } });
  for (const s of O.min) if (s.id === id) o.push({ k: 'min', lane: 'min', t: `miniszter: ${s.post}`, src: 'sim', ...cut(s) });
  const m = n.mps.find((x) => x.actor === id && !x.vacant); if (m) {
    const by = m.cid ? (n.byel ?? []).filter((b) => b.cid === m.cid && b.name === a?.name).at(-1) : undefined, voted = n.elections.some((e) => e.kind === 'parliament' && e.day > w.start), seat = m.cid ? n.cons.find((c) => c.id === m.cid)?.name : undefined;
    o.push({ k: 'mp', lane: 'mp', t: `${I?.lower.name === 'Országgyűlés' || w.focus === 'HUN' ? 'országgyűlési képviselő' : 'parlamenti képviselő'} (${seat ?? 'listáról'})`, from: by ? by.day : voted ? null : w.start, to: null, now: true, src: 'sim', party: m.party, ...(!by && !voted ? { held: true } : {}) });
  }
  return o.sort((x, y) => (x.from ?? x.to ?? w.day) - (y.from ?? y.to ?? w.day));
}
/** A dokumentált és a szimulált rész egymás után; a kezdőnapon a folytatás még nem tart semennyi ideje, ezért kimarad. */
export const join = (D: Station[], S: Station[], today: number): Station[] => [...D, ...S.filter((s) => !(s.held && (s.to ?? today) <= s.from! && D.some((d) => d.k === s.k && d.open)))];
/** A teljes pálya: a dokumentált rész, majd a szimulált. */
export function homeLife(w: World, a: Actor): Station[] { const D = personIn(w.scenario, a.q), W = a.q && !D?.o.length ? docWorld(w, w.focus, a.q) : []; return join([...(D ? docStations(w, D) : []), ...W], simStations(w, a.id), w.day); }
/** A krónikának a szereplőt név szerint érintő bejegyzései, a legújabb elöl. */
export const chronOf = (n: Nation, id: string): Chron[] => (n.chron ?? []).filter((c) => c.actors?.includes(id)).reverse();

// ---------- választások a vezetése alatt ----------
export interface Led { day: number; kind: ElectionRecord['kind']; party: string; color: string; share: number | null; seats: number | null; total: number; src: Src; /** a legtöbb mandátumot (ennek híján szavazatot) szerezte */ first: boolean }
/** A pártja eredményei azokon az országos választásokon, amelyeken ő volt a pártelnök. Személyre szóló szavazatszámot az állapot nem tárol. */
export function ledElections(w: World, a: Actor): Led[] {
  const n = w.nation, G = GROUPS[w.scenario ?? ''] ?? {}, S: { p: string; from: number; to: number }[] = [], D = personIn(w.scenario, a.q);
  if (D) for (const r of recordsUntil(D, iso(w.start))) if (r[0] === 'lead') { const p = G[String(r[3])]; if (p && p === String(r[3])) S.push({ p, from: parseDay(r[1]), to: heldAtStart(w, D, r) ? w.start : parseDay(r[2] ?? r[1]) }); }
  for (const s of simStations(w, a.id)) if (s.k === 'lead' && s.from !== null) S.push({ p: s.party!, from: s.from, to: s.to ?? w.day });
  const o: Led[] = [];
  for (const e of n.elections) { if (e.kind !== 'parliament' && e.kind !== 'ep') continue;
    for (const s of S) { if (e.day < s.from || e.day > s.to || (e.list[s.p] === undefined && e.seats[s.p] === undefined) || o.some((x) => x.day === e.day && x.kind === e.kind)) continue;
      const t = Object.values(e.seats).reduce((x, y) => x + y, 0), m = t ? e.seats : e.list, P = n.parties.find((x) => x.id === s.p);
      o.push({ day: e.day, kind: e.kind, party: e.names[s.p]?.[0] ?? P?.short ?? s.p, color: P?.color ?? '#8a8f98', share: e.list[s.p] ?? null, seats: t ? e.seats[s.p] ?? 0 : null, total: t, src: e.simulated ? 'sim' : 'doc', first: Object.values(m).every((v) => v <= (m[s.p] ?? 0)) }); } }
  return o.sort((x, y) => x.day - y.day);
}

// ---------- a pártja iránya a vezetése alatt ----------
export interface PathPt { d: number; v: number[] }
/** A párt profiljának tárolt éves pillanatképei (0…1, 11 dimenzió) egy időszakban; ha az időszak ma is tart, a mai állapottal a végén. Az állapot a legutóbbi 90 évet őrzi. */
export function partyPath(w: World, p: Pick<Party, 'ideo'> | undefined, from: number, to: number | null): PathPt[] {
  const X = p?.ideo; if (!X) return []; const o = X.hist.filter((r) => r[0] >= from && r[0] <= (to ?? w.day)).map((r): PathPt => ({ d: r[0], v: r.slice(1).map((x) => x / 100) }));
  if (to === null && o.at(-1)?.d !== w.day) o.push({ d: w.day, v: [...X.v] }); return o;
}

// ---------- nemzedék ----------
export interface Cohort { dec: number; n: number; total: number; decades: [number, number][] }
/** A születési évtized helye a ma aktív politikusok között; ismeretlen születési év kimarad. */
export function cohortOf(w: World, born: number | null): Cohort | null {
  if (!born) return null; const dec = Math.floor(born / 10) * 10, m = new Map<number, number>(); let total = 0;
  for (const a of Object.values(w.nation.actors)) if (a.active && a.kind === 'politician' && a.born > 0 && !a.ageEst) { const d = Math.floor(a.born / 10) * 10; m.set(d, (m.get(d) ?? 0) + 1); total++; }
  return { dec, n: m.get(dec) ?? 0, total, decades: [...m].sort((a, b) => a[0] - b[0]) };
}

// ---------- külföldi vezető ----------
/** Trónváltáskor és az államforma változásakor az új államfőt az ország alkotmánytörténete nevezi meg, a pályanaplója nem: az esemény napja; null, ha ilyen bejegyzés nincs. */
const crowned = (c: World['countries'][string], name: string): number | null => c.pol?.con?.h.filter((e) => e.r !== 'start' && e.fx.some((x) => /\(kitalált szereplők?\): /.test(x) && x.includes(name))).at(-1)?.d ?? null;
const KODE: Record<string, Office> = { L: 'lead', N: 'lead', S: 'lead', G: 'pm', H: 'head' }, END: Record<string, Office> = { l: 'lead', g: 'pm', h: 'head' };
/**
 * A világ egy szereplőjének pályája. A motor szereplőnként az utolsó öt állomást őrzi: ahol a kezdet kiesett, ott `from` null.
 * Valós személynél a kezdőnap előtti megbízatás dokumentált, a folytatása szimuláció.
 */
export function foreignLife(w: World, cid: string, id: string): Station[] {
  const c = w.countries[cid], E = c?.elite, a = E?.p[id]; if (!c || !E || !a) return []; const D = a.q ? docWorld(w, cid, a.q) : [], car = a.car ?? [], full = car.length < 5, o: Station[] = [], open = new Map<Office, Station>();
  const nm = (k: Office, pid?: string | null): string => { const p = k === 'lead' ? c.parties.find((x) => x.id === pid)?.short : ''; return k === 'head' ? c.inst.head.title || 'államfő' : k === 'pm' ? 'kormányfő' : `pártelnök${p ? ` (${p})` : ''}`; };
  const mk = (k: Office, from: number | null, pid?: string | null): Station => { const s: Station = { k, lane: k, t: nm(k, pid), from: from === null ? null : Math.max(from, w.start), to: null, now: false, src: 'sim', ...(from !== null && from <= w.start ? { held: true } : {}), ...(k === 'lead' && pid ? { party: pid } : {}) }; o.push(s); return s; };
  // Hivatalba lépéskor a motor mindig ír állomást. Ha tehát minden állomás megvan, és az `i`-edik előtt nincs a tisztségről szó, akkor a személy a kezdőnap óta viseli; az
  // `a.since` ehhez csak azt igazolja, hogy a szereplő a kezdőnapon már létezett. Államfőnél van napló nélküli út is (trónváltás, új államforma): ott a kezdőnapi betöltő `since` napja a kezdőnap.
  const atStart = (k: Office, i = car.length): boolean => D.some((x) => x.k === k && x.open) || (full && !!a.born && !car.slice(0, i).some(([, q]) => KODE[q] === k || END[q] === k) && (k === 'head' ? a.since === w.start : a.since <= w.start));
  car.forEach(([d, code, pid], i) => {
    const k = KODE[code]; if (k) { const s = open.get(k); if (s) s.to = d; open.set(k, mk(k, d, pid ?? a.party)); }
    // a visszavonulás (X) csak a pártelnökséget zárja: a kormányfői és az államfői tisztség átadásának saját állomása van, ami ugyanaznap vagy később következik
    const q = code === 'X' ? (open.has('lead') ? 'lead' : undefined) : END[code]; if (q) { const s = open.get(q) ?? mk(q, atStart(q, i) ? w.start : null, pid ?? a.party); s.to = d; open.delete(q); }
  });
  // a kormányfői tisztség előbb: ahol az államfő vezeti a kormányt, a motor csak a kormányfői állomást naplózza, a két tisztség kezdete közös
  const hog = E.hog === id, now: Office[] = [...(hog ? ['pm' as const] : []), ...(E.hos === id ? ['head' as const] : []), ...(a.role === 'L' && c.parties.some((p) => p.leader === id) ? ['lead' as const] : [])];
  const headFrom = (): number | null => { const g = hog ? o.find((x) => x.k === 'pm' && x.now) : undefined; return atStart('head') || (!!a.q && a.since <= w.start) ? w.start : g ? g.from : crowned(c, a.name); };
  for (const k of now) { const own = (k === 'lead' && a.role === 'L') || (k === 'pm' && a.role === 'G'), s = open.get(k) ?? mk(k, k === 'head' ? headFrom() : own ? a.since : atStart(k) ? w.start : null, a.party); s.now = true; s.to = null; open.delete(k); }
  for (const s of open.values()) s.late = true; // kiesett a tisztségből, de a napja nincs meg
  return join(D, o.sort((x, y) => (x.from ?? x.to ?? w.day) - (y.from ?? y.to ?? w.day)), w.day);
}
/** A pálya tisztségen kívüli állomásai (áramlat, átlépés, vereség, visszavonulás), szöveggel. */
export function foreignMarks(w: World, cid: string, id: string): { d: number; t: string; party: string }[] {
  const c = w.countries[cid]; return (c?.elite?.p[id]?.car ?? []).filter(([, k]) => !KODE[k] && !END[k] || k === 'S' || k === 'N').map(([d, k, pid]) => ({ d, t: CAREER[k] ?? k, party: c!.parties.find((p) => p.id === pid)?.short ?? '' }));
}
export interface Reign { from: number; /** az utolsó évzárás, amikor még ő állt az ország élén; null: ma is */ to: number | null; prev: string | null; next: string | null }
/**
 * A motor egy évszázad alatt ugyanazt a nevet többször is kioszthatja: név szerinti keresésnél csak azok a sorok számítanak, amelyek nem korábbiak a személy
 * pályájánál. Teljes pályanaplónál az első állomás előtti fél év, egyébként a felnőttkora a határ.
 */
export function lifeFrom(w: World, cid: string, id: string, st: Station[]): number { const a = w.countries[cid]?.elite?.p[id], F = st.filter((s) => s.from !== null); if (a && (a.car?.length ?? 0) < 5 && F.length && F.length === st.length) return Math.min(...F.map((s) => s.from!)) - 183; return a?.born ? dayOf(a.born + 18, 1, 1) : w.start - 40000; }
/** Mely évek végén állt az ország élén az évkönyv szerint; üres, ha a mentésben nincs évkönyv. */
export function reigns(w: World, cid: string, name: string): Reign[] {
  const l = leadersOf(w, cid).filter((x, i, A) => i === 0 || A[i - 1].name !== x.name); return l.map((x, i) => ({ x, i })).filter((q) => q.x.name === name).map(({ x, i }) => ({ from: x.from, to: l[i + 1] ? l[i + 1].from - 1 : null, prev: l[i - 1]?.name ?? null, next: l[i + 1]?.name ?? null }));
}
/**
 * Az ország választásai, amelyek után ő állt a kormány élén vagy ő lett az államfő (az archívum országonként 30 sort őriz). Az archívum kezdő sora a
 * kezdőnapi vezetőt nevezi meg, nem a választás utánit: az csak akkor számít, ha a dokumentált megbízatása már a választás napján tartott.
 */
export const foreignElections = (w: World, cid: string, name: string, st: Station[] = []): ElectRec[] => archiveOf(w, cid).filter((e) => !e.noday && e.leader === name && (e.sim || st.some((s) => s.src === 'doc' && s.from! <= e.day && s.to! >= e.day)));

// ---------- a sávos pályarajz adatai ----------
export interface CareerLane { key: string; name: string; st: Station[] }
export interface CareerLineData { from: number; to: number; lanes: CareerLane[]; /** ennyi állomásnak nincs megrajzolható kezdete */ hidden: number }
export const ORDER: Office[] = ['head', 'pm', 'min', 'lead', 'mp', 'oth'];
const NAME: Record<Office, string> = { head: 'államfő', pm: 'kormányfő', min: 'miniszter', lead: 'pártelnök', mp: 'képviselő', oth: 'más tisztség' };
/** Egy sáv egy tisztségfajta; az egymást fedő azonos fajtájú megbízatások külön sávba kerülnek. Kezdet és vég nélküli állomás nem rajzolható: azt a lista mondja el. */
export function careerLine(st: Station[], today: number, name: (k: Office, lane: string) => string = (k) => NAME[k], /** sávonként a `lane` kulcsa szerint (csökkenő sorrendben), nem tisztségfajtánként */ byLane = false): CareerLineData | null {
  const A = st.filter((s) => s.from !== null || s.to !== null), F = A.filter((s) => s.from !== null); if (!F.length) return null;
  const end = (s: Station): number => s.to ?? (s.now ? today : s.from!), from = Math.min(...F.map((s) => s.from!)), L: CareerLane[] = [];
  for (const k of byLane ? [...new Set(F.map((s) => s.lane))].sort((a, b) => (a < b ? 1 : -1)) : ORDER) { const rows: Station[][] = [];
    for (const s of F.filter((x) => (byLane ? x.lane : x.k) === k).sort((a, b) => a.from! - b.from!)) { const r = rows.find((l) => end(l[l.length - 1]) <= s.from!); if (r) r.push(s); else rows.push([s]); }
    rows.forEach((l, i) => L.push({ key: k + i, name: name(l[0].k, l[0].lane), st: l })); }
  return { from, to: Math.max(today, from + 30), lanes: L, hidden: st.length - F.length };
}
export interface Tally { k: Office; /** ahány külön megbízatás; a kezdőnapon átnyúló egynek számít */ n: number; /** az ismert kezdetű és végű megbízatások napjai (a legkésőbbi lehetséges nap nem ismert vég) */ doc: number; sim: number; /** van olyan megbízatás, amelynek a kezdete vagy a vége nincs tárolva */ gap: boolean }
/** Tisztségfajtánként a megbízatások száma és az ismert idő, a dokumentált és a szimulált rész külön; az egymást fedő napok egyszer számítanak. */
export function tally(st: Station[], today: number): Tally[] {
  return ORDER.map((k): Tally => {
    const A = st.filter((s) => s.k === k), cont = A.some((s) => s.src === 'doc' && s.open), days = (src: Src): number => { let t = 0, at = -Infinity; for (const [a, b] of A.filter((s) => s.src === src && s.from !== null && !s.late && (s.now || s.to !== null)).map((s) => [s.from!, s.to ?? today]).sort((x, y) => x[0] - y[0])) { if (b > at) { t += b - Math.max(a, at); at = b; } } return t; };
    return { k, n: A.filter((s) => !(s.src === 'sim' && s.held && cont)).length, doc: days('doc'), sim: days('sim'), gap: A.some((s) => s.from === null || s.late || (s.to === null && !s.now)) };
  }).filter((x) => x.n > 0);
}
