/**
 * A Meridián további műsorai és az egységes műsorgenerátor.
 *
 * Mindegyik műsor a szimuláció strukturált adataiból áll össze (idősorok, költségvetés, krónika, a világ országai),
 * és mindegyikben csak a csatorna kitalált munkatársai szólalnak meg:
 *  - Mérleg: gazdasági jelentés a mért mutatókból és a költségvetésből;
 *  - Világtükör: külpolitikai összefoglaló a világ eseményeiből, választásaiból és a partnerországok adataiból;
 *  - Évkönyv: politikai évösszefoglaló a krónikából, a választási jegyzőkönyvekből és az éves idősorokból.
 *
 * A `program()` az egységes belépő: műfaj → kész műsor (vagy null, ha az adott pillanatban nincs miből összeállítani).
 * A műsor mindig a világ pillanatnyi állapotából és a magból következik: ugyanabból az állapotból ugyanaz a műsor készül.
 */
import { isResidual } from '../world/residual.ts';
import type { Actor, Chron, ChronKind, Country, ElectionRecord, Nation, News, World } from '../world/types.ts';
import { Rng, seedState } from '../core/rng.ts';
import { actor, party, seatsOf } from '../game/context.ts';
import { cap, inCountry, num, onDay, pct, the } from '../i18n/hungarian.ts';
import { BUDGET_LINES } from '../gov/policies.ts';
import { fmtDate, HU_MONTHS, dayOf, ymd } from '../core/calendar.ts';
import { makeName, poolOf } from '../actors/names.ts';
import { ROW } from '../world/data.ts';
import { facts, last, len } from './talk.ts';
import { analysisProgram, breakingProgram, CHANNEL, debateProgram, hosts, interviewProgram, newsProgram, penOf, pollGfx, pressProgram, seriesGfx, SHOW, tickerOf, topicName, type Bar, type Cast, type Gfx, type Line, type Program, type ProgramKind } from './rundown.ts';

const tidy = (l: Line[]): Line[] => l.map((x) => ({ ...x, text: x.text.replace(/\s{2,}/g, ' ').trim() })).filter((x) => x.text);
const quoted = (t: string): string => t.replace(/[„”]/g, '');
const first = (t: string, k = 1): string => quoted(t).split(/(?<=[.!?])\s+/).slice(0, k).join(' ');
const NM = (id: string): string => ROW.get(id)?.hu ?? id;
/** a csatorna további állandó, kitalált munkatársa: a neve a világ magjából következik, a többi munkatársétól különbözik */
export function staff(w: World, key: 'gazdasag' | 'kulpolitika', role: string, sex: 0 | 1, age: number): Cast {
  const r = new Rng(seedState(`${w.seed}/tv/staff/${key}`)), H = hosts(w), taken = new Set<string>([...Object.values(H).map((x) => x.name), ...Object.values(w.nation.actors).map((x) => x.name)]);
  return { name: makeName(r, poolOf(w.focus, ROW.get(w.focus)?.sub ?? ''), sex, taken), role, sex, age, look: Math.floor(r.f() * 9000) + 250, host: true };
}
/** az idősor értéke egy adott napon (havi minták) */
const at = (n: Nation, k: string, day: number): number | undefined => { const v = n.series.v[k]; if (!v?.length) return undefined; const i = Math.round((day - n.series.from) / 30.4375); return i < 0 || i >= v.length ? undefined : v[i]; };
const pp = (x: number, d = 1): string => num(Math.abs(x) * 100, d);
/** »2030. április 7-én« és »május 3-án« */
const onDate = (day: number): string => fmtDate(day).replace(/\d+\.$/, onDay(ymd(day).d)), onMonthDay = (day: number): string => { const t = ymd(day); return `${HU_MONTHS[t.m - 1]} ${onDay(t.d)}`; };

/** Mérleg: gazdasági jelentés. A számok a mért idősorokból és az elfogadott költségvetésből származnak. */
export function economyProgram(w: World): Program {
  const n = w.nation, C = w.countries[n.id], e = C.eco, pen = penOf(w, 'eco' + w.day), H = hosts(w), ex = staff(w, 'gazdasag', 'gazdasági elemző', 1, 44), cast: Cast[] = [H.second, ex], lines: Line[] = [];
  const b = Math.min(12, len(n, 'infl') - 1), span = b >= 12 ? 'egy éve' : b >= 2 ? `${b} hónapja` : 'a legutóbbi mérésnél', over1 = b >= 12 ? 'egy év alatt' : b >= 2 ? `${b} hónap alatt` : 'a legutóbbi mérés óta', d = (k: string): number => last(n, k) - last(n, k, Math.max(0, b));
  lines.push({ who: 0, text: pen.pick([`Jó estét kívánok! Ez a Mérleg, a Meridián gazdasági magazinja. ${cap(fmtDate(w.day))} Stúdiónkban ${ex.name} gazdasági elemző.`, `Üdvözlöm önöket! A Mérlegben ma azt nézzük meg, mit mutatnak a gazdaság számai. Vendégem ${ex.name} gazdasági elemző.`]), g: { k: 'title', title: SHOW.economy, sub: fmtDate(w.day) }, to: 1, lower: [H.second.name, 'műsorvezető'] });
  // növekedés
  const gap = e.real / Math.max(1e-9, e.pot) - 1, gG = seriesGfx(n, 'growth');
  lines.push({ who: 0, to: 1, text: pen.pick(['Kezdjük a legfontosabbal: nő-e a gazdaság?', 'Az első kérdés mindig ugyanaz: merre tart a növekedés?']), g: gG });
  lines.push({ who: 1, to: 0, text: `A gazdaság éves növekedése ${pct(e.growth)}. ${b > 0 ? (Math.abs(d('growth')) < 0.003 ? `Ez lényegében megegyezik azzal, amit ${span} mértünk.` : `${cap(span)} ${pct(last(n, 'growth', b))} volt, vagyis a lendület ${d('growth') > 0 ? 'erősödött' : 'gyengült'}.`) : ''} ${gap > 0.012 ? 'A termelés a kapacitások fölött jár, ez túlfűtöttségre utal.' : gap < -0.012 ? 'A gazdaság a lehetőségei alatt teljesít, vannak kihasználatlan kapacitások.' : 'A kibocsátás nagyjából a gazdaság teherbírásának megfelelő szinten áll.'}`, g: gG, full: !!gG, lower: [ex.name, ex.role] });
  // árak és kamat
  const gI = seriesGfx(n, 'infl'), over = e.infl - e.target;
  lines.push({ who: 0, to: 1, text: pen.pick(['És az árak?', 'Mit érzünk ebből a boltban?', 'Nézzük az inflációt.']), g: gI });
  lines.push({ who: 1, to: 0, text: `Az infláció ${pct(e.infl)}, a jegybank célja ${pct(e.target)}. ${Math.abs(over) < 0.006 ? 'Az áremelkedés a cél közelében van.' : over > 0 ? `Ez ${pp(over)} százalékponttal a cél fölött van${over > 0.03 ? ', és ez már a megtakarításokat is érezhetően apasztja' : ''}.` : `Ez ${pp(over)} százalékponttal a cél alatt van.`} Az alapkamat ${pct(e.rate, 2)}${b > 0 && Math.abs(d('rate')) > 0.002 ? `, ${span} ${pct(last(n, 'rate', b), 2)} volt` : ''}. ${e.rate - e.infl > 0.015 ? 'A reálkamat pozitív, a hitel drága, a megtakarítás megéri.' : e.rate - e.infl < -0.005 ? 'A reálkamat negatív: a betét értéke kopik, a hitelfelvétel olcsó.' : 'A kamat nagyjából az infláció szintjén áll.'}`, g: gI, full: !!gI });
  // munka és bér
  const gU = seriesGfx(n, 'unemp'), gW = seriesGfx(n, 'wage'), rw = b > 0 ? last(n, 'wage') / Math.max(1e-9, last(n, 'wage', b)) - 1 : 0;
  lines.push({ who: 0, to: 1, text: pen.pick(['Mi a helyzet a munkahelyekkel és a keresetekkel?', 'Van-e munka, és mit ér a fizetés?']), g: gU });
  lines.push({ who: 1, to: 0, text: `A munkanélküliség ${pct(e.unemp)}${b > 0 && Math.abs(d('unemp')) > 0.002 ? `, ${over1} ${pp(d('unemp'))} százalékponttal ${d('unemp') > 0 ? 'nőtt' : 'csökkent'}` : ''}. ${e.unemp < e.nairu - 0.004 ? 'A munkaerőpiac feszes: a cégek nehezen találnak embert, ez felfelé hajtja a béreket.' : e.unemp > e.nairu + 0.008 ? 'Ez több annál, amit a gazdaság szerkezete indokol, vagyis van szabad munkaerő.' : 'Ez a gazdaság szerkezetének megfelelő szint.'} ${b > 0 ? `A reálbér ${over1} ${Math.abs(rw) < 0.004 ? 'lényegében nem változott' : `${pp(rw)} százalékkal ${rw > 0 ? 'nőtt' : 'csökkent'}`}.` : ''}`, g: gW ?? gU, full: !!(gW ?? gU) });
  // államháztartás
  const B = n.budget, top = Object.entries(B?.spend ?? {}).sort((x, y) => y[1] - x[1]).slice(0, 4), gD = seriesGfx(n, 'debt');
  lines.push({ who: 0, to: 1, text: pen.pick(['Hogyan áll az államkassza?', 'Beszéljünk a költségvetésről és az adósságról.']), g: top.length ? { k: 'cards', title: `A ${B!.year}. évi költségvetés legnagyobb tételei`, rows: top.slice(0, 3).map(([k, v]) => [BUDGET_LINES[k]?.name ?? k, `${num(v, 1)}%`, 'a GDP arányában']) } : gD });
  lines.push({ who: 1, to: 0, text: `Az államháztartás hiánya a GDP ${pct(e.deficit)}-a, az államadósság ${pct(e.debt, 0)}. ${e.deficit > 0.045 ? 'A hiány magas, ezt tartósan csak újabb adósságból lehet fedezni.' : e.deficit < 0.02 ? 'A hiány alacsony, a költségvetésnek van mozgástere.' : 'A hiány a szokásos sávban van.'} A kamatkiadás a GDP ${pct(e.interest)}-át viszi el${e.interest > 0.045 ? ', ez már az oktatásra vagy az egészségügyre szánt összegekkel vetekszik' : ''}. ${B ? (B.adopted ? `A ${B.year}. évi költségvetést a parlament elfogadta${top[0] ? `, a legnagyobb tétel: ${(BUDGET_LINES[top[0][0]]?.name ?? top[0][0]).toLowerCase()}` : ''}.` : `A ${B.year}. évi költségvetést a parlament még nem fogadta el.`) : ''}`, g: gD, full: !!gD });
  // háztartások: megélhetés, lakhatás, energia
  const fl = [...facts(w, 'living'), ...facts(w, 'housing'), ...facts(w, 'energy')].filter((x) => !/^az infláció/.test(x.text)), fg = fl.find((x) => x.series && len(n, x.series) > 3);
  if (fl.length) { lines.push({ who: 0, to: 1, text: pen.pick(['És mit lát mindebből egy átlagos háztartás?', 'Fordítsuk le ezt a családi kassza nyelvére.']) }); lines.push({ who: 1, to: 0, text: `${cap(fl.slice(0, 3).map((x) => x.text).join('; '))}.`, g: fg ? seriesGfx(n, fg.series!) : undefined, full: !!fg }); }
  // nemzetközi összevetés: a legfontosabb kereskedelmi partnerek
  const P = C.partners.map(([id]) => w.countries[id]).filter((c): c is Country => !!c).slice(0, 4), rows: Bar[] = [[NM(n.id), '#e0b34a', e.growth], ...P.map((c): Bar => [NM(c.id), '#7f8a99', c.eco.growth])];
  if (P.length) { const avg = P.reduce((a, c) => a + c.eco.growth, 0) / P.length, main = P[0];
    lines.push({ who: 0, to: 1, text: pen.pick(['Hogyan állunk a partnereinkhez képest?', 'Nézzünk ki a határokon túlra is.']), g: { k: 'bars', title: 'Gazdasági növekedés, éves', rows, unit: '%', note: 'A legfontosabb kereskedelmi partnerek (szimulált adatok)' } });
    lines.push({ who: 1, to: 0, text: `A legfontosabb kereskedelmi partnerek átlagos növekedése ${pct(avg)}, a hazai ${pct(e.growth)}. ${e.growth - avg > 0.006 ? 'A hazai gazdaság gyorsabban bővül a partnereknél.' : e.growth - avg < -0.006 ? 'A hazai gazdaság lemarad a partnerek mögött.' : 'A hazai ütem együtt mozog a partnerekével.'} A legnagyobb partner, ${NM(main.id)} gazdasága ${main.eco.growth < 0 ? `${pp(main.eco.growth)} százalékkal zsugorodik, ez a kivitelt is visszafogja` : `${pp(main.eco.growth)} százalékkal nő`}. Az export a GDP ${pct(e.expo, 0)}-a, ezért a külső kereslet közvetlenül hat a hazai termelésre.`, g: { k: 'bars', title: 'Gazdasági növekedés, éves', rows, unit: '%', note: 'A legfontosabb kereskedelmi partnerek (szimulált adatok)' }, full: true }); }
  // kockázatok: a mért állapotból
  const risk: string[] = [];
  if (over > 0.02) risk.push('a cél fölött ragadt infláció');
  if (e.deficit > 0.045) risk.push('a magas költségvetési hiány');
  if (e.debt > 0.9) risk.push('a magas államadósság');
  if (e.premium > 0.02) risk.push('a megemelkedett kockázati felár');
  if (w.global.energy > 0.15) risk.push('a drága energia');
  if (w.global.tension > 0.55) risk.push('a feszült nemzetközi helyzet');
  if (e.confidence < 0.42) risk.push('a gyenge üzleti és fogyasztói bizalom');
  if (e.growth < 0.003) risk.push('a megtorpant növekedés');
  lines.push({ who: 0, to: 1, text: pen.pick(['Mire figyeljünk a következő hónapokban?', 'Mi a legnagyobb kockázat most?']) });
  lines.push({ who: 1, to: 0, text: risk.length ? `${risk.length > 1 ? 'A kockázatok' : 'A legfőbb kockázat'}: ${risk.slice(0, 3).join(', ')}. ${pen.pick(['Ezek közül bármelyik gyorsan átírhatja a mostani számokat.', 'Ezeket a mutatókat érdemes hónapról hónapra követni.'])}` : pen.pick(['A mutatók most nem jeleznek komoly feszültséget. A kérdés az, mennyire tartós ez a nyugalom.', 'Nagy egyensúlytalanságot nem látok. A külső környezet változása hozhat fordulatot.']), g: { k: 'cards', title: 'A gazdaság állapota', rows: [['Növekedés', pct(e.growth), 'éves'], ['Infláció', pct(e.infl), `cél: ${pct(e.target)}`], ['Munkanélküliség', pct(e.unemp), ''], ['Hiány', pct(e.deficit), 'a GDP arányában'], ['Államadósság', pct(e.debt, 0), 'a GDP arányában']] } });
  lines.push({ who: 0, text: pen.pick(['Köszönöm az elemzést. Ez volt a Mérleg, viszontlátásra!', 'Ennyi volt a mai Mérleg. Köszönöm a figyelmet!']), g: { k: 'title', title: SHOW.economy, sub: 'szimulált adatok' } });
  return { id: 'eco-' + w.day, kind: 'economy', title: SHOW.economy, day: w.day, set: 'interview', cast, lines: tidy(lines), ticker: tickerOf(w), refs: [] };
}

const kindName = (c: Country): string => (c.inst.system === 'presidential' ? 'elnökválasztás és törvényhozási választás' : 'parlamenti választás');
/** egy ország súlya a hazai nézőnek: gazdasági méret, szomszédság, kereskedelmi kapcsolat */
const weight = (w: World, c: Country): number => Math.log(1 + c.eco.gdp / 60) * 0.06 + (w.countries[w.focus].partners.find((p) => p[0] === c.id)?.[1] ?? 0) * 2 + (c.orgs.includes('EU') && w.countries[w.focus].orgs.includes('EU') ? 0.08 : 0);

/** Világtükör: külpolitikai összefoglaló a világ szimulált eseményeiből. */
export function worldProgram(w: World, days = 120): Program {
  const n = w.nation, pen = penOf(w, 'world' + w.day), H = hosts(w), ed = staff(w, 'kulpolitika', 'külpolitikai szerkesztő', 0, 49), cast: Cast[] = [H.anchor, ed], lines: Line[] = [];
  lines.push({ who: 0, text: pen.pick([`Jó estét kívánok! Ez a Világtükör, a Meridián külpolitikai összefoglalója. Velem van ${ed.name} külpolitikai szerkesztő.`, `Üdvözlöm önöket! A Világtükörben az elmúlt hetek nemzetközi eseményeit tekintjük át. Stúdiónkban ${ed.name} külpolitikai szerkesztő.`]), g: { k: 'title', title: SHOW.world, sub: fmtDate(w.day) }, to: 1, lower: [H.anchor.name, 'műsorvezető'] });
  // a legfontosabb külföldi hírek
  const seen = new Set<string>(), pool = n.news.filter((x) => (x.topic === 'world' || x.topic === 'diplomacy') && w.day - x.day <= days && !/: Egyéb az élen/.test(x.title)).sort((a, b) => b.w - a.w || b.day - a.day).filter((x) => { const k = x.thread ?? x.title.slice(0, 24); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 4), refs = pool.map((x) => x.id);
  pool.forEach((x, i) => { const head: Gfx = { k: 'head', topic: topicName(x.topic), title: x.title, date: fmtDate(x.day), no: i + 1 }; lines.push({ who: i % 2 ? 0 : 1, to: i % 2 ? 1 : 0, text: `${i === 0 ? pen.pick(['A legfontosabb hír. ', 'Kezdjük ezzel. ']) : pen.pick(['', 'Egy másik ügy. ', 'Folytassuk. '])}${quoted(x.title)}. ${first(x.body, 2)}`, g: head, lower: i === 0 ? [ed.name, ed.role] : undefined }); });
  if (!pool.length) lines.push({ who: 1, to: 0, text: 'Az elmúlt hónapokban nem történt olyan nemzetközi esemény, amely a hazai politikára közvetlenül hatott volna.', lower: [ed.name, ed.role] });
  // választások a világban: a közelmúlt és a következő hetek
  const all = Object.values(w.countries).filter((c) => c.id !== w.focus && c.inst.system !== 'oneparty' && c.inst.system !== 'absolute'), big = (c: Country): boolean => weight(w, c) > 0.11;
  const topOf = (c: Country) => [...c.parties].sort((a, b) => b.seats - a.seats).find((p) => p.documented && !isResidual(p)), seatsAll = (c: Country): number => c.parties.reduce((a, p) => a + p.seats, 0);
  const done = all.filter((c) => w.day - c.lastElection >= 0 && w.day - c.lastElection <= days && big(c)).sort((a, b) => weight(w, b) - weight(w, a)).slice(0, 4), soon = all.filter((c) => c.nextElection > w.day && c.nextElection - w.day <= 180 && big(c)).sort((a, b) => weight(w, b) - weight(w, a)).slice(0, 5).sort((a, b) => a.nextElection - b.nextElection);
  if (done.length) { const rows = done.map((c): [string, string, string] => [NM(c.id), topOf(c)?.short ?? 'nincs egyértelmű első', fmtDate(c.lastElection, 'hu', true)]);
    lines.push({ who: 0, to: 1, text: pen.pick(['Hol tartottak választást az elmúlt hetekben?', 'Nézzük a friss választási eredményeket a világból.']), g: { k: 'cards', title: 'Választások a világban', rows } });
    lines.push({ who: 1, to: 0, text: done.map((c) => { const o = topOf(c), tot = seatsAll(c), g = c.parties.filter((p) => p.inGov); return `${cap(inCountry(NM(c.id)))} ${onMonthDay(c.lastElection)} szavaztak: ${o ? `a legerősebb párt ${o.short}, ${o.seats} hellyel ${the(String(tot))} ${tot} közül` : 'egyik nagy párt sem került egyértelműen az élre'}${g.length > 1 ? `, a kormányt ${g.length} párt adja` : ''}.`; }).join(' '), g: { k: 'cards', title: 'Választások a világban', rows }, full: true }); }
  if (soon.length) { const rows = soon.map((c): [string, string, string] => [NM(c.id), fmtDate(c.nextElection, 'hu', true), kindName(c)]);
    lines.push({ who: 1, to: 0, text: `A következő hónapokban ${soon.length === 1 ? 'itt' : 'ezekben az országokban'} lesz választás: ${soon.map((c) => `${NM(c.id)} (${fmtDate(c.nextElection).replace(/\.$/, '')})`).join(', ')}.`, g: { k: 'cards', title: 'Közelgő választások', rows } }); }
  // fegyveres konfliktusok és a világ állapota
  const wars = w.wars.filter((x) => x.intensity > 0), G = w.global;
  lines.push({ who: 0, to: 1, text: pen.pick(['Mennyire feszült most a nemzetközi helyzet?', 'Milyen a világ közérzete?']) });
  lines.push({ who: 1, to: 0, text: `${wars.length ? `Jelenleg ${wars.length} fegyveres konfliktust tartunk nyilván: ${wars.slice(0, 3).map((x) => `${NM(x.a)} és ${NM(x.b)} között ${ymd(x.since).y} óta`).join('; ')}.` : 'Államok közötti fegyveres konfliktust jelenleg nem tartunk nyilván.'} A nemzetközi feszültség mutatója ${num(G.tension * 100, 0)} pont a százból${G.tension > 0.6 ? ', ez magas' : G.tension < 0.3 ? ', ez alacsony' : ''}. ${Math.abs(G.energy) < 0.05 ? 'Az energia világpiaci ára a szokásos szinten áll.' : `Az energia világpiaci ára ${pp(G.energy, 0)} százalékkal ${G.energy > 0 ? 'a szokásos szint fölött' : 'a szokásos szint alatt'} van.`} ${G.trade < 0.985 ? 'A világkereskedelem akadozik, ez az exportra épülő gazdaságokat sújtja a leginkább.' : G.cycle < -0.012 ? 'A világgazdaság lassul.' : G.cycle > 0.012 ? 'A világgazdaság lendületben van.' : ''}`, g: { k: 'cards', title: 'A világ állapota', rows: [['Fegyveres konfliktus', String(wars.length), ''], ['Nemzetközi feszültség', num(G.tension * 100, 0), 'pont a százból'], ['Energiaár', `${G.energy >= 0 ? '+' : '−'}${pp(G.energy, 0)}%`, 'a szokásos szinthez képest']] } });
  // nemzetközi napirend: szankciók, viták, válságok, a legutóbbi hetek fejleményei (országokról és szervezetekről, személyek említése nélkül)
  const I = w.intl;
  if (I) {
    const cr = I.crises.filter((x) => !x.end), sa = I.sanctions.filter((x) => !x.ended), di = I.disputes.filter((x) => !x.over && x.st >= 2), top = I.log.filter((x) => w.day - x.day <= 45 && x.k !== 'summit').sort((x, y) => y.w - x.w || y.day - x.day).slice(0, 3);
    lines.push({ who: 0, to: 1, text: pen.pick(['Mi van most a nemzetközi napirenden?', 'Milyen ügyek foglalkoztatják a diplomáciát?']) });
    lines.push({ who: 1, to: 0, text: `${top.length ? `Az elmúlt hetek fontosabb fejleményei: ${top.map((x) => x.text).join('; ')}.` : 'Az elmúlt hetekben nem történt nagyobb fordulat a nemzetközi kapcsolatokban.'} Jelenleg ${sa.length} szankciós rendszer van érvényben, ${di.length ? `${di.length} diplomáciai vita jutott el legalább a nagykövet hazarendeléséig` : 'elmérgesedett diplomáciai vitát nem tartunk nyilván'}${cr.length ? `, a folyamatban lévő gazdasági válságok száma pedig ${cr.length}` : ''}.`, g: { k: 'cards', title: 'Nemzetközi napirend', rows: [['Szankciós rendszer', String(sa.length), 'érvényben'], ['Elmérgesedett vita', String(di.length), ''], ['Gazdasági válság', String(cr.length), 'folyamatban']] } });
  }
  // hazai vonatkozás: a legfontosabb partnerek
  const P = w.countries[n.id].partners.map(([id, s]) => [w.countries[id], s] as const).filter((x) => x[0]).slice(0, 4);
  if (P.length) { const rows: Bar[] = P.map(([c]): Bar => [NM(c.id), '#7f8a99', c.eco.growth]), weak = P.filter(([c]) => c.eco.growth < 0.004), unst = P.filter(([c]) => c.stability < 0.4);
    lines.push({ who: 0, to: 1, text: pen.pick(['És mi következik ebből itthon?', 'Mit jelent mindez a hazai gazdaságnak és politikának?']) });
    lines.push({ who: 1, to: 0, text: `A hazai kivitel legnagyobb része ezekbe az országokba megy: ${P.map(([c, s]) => `${NM(c.id)} (${num(s * 100, 0)} százalék)`).join(', ')}. ${weak.length ? `${weak.map(([c]) => NM(c.id)).join(' és ')} gazdasága gyenge, ez a hazai exportot is fékezi.` : 'A partnerek gazdasága nő, a külső kereslet támogatja a hazai termelést.'} ${unst.length ? `Politikai bizonytalanság is van: ${unst.map(([c]) => NM(c.id)).join(', ')} kormánya ingatag.` : ''}`, g: { k: 'bars', title: 'A fő partnerek gazdasági növekedése', rows, unit: '%', note: 'Szimulált adatok' }, full: true }); }
  lines.push({ who: 0, text: pen.pick(['Köszönöm az összefoglalót. Ez volt a Világtükör, viszontlátásra!', 'Ennyi volt a Világtükör. Köszönöm a figyelmet!']), g: { k: 'title', title: SHOW.world, sub: 'szimulált világ' } });
  return { id: 'world-' + w.day, kind: 'world', title: SHOW.world, day: w.day, set: 'news', cast, lines: tidy(lines), ticker: tickerOf(w), refs };
}

const SIM = /\s*\(Szimulált esemény\.\)\s*/g, spoken = (x: Chron): string => x.text.replace(SIM, ' ').trim().replace(/[.]$/, '');
const GROUP: [string, ChronKind[]][] = [['Választás', ['election', 'snap', 'byelection']], ['Kormány', ['gov', 'govfall', 'confidence', 'pm', 'coalition', 'minister', 'reshuffle', 'head']], ['Pártok', ['leader', 'founded', 'split', 'merged', 'dissolved', 'defect', 'generation']]];
/** az az év, amelyről évösszefoglaló készíthető: december közepétől a folyó év, egyébként az előző */
export const reviewYear = (w: World): number => { const t = ymd(w.day); return t.m === 12 && t.d >= 15 ? t.y : t.y - 1; };

/** Évkönyv: politikai évösszefoglaló a krónikából, a választási jegyzőkönyvekből és az idősorokból. */
export function reviewProgram(w: World, year = reviewYear(w)): Program | null {
  const n = w.nation, from = dayOf(year, 1, 1), to = dayOf(year + 1, 1, 1) - 1, ch = (n.chron ?? []).filter((x) => x.day >= from && x.day <= to); if (from < w.start - 366 && !ch.length) return null;
  const pen = penOf(w, 'review' + year), H = hosts(w), cast: Cast[] = [H.anchor, H.analyst], lines: Line[] = [], of = (...k: ChronKind[]): Chron[] => ch.filter((x) => k.includes(x.kind)), end = Math.min(to, w.day);
  const counts = GROUP.map(([name, kinds]): [string, string, string] => [name, String(of(...kinds).length), 'esemény']);
  lines.push({ who: 0, text: pen.pick([`Jó estét kívánok! Ez az Évkönyv: visszatekintünk ${year} politikai évére. Velem van ${H.analyst.name} politikai elemző.`, `Üdvözlöm önöket! Az Évkönyvben ${year} legfontosabb politikai fordulatait vesszük sorra, ${H.analyst.name} politikai elemzővel.`]), g: { k: 'title', title: `${SHOW.review} ${year}`, sub: 'a szimulált év eseményei' }, to: 1, lower: [H.anchor.name, 'műsorvezető'] });
  lines.push({ who: 1, to: 0, text: ch.length ? `${year} krónikájában ${ch.length} politikai esemény szerepel: ${counts.filter((c) => +c[1] > 0).map((c) => `${c[1]} a ${c[0] === 'Választás' ? 'választásokhoz' : c[0] === 'Kormány' ? 'kormányhoz' : 'pártokhoz'}`).join(', ')} kötődik.` : `${year} csendes év volt: a krónika egyetlen jelentős politikai fordulatot sem jegyzett fel.`, g: { k: 'cards', title: `${year} számokban`, rows: counts }, lower: [H.analyst.name, 'politikai elemző'] });
  // választások
  const els = n.elections.filter((x) => x.simulated && x.day >= from && x.day <= to), parl = els.filter((x): x is ElectionRecord => x.kind === 'parliament');
  for (const e of parl.slice(0, 2)) { const o = Object.entries(e.seats).sort((a, b) => b[1] - a[1]), tot = o.reduce((a, x) => a + x[1], 0), nm = (id: string): string => party(n, id)?.short ?? id, snap = of('snap').some((x) => e.day - x.day >= 0 && e.day - x.day < 200), rows = o.filter((x) => x[1] > 0).map(([id, k]): [string, string, number] => [nm(id), party(n, id)?.color ?? '#8a8a8a', k]);
    lines.push({ who: 0, to: 1, text: `${snap ? 'Előrehozott' : 'Országgyűlési'} választást tartottak ${onDate(e.day)}.`, g: { k: 'seats', title: `Választás, ${fmtDate(e.day)}`, rows, total: tot, maj: Math.floor(tot / 2) + 1, note: `részvétel: ${pct(e.turnout)} · szimulált eredmény` } });
    lines.push({ who: 1, to: 0, text: `A legtöbb mandátumot ez a párt szerezte: ${nm(o[0][0])}, ${o[0][1]} helyet a ${tot} közül${o[0][1] * 3 >= tot * 2 ? ', ez kétharmados többség' : o[0][1] * 2 > tot ? ', ez önálló többség' : ', ez nem elég az önálló kormányzáshoz'}. ${o[1] ? `A második ${nm(o[1][0])} lett ${o[1][1]} mandátummal.` : ''} A részvétel ${pct(e.turnout)} volt. ${o.filter((x) => x[1] > 0).length} párt jutott be a parlamentbe.`, g: { k: 'seats', title: `Választás, ${fmtDate(e.day)}`, rows, total: tot, maj: Math.floor(tot / 2) + 1, note: `részvétel: ${pct(e.turnout)} · szimulált eredmény` }, full: true }); }
  const loc = els.find((x) => x.kind === 'local'), ep = els.find((x) => x.kind === 'ep'), by = of('byelection');
  if (loc || ep || by.length) lines.push({ who: 1, to: 0, text: [loc ? `Önkormányzati választást tartottak ${onDate(loc.day)}, a részvétel ${pct(loc.turnout)} volt.` : '', ep ? `Európai parlamenti választás is volt, ${pct(ep.turnout)} részvétellel.` : '', by.length ? `Időközi választást ${by.length} körzetben tartottak${by.filter((x) => /elhódította/.test(x.text)).length ? `, ${by.filter((x) => /elhódította/.test(x.text)).length} helyen más párt jelöltje nyert, mint korábban` : ', mindenütt a korábbi párt jelöltje nyert'}.` : ''].filter(Boolean).join(' '), g: by.length ? { k: 'cards', title: 'Időközi választások', rows: by.slice(0, 3).map((x): [string, string, string] => [fmtDate(x.day, 'hu', true), spoken(x).replace(/^Időközi választás, /, ''), '']) } : undefined });
  // kormány
  const gv = of('gov', 'govfall', 'confidence', 'pm', 'coalition', 'reshuffle', 'head'), mins = of('minister');
  if (gv.length || mins.length) { lines.push({ who: 0, to: 1, text: pen.pick(['Mi történt a kormány körül?', 'Nézzük a kormányzat évét.']), g: gv.length ? { k: 'cards', title: 'A kormány éve', rows: gv.slice(0, 3).map((x): [string, string, string] => [fmtDate(x.day, 'hu', true), spoken(x), '']) } : undefined });
    lines.push({ who: 1, to: 0, text: `${gv.slice(0, 4).map((x) => `${cap(onMonthDay(x.day))}: ${spoken(x)}.`).join(' ')} ${mins.length ? `Az év során ${mins.length} miniszteri poszton történt csere.` : ''} ${of('govfall').length ? 'Kormánybukás is volt, ez ritka és súlyos fordulat.' : of('gov').length > 1 ? 'Egy éven belül több kormány alakult, ez instabil időszakra utal.' : !of('gov').length ? 'A kormány összetétele alapjaiban nem változott.' : ''}`, g: gv.length ? { k: 'cards', title: 'A kormány éve', rows: gv.slice(0, 3).map((x): [string, string, string] => [fmtDate(x.day, 'hu', true), spoken(x), '']) } : undefined }); }
  // pártrendszer
  const ps = of('founded', 'split', 'merged', 'dissolved', 'leader', 'generation'), df = of('defect');
  if (ps.length || df.length) { lines.push({ who: 0, to: 1, text: pen.pick(['És a pártok világa?', 'Hogyan alakult át a pártrendszer?']) });
    lines.push({ who: 1, to: 0, text: `${ps.slice(0, 4).map((x) => `${spoken(x)}.`).join(' ')} ${df.length ? `${df.length === 1 ? 'Egy képviselő' : `${df.length} alkalommal képviselő`} váltott frakciót.` : ''} ${of('founded', 'split').length && of('dissolved', 'merged').length ? 'Egyszerre születtek és tűntek el pártok: a pártrendszer mozgásban van.' : of('split').length ? 'A szakadás mindig a belső viták jele.' : of('dissolved', 'merged').length ? 'A kisebb pártok tere szűkült.' : ''}`, g: ps.length ? { k: 'cards', title: 'Pártok', rows: ps.slice(0, 3).map((x): [string, string, string] => [fmtDate(x.day, 'hu', true), spoken(x), '']) } : undefined }); }
  // a pártok támogatottsága az év elején és végén
  const mv = n.parties.map((p) => ({ p, a: at(n, 'p:' + p.id, from), b: at(n, 'p:' + p.id, end) })).filter((x): x is { p: typeof x.p; a: number; b: number } => x.a !== undefined && x.b !== undefined && Math.max(x.a, x.b) > 0.02).sort((x, y) => y.b - x.b);
  if (mv.length > 1) { const up = [...mv].sort((x, y) => y.b - y.a - (x.b - x.a))[0], dn = [...mv].sort((x, y) => x.b - x.a - (y.b - y.a))[0], rows: Bar[] = mv.slice(0, 6).map((x): Bar => [x.p.short, x.p.color, x.b, x.b - x.a]);
    lines.push({ who: 0, to: 1, text: pen.pick(['Ki erősödött és ki gyengült az év során?', 'Hogyan mozdult a pártok támogatottsága?']), g: { k: 'bars', title: `Támogatottság ${year} végén`, rows, unit: '%', note: `változás ${year} eleje óta · szimulált adatok` } });
    lines.push({ who: 1, to: 0, text: `${up.b - up.a > 0.01 ? `A legtöbbet ez a párt erősödött: ${up.p.short}, ${pp(up.b - up.a)} százalékponttal, ${pct(up.b)}-ra.` : 'Egyik párt sem erősödött számottevően.'} ${dn.b - dn.a < -0.01 ? `A legnagyobb vesztes ${dn.p.short}: ${pp(dn.b - dn.a)} százalékpontot veszített, és ${pct(dn.b)}-on áll.` : 'Komoly visszaesést egyik pártnál sem mértünk.'} Az év végén az élen ${mv[0].p.short} áll ${pct(mv[0].b)}-kal.`, g: { k: 'bars', title: `Támogatottság ${year} végén`, rows, unit: '%', note: `változás ${year} eleje óta · szimulált adatok` }, full: true }); }
  // a gazdaság és a közhangulat éve
  const ec = (k: string): [number, number] | null => { const a = at(n, k, from), b = at(n, k, end); return a === undefined || b === undefined ? null : [a, b]; }, g1 = ec('growth'), i1 = ec('infl'), u1 = ec('unemp'), a1 = ec('approval');
  if (g1 && i1 && u1) { lines.push({ who: 0, to: 1, text: pen.pick(['Milyen éve volt a gazdaságnak?', 'És a gazdaság?']), g: seriesGfx(n, 'growth') });
    lines.push({ who: 1, to: 0, text: `A növekedés az év elején ${pct(g1[0])}, a végén ${pct(g1[1])} volt. Az infláció ${pct(i1[0])}-ról ${pct(i1[1])}-ra ${i1[1] > i1[0] + 0.002 ? 'emelkedett' : i1[1] < i1[0] - 0.002 ? 'mérséklődött' : 'változott, vagyis lényegében egy helyben maradt'}, a munkanélküliség ${pct(u1[0])}-ról ${pct(u1[1])}-ra ${u1[1] > u1[0] + 0.002 ? 'nőtt' : u1[1] < u1[0] - 0.002 ? 'csökkent' : 'módosult'}. ${a1 ? `A kormány elfogadottsága ${num(a1[0], 0)} százalékról ${num(a1[1], 0)} százalékra ${a1[1] > a1[0] + 1 ? 'javult' : a1[1] < a1[0] - 1 ? 'romlott' : 'változott'}.` : ''}`, g: { k: 'cards', title: `${year} gazdasága`, rows: [['Növekedés', pct(g1[1]), `év elején: ${pct(g1[0])}`], ['Infláció', pct(i1[1]), `év elején: ${pct(i1[0])}`], ['Munkanélküliség', pct(u1[1]), `év elején: ${pct(u1[0])}`]] }, full: true }); }
  // mérleg és kitekintés
  const calm = !of('gov', 'govfall', 'snap', 'split', 'merged', 'dissolved', 'founded').length, C = w.countries[n.id], nx = C.nextElection;
  lines.push({ who: 0, to: 1, text: pen.pick(['Hogyan foglalná össze egy mondatban az évet?', 'Mi marad meg ebből az évből?']) });
  lines.push({ who: 1, to: 0, text: `${parl.length ? 'A választás éve volt: a szavazók újraosztották a lapokat.' : of('govfall', 'snap').length ? 'A válság éve volt: a kormányzás alapjai rendültek meg.' : of('split', 'founded', 'merged', 'dissolved').length ? 'Az átrendeződés éve volt: a pártrendszer térképe változott meg.' : calm ? 'A folytonosság éve volt, nagy politikai törés nélkül.' : 'A lassú elmozdulások éve volt.'} ${nx > w.day ? `A következő országgyűlési választásig ${nx - w.day} nap van hátra.` : ''}`, g: pollGfx(n) ?? undefined });
  lines.push({ who: 0, text: pen.pick([`Ez volt az Évkönyv, ${year} összefoglalója. Köszönöm a figyelmet, viszontlátásra!`, 'Köszönöm az elemzést, önöknek pedig a figyelmet. Viszontlátásra!']), g: { k: 'title', title: `${SHOW.review} ${year}`, sub: 'szimulált események' } });
  return { id: 'review-' + year, kind: 'review', title: `${SHOW.review} ${year}`, day: Math.min(w.day, to), set: 'interview', cast, lines: tidy(lines), ticker: tickerOf(w), refs: [] };
}

/** a műfaj leírása a felületnek és a kiadásnak */
export interface Genre { kind: ProgramKind; title: string; about: string; /** csak a csatorna munkatársai szólalnak meg */ staffOnly: boolean }
export const GENRES: Genre[] = [
  { kind: 'news', title: SHOW.news, about: 'Napi híradó a friss hírekből, mért adatokkal.', staffOnly: true },
  { kind: 'breaking', title: SHOW.breaking, about: 'Rendkívüli adás a legsúlyosabb friss hírről.', staffOnly: true },
  { kind: 'economy', title: SHOW.economy, about: 'Gazdasági jelentés: növekedés, árak, munka, költségvetés, partnerek.', staffOnly: true },
  { kind: 'world', title: SHOW.world, about: 'Külpolitikai összefoglaló: hírek, választások, konfliktusok, partnerországok.', staffOnly: true },
  { kind: 'analysis', title: SHOW.analysis, about: 'Elemző műsor a parlament, a közhangulat és a fő ügyek állásáról.', staffOnly: true },
  { kind: 'review', title: SHOW.review, about: 'Politikai évösszefoglaló a krónikából.', staffOnly: true },
  { kind: 'press', title: SHOW.press, about: 'Sajtótájékoztató a kormányfő (valós személynél a szóvivő) részvételével.', staffOnly: false },
  { kind: 'interview', title: SHOW.interview, about: 'Stúdióbeszélgetés a legnagyobb ellenzéki párt vezetőjével (valós személynél a szóvivővel).', staffOnly: false },
  { kind: 'debate', title: SHOW.debate, about: 'A pártok vitája a választók legfontosabb ügyeiről.', staffOnly: false },
];
const lead = (w: World, gov: boolean): Actor | undefined => { const n = w.nation, G = n.government; if (gov && G) return actor(n, G.pm); return n.parties.filter((p) => p.active && p.leader && (!G || !G.parties.includes(p.id))).sort((a, b) => seatsOf(n, b.id) - seatsOf(n, a.id) || (n.support[b.id] ?? 0) - (n.support[a.id] ?? 0)).map((p) => actor(n, p.leader)).find((a) => a) ?? (G ? actor(n, G.pm) : undefined); };
const topNews = (w: World, days: number, min: number): News | undefined => [...w.nation.news].filter((x) => w.day - x.day <= days && x.w >= min).sort((a, b) => b.w - a.w || b.day - a.day)[0];
/**
 * Egységes műsorgenerátor: a megadott műfajú műsort a világ pillanatnyi állapotából állítja össze.
 * null, ha most nincs miből (például nincs elég súlyos hír rendkívüli adáshoz, vagy nincs lezárt év az évösszefoglalóhoz).
 */
export function program(w: World, kind: ProgramKind, o: { year?: number; before?: Iterable<string> } = {}): Program | null {
  switch (kind) {
    case 'news': return newsProgram(w, o.before ?? []);
    case 'breaking': { const x = topNews(w, 10, 0.5); return x ? breakingProgram(w, x) : null; }
    case 'economy': return economyProgram(w);
    case 'world': return worldProgram(w);
    case 'analysis': return analysisProgram(w);
    case 'review': return reviewProgram(w, o.year);
    case 'press': { const a = lead(w, true); return a ? pressProgram(w, a, topNews(w, 14, 0.3)) : null; }
    case 'interview': { const a = lead(w, false); return a ? interviewProgram(w, a) : null; }
    case 'debate': return w.nation.parties.filter((p) => p.active && (w.nation.support[p.id] ?? 0) > 0.03).length > 1 ? debateProgram(w) : null;
    default: return null;
  }
}
export { CHANNEL };
