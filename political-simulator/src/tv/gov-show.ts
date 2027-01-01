/**
 * Kormány és kinevezések: ki melyik tisztséget tölti be, mely pártok kormányoznak, mióta, és mi változott.
 * Forrása a krónika (gov, pm, coalition, minister, reshuffle, govfall, confidence, head), a lezárt kormányok listája (`govs`) és a mostani
 * kormány. Indokot csak akkor mond, ha a krónika tárolt okot (`why`); minden mondat hivatkozik a rekordjára (Line.refs).
 */
import type { Chron, World } from '../world/types.ts';
import { fmtDate, ymd } from '../core/calendar.ts';
import { actor, party, seatsOf } from '../game/context.ts';
import { POSTS, type PostId } from '../gov/policies.ts';
import { cap, rag, theW } from '../i18n/hungarian.ts';
import { type Bar, type Cast, type Gfx, hosts, type Line, penOf, type Program, seatRows, SHOW, tickerOf } from './rundown.ts';
import { cref, onDate, onMonthDay, pick, short, spoken, tidy } from './program-kit.ts';
import { sayWhy } from './spoken.ts';
import { holdersOf, pmLabel, pmSpoken, spanOf } from './then.ts';
import { govList, type GovYear, officeDay } from '../world/chronicle.ts';

const KINDS = ['gov', 'pm', 'coalition', 'minister', 'reshuffle', 'govfall', 'confidence', 'head'] as const, GREY = '#8a8a8a';
/** a kimondható tárolt okok; „nem jegyezte fel” típusú bejegyzésnél üres */
const reasons = (x: Chron, k: number): string[] => (x.why ?? []).filter((s) => !/nem jegyezte fel/.test(s)).map(sayWhy).filter((s) => s.length > 6 && !/^a kormányfő személye nem változott/.test(s)).slice(0, k);
/** a hivatalban lévő kabinet táblája; `fresh`: ettől a naptól számít újnak a miniszter */
export function cabinetGfx(w: World, fresh: number): Extract<Gfx, { k: 'cabinet' }> | null {
  const n = w.nation, g = n.government, pm = g && actor(n, g.pm); if (!g || !pm) return null; const P = (id: string | null | undefined): { short: string; color: string } => party(n, id ?? null) ?? { short: 'pártonkívüli', color: GREY }, lead = P(pm.party), day = (d: number): string => { const q = officeDay(w, d); return q === null ? '' : short(q); }, on = day(g.since);
  return { k: 'cabinet', title: `${pm.name} kormánya`, pm: { post: cap(w.countries[n.id].inst.pmTitle), name: pm.name, party: lead.short, color: lead.color, since: on ? `${on} óta` : 'a kezdőnapon már hivatalban' }, posts: g.ministers.map((m) => { const q = P(m.party); return [POSTS[m.post as PostId] ?? cap(m.title ?? m.post), actor(n, m.actor)?.name ?? 'betöltetlen', q.short, q.color, day(m.since) || 'a kezdőnapon már hivatalban', m.since >= fresh]; }), note: g.ministers.some((m) => m.since >= fresh) && g.ministers.some((m) => m.since < fresh) ? `új: ${short(fresh)} óta lépett hivatalba` : undefined };
}
export function govProgram(w: World, days = 420): Program | null {
  const n = w.nation, g = n.government, pm = g && actor(n, g.pm); if (!g || !pm) return null;
  const pen = penOf(w, 'gov' + w.day), H = hosts(w), cast: Cast[] = [H.second, H.analyst], lines: Line[] = [], all = (n.chron ?? []).filter((x) => (KINDS as readonly string[]).includes(x.kind)), from = w.day - days, ev = all.filter((x) => x.day > from);
  const born = pick(ev, 'gov').at(-1), pmNew = pick(ev, 'pm').filter((x) => !born || x.day > born.day).at(-1), fall = pick(ev, 'govfall').at(-1), G = `gov/${g.no}`, fresh = born ? born.day : Math.max(from, w.start + 1), cab = cabinetGfx(w, fresh)!, C = w.countries[n.id], own = g.parties.reduce((a, p) => a + seatsOf(n, p), 0), tot = n.mps.length;
  lines.push({ who: 0, text: pen.pick([`Jó estét kívánok! Ma a kormányról beszélünk: ki milyen tisztséget tölt be, és mi változott. Velem van ${H.analyst.name} politikai elemző.`, `Üdvözlöm önöket! A kormány összetételét és a friss kinevezéseket tekintjük át ${rag(H.analyst.name, 'val')}, politikai elemzőnkkel.`]), g: { k: 'title', title: SHOW.gov, sub: short(w.day) }, to: 1, lower: [H.second.name, 'műsorvezető'], refs: [] });
  // mi történt: kormányalakulás vagy új kormányfő, különben a hivatalban lévő kabinet
  if (fall) lines.push({ who: 0, text: `${cap(onDate(fall.day))} ez történt: ${spoken(fall)}.`, g: { k: 'head', topic: 'Kormányválság', title: spoken(fall), date: short(fall.day) }, refs: [cref(n, fall)] });
  const big = pmNew ?? born; if (big) {
    lines.push({ who: 0, text: `${cap(onDate(big.day))} ${big.kind === 'gov' ? 'új kormány lépett hivatalba' : 'kormányfőváltás történt'}. ${spoken(big)}.`, g: cab, full: true, refs: [cref(n, big), G] }); const why = reasons(big, 3);
    if (why.length) lines.push({ who: 1, to: 0, text: `Ami a krónika szerint idáig vezetett: ${why.join('; ')}.`, g: { k: 'cards', title: 'Így alakult ki', rows: why.map((s, i): [string, string, string] => [`${i + 1}.`, cap(s), i ? '' : short(big.day)]) }, lower: [H.analyst.name, 'politikai elemző'], refs: [cref(n, big)] });
  } else { const on = officeDay(w, g.since); lines.push({ who: 0, text: `A kormányfő ${pm.name}, a kabinet ${on === null ? 'a játék kezdőnapján már hivatalban volt.' : `hivatalba lépésének napja: ${fmtDate(on)}`}${w.day - (on ?? w.start) > 365 ? ' Az elmúlt évben nem alakult új kormány.' : ''}`, g: cab, full: true, refs: [G] }); }
  // pártok és többség
  lines.push({ who: 0, to: 1, text: pen.pick(['Kik alkotják a kormányt, és mekkora többségre számíthatnak?', 'Mely pártok kormányoznak, és mekkora a többségük?']), refs: [] });
  lines.push({ who: 1, to: 0, text: `${g.parties.length > 1 ? `A kormányt ${g.parties.length} párt adja: ${g.parties.map((p) => party(n, p)?.short ?? p).join(', ')}.` : `Egyetlen párt kormányoz: ${party(n, g.parties[0])?.short ?? g.parties[0]}.`} ${tot ? `A kormányoldalnak ${own} képviselője van ${theW(String(tot))} közül${own * 3 >= tot * 2 ? ', ez kétharmad' : own * 2 > tot ? ', ez többség' : ', ez kevesebb a többségnél'}.` : ''}`, g: tot ? { k: 'seats', title: 'A parlament összetétele', rows: seatRows(n), total: tot, maj: Math.floor(tot / 2) + 1, note: `kormányoldal: ${own} képviselő · ellenzék és betöltetlen: ${tot - own}` } : undefined, full: true, refs: [G, ...g.parties.map((p) => 'party/' + p)] });
  for (const x of pick(ev, 'coalition').filter((q) => !born || q.day > born.day).slice(-2)) lines.push({ who: 0, text: `${cap(onMonthDay(x.day))} változott a koalíció. ${spoken(x)}.${reasons(x, 1).map((s) => ` Az ok: ${s}.`).join('')}`, g: { k: 'head', topic: 'Koalíció', title: spoken(x), date: short(x.day) }, refs: [cref(n, x)] });
  // miniszterek: a friss kinevezések egyenként, tárolt okkal
  const mins = pick(ev, 'minister', 'reshuffle').filter((x) => !born || x.day >= born.day), olds = g.ministers.filter((m) => m.since < fresh).length, news = g.ministers.length - olds;
  lines.push({ who: 0, to: 1, text: pen.pick(['Nézzük a tárcákat. Ki újonc, és ki maradt?', 'Hogyan áll össze a kabinet?']), refs: [] });
  /* `later`: a kormány megalakulása után kinevezettek; az időszak a kezdőnapig tart vissza, ha a játszma még rövidebb */
  const later = g.ministers.filter((m) => m.since > g.since + 1).length, period = from <= w.start ? 'a játék kezdőnapja óta' : `az elmúlt ${Math.round(days / 30.4)} hónapban`;
  const crew = !g.ministers.length ? '' : !born ? (news ? `Közülük ${news} ${period} került a tárcája élére${olds ? `, ${olds} régebben` : ''}.` : `${cap(period)} egyetlen tárca élén sem volt csere.`)
    : !news ? (olds > 1 ? `Mind ${theW(String(olds))} miniszter már az új kormány megalakulása előtt is ugyanezt a tárcát vezette.` : 'A miniszter már az új kormány megalakulása előtt is ugyanezt a tárcát vezette.')
    : [olds ? `Közülük ${news} az új kormánnyal vagy azóta lett miniszter, ${olds} már korábban is vezette a tárcáját.` : '', later ? `${olds ? 'Az újak közül' : 'Közülük'} ${later} a kormány megalakulása után került a tárcája élére.` : '', !olds && !later ? 'Mindannyian a mostani kormány megalakulása óta vezetik a tárcájukat.' : ''].filter(Boolean).join(' ');
  lines.push({ who: 1, to: 0, text: `A kabinetnek ${g.ministers.length} minisztere van. ${crew}`, g: cab, full: true, refs: [G] });
  mins.slice(-4).forEach((x, i) => { const why = reasons(x, 1)[0]; lines.push({ who: i % 2 ? 1 : 0, text: `${cap(onMonthDay(x.day))}: ${spoken(x)}.${why ? ` Az ok: ${why}.` : ''}`, g: { k: 'cards', title: x.kind === 'reshuffle' ? 'Kormányátalakítás' : 'Kinevezés', rows: [[short(x.day), spoken(x), ''], ...(why ? [['A tárolt ok', cap(why), ''] as [string, string, string]] : [])] }, refs: [cref(n, x)] }); });
  if (mins.length > 4) lines.push({ who: 1, text: `Az időszakban összesen ${mins.length} ilyen bejegyzés került a krónikába; a legutóbbi négyet mutattuk be.`, refs: mins.map((x) => cref(n, x)) });
  // államfő és bizalmi próbák
  for (const x of [...pick(ev, 'head').slice(-1), ...pick(ev, 'confidence').filter((q) => !born || q.day > born.day).slice(-1)]) lines.push({ who: 0, text: `${cap(onMonthDay(x.day))} ${x.kind === 'head' ? 'az államfői tisztség is gazdát cserélt' : 'bizalmi próba volt a parlamentben'}. ${spoken(x)}.`, g: { k: 'head', topic: x.kind === 'head' ? 'Államfő' : 'Bizalmi szavazás', title: spoken(x), date: short(x.day) }, refs: [cref(n, x)] });
  // elődök: hivatali idő
  /* a lezárt kormányok sora csak az utolsó kormányfőt őrzi: a ciklus közbeni váltást a govList olvassa ki a krónikából, ezért a kabinet minden kormányfője szerepel */
  const all4 = govList(w).slice(-5), prev = all4.filter((x) => x.until !== null).slice(-4), now = all4.find((x) => x.until === null), yrs = (x: GovYear): number => ((x.until ?? w.day) - x.since) / 365.25;
  if (prev.length && now) {
    const shown = [...prev, now], last = prev[prev.length - 1], names = holdersOf(last).map((x) => x.name), held = new Set(shown.flatMap((x) => holdersOf(x).map((q) => q.name))), from4 = (n.chron ?? []).filter((x) => (x.kind === 'gov' || x.kind === 'pm') && [...held].some((nm) => x.text.includes(nm)));
    const rows: Bar[] = shown.map((x): Bar => [`${pmLabel(x)}, ${x.seed ? 'a kezdőnaptól' : ymd(x.since).y}`, x.parties[0]?.color ?? GREY, yrs(x)]);
    lines.push({ who: 1, to: 0, text: `Az előző kormány ${spanOf(last.until! - last.since, last.seed).took} töltött hivatalban${names.length > 1 ? `, kormányfői: ${pmSpoken(names)}` : names[0] ? `, a kormányfő ${names[0]} volt` : ''}. ${w.day > g.since ? `A mostani kabinet eddig ${spanOf(w.day - g.since).took} töltött hivatalban.` : 'A mostani kabinet ma lépett hivatalba.'}`, g: { k: 'bars', title: 'Kormányok hivatali ideje, év', rows, unit: 'év', note: `a hivatalba lépés évével; a mostani kormány a mai napig${shown.some((x) => x.seed) ? '; amely a kezdőnapon már hivatalban volt, annak ideje onnan számít' : ''}` }, full: true, refs: [...prev.map((x) => `gov/${x.no}`), G, ...from4.map((x) => cref(n, x))] });
  }
  lines.push({ who: 0, text: `${C.nextElection > w.day ? `A következő választásig ${C.nextElection - w.day} nap van hátra. ` : ''}${pen.pick(['Köszönöm az elemzést, önöknek a figyelmet. Viszontlátásra!', 'Ennyi volt a kormányról. Viszontlátásra!'])}`, g: { k: 'title', title: SHOW.gov, sub: 'szimulált kormány' }, refs: [`country/${n.id}`] });
  return { id: 'gov-' + w.day, kind: 'gov', title: big ? 'Kormányváltás és kinevezések' : SHOW.gov, day: w.day, set: 'interview', cast, lines: tidy(lines), ticker: tickerOf(w), refs: ev.map((x) => cref(n, x)) };
}
/** van-e friss változás, amelyről érdemes műsort ajánlani (a műsorlista ettől függően emeli ki) */
export const govNews = (w: World, days = 120): Chron | undefined => (w.nation.chron ?? []).filter((x) => w.day - x.day <= days && ['gov', 'pm', 'reshuffle', 'minister'].includes(x.kind)).at(-1);
