/**
 * A Meridián további műsorai és az egységes műsorgenerátor.
 *
 * Mindegyik műsor a szimuláció strukturált adataiból áll össze (idősorok, költségvetés, krónika, a világ országai),
 * és mindegyikben csak a csatorna kitalált munkatársai szólalnak meg:
 *  - Mérleg: gazdasági jelentés a mért mutatókból és a költségvetésből;
 *  - Világtükör: külpolitikai összefoglaló a világ eseményeiből, választásaiból és a partnerországok adataiból;
 *  - Évkönyv: politikai évösszefoglaló a krónikából, a választási jegyzőkönyvekből és az éves idősorokból (review-show.ts);
 *  - Kormány és kinevezések: a krónika, a lezárt kormányok és a mostani kabinet alapján (gov-show.ts). A Világtükör: world-show.ts.
 *
 * A `program()` az egységes belépő: műfaj → kész műsor (vagy null, ha az adott pillanatban nincs miből összeállítani).
 * A műsor mindig a világ pillanatnyi állapotából és a magból következik: ugyanabból az állapotból ugyanaz a műsor készül.
 */
import type { Actor, Country, News, World } from '../world/types.ts';
import { actor, seatsOf } from '../game/context.ts';
import { cap, num, pct } from '../i18n/hungarian.ts';
import { BUDGET_LINES } from '../gov/policies.ts';
import { fmtDate } from '../core/calendar.ts';
import { facts, last, len } from './talk.ts';
import { sampleDay } from '../world/series.ts';
import { analysisProgram, breakingProgram, CHANNEL, debateProgram, type Gfx, hosts, interviewProgram, newsProgram, penOf, pressProgram, seriesGfx, SHOW, tickerOf, type Bar, type Cast, type Line, type Program, type ProgramKind } from './rundown.ts';
import { NM, pp, seriesOf, staff, tidy } from './program-kit.ts';
import { worldProgram } from './world-show.ts';
import { reviewProgram, reviewYear } from './review-show.ts';
import { govProgram } from './gov-show.ts';
export { worldProgram, reviewProgram, reviewYear, govProgram, staff };

/** egy éve és ma: a nem negatív százalékos mutatók párban */
function thenNow(w: World, back: number, span: string): { g: Gfx; full: true } | null {
  const n = w.nation, rows = ([['infl', 'Infláció', '#e76624'], ['rate', 'Alapkamat', '#338ced'], ['unemp', 'Munkanélküliség', '#00a888'], ['deficit', 'Hiány, GDP-arányos', '#d28e05']] as const).map(([k, name, col]): [string, string, number, number] => [name, col, last(n, k, back), last(n, k)]).filter((r) => r[2] >= 0 && r[3] >= 0);
  return back > 2 && rows.length > 1 ? { g: { k: 'cmp', title: 'A gazdaság mutatói akkor és most', a: span, b: 'a legutóbbi mérés', rows, unit: '%' }, full: true } : null;
}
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
  const infl5 = n.series.v.infl?.length ?? 0, two = seriesOf(n, [['infl', 'Infláció', '#e76624'], ['rate', 'Alapkamat', '#338ced']], sampleDay(n, Math.max(0, infl5 - 60)), w.day), gI: Gfx | undefined = two.series.length === 2 ? { k: 'lines', title: 'Infláció és alapkamat', series: two.series, from: two.from, unit: '%', scale: 100, note: 'havi adatok' } : seriesGfx(n, 'infl'), over = e.infl - e.target;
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
  lines.push({ who: 0, to: 1, text: pen.pick(['Mire figyeljünk a következő hónapokban?', 'Mi a legnagyobb kockázat most?']), ...(thenNow(w, b, span) ?? {}) });
  lines.push({ who: 1, to: 0, text: risk.length ? `${risk.length > 1 ? 'A kockázatok' : 'A legfőbb kockázat'}: ${risk.slice(0, 3).join(', ')}. ${pen.pick(['Ezek közül bármelyik gyorsan átírhatja a mostani számokat.', 'Ezeket a mutatókat érdemes hónapról hónapra követni.'])}` : pen.pick(['A mutatók most nem jeleznek komoly feszültséget. A kérdés az, mennyire tartós ez a nyugalom.', 'Nagy egyensúlytalanságot nem látok. A külső környezet változása hozhat fordulatot.']), g: { k: 'cards', title: 'A gazdaság állapota', rows: [['Növekedés', pct(e.growth), 'éves'], ['Infláció', pct(e.infl), `cél: ${pct(e.target)}`], ['Munkanélküliség', pct(e.unemp), ''], ['Hiány', pct(e.deficit), 'a GDP arányában'], ['Államadósság', pct(e.debt, 0), 'a GDP arányában']] } });
  lines.push({ who: 0, text: pen.pick(['Köszönöm az elemzést. Ez volt a Mérleg, viszontlátásra!', 'Ennyi volt a mai Mérleg. Köszönöm a figyelmet!']), g: { k: 'title', title: SHOW.economy, sub: 'szimulált adatok' } });
  return { id: 'eco-' + w.day, kind: 'economy', title: SHOW.economy, day: w.day, set: 'interview', cast, lines: tidy(lines), ticker: tickerOf(w), refs: [] };
}

/** a műfaj leírása a felületnek és a kiadásnak */
export interface Genre { kind: ProgramKind; title: string; about: string; /** csak a csatorna munkatársai szólalnak meg */ staffOnly: boolean }
export const GENRES: Genre[] = [
  { kind: 'news', title: SHOW.news, about: 'Napi híradó a friss hírekből, mért adatokkal.', staffOnly: true },
  { kind: 'breaking', title: SHOW.breaking, about: 'Rendkívüli adás a legsúlyosabb friss hírről.', staffOnly: true },
  { kind: 'economy', title: SHOW.economy, about: 'Gazdasági jelentés: növekedés, árak, munka, költségvetés, partnerek.', staffOnly: true },
  { kind: 'world', title: SHOW.world, about: 'Külpolitikai összefoglaló: hírek, választások, konfliktusok, partnerországok.', staffOnly: true },
  { kind: 'gov', title: SHOW.gov, about: 'Kormányváltás, kinevezések és a kabinet összetétele.', staffOnly: true },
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
    case 'gov': return govProgram(w);
    case 'analysis': return analysisProgram(w);
    case 'review': return reviewProgram(w, o.year);
    case 'press': { const a = lead(w, true); return a ? pressProgram(w, a, topNews(w, 14, 0.3)) : null; }
    case 'interview': { const a = lead(w, false); return a ? interviewProgram(w, a) : null; }
    case 'debate': return w.nation.parties.filter((p) => p.active && (w.nation.support[p.id] ?? 0) > 0.03).length > 1 ? debateProgram(w) : null;
    default: return null;
  }
}
export { CHANNEL };
