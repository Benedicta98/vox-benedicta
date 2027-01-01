/**
 * Évkönyv: politikai évösszefoglaló a krónikából, a választási jegyzőkönyvekből és az éves idősorokból.
 * Az év képekben: évszalag az eseményekkel, mandátumok és összevetés az előző választással, körzettérkép, tisztségek, görbék.
 */
import type { Chron, ChronKind, ElectionRecord, Nation, World } from '../world/types.ts';
import { fmtDate, HU_MONTHS, ymd } from '../core/calendar.ts';
import { party } from '../game/context.ts';
import { cap, num, ofYear, pct, theW } from '../i18n/hungarian.ts';
import { type Cast, type Gfx, hosts, type Line, penOf, pollGfx, type Program, resultGfx, SHOW, tickerOf } from './rundown.ts';
import { isResidual, residualId } from '../world/residual.ts';
import { partySpans } from '../world/chronicle.ts';
import { sampleDay, sampleIx } from './talk.ts';
import { at, cref, onDate, onMonthDay, pick, pp, seriesOf, short, slice, spoken, tidy, yearRange } from './program-kit.ts';

const GROUP: [string, ChronKind[]][] = [['Választás', ['election', 'snap', 'byelection']], ['Kormány', ['gov', 'govfall', 'confidence', 'pm', 'coalition', 'minister', 'reshuffle', 'head']], ['Pártok', ['leader', 'founded', 'split', 'merged', 'dissolved', 'defect', 'generation']]];
/** fontossági sorrend, ha egy évben több esemény van, mint amennyi a szalagon elfér */
const RANK: ChronKind[] = ['election', 'gov', 'govfall', 'pm', 'snap', 'head', 'reshuffle', 'merged', 'split', 'founded', 'dissolved', 'coalition', 'confidence', 'leader', 'minister', 'byelection', 'generation', 'defect'];
const tidyEvent = (x: Chron): string => spoken(x).replace(/\s*\([^()]*\)/g, '').replace(/^Időközi választás, /, 'Időközi: ');
/** az év eseményei sávokban, időrendben, legfeljebb `max` tétel */
export function yearGfx(n: Nation, year: number, ch: Chron[], lanes: [string, ChronKind[]][], title: string, max = 11): Gfx {
  const l = ch.filter((x) => lanes.some(([, k]) => k.includes(x.kind))), keep = [...l].sort((a, b) => RANK.indexOf(a.kind) - RANK.indexOf(b.kind) || a.day - b.day).slice(0, max).sort((a, b) => a.day - b.day); void n;
  return { k: 'year', title, year, lanes: lanes.map((x) => x[0]), rows: keep.map((x): [number, number, string] => [x.day, lanes.findIndex(([, k]) => k.includes(x.kind)), tidyEvent(x)]), note: keep.length < l.length ? `az év ${l.length} ilyen eseményéből a ${keep.length} legfontosabb` : undefined };
}
/** mandátumok két választáson: akkor és most */
export function seatsCompare(e: ElectionRecord, old: ElectionRecord): Extract<Gfx, { k: 'cmp' }> {
  const ids = [...new Set([...Object.keys(e.seats), ...Object.keys(old.seats)])].filter((p) => (e.seats[p] ?? 0) + (old.seats[p] ?? 0) > 0).sort((a, b) => (e.seats[b] ?? 0) - (e.seats[a] ?? 0) || (old.seats[b] ?? 0) - (old.seats[a] ?? 0)), nm = (p: string): [string, string] => e.names[p] ?? old.names[p] ?? [p, '#8a8a8a'];
  return { k: 'cmp', title: 'Mandátumok a két választáson', a: fmtDate(old.day), b: fmtDate(e.day), rows: ids.slice(0, 7).map((p) => [...nm(p), old.names[p] || p in old.seats ? old.seats[p] ?? 0 : null, e.seats[p] ?? 0]), unit: 'mandátum', note: old.simulated ? 'mindkét eredmény szimulált' : 'a korábbi eredmény dokumentált, a mostani szimulált', docA: !old.simulated };
}
/** egyéni körzetek győztesei a választási jegyzőkönyvből; csak ha a körzetbeosztás azóta nem változott */
export function winnersMap(n: Nation, e: ElectionRecord): Extract<Gfx, { k: 'map' }> | null {
  const W = e.winners; if (!W || !n.cons.length || n.cons.some((c) => !W[c.id]) || Object.keys(W).length !== n.cons.length) return null; const count: Record<string, number> = {}; for (const c of n.cons) count[W[c.id]] = (count[W[c.id]] ?? 0) + 1;
  const col = (p: string): string => e.names[p]?.[1] ?? party(n, p)?.color ?? '#8a8a8a'; return { k: 'map', title: `Egyéni körzetek, ${ymd(e.day).y}`, fill: Object.fromEntries(n.cons.map((c) => [c.id, col(W[c.id])])), legend: Object.entries(count).sort((a, b) => b[1] - a[1]).slice(0, 7).map(([p, k]) => [`${e.names[p]?.[0] ?? p} · ${k}`, col(p), k]), note: `${n.cons.length} körzet győztesei` };
}
/** az az év, amelyről évösszefoglaló készíthető: december közepétől a folyó év, egyébként az előző */
export const reviewYear = (w: World): number => { const t = ymd(w.day); return t.m === 12 && t.d >= 15 ? t.y : t.y - 1; };

export function reviewProgram(w: World, year = reviewYear(w)): Program | null {
  const n = w.nation, [from, to] = yearRange(year), ch = (n.chron ?? []).filter((x) => x.day >= from && x.day <= to); if (to < w.start || from > w.day) return null; /* a kezdőnap előtti évről a krónika nem tud semmit: nem volt „csendes”, hanem nincs adat */
  const pen = penOf(w, 'review' + year), H = hosts(w), cast: Cast[] = [H.anchor, H.analyst], lines: Line[] = [], of = (...k: ChronKind[]): Chron[] => pick(ch, ...k), end = Math.min(to, w.day), R = (l: Chron[]): string[] => l.map((x) => cref(n, x));
  /** a játszma ebben az évben indult, nem január 1-jén: az év eleje hiányzik a krónikából */ const part = from < w.start, lawmakers = n.id === 'HUN' ? 'országgyűlési' : 'parlamenti';
  const counts = GROUP.map(([name, kinds]): [string, number] => [name, of(...kinds).length]), whole = yearGfx(n, year, ch, GROUP, `${year} eseményei`);
  lines.push({ who: 0, text: pen.pick([`Jó estét kívánok! Ez az Évkönyv: visszatekintünk ${year} politikai évére. Velem van ${H.analyst.name} politikai elemző.`, `Üdvözlöm önöket! Az Évkönyvben ${year} legfontosabb politikai fordulatait vesszük sorra, ${H.analyst.name} politikai elemzővel.`]), g: { k: 'title', title: `${SHOW.review} ${year}`, sub: 'a szimulált év eseményei' }, to: 1, lower: [H.anchor.name, 'műsorvezető'], refs: [] });
  if (part) lines.push({ who: 0, text: `A krónika a játék kezdőnapján, ${onDate(w.start)} indul, ezért az év korábbi eseményei nem szerepelnek az összefoglalóban.`, g: { k: 'title', title: `${SHOW.review} ${year}`, sub: `a krónika kezdete: ${fmtDate(w.start)}` }, refs: [`country/${n.id}`] });
  lines.push({ who: 1, to: 0, text: ch.length ? `${year} krónikájában ${ch.length} politikai esemény szerepel: ${counts.filter((c) => c[1] > 0).map((c) => `${c[1]} a ${c[0] === 'Választás' ? 'választásokhoz' : c[0] === 'Kormány' ? 'kormányhoz' : 'pártokhoz'}`).join(', ')} kötődik.` : part ? `A krónika a kezdőnap óta ${year} végéig egyetlen jelentős politikai fordulatot sem jegyzett fel.` : `${year} csendes év volt: a krónika egyetlen jelentős politikai fordulatot sem jegyzett fel.`, g: ch.length ? whole : { k: 'cards', title: `${year} számokban`, rows: counts.map(([a, k]): [string, string, string] => [a, String(k), 'esemény']) }, full: true, lower: [H.analyst.name, 'politikai elemző'], refs: R(ch) });
  // választások: mandátumok, összevetés az előzővel, körzettérkép
  const els = n.elections.filter((x) => x.simulated && x.day >= from && x.day <= to), parl = els.filter((x): x is ElectionRecord => x.kind === 'parliament');
  for (const e of parl.slice(0, 2)) {
    const all = Object.entries(e.seats).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]), tot = all.reduce((a, x) => a + x[1], 0), o = all.filter((x) => !residualId(n.parties, x[0])), rest = tot - o.reduce((a, x) => a + x[1], 0) /* gyűjtősor: nem párt */, tie = !!o[1] && o[1][1] === o[0][1], nm = (id: string): string => e.names[id]?.[0] ?? party(n, id)?.short ?? id, snap = of('snap').some((x) => e.day - x.day >= 0 && e.day - x.day < 200), ref = ['election/' + e.id], sg: Gfx = { ...(resultGfx(n, e) as Extract<Gfx, { k: 'seats' }>), title: `Választás, ${fmtDate(e.day)}` };
    lines.push({ who: 0, to: 1, text: `${snap ? 'Előrehozott' : cap(lawmakers)} választást tartottak ${onDate(e.day)}.`, g: sg, refs: ref });
    if (o[0]) lines.push({ who: 1, to: 0, text: `${tie ? `Az élen holtverseny alakult ki: ${nm(o[0][0])} és ${nm(o[1][0])}, egyaránt ${o[0][1]} hellyel ${theW(String(tot))} közül` : `A legtöbb mandátumot ez a párt szerezte: ${nm(o[0][0])}, ${o[0][1]} helyet ${theW(String(tot))} közül`}${o[0][1] * 3 >= tot * 2 ? ', ez kétharmados többség' : o[0][1] * 2 > tot ? ', ez önálló többség' : ', ez nem elég az önálló kormányzáshoz'}. ${o[1] && !tie ? `A második ${nm(o[1][0])} lett ${o[1][1]} mandátummal.` : ''} A részvétel ${pct(e.turnout)} volt. ${o.length} párt jutott be a parlamentbe${rest ? `, további ${rest} helyet kisebb pártok vagy független képviselők kaptak` : ''}.`, g: sg, full: true, refs: ref });
    const old = n.elections.filter((x) => x.kind === 'parliament' && x.day < e.day).at(-1); if (old && Object.keys(old.seats).length) { const d = (p: string): number => (e.seats[p] ?? 0) - (old.seats[p] ?? 0), ids = [...new Set([...Object.keys(e.seats), ...Object.keys(old.seats)])].filter((p) => !residualId(n.parties, p)).sort((a, b) => d(b) - d(a)), up = ids[0], dn = ids[ids.length - 1]; if (d(up) > 0 || d(dn) < 0) lines.push({ who: 1, to: 0, text: `Az előző, ${ofYear(ymd(old.day).y)} választáshoz képest ${d(up) > 0 ? `a legtöbbet ez a párt nyert: ${nm(up)}, ${d(up)} mandátumot.` : ''} ${d(dn) < 0 ? `A legtöbbet ez a párt veszített: ${e.names[dn]?.[0] ?? old.names[dn]?.[0] ?? dn}, ${-d(dn)} mandátumot.` : ''}`, g: seatsCompare(e, old), full: true, refs: [...ref, 'election/' + old.id] }); }
    const mp = winnersMap(n, e); if (mp) lines.push({ who: 0, text: `Így alakult az egyéni körzetek térképe: ${mp.legend.slice(0, 3).map((x) => x[0].replace(' · ', ' ')).join(', ')} körzet.`, g: mp, full: true, refs: ref });
  }
  const loc = els.find((x) => x.kind === 'local'), ep = els.find((x) => x.kind === 'ep'), by = of('byelection'), flips = by.filter((x) => /elhódította/.test(x.text));
  if (loc || ep || by.length) lines.push({ who: 1, to: 0, text: [loc ? `Önkormányzati választást tartottak ${onDate(loc.day)}, a részvétel ${pct(loc.turnout)} volt.` : '', ep ? `Európai parlamenti választás is volt, ${pct(ep.turnout)} részvétellel.` : '', by.length ? `Időközi választást ${by.length} körzetben tartottak${flips.length ? `, ${flips.length} helyen más párt jelöltje nyert, mint korábban` : ', mindenütt a korábbi párt jelöltje nyert'}.` : ''].filter(Boolean).join(' '), g: loc || ep ? resultGfx(n, (loc ?? ep)!) : { k: 'cards', title: 'Időközi választások', rows: by.slice(0, 3).map((x): [string, string, string] => [short(x.day), spoken(x).replace(/^Időközi választás, /, ''), '']) }, full: true, refs: [...(loc ? ['election/' + loc.id] : []), ...(ep ? ['election/' + ep.id] : []), ...R(by)] });
  // kormány: a tisztségek évszalagja
  const gv = of('gov', 'govfall', 'confidence', 'pm', 'coalition', 'reshuffle', 'head'), mins = of('minister');
  if (gv.length || mins.length) {
    const gg = yearGfx(n, year, [...gv, ...mins], [['Kormány', ['gov', 'govfall', 'pm', 'coalition', 'confidence']], ['Tárcák', ['minister', 'reshuffle']], ['Államfő', ['head']]], `Kormány és tisztségek, ${year}`, 9); lines.push({ who: 0, to: 1, text: pen.pick(['Mi történt a kormány körül?', 'Nézzük a kormányzat évét.']), refs: [] });
    lines.push({ who: 1, to: 0, text: `${gv.slice(0, 4).map((x) => `${cap(onMonthDay(x.day))}: ${spoken(x)}.`).join(' ')} ${mins.length ? `Az év során ${mins.length} miniszteri poszton történt csere.` : ''} ${of('govfall').length ? 'Kormánybukás is volt.' : of('gov').length > 1 ? 'Egy éven belül több kormány alakult.' : !of('gov').length && !part ? 'Új kormány nem alakult.' : ''}`, g: gg, full: true, refs: R([...gv.slice(0, 4), ...mins]) });
  }
  // pártrendszer
  const ps = of('founded', 'split', 'merged', 'dissolved', 'leader', 'generation'), df = of('defect');
  if (ps.length || df.length) {
    lines.push({ who: 0, to: 1, text: pen.pick(['És a pártok világa?', 'Hogyan alakult át a pártrendszer?']), refs: [] });
    lines.push({ who: 1, to: 0, text: `${ps.slice(0, 4).map((x) => `${spoken(x)}.`).join(' ')} ${df.length ? `${df.length === 1 ? 'Egy képviselő' : `${df.length} alkalommal képviselő`} váltott frakciót.` : ''} ${of('founded', 'split').length && of('dissolved', 'merged').length ? 'Egyszerre születtek és tűntek el pártok.' : ''}`, g: yearGfx(n, year, [...ps, ...df], [['Vezetők', ['leader', 'generation']], ['Pártok', ['founded', 'split', 'merged', 'dissolved']], ['Átülés', ['defect']]], `A pártok éve, ${year}`, 9), full: true, refs: R([...ps.slice(0, 4), ...df]) });
  }
  /* A havi idősorok az év első és utolsó tárolt mintájával: a kezdőévben az első minta a kezdőnap utáni hónapé, a folyó évben az utolsó a legutóbbi hónapé. A mondat a minta hónapját nevezi meg. */
  const d0 = sampleDay(n, Math.max(0, sampleIx(n, from))), d1 = sampleDay(n, sampleIx(n, end)), early = (d: number): string => `${HU_MONTHS[ymd(d).m - 1]} elején`, A = early(d0), Z = early(d1), pair = (k: string): [number, number] | null => { const a = at(n, k, d0), b = at(n, k, d1); return d1 <= d0 || a === undefined || b === undefined ? null : [a, b]; };
  // a pártok támogatottsága; az a párt, amely az első mintánál még nem létezett, nem „erősödött”: a korábbi értéke nincs
  const born = new Map(partySpans(w).map((x) => [x.p.id, x.born])), mv = n.parties.filter((p) => !isResidual(p)).map((p) => ({ p, v: pair('p:' + p.id), young: (born.get(p.id) ?? -Infinity) > d0 })).filter((x): x is typeof x & { v: [number, number] } => !!x.v && Math.max(...x.v) > 0.02).map(({ p, v, young }) => ({ p, a: young ? null : v[0], b: v[1] })).sort((x, y) => y.b - x.b);
  const old2 = mv.filter((x): x is typeof x & { a: number } => x.a !== null), made = mv.filter((x) => x.a === null);
  if (mv.length > 1 && old2.length) {
    const diff = (x: { a: number; b: number }): number => x.b - x.a, up = [...old2].sort((x, y) => diff(y) - diff(x))[0], dn = [...old2].sort((x, y) => diff(x) - diff(y))[0], g: Gfx = { k: 'cmp', title: `A pártok támogatottsága, ${year}`, a: fmtDate(d0), b: fmtDate(d1), rows: mv.slice(0, 6).map((x) => [x.p.short, x.p.color, x.a, x.b]), unit: '%', note: 'havi adatok' }, refs = mv.map((x) => 'series/p:' + x.p.id);
    lines.push({ who: 0, to: 1, text: pen.pick(['Ki erősödött és ki gyengült az év során?', 'Hogyan mozdult a pártok támogatottsága?']), g, refs: [] });
    lines.push({ who: 1, to: 0, text: `${diff(up) > 0.01 ? `A legtöbbet ez a párt erősödött: ${up.p.short}, ${pp(diff(up))} százalékponttal, ${pct(up.b)}-ra.` : 'Egyik párt sem erősödött számottevően.'} ${diff(dn) < -0.01 ? `A legnagyobb vesztes ${dn.p.short}: ${pp(diff(dn))} százalékpontot veszített, és ${pct(dn.b)}-on állt.` : 'Komoly visszaesést egyik pártnál sem mértünk.'} ${made.length ? `Az év közben alakult: ${made.slice(0, 2).map((x) => `${x.p.short}, ${pct(x.b)}`).join('; ')}.` : ''} ${cap(Z)} az élen ${mv[0].p.short} állt ${pct(mv[0].b)}-kal.`, g, full: true, refs });
    const top = mv.slice(0, 2), two = seriesOf(n, top.map((x) => ['p:' + x.p.id, x.p.short, x.p.color]), d0, d1), lead = (x: typeof top[number]): string => `${x.p.short}, ${x.a === null ? '' : `${A} ${pct(x.a)}, `}${Z} ${pct(x.b)}`; if (two.series.length === 2 && top.every((x) => x.a !== null)) lines.push({ who: 0, text: `A két legerősebb párt görbéje hónapról hónapra. ${top.map(lead).join('. ')}.`, g: { k: 'lines', title: `A két legerősebb párt, ${year}`, series: two.series, from: two.from, unit: '%', scale: 100, note: 'támogatottság, havi adatok' }, full: true, refs: refs.slice(0, 2) });
  }
  // a gazdaság és a közhangulat éve
  const g1 = pair('growth'), i1 = pair('infl'), u1 = pair('unemp'), a1 = pair('approval');
  if (g1 && i1 && u1) {
    const q = seriesOf(n, [['growth', 'Növekedés', '#00a888'], ['infl', 'Infláció', '#e76624'], ['unemp', 'Munkanélküliség', '#338ced']], d0, d1), g: Gfx = q.series.length === 3 ? { k: 'lines', title: `${year} gazdasága`, series: q.series, from: q.from, unit: '%', scale: 100, note: 'havi adatok' } : { k: 'cards', title: `${year} gazdasága`, rows: [['Növekedés', pct(g1[1]), `${A}: ${pct(g1[0])}`], ['Infláció', pct(i1[1]), `${A}: ${pct(i1[0])}`], ['Munkanélküliség', pct(u1[1]), `${A}: ${pct(u1[0])}`]] };
    lines.push({ who: 0, to: 1, text: pen.pick(['Milyen éve volt a gazdaságnak?', 'És a gazdaság?']), g, refs: [] });
    lines.push({ who: 1, to: 0, text: `A növekedés ${A} ${pct(g1[0])}, ${Z} ${pct(g1[1])} volt. Az infláció ${pct(i1[0])}-ról ${pct(i1[1])}-ra ${i1[1] > i1[0] + 0.002 ? 'emelkedett' : i1[1] < i1[0] - 0.002 ? 'mérséklődött' : 'változott, vagyis lényegében egy helyben maradt'}, a munkanélküliség ${pct(u1[0])}-ról ${pct(u1[1])}-ra ${u1[1] > u1[0] + 0.002 ? 'nőtt' : u1[1] < u1[0] - 0.002 ? 'csökkent' : 'módosult'}.`, g, full: true, refs: ['series/growth', 'series/infl', 'series/unemp'] });
  }
  const ap = slice(n, 'approval', d0, d1); if (a1) lines.push({ who: 1, to: 0, text: `A kormány elfogadottsága ${A} ${num(a1[0], 0)}, ${Z} ${num(a1[1], 0)} százalék volt${a1[1] > a1[0] + 1 ? ', vagyis javult' : a1[1] < a1[0] - 1 ? ', vagyis romlott' : ''}.`, ...(ap.v.length > 2 ? { g: { k: 'line' as const, title: `A kormány elfogadottsága, ${year}`, v: ap.v, from: ap.from, unit: '%' as const, scale: 1, note: 'havi adatok' }, full: true } : {}), refs: ['series/approval'] });
  if (!mv.length && !g1 && !a1) lines.push({ who: 1, to: 0, text: 'A pártok támogatottságáról és a gazdaságról ebből az évből nincs összevethető havi adat.', refs: [`country/${n.id}`] });
  // mérleg és kitekintés
  const calm = !of('gov', 'govfall', 'snap', 'split', 'merged', 'dissolved', 'founded').length, nx = w.countries[n.id].nextElection;
  lines.push({ who: 0, to: 1, text: pen.pick(['Hogyan foglalná össze egy mondatban az évet?', 'Mi marad meg ebből az évből?']), refs: [] });
  lines.push({ who: 1, to: 0, text: `${parl.length ? 'A választás éve volt: a szavazók újraosztották a lapokat.' : of('govfall', 'snap').length ? 'A válság éve volt: a kormányzás alapjai rendültek meg.' : of('split', 'founded', 'merged', 'dissolved').length ? 'Az átrendeződés éve volt: a pártrendszer térképe változott meg.' : part ? 'A krónika a kezdőnap óta nem jegyzett fel nagy politikai törést.' : calm ? 'A folytonosság éve volt, nagy politikai törés nélkül.' : 'A lassú elmozdulások éve volt.'} ${nx > w.day ? `A következő ${lawmakers} választásig ${nx - w.day} nap van hátra.` : ''}`, g: w.day - to < 62 ? pollGfx(n) : undefined /* régebbi év összefoglalójában a mai felmérés nem az évé */, refs: R(of('election', 'govfall', 'snap', 'split', 'founded', 'merged', 'dissolved')).concat(`country/${n.id}`) });
  lines.push({ who: 0, text: pen.pick([`Ez volt az Évkönyv, ${year} összefoglalója. Köszönöm a figyelmet, viszontlátásra!`, 'Köszönöm az elemzést, önöknek pedig a figyelmet. Viszontlátásra!']), g: { k: 'title', title: `${SHOW.review} ${year}`, sub: 'szimulált események' }, refs: [] });
  return { id: 'review-' + year, kind: 'review', title: `${SHOW.review} ${year}`, day: Math.min(w.day, to), set: 'interview', cast, lines: tidy(lines), ticker: tickerOf(w), refs: R(ch) };
}
