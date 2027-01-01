/**
 * Világtükör: filmszerű külpolitikai összefoglaló. A műsor a stúdióból indul és oda tér vissza; közben a kamera sorra az érintett országok fölé
 * repül a földgömbön (Line.geo), névtáblával és ábrával. Minden betét egy hírből, egy választási adatból, egy konfliktusból vagy a nemzetközi
 * napló egy tételéből készül; a mondatok forrása a Line.refs.
 */
import { isResidual, isRulingBloc } from '../world/residual.ts';
import type { Country, World } from '../world/types.ts';
import { ymd, fmtDate } from '../core/calendar.ts';
import { cap, inCountry, num, the, theW } from '../i18n/hungarian.ts';
import { type Bar, type Cast, type Gfx, hosts, type Line, penOf, type Program, SHOW, tickerOf, topicName } from './rundown.ts';
import { NM, onMonthDay, pp, short, staff, tidy } from './program-kit.ts';
import { brief, plain } from './spoken.ts';

const kindName = (c: Country): string => (c.inst.system === 'presidential' ? 'elnökválasztás és törvényhozási választás' : 'parlamenti választás');
/** egy ország súlya a hazai nézőnek: gazdasági méret, szomszédság, kereskedelmi kapcsolat */
const weight = (w: World, c: Country): number => Math.log(1 + c.eco.gdp / 60) * 0.06 + (w.countries[w.focus].partners.find((p) => p[0] === c.id)?.[1] ?? 0) * 2 + (c.orgs.includes('EU') && w.countries[w.focus].orgs.includes('EU') ? 0.08 : 0);
const seatsAll = (c: Country): number => c.parties.reduce((a, p) => a + p.seats, 0);
/** egy ország törvényhozása a pártok mai helyeivel; a gyűjtősor a végére kerül */
export function houseGfx(c: Country): Gfx | undefined { const tot = seatsAll(c), rows = [...c.parties].filter((p) => p.seats > 0).sort((a, b) => +isResidual(a) - +isResidual(b) || b.seats - a.seats); return tot > 0 && rows.length > 1 ? { k: 'seats', title: `${NM(c.id)}: a törvényhozás pártjai`, rows: rows.map((p): [string, string, number] => [p.short, p.color, p.seats]), total: tot, maj: Math.floor(tot / 2) + 1, note: `legutóbbi választás: ${short(c.lastElection)}` } : undefined; }
/** A választás élén álló párt egy mondatban, ugyanazokból a helyekből, mint a houseGfx ábrája; a játékban alakult párt ugyanúgy számít, a gyűjtősor nem párt. */
export function topText(c: Country): string {
  const tot = seatsAll(c), l = c.parties.filter((p) => p.seats > 0 && !isResidual(p)).sort((a, b) => b.seats - a.seats), o = l[0]; if (!o) return 'A törvényhozás pártjairól nincs adat.';
  const of = `${the(String(tot))} ${tot} közül`, tie = l.filter((p) => p.seats === o.seats); if (isRulingBloc(o)) return `A pártokról nincs részletes adat; a kormányzó erőké ${o.seats} hely ${of}.`;
  return tie.length > 1 ? `Az élen holtverseny van: ${tie.slice(0, 3).map((p) => p.short).join(' és ')}, egyaránt ${o.seats} hellyel ${of}.` : `A legerősebb párt ${theW(o.short)}, ${o.seats} hellyel ${of}.`;
}
/** egy ország gazdasági és közéleti mutatói, ha a hírhez nincs saját ábra */
const sheet = (c: Country, title: string): Gfx => ({ k: 'cards', title, rows: [['Gazdasági növekedés', `${num(c.eco.growth * 100, 1)}%`, 'éves'], ['Infláció', `${num(c.eco.infl * 100, 1)}%`, 'éves'], ['Népesség', `${num(c.demo.pop, 1)} millió`, '']] });

export function worldProgram(w: World, days = 120): Program {
  const n = w.nation, pen = penOf(w, 'world' + w.day), H = hosts(w), ed = staff(w, 'kulpolitika', 'külpolitikai szerkesztő', 0, 49), cast: Cast[] = [H.anchor, ed], lines: Line[] = [], G = w.global, here = NM(n.id);
  /** betét: az ország fölött, névtáblával; a hang a szerkesztőé */
  const fly = (id: string, sub: string, text: string, g: Gfx | undefined, refs: string[]): void => { const c = w.countries[id]; lines.push({ who: 1, text, g: g ?? (c ? sheet(c, NM(id)) : { k: 'head', topic: 'Külföld', title: NM(id), date: sub }), lower: [NM(id), sub], ...(c ? { geo: id } : {}), refs: [...refs, ...(c ? [`country/${id}`] : [])] }); };
  lines.push({ who: 0, text: pen.pick([`Jó estét kívánok! Ez a Világtükör, a Meridián külpolitikai összefoglalója. Velem van ${ed.name} külpolitikai szerkesztő.`, `Üdvözlöm önöket! A Világtükörben az elmúlt hetek nemzetközi eseményeit tekintjük át. Stúdiónkban ${ed.name} külpolitikai szerkesztő.`]), g: { k: 'title', title: SHOW.world, sub: fmtDate(w.day) }, to: 1, lower: [H.anchor.name, 'műsorvezető'], refs: [] });
  // a legfontosabb külföldi hírek: országonként és ügyenként egy
  const seen = new Set<string>(), pool = n.news.filter((x) => (x.topic === 'world' || x.topic === 'diplomacy') && !x.data?.decision && w.day - x.day <= days && !/: Egyéb az élen/.test(x.title)).sort((a, b) => b.w - a.w || b.day - a.day).filter((x) => { const k = [x.thread ?? x.title.slice(0, 24), x.country && x.country !== w.focus ? 'c:' + x.country : x.id]; if (k.some((q) => seen.has(q))) return false; k.forEach((q) => seen.add(q)); return true; }).slice(0, 4);
  if (pool.length) lines.push({ who: 0, to: 1, text: pen.pick(['Nézzük a legfontosabb híreket, országról országra.', 'Kezdjük a hírekkel. Merre induljunk?']), g: { k: 'cards', title: 'Erről lesz szó', rows: pool.slice(0, 3).map((x): [string, string, string] => [x.country && w.countries[x.country] ? NM(x.country) : topicName(x.topic), plain(x.title), short(x.day)]) }, refs: pool.slice(0, 3).map((x) => 'news/' + x.id) });
  for (const x of pool) {
    const b = brief(x), c = x.country ? w.countries[x.country] : undefined; if (c) fly(c.id, `${topicName(x.topic)} · ${short(x.day)}`, b.text, b.g ?? (/választás|többség|vezetést/i.test(x.title) ? houseGfx(c) : undefined) ?? { k: 'head', topic: NM(c.id), title: x.title, date: fmtDate(x.day) }, ['news/' + x.id]);
    else lines.push({ who: 1, text: b.text, g: b.g ?? { k: 'head', topic: topicName(x.topic), title: x.title, date: fmtDate(x.day) }, full: !!b.g, refs: ['news/' + x.id] });
  }
  if (!pool.length) lines.push({ who: 1, to: 0, text: 'Az elmúlt hónapokból nincs külföldi vagy diplomáciai hír a hírarchívumban.', lower: [ed.name, ed.role], refs: [] });
  // választások a világban: a közelmúlt (betétben) és a következő hetek
  const all = Object.values(w.countries).filter((c) => c.id !== w.focus && c.inst.system !== 'oneparty' && c.inst.system !== 'absolute'), big = (c: Country): boolean => weight(w, c) > 0.11;
  const done = all.filter((c) => w.day - c.lastElection >= 0 && w.day - c.lastElection <= days && c.lastElection >= w.start && big(c) && !seen.has('c:' + c.id)).sort((a, b) => weight(w, b) - weight(w, a)).slice(0, 2), soon = all.filter((c) => c.nextElection > w.day && c.nextElection - w.day <= 180 && big(c)).sort((a, b) => weight(w, b) - weight(w, a)).slice(0, 5).sort((a, b) => a.nextElection - b.nextElection);
  if (done.length) lines.push({ who: 0, to: 1, text: pen.pick(['Hol tartottak választást az elmúlt hetekben?', 'Nézzük a friss választási eredményeket a világból.']), refs: [] });
  for (const c of done) { const g = c.parties.filter((p) => p.inGov && !isResidual(p) && !isRulingBloc(p)); seen.add('c:' + c.id);
    fly(c.id, `Választás · ${short(c.lastElection)}`, `${cap(inCountry(NM(c.id)))} ${onMonthDay(c.lastElection)} szavaztak. ${topText(c)}${g.length > 1 ? ` A kormányt ${g.length} párt adja.` : ''}`, houseGfx(c), []); }
  if (soon.length) { const rows = soon.map((c): [string, string, string] => [NM(c.id), short(c.nextElection), kindName(c)]);
    lines.push({ who: 1, to: 0, text: `A következő hónapokban ${soon.length === 1 ? 'itt' : 'ezekben az országokban'} lesz választás: ${soon.map((c) => `${NM(c.id)}, ${onMonthDay(c.nextElection)}`).join('; ')}.`, g: { k: 'cards', title: 'Közelgő választások', rows }, full: true, refs: soon.map((c) => 'country/' + c.id) }); }
  // fegyveres konfliktusok, majd a világ állapota
  const wars = w.wars.filter((x) => x.intensity > 0); lines.push({ who: 0, to: 1, text: pen.pick(['Mennyire feszült most a nemzetközi helyzet?', 'Milyen a világ közérzete?']), refs: [] });
  for (const x of wars.slice(0, 2)) fly(x.b, `Fegyveres konfliktus · ${ymd(x.since).y} óta`, `${NM(x.a)} és ${NM(x.b)} között ${ymd(x.since).y} óta tart fegyveres konfliktus.`, { k: 'cards', title: 'Fegyveres konfliktus', rows: [['Felek', `${NM(x.a)} – ${NM(x.b)}`, ''], ['Kezdete', fmtDate(x.since), '']] }, [`war/${x.a}-${x.b}`, 'country/' + x.a]);
  lines.push({ who: 1, to: 0, text: `${wars.length ? `Összesen ${wars.length === 1 ? 'egy' : wars.length} fegyveres konfliktust tartunk nyilván.` : 'Államok közötti fegyveres konfliktust jelenleg nem tartunk nyilván.'} A nemzetközi feszültség ${G.tension > 0.6 ? 'magas' : G.tension < 0.3 ? 'alacsony' : 'közepes'}. ${Math.abs(G.energy) < 0.05 ? 'Az energia világpiaci ára a szokásos szinten áll.' : `Az energia világpiaci ára ${pp(G.energy, 0)} százalékkal ${G.energy > 0 ? 'a szokásos szint fölött' : 'a szokásos szint alatt'} van.`} ${G.trade < 0.985 ? 'A világkereskedelem akadozik, ez az exportra épülő gazdaságokat sújtja a leginkább.' : G.cycle < -0.012 ? 'A világgazdaság lassul.' : G.cycle > 0.012 ? 'A világgazdaság lendületben van.' : ''}`, g: { k: 'cards', title: 'A világ állapota', rows: [['Fegyveres konfliktus', String(wars.length), ''], ['Nemzetközi feszültség', num(G.tension * 100, 0), 'pont a százból'], ['Energiaár', `${G.energy >= 0 ? '+' : '−'}${pp(G.energy, 0)}%`, 'a szokásos szinthez képest']] }, full: true, refs: ['global'] });
  // nemzetközi napirend: a napló legfontosabb friss tétele betétben, a folyamatban lévő ügyek táblán (személyek említése nélkül)
  const I = w.intl;
  if (I) {
    const cr = I.crises.filter((x) => !x.end), sa = I.sanctions.filter((x) => !x.ended), di = I.disputes.filter((x) => !x.over && x.st >= 2), told = new Set(pool.map((x) => plain(x.title))), top = I.log.map((x, i) => ({ x, i })).filter(({ x }) => w.day - x.day <= 45 && x.k !== 'summit' && !told.has(x.text)).sort((a, b) => b.x.w - a.x.w || b.x.day - a.x.day).slice(0, 2);
    lines.push({ who: 0, to: 1, text: pen.pick(['Mi van most a nemzetközi napirenden?', 'Milyen ügyek foglalkoztatják a diplomáciát?']), refs: [] });
    for (const { x, i } of top) { const c = x.c?.find((q) => w.countries[q] && q !== w.focus) ?? x.c?.[0], g: Gfx = { k: 'head', topic: 'Nemzetközi napirend', title: x.text, date: fmtDate(x.day) }; if (c && w.countries[c]) fly(c, `Diplomácia · ${short(x.day)}`, `${x.text.replace(/\.$/, '')}.`, g, ['intl/log/' + i]); else lines.push({ who: 1, text: `${x.text.replace(/\.$/, '')}.`, g, refs: ['intl/log/' + i] }); }
    lines.push({ who: 1, to: 0, text: `${top.length ? '' : 'Az elmúlt hetekben nem történt nagyobb fordulat a nemzetközi kapcsolatokban. '}Jelenleg ${sa.length} szankciós rendszer van érvényben, ${di.length ? `${di.length} diplomáciai vita jutott el legalább a nagykövet hazarendeléséig` : 'elmérgesedett diplomáciai vitát nem tartunk nyilván'}${cr.length ? `, a folyamatban lévő gazdasági válságok száma pedig ${cr.length}` : ''}.`, g: { k: 'cards', title: 'Nemzetközi napirend', rows: [['Szankciós rendszer', String(sa.length), 'érvényben'], ['Elmérgesedett vita', String(di.length), ''], ['Gazdasági válság', String(cr.length), 'folyamatban']] }, full: true, refs: ['intl/state'] });
  }
  // hazai vonatkozás: a legfontosabb partnerek növekedése a hazaihoz mérve
  const P = w.countries[n.id].partners.map(([id, s]) => [w.countries[id], s] as const).filter((x) => x[0]).slice(0, 4);
  if (P.length) { const rows: Bar[] = [[here, '#e0b34a', w.countries[n.id].eco.growth], ...P.map(([c]): Bar => [NM(c.id), '#7f8a99', c.eco.growth])], weak = P.filter(([c]) => c.eco.growth < 0.004), unst = P.filter(([c]) => c.stability < 0.4);
    lines.push({ who: 0, to: 1, text: pen.pick(['És mi következik ebből itthon?', 'Mit jelent mindez a hazai gazdaságnak és politikának?']), refs: [] });
    lines.push({ who: 1, to: 0, text: `A hazai kivitel legnagyobb része ezekbe az országokba megy: ${P.map(([c, s]) => `${NM(c.id)}, ${num(s * 100, 0)} százalék`).join('; ')}. ${weak.length ? `${weak.map(([c]) => NM(c.id)).join(' és ')} gazdasága gyenge, ez a hazai exportot is fékezi.` : 'A partnerek gazdasága nő, a külső kereslet támogatja a hazai termelést.'} ${unst.length ? `Politikai bizonytalanság is van: ${unst.map(([c]) => NM(c.id)).join(', ')} kormánya ingatag.` : ''}`, g: { k: 'bars', title: 'Gazdasági növekedés: a fő partnerek és a hazai adat', rows, unit: '%', note: 'éves adat' }, full: true, refs: ['country/' + n.id, ...P.map(([c]) => 'country/' + c.id)] }); }
  lines.push({ who: 0, text: pen.pick(['Köszönöm az összefoglalót. Ez volt a Világtükör, viszontlátásra!', 'Ennyi volt a Világtükör. Köszönöm a figyelmet!']), g: { k: 'title', title: SHOW.world, sub: 'szimulált világ' }, refs: [] });
  return { id: 'world-' + w.day, kind: 'world', title: SHOW.world, day: w.day, set: 'news', cast, lines: tidy(lines), ticker: tickerOf(w), refs: pool.map((x) => x.id) };
}
