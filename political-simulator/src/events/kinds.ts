/** Szálfajták. A gyakoriságok évi várható értékek; a kiváltó feltételek a szimuláció valódi állapotváltozói. */
import { isResidual, partyless } from '../world/residual.ts';
import { permeability } from '../polity/renewal.ts';
import { noContest } from '../polity/regime.ts';
import { HOME } from '../world/known.ts';
import type { Actor, Effect, IssueId, Nation, Option, Party, Trait, World } from '../world/types.ts';
import { appr, capital, cost, foreign, issue, mem, pty, rel, resign, shock, support, thread } from './apply.ts';
import { ask, gov, inst, mainParty, opposition, pickActor, pickRegion, press, region, season, startThread, tell, type Ctx, type Kind } from './threads.ts';
import { actor, addShock, because, forget, inGov, isPlayerParty, mediaPush, party, politicians, relKey, remember, seatsOf, shiftSupport, unseatParty, whyOf } from '../game/context.ts';
import { at, cap, from, rag, the } from './text.ts';
import { TheW } from '../i18n/hungarian.ts';
import { inCountry, num, pct, theCountry, theW, withCountry } from '../i18n/hungarian.ts';
import { clamp, clamp01, dexp, dlog } from '../core/dmath.ts';
import { ROW, COUNTRIES } from '../world/data.ts';
import { distKm } from '../world/build.ts';
import { relate, createActor } from '../actors/create.ts';
import { ISSUES, ISSUE_POST, POLICY, POSTS, type PostId } from '../gov/policies.ts';
import { holdDebate, topIssues } from '../politics/campaign.ts';
import { vacateOffices } from '../politics/parties.ts';
import { makeParty, staffParty } from '../world/nation.ts';
import { compat, kindred } from '../politics/formation.ts';
import { poolOf } from '../actors/names.ts';
import { ymd } from '../core/calendar.ts';
import { councilBrief, dossierOf } from '../diplomacy/council.ts';
import { STAGE, calm, disputeOf, escalate, settle } from '../diplomacy/disputes.ts';

const eco = (w: World) => w.countries[w.focus].eco;
const o = (id: string, label: string, detail: string, fx: Effect[], lean: Partial<Record<Trait, number>>, cst?: number): Option => ({ id, label, detail, fx, lean, cost: cst });
const pmA = (w: World): Actor | undefined => actor(w.nation, gov(w)?.pm);
const ch = (c: Ctx): string => String(c.t.data.choice ?? '');
/** Ha a szál legutóbbi döntését a játékos hozta: ennek ténye okként (src/events/threads.ts jegyzi fel). */
const mine = (c: Ctx): string[] => whyOf(c.w, 'choice:' + c.t.id, false);
const clear = (c: Ctx) => { delete c.t.data.choice; };
const wait = (c: Ctx, a: number, b: number) => { c.t.next = c.w.day + c.r.int(a, b); };
const end = (c: Ctx) => { c.t.over = true; };
/** Van-e a felsoroltak között valós személy: róla a szöveg az intézmény szintjén szól, idézet, vélemény, szándék és minősítés nélkül. */
const real = (...l: (Actor | undefined)[]): boolean => l.some((x) => !!x?.q);
const ctry = (id: string) => ROW.get(id)?.hu ?? id;
const neighbours = (w: World) => { const me = ROW.get(w.focus)!; return COUNTRIES.filter((r) => r.sov && r.id !== w.focus && w.countries[r.id]).map((r) => [r.id, distKm(me, r)] as const).sort((a, b) => a[1] - b[1]).slice(0, 9).map((x) => x[0]); };
const oppName = (w: World) => party(w.nation, opposition(w))?.short ?? 'az ellenzék';
const worst = (w: World, l: IssueId[]): IssueId => [...l].sort((a, b) => w.nation.perf[a] - w.nation.perf[b])[0];
const DATA = { sector: ['autóipari beszállító', 'elektronikai összeszerelő', 'húsfeldolgozó', 'gumiipari', 'gyógyszeripari', 'bútorgyártó', 'akkumulátorgyártó', 'textilipari', 'acélipari', 'vegyipari', 'tejipari', 'gépgyártó'], newSector: ['félvezető-tokozó', 'orvostechnikai', 'akkumulátor-újrahasznosító', 'drónfejlesztő', 'gyógyszerkutató', 'adatközpont-üzemeltető', 'vasútijármű-gyártó', 'napelem-összeszerelő', 'hidrogéntechnológiai', 'élelmiszeripari', 'robotikai', 'repülőgép-karbantartó'], owner: ['német', 'dél-koreai', 'francia', 'japán', 'osztrák', 'amerikai', 'kínai', 'olasz', 'svéd', 'hazai'] };

/**
 * A visszaélésről szóló történetek alanya mindig kitalált szereplő: valós személyről a játék nem állít jogsértést vagy erkölcsi vétséget.
 * Ha egy pártban nincs elég kitalált politikus, új háttérszereplő jön létre.
 */
function fictional(c: Ctx): Actor[] {
  const n = c.w.nation, l = politicians(n).filter((x) => !x.q && x.role !== 'politikai elemző' && x.id !== c.w.player?.actor); if (l.length >= 8 || !politicians(n).some((x) => x.q)) return politicians(n).filter((x) => !x.q && x.role !== 'politikai elemző');
  const P = c.r.weighted(n.parties.filter((p) => p.active && !isResidual(p) && seatsOf(n, p.id) > 0), (p) => (inGov(n, p.id) ? 2 : 1) * (0.2 + (n.support[p.id] ?? 0)));
  if (P) { const a = createActor(n, c.r, poolOf(n.id, ROW.get(n.id)?.sub), 'politician', inGov(n, P.id) ? 'államtitkár' : 'szakpolitikus', P.id, ymd(c.w.day).y); a.fame = c.r.range(0.2, 0.45); l.push(a); }
  return l;
}
export const KINDS: Record<string, Kind> = {
  // ------------------------------------------------ gazdaság
  layoffs: {
    topic: 'economy', issue: 'jobs', cool: 1.1, hazard: (w) => { const e = eco(w), g = e.real / e.pot - 1; return clamp(0.5 + 14 * Math.max(0, -g) + 1.4 * (e.energy.cost - 1) + 6 * (0.02 - e.growth), 0.15, 3.2); },
    start: (c) => { const { t, r, w } = c; t.region = pickRegion(w, r, (x) => x.unemp * (x.urban < 0.95 ? 1 : 0.2) * x.pop).id; t.data.n = r.int(3, 26) * 50; t.data.sector = r.pick(DATA.sector); t.data.own = r.pick(DATA.owner); return true; },
    step: (c) => {
      const { w, t, r } = c, R = region(w.nation, t.region), N = num(+t.data.n), sec = `${t.data.sector} üzem`;
      if (t.stage === 0) {
        const rec = eco(w).growth < 0.005;
        tell(c, [`${N} munkahely szűnhet meg ${at(R)}`, `Leépítésre készül egy ${sec} ${at(R)}`, `Bizonytalan a ${from(R)} ${sec} sorsa`], [[`A ${t.data.own} tulajdonú cég ${N} dolgozót érintő csoportos létszámcsökkentést jelentett be.`, `A ${t.data.own} hátterű vállalat szerint a jelenlegi megrendelésekkel ${N} állás nem tartható fenn.`], rec ? ['A döntést a gyenge kereslettel indokolták.', 'Az ágazat a visszaeső exportot jelölte meg fő okként.'] : eco(w).energy.cost > 1.12 ? ['A cég a magas energiaköltségekre hivatkozott.', 'A közlemény szerint az áramár felemésztette az üzem nyereségét.'] : ['A gyártást olcsóbb telephelyre szerveznék át.', 'A tulajdonos automatizálással és összevonással számol.']], 0.42 + +t.data.n / 4500, -0.6, {}, true);
        const f = +t.data.n / 400;
        ask(c, 'economy', `Megszűnő üzem ${at(R)}`, `${N} család megélhetése a tét. A polgármester és a szakszervezet is választ vár.`, [
          o('aid', 'Egyedi támogatás a munkahelyek megtartásáért', 'A kormány bértámogatást ajánlott, ha a cég két évig marad.', [cost(0.03 * f), shock('trust', -0.004, 12), support(mainParty(w), 0.012, ['workers', 'rural'])], { pragmatism: 0.6, integrity: -0.4 }, 0.03 * f),
          o('retrain', 'Átképzési program és mobilitási támogatás', 'A dolgozók átképzését és elhelyezkedését segítik, az üzemet nem.', [cost(0.02 * f), shock('human', 0.004, 24)], { patience: 0.7, integrity: 0.3 }, 0.02 * f),
          o('buyer', 'Új befektető felkutatása', 'A tárca közvetítőként tárgyal lehetséges vevőkkel.', [], { ambition: 0.4, openness: 0.5 }),
          o('market', 'A kormány nem avatkozik be', 'A minisztérium szerint ez üzleti döntés.', [support(mainParty(w), -0.014, ['workers', 'rural'])], { temper: 0.2, pragmatism: 0.2, loyalty: -0.2 }),
        ]);
      } else {
        const x = ch(c), lucky = r.bool(x === 'buyer' ? 0.42 : 0.7);
        if (x === 'aid' && lucky) tell(c, [`Maradnak a munkahelyek ${at(R)}`, `Megegyezett a kormány és az üzem tulajdonosa ${at(R)}`], [[`A cég vállalta, hogy ${N} állásból legfeljebb néhány tucatot szüntet meg.`, 'A megállapodás két évre szól; a bírálók szerint drága időnyerés.']], 0.45, 0.4);
        else if (x === 'buyer' && lucky) { tell(c, [`Új tulajdonos veszi át az üzemet ${at(R)}`, `Vevőre talált a ${from(R)} gyár`], [['Az új befektető a dolgozók nagy részét továbbfoglalkoztatja.', 'A termelés fél éven belül új termékkel indulhat újra.']], 0.5, 0.6); addShock(w, 'confidence', 0.015, 6); }
        else { addShock(w, 'unemp', +t.data.n / 4.7e6 * 1.5, 14); tell(c, [`Elküldték a dolgozókat ${at(R)}`, `Bezárt az üzem: ${N} ember keres munkát ${at(R)}`], [[x === 'retrain' ? 'Az átképzésre a dolgozók alig fele jelentkezett eddig.' : 'A térségben kevés hasonló állás van.', `A helyi munkanélküliség érezhetően nő.`], ['A környező beszállítók is leépítésre készülnek.', 'A település bevételeinek jelentős része kiesik.']], 0.5, -0.7); if (r.bool(0.35 + 0.4 * (x === 'market' ? 1 : 0))) startThread(w, 'protest', { cause: String(t.data.last), region: t.region, delay: r.int(5, 20), data: { issue: 'jobs', child: 1 } }); }
        end(c);
      }
    },
  },
  investment: {
    topic: 'economy', issue: 'jobs', cool: 1.2, hazard: (w) => { const e = eco(w); return clamp(0.35 + 2.4 * (e.confidence - 0.35) + 1.2 * (e.infra - 0.5) + 1.5 * (e.trust - 0.4) + 0.8 * (w.nation.effect['p:subsidy'] ?? 0), 0.05, 2.2); },
    start: (c) => { const { t, r, w } = c; t.region = pickRegion(w, r, (x) => (x.urban < 0.98 ? 1 : 0.15) * x.pop).id; t.data.n = r.int(4, 30) * 100; t.data.sector = r.pick(DATA.newSector); t.data.own = r.pick(DATA.owner.slice(0, 9)); t.data.water = r.bool(0.5) ? 1 : 0; return true; },
    step: (c) => {
      const { w, t, r } = c, R = region(w.nation, t.region), N = num(+t.data.n);
      if (t.stage === 0) {
        tell(c, [`${cap(String(t.data.own))} beruházó építene ${t.data.sector} központot ${at(R)}`, `${N} új munkahely jöhet: nagyberuházás ${at(R)}?`], [[`A ${t.data.sector} cég ${N} álláshelyet ígér, cserébe állami támogatást és gyors engedélyezést kér.`, `Több ország is verseng a beruházásért.`], t.data.water ? ['A helyi vízbázis terhelése miatt máris lakossági fórumot hívtak össze.', 'Környezetvédők hatástanulmányt követelnek.'] : ['A polgármester támogatja a terveket.', 'Az önkormányzat új utat és munkásszállót kér.']], 0.48, 0.3);
        ask(c, 'economy', `${cap(String(t.data.sector))} beruházás ${at(R)}`, `${N} munkahely, de támogatási igénnyel és ${t.data.water ? 'környezeti kockázattal' : 'infrastrukturális kötelezettséggel'}.`, [
          o('fast', 'Támogatás és gyorsított engedélyezés', 'A beruházás kiemelt státuszt kapott.', [cost(0.05), shock('demand', 0.0035, 10), shock('tfp', 0.0006, 60), ...(t.data.water ? [shock('env', -0.03, 18)] : []), shock('trust', -0.003, 12)], { ambition: 0.6, patience: -0.5 }, 0.05),
          o('cond', 'Támogatás környezeti és munkaügyi feltételekkel', 'A cég csak szigorú vállalásokkal kaphat forrást.', [cost(0.03), shock('demand', 0.002, 10), shock('tfp', 0.0007, 60)], { integrity: 0.6, patience: 0.5 }, 0.03),
          o('no', 'Nem versenyez támogatással', 'A tárca szerint a hazai kisvállalkozások fontosabbak.', [shock('trust', 0.003, 12), support(mainParty(w), 0.006, ['graduates'])], { integrity: 0.4, ambition: -0.5 }),
        ], 12);
      } else {
        const x = ch(c), p = x === 'fast' ? 0.85 : x === 'cond' ? 0.62 : 0.15;
        if (r.bool(p)) { tell(c, [`Aláírták: jön a ${t.data.sector} központ`, `Megkezdődhet az építkezés ${at(R)}`], [[`A beruházó ${x === 'cond' ? 'elfogadta a feltételeket' : 'gyors döntést hozott'}, a kivitelezés jövőre indul.`, 'A teljes létszámot három év alatt érik el.']], 0.52, 0.6); addShock(w, 'unemp', -0.0007 * +t.data.n / 1000, 40); if (t.data.water && x === 'fast' && r.bool(0.6)) startThread(w, 'protest', { cause: String(t.data.last), region: t.region, delay: r.int(25, 90), data: { issue: 'energy', child: 1 } }); }
        else tell(c, ['Másik országot választott a nagyberuházó', `Elmarad a beruházás ${at(R)}`], [['A cég a gyorsabb engedélyezéssel indokolta a döntését.', 'A beruházó szerint a munkaerőhiány volt a döntő.']], 0.4, -0.35);
        end(c);
      }
    },
  },
  bankstress: {
    topic: 'economy', issue: 'living', cool: 5, hazard: (w) => { const e = eco(w); return clamp(-0.05 + 1.6 * Math.max(0, e.rate - e.infl - 0.025) * 10 + 2 * Math.max(0, e.unemp - 0.06) * 4 + 3 * Math.max(0, -(e.real / e.pot - 1) - 0.01), 0, 1.3); },
    start: (c) => { c.t.data.share = c.r.int(3, 11); return true; },
    step: (c) => {
      const { w, t, r } = c, e = eco(w);
      if (t.stage === 0) { tell(c, ['Késnek a hiteltörlesztések: feszültség a bankrendszerben', 'Rossz hitelek nyomják egy közepes bank mérlegét'], [[`A banki eszközök ${t.data.share} százalékát kezelő pénzintézetnél nőnek a késedelmes tartozások.`], [`A jelenlegi, ${pct(e.rate)}-os alapkamat mellett sok vállalkozás nem tudja megújítani a hitelét.`, 'Elemzők szerint a kereskedelmi ingatlanok okozzák a gondot.']], 0.55, -0.6); addShock(w, 'confidence', -0.03, 5); t.next = w.day + r.int(8, 24); }
      else if (t.stage === 1) {
        tell(c, ['Sorban állnak a betétesek', 'Betétkivonás indult egy nagybanknál'], [['A jegybank rendkívüli likviditást ígért.', `A betétbiztosítás a betétek nagy részét fedezi, a nyugtalanság mégis nő.`]], 0.72, -0.8);
        ask(c, 'finance', 'Bajba jutott bank', 'Órákon belül döntés kell: a pánik átterjedhet más bankokra is.', [
          o('bail', 'Állami tőkeemelés', 'Az állam többségi tulajdont szerez a bankban.', [cost(+t.data.share * 0.07), shock('confidence', 0.02, 8), shock('trust', -0.008, 18)], { patience: -0.3, pragmatism: 0.6 }, +t.data.share * 0.07),
          o('resolve', 'Szanálás: a tulajdonosok viselik a veszteséget', 'A betétek védettek, a részvényesek és kötvényesek veszítenek.', [cost(0.08), shock('demand', -0.004, 8), shock('trust', 0.008, 18)], { integrity: 0.8, patience: 0.2 }, 0.08),
          o('wait', 'Kivárás a jegybank lépéseire', 'A kormány szerint a rendszer stabil.', [shock('confidence', -0.05, 8), shock('demand', -0.010, 10)], { temper: -0.2, ambition: -0.3 }),
        ], 4, true);
      } else { const x = ch(c); tell(c, x === 'wait' ? ['Recessziós félelmek a bankválság után', 'Hitelszűke fojtogatja a vállalkozásokat'] : ['Megnyugodtak a betétesek', 'Lezárult a bankmentés'], [[x === 'bail' ? 'A számla nagy részét végül az adófizetők állják.' : x === 'resolve' ? 'A részvényesek pert indítottak, a betétesek pénze megmaradt.' : 'A bankok visszafogták a hitelezést.', 'A számvevőszék vizsgálatot indít a felügyelet szerepéről.']], 0.55, x === 'wait' ? -0.6 : 0.2); end(c); }
    },
  },
  rating: {
    topic: 'economy', issue: 'taxes', cool: 1.6, hazard: (w) => { const e = eco(w); return clamp(0.25 + 18 * Math.max(0, e.deficit - 0.04) + 1.2 * Math.max(0, e.debt - 0.75) + 6 * Math.max(0, 0.022 - e.deficit), 0.1, 1.6); }, start: () => true,
    step: (c) => {
      const { w, t, r } = c, e = eco(w), good = e.deficit < 0.03 && e.debt < 0.85;
      if (t.stage === 0) {
        if (good) { tell(c, ['Felminősítették az államadósságot', 'Javította az ország kilátását a hitelminősítő'], [[`Az indoklás szerint a hiány ${pct(e.deficit)}, az adósság ${pct(e.debt, 0)}, és mindkettő kezelhető pályán van.`]], 0.55, 0.6); addShock(w, 'premium', -0.004, 20); return end(c); }
        tell(c, ['Leminősítés fenyeget: figyelmeztetett a hitelminősítő', 'Negatívra rontotta a kilátást a hitelminősítő'], [[`A ${pct(e.deficit)}-os hiány és a GDP ${pct(e.debt, 0)}-án álló adósság miatt a következő felülvizsgálat leminősítést hozhat.`], ['A forint gyengült a hírre.', 'A kötvényhozamok megugrottak.']], 0.58, -0.6); addShock(w, 'premium', 0.004, 10);
        ask(c, 'finance', 'A hitelminősítő figyelmeztetése', 'A befektetők kiigazítási jelzést várnak.', [
          o('cut', 'Azonnali kiadáscsökkentés', 'A kormány zárolta a minisztériumi tartalékokat.', [cost(-0.35), shock('demand', -0.004, 8), shock('premium', -0.004, 14), support(mainParty(w), -0.02)], { pragmatism: 0.5, integrity: 0.3 }, -0.35),
          o('plan', 'Hiteles középtávú pálya bejelentése', 'Négyéves adósságcsökkentő tervet hirdettek.', [shock('premium', -0.002, 14)], { patience: 0.7 }),
          o('attack', 'A minősítő bírálata', 'A miniszter politikai indítékot emlegetett.', [shock('premium', 0.005, 10), support(mainParty(w), 0.008, ['rural', 'elderly'])], { temper: 0.8, pragmatism: -0.3 }),
        ], 9);
      } else { const bad = eco(w).deficit > 0.05 || ch(c) === 'attack'; tell(c, bad && r.bool(0.75) ? ['Leminősítették az országot', 'Egy fokozattal rosszabb hitelbesorolás'] : ['Megúszta az ország a leminősítést', 'Kivár a hitelminősítő'], [[bad ? 'Drágább lesz az adósság megújítása.' : 'Az ügynökség a bejelentett lépések végrehajtását figyeli.']], 0.5, bad ? -0.6 : 0.3); if (bad) addShock(w, 'premium', 0.007, 24); end(c); }
    },
  },
  strike: {
    topic: 'society', issue: 'health', cool: 1.0, hazard: (w) => { const p = w.nation.perf; return clamp(0.15 + 3.2 * (Math.max(0, 0.46 - p.health) + Math.max(0, 0.5 - p.education) + Math.max(0, 0.46 - p.living)), 0.08, 2.6); },
    start: (c) => { const { w, t, r } = c, S: [string, IssueId, string, string][] = [['ápolók és mentők', 'health', 'hospitals', 'egészségügyi'], ['pedagógusok', 'education', 'teacherpay', 'pedagógus'], ['vasutasok és buszvezetők', 'rural', 'rail', 'közlekedési'], ['kormányhivatali dolgozók', 'living', 'localgov', 'közszolgálati']]; const s = r.weighted(S, (x) => 0.1 + Math.max(0, 0.75 - w.nation.perf[x[1]]))!; Object.assign(t.data, { who: s[0], issue: s[1], pol: s[2], adj: s[3], ask: r.int(9, 28) }); t.actors = [inst(w, 'szakszervezeti vezető')?.id ?? '']; return true; },
    step: (c) => {
      const { w, t, r } = c, L = actor(w.nation, t.actors[0]), post = ISSUE_POST[t.data.issue as IssueId];
      if (t.stage === 0) { tell(c, [`Sztrájkbizottságot alakítottak a ${t.data.who}`, `${t.data.ask} százalékos béremelést követelnek a ${t.data.who}`], [[`${L?.name ?? 'A szakszervezet vezetője'} szerint a bérek évek óta nem követik a munkaterhet.`, `„Nem kérünk mást, csak megbecsülést” – mondta ${L?.name ?? 'a szakszervezet vezetője'}.`], [`A követelés: ${t.data.ask} százalékos emelés két ütemben.`]], 0.46, -0.4, {}, true);
        ask(c, post, `${cap(String(t.data.adj))} bérkövetelés`, `A szakszervezet ${t.data.ask} százalékos emelést kér, különben munkabeszüntetés jön.`, [
          o('deal', 'Megállapodás a követelés nagy részéről', 'A kormány aláírta a bérmegállapodást.', [{ t: 'policy', id: t.data.pol, v: 2 }, support(mainParty(w), 0.010), mem(L?.id ?? '', gov(w)?.pm ?? '', 'teljesített ígéret', 0.7)], { openness: 0.6, loyalty: 0.2 }),
          o('half', 'Részleges emelés és ütemterv', 'Kisebb azonnali emelés, a többit jövőre ígérik.', [{ t: 'policy', id: t.data.pol, v: 1 }, mem(L?.id ?? '', gov(w)?.pm ?? '', 'félmegoldás', -0.1)], { pragmatism: 0.8 }),
          o('no', 'A követelés elutasítása', 'A tárca szerint nincs rá fedezet.', [issue(t.data.issue as IssueId, 0.25), mem(L?.id ?? '', gov(w)?.pm ?? '', 'elutasítás', -0.7)], { temper: 0.5, integrity: 0.1 }),
        ]);
      } else if (t.stage === 1 && (ch(c) === 'no' || (ch(c) === 'half' && r.bool(0.4)))) { tell(c, [`Leálltak a ${t.data.who}`, `Országos ${t.data.adj} sztrájk kezdődött`], [['Csak a legszükségesebb szolgáltatások működnek.', 'A résztvevők száma meghaladja a várakozásokat.'], [`${oppName(w)} politikusai is megjelentek a sztrájktanyán.`, 'A szolidaritási akciókhoz diákok is csatlakoztak.']], 0.62, -0.6); addShock(w, 'demand', -0.003, 3); mediaPush(w.nation, t.data.issue as IssueId, 0.4); shiftSupport(w.nation, mainParty(w), -0.018); clear(c); wait(c, 14, 40); }
      else { if (t.stage > 1) { const give = r.bool(0.55); tell(c, give ? [`Megegyeztek a ${t.data.who} és a kormány`, 'Véget ért a sztrájk'] : [`Eredménytelenül zárult a ${t.data.adj} sztrájk`, 'Kifulladt a munkabeszüntetés'], [[give ? 'A kormány végül kisebb béremelésre bólintott rá.' : 'A szakszervezet új aláírásgyűjtést hirdetett.']], 0.5, give ? 0.3 : -0.3); if (give) { const p = POLICY.get(String(t.data.pol))!; w.nation.policy[p.id] = clamp(w.nation.policy[p.id] + p.step, p.min, p.max); } } end(c); }
    },
  },
  energyshock: {
    topic: 'world', issue: 'energy', cool: 6, hazard: (w) => 0.10 + 0.22 * w.global.tension, start: (c) => { c.t.data.up = c.r.int(35, 120); c.t.data.why = c.r.pick(['egy kulcsfontosságú tengeri szoros lezárása', 'a termelők váratlan kitermelés-csökkentése', 'egy nagy gázvezeték leállása', 'a szokatlanul hideg tél és az alacsony tárolói szint']); return true; },
    step: (c) => {
      const { w, t } = c;
      if (t.stage === 0) { w.global.energy += +t.data.up / 130; tell(c, [`${t.data.up} százalékkal drágult az energia a világpiacon`, 'Energiaválság fenyeget: elszálltak a gázárak'], [[`A drágulás oka ${t.data.why}.`], [`Az ország behozatali kitettsége ${pct(clamp01(eco(w).energy.importDep), 0)}, a tiszta források aránya az áramtermelésben ${pct(eco(w).energy.clean, 0)}.`]], 0.75, -0.7, {}, true);
        ask(c, 'environment', 'Energiaár-robbanás', 'A háztartások és az üzemek is segítséget várnak a tél előtt.', [
          o('cap', 'Általános ártámogatás', 'Az állam átvállalja a drágulás nagy részét.', [{ t: 'policy', id: 'utilitycap', v: 3 }, support(mainParty(w), 0.015, ['elderly', 'rural', 'workers'])], { pragmatism: 0.3, patience: -0.5 }),
          o('target', 'Célzott segély a rászorulóknak', 'Csak az alacsony jövedelműek kapnak támogatást.', [cost(0.25), shock('energy', -0.02, 10)], { integrity: 0.5, pragmatism: 0.3 }, 0.25),
          o('save', 'Takarékossági program és szigetelés', 'Kedvezményes hitel a szigetelésre, takarékosság a közintézményekben.', [cost(0.18), shock('energy', -0.06, 30), { t: 'policy', id: 'renewables', v: 1 }, support(mainParty(w), -0.008)], { patience: 0.9, integrity: 0.2 }, 0.18),
        ], 9, true); }
      else { tell(c, ['Rekordon a rezsi, takarékoskodnak a háztartások', 'Az energiaválság átrajzolja a költségvetést'], [[ch(c) === 'cap' ? 'A támogatás enyhíti a terheket, de a számla a költségvetésben jelenik meg.' : ch(c) === 'save' ? 'A szigetelési programra tízezrek jelentkeztek.' : 'A segély sokakhoz késve érkezik meg.']], 0.5, -0.3); end(c); }
    },
  },
  techwave: {
    topic: 'tech', issue: 'jobs', cool: 3, hazard: (w) => 0.3 + 0.4 * eco(w).tech,
    start: (c) => { const { r, t } = c; const A = ['önjavító', 'szobahőmérsékletű', 'biológiai alapú', 'kvantumos', 'önvezető', 'általános célú', 'molekuláris', 'neurális', 'alacsony energiájú', 'szintetikus'], B: [string, string, number][] = [['nyelvi munkatárs', 'irodai', 0.8], ['teherautó-flotta', 'szállítási', 0.9], ['akkumulátor', 'energetikai', 0.2], ['diagnosztikai rendszer', 'egészségügyi', 0.3], ['fehérjegyár', 'élelmiszeripari', 0.4], ['kódoló asszisztens', 'informatikai', 0.7], ['építőrobot', 'építőipari', 0.7], ['rákterápia', 'egészségügyi', 0.05], ['tanulótárs', 'oktatási', 0.4], ['chiptervező', 'ipari', 0.4]]; const b = r.pick(B); Object.assign(t.data, { name: `${r.pick(A)} ${b[0]}`, sec: b[1], job: b[2] }); return true; },
    step: (c) => {
      const { w, t, r } = c, nm = String(t.data.name);
      if (t.stage === 0) { w.global.tech += r.range(0.0004, 0.0016); tell(c, [`Áttörés: piacon ${theW(nm)}`, `${cap(nm)}: megváltozhat egy egész ágazat`], [[`A fejlesztés elsősorban a ${t.data.sec} munkát alakíthatja át.`], [+t.data.job > 0.6 ? 'Kutatók szerint tízezrek munkaköre változhat meg néhány éven belül.' : 'Kutatók szerint inkább új lehetőségeket teremt, mint munkahelyeket szüntet meg.']], 0.5, 0.3);
        ask(c, 'economy', `Hogyan fogadjuk: ${nm}`, `Az új technológia felforgathatja ${theW(t.data.sec + ' ágazatot')}.`, [
          o('push', 'Gyors bevezetés, állami mintaprojektekkel', 'Az állam elsőként alkalmazza a technológiát.', [cost(0.05), shock('tfp', 0.0018, 70), shock('unemp', 0.0025 * +t.data.job, 24)], { ambition: 0.6, openness: 0.7 }, 0.05),
          o('rules', 'Bevezetés átképzéssel és szabályokkal', 'Előbb szabályozás és átképzés, utána bevezetés.', [cost(0.05), shock('tfp', 0.0011, 80), shock('human', 0.006, 40)], { patience: 0.6, integrity: 0.4 }, 0.05),
          o('ban', 'Moratórium a kockázatok tisztázásáig', 'Két évre felfüggesztették az engedélyezést.', [shock('tfp', -0.0008, 40), support(mainParty(w), 0.008, ['workers', 'elderly'])], { openness: -0.8 }),
        ], 14); }
      else { if (ch(c) === 'push' && +t.data.job > 0.6 && r.bool(0.5)) { tell(c, [`Gépek váltják a dolgozókat a ${t.data.sec} ágazatban`], [['A szakszervezetek munkaidő-csökkentést követelnek.']], 0.45, -0.4); startThread(w, 'protest', { cause: String(t.data.last), delay: 20, data: { issue: 'jobs', child: 1 } }); } else tell(c, [`Beváltja a reményeket: ${nm}`, `Egy év után: mit hozott ${theW(nm)}?`], [['A termelékenység mérhetően nőtt az első alkalmazóknál.', 'Az előnyök egyelőre kevés nagyvállalatnál jelentkeznek.']], 0.36, 0.3); end(c); }
    },
  },
  // ------------------------------------------------ természet, egészség
  disaster: {
    topic: 'disaster', issue: 'safety', cool: 0.8, hazard: (w) => 0.55 + 0.9 * w.global.temp,
    start: (c) => { const { w, t, r } = c, m = season(w); const D: [string, string, number, string][] = m >= 5 && m <= 9 ? [['aszály', 'agr', 1.2, 'A kukorica és a napraforgó nagy része kiszáradt.'], ['hőhullám', 'heat', 1, 'A kórházakban megnőtt a rosszullétek száma.'], ['villámárvíz', 'flood', 0.9, 'Utak és pincék kerültek víz alá.'], ['erdőtűz', 'fire', 0.5, 'Több település határában ég a bozótos.']] : m >= 11 || m <= 2 ? [['ónos eső', 'storm', 1, 'Tízezrek maradtak áram nélkül.'], ['hóvihar', 'storm', 0.8, 'Utak járhatatlanok, vonatok vesztegelnek.'], ['földrengés', 'quake', 0.25, 'Több száz épület sérült meg.']] : [['árvíz', 'flood', 1.2, 'A folyó magasabban tetőzik, mint az elmúlt húsz évben.'], ['szélvihar', 'storm', 0.9, 'Tetőket bontott meg a szél.'], ['földrengés', 'quake', 0.25, 'Több száz épület sérült meg.']]; const d = r.weighted(D, (x) => x[2])!; Object.assign(t.data, { name: d[0], type: d[1], txt: d[3], sev: r.range(0.3, 1) * (1 + 0.4 * w.global.temp) }); t.region = pickRegion(w, r, (x) => (d[1] === 'agr' ? 1.2 - x.urban : 1) * Math.sqrt(x.pop)).id; return true; },
    step: (c) => {
      const { w, t, r } = c, R = region(w.nation, t.region), sev = +t.data.sev, nm = String(t.data.name), tp = t.data.type;
      if (t.stage === 0) { tell(c, [`${cap(nm)} ${at(R)}`, `Rendkívüli ${nm}: vészhelyzet ${at(R)}`, `${cap(nm)} pusztít ${at(R)}`], [[String(t.data.txt)], [sev > 0.7 ? 'A katasztrófavédelem országos erőket vezényelt a térségbe.' : 'A helyi egységek egyelőre kézben tartják a helyzetet.', `Az első becslések szerint a kár ${num(4 + sev * 60, 0)} milliárd forint.`]], 0.45 + 0.35 * sev, -0.7, {}, true); addShock(w, 'supply', -0.004 * sev, 6); if (tp === 'agr') addShock(w, 'infl', 0.006 * sev, 9); if (tp === 'heat') addShock(w, 'health', -0.03 * sev, 5);
        ask(c, 'interior', `${cap(nm)} ${at(R)}`, 'A helyszínről gyors és látható segítséget kérnek.', [
          o('full', 'Teljes mozgósítás és azonnali kártérítés', 'A kormánytagok a helyszínre utaztak, a károsultak előleget kapnak.', [cost(0.12 * sev), appr(gov(w)?.pm ?? '', 2.5), support(mainParty(w), 0.014)], { openness: 0.4, ambition: 0.3 }, 0.12 * sev),
          o('prev', 'Helyreállítás megelőző beruházással', 'A pénz egy része gátakra, víztározókra és hálózatfejlesztésre megy.', [cost(0.16 * sev), shock('infra', 0.01, 60), { t: 'policy', id: 'nature', v: 1 }], { patience: 0.9, integrity: 0.2 }, 0.16 * sev),
          o('local', 'Az önkormányzatok és a biztosítók intézik', 'A tárca szerint a rendes keretek elegendők.', [support(mainParty(w), -0.02), appr(gov(w)?.pm ?? '', -2)], { openness: -0.6 }),
        ], 4, sev > 0.75); }
      else { const x = ch(c); tell(c, x === 'local' ? [`Magukra maradtak a károsultak ${at(R)}`, `Hetekkel ${theW(nm)} után még mindig romok`] : [`Megkezdődött a helyreállítás ${at(R)}`, `Az összefogás segített ${at(R)}`], [[x === 'prev' ? 'Az új védművek a szakértők szerint a következő csapást is enyhíthetik.' : x === 'full' ? 'A kártérítések többségét már kifizették.' : `${oppName(w)} vizsgálóbizottságot kezdeményez.`]], 0.42, x === 'local' ? -0.5 : 0.35); if (x === 'local' && r.bool(0.4)) startThread(w, 'protest', { cause: String(t.data.last), region: t.region, delay: 12, data: { issue: 'rural', child: 1 } }); end(c); }
    },
  },
  epidemic: {
    topic: 'society', issue: 'health', cool: 7, hazard: (w) => 0.07 + 0.12 * Math.max(0, 0.6 - eco(w).health), start: (c) => { const { t, r } = c; t.data.name = `${r.pick(['H', 'K', 'N', 'R', 'T'])}${r.int(2, 9)}-${r.pick(['influenza', 'légúti vírus', 'koronavírus', 'enterovírus'])}`; t.data.rt = r.range(1.25, 2.1); t.data.inf = 0.0004; return true; },
    step: (c) => {
      const { w, t } = c, nm = String(t.data.name), I = +t.data.inf;
      if (t.stage === 0) { tell(c, [`Új kórokozó terjed: ${nm}`, `Járványveszély: megjelent ${theW(nm)}`], [['Az első fertőzötteket elkülönítették.', 'A tünetek enyhék, de a vírus gyorsan terjed.']], 0.6, -0.5); t.next = w.day + 14; return; }
      if (t.stage === 1) { ask(c, 'health', `Járvány: ${nm}`, `A becsült szaporodási ráta ${num(+t.data.rt, 1)}. A kórházak ${w.nation.perf.health < 0.42 ? 'már most túlterheltek' : 'egyelőre bírják'}.`, [
        o('strict', 'Szigorú korlátozások néhány hétre', 'Bezárnak a rendezvényhelyszínek és az iskolák egy része.', [shock('demand', -0.022, 3), shock('human', -0.01, 14), cost(0.5)], { patience: -0.3, integrity: 0.3 }, 0.5),
        o('smart', 'Tesztelés, oltás, célzott óvintézkedések', 'Az állam tesztelő- és oltópontokat nyit.', [shock('demand', -0.008, 4), cost(0.35)], { openness: 0.6, patience: 0.6 }, 0.35),
        o('light', 'Ajánlások korlátozás nélkül', 'A kormány az egyéni felelősségre épít.', [support(mainParty(w), 0.006, ['workers', 'young'])], { pragmatism: 0.2, openness: -0.3 }),
      ], 7, true); return; }
      const x = ch(c) || String(t.data.policy ?? 'light'); t.data.policy = x;
      const Re = +t.data.rt * (x === 'strict' ? 0.55 : x === 'smart' ? 0.72 : 0.96) * (1 - 2.2 * +(t.data.cum ?? 0)); const nI = clamp(I * Re * Re, 0.00001, 0.09); t.data.inf = nI; t.data.cum = +(t.data.cum ?? 0) + nI * 1.6;
      if (nI > 0.012) { addShock(w, 'health', -clamp(nI * 1.6, 0, 0.12), 2); addShock(w, 'demand', -clamp(nI * 0.2, 0, 0.012), 2); addShock(w, 'confidence', -0.02, 2); }
      if (nI > 0.02 && !t.data.peak) { t.data.peak = 1; tell(c, [`Tetőzéshez közelít a járvány`, 'Megteltek a fertőző osztályok'], [[`A lakosság nagyjából ${pct(nI)}-a fertőzött egyszerre.`, 'A halasztható műtéteket leállították.']], 0.7, -0.8); }
      if (nI < 0.0004 || t.stage > 14) { tell(c, ['Véget ért a járvány', `Visszavonult ${theW(nm)}`], [[`A hullám alatt a népesség mintegy ${pct(clamp(+t.data.cum, 0, 0.9), 0)}-a fertőződött meg.`], [x === 'strict' ? 'Vita folyik arról, megérte-e a szigor.' : x === 'smart' ? 'A nemzetközi értékelés az ország kezelését a jobbak közé sorolja.' : 'Az ellenzék a halálozási adatok nyilvánosságát követeli.']], 0.6, 0.2); shiftSupport(w.nation, mainParty(w), x === 'smart' ? 0.03 : +t.data.cum > 0.25 ? -0.05 : 0); end(c); } else t.next = w.day + 14;
    },
  },
  // ------------------------------------------------ társadalom
  protest: {
    topic: 'society', issue: 'living', cool: 0.7, hazard: (w) => { const m = Math.min(...w.nation.groups.map((g) => g.sat)); return clamp((47 - m) * 0.14, 0, 3); },
    start: (c) => { const { w, t, r } = c, g = [...w.nation.groups].sort((a, b) => a.sat - b.sat)[0]; t.data.issue ??= Object.entries(g.salience).map(([k, v]) => [k, v * (0.8 - w.nation.perf[k as IssueId])] as const).sort((a, b) => b[1] - a[1])[0][0]; t.data.size = Math.round(clamp((52 - g.sat) * 0.9 + r.range(1, 14), 1, 60)); t.region ??= r.bool(0.65) ? w.nation.regions[0].id : pickRegion(w, r, (x) => x.pop).id; t.data.group = g.id; return true; },
    step: (c) => {
      const { w, t, r } = c, R = region(w.nation, t.region), i = t.data.issue as IssueId, N = num(+t.data.size), op = opposition(w);
      if (t.stage === 0) { const S = { living: 'a megélhetési gondok', jobs: 'a munkahelyek', health: 'az egészségügy', education: 'az iskolák', housing: 'a lakhatás', safety: 'a közbiztonság', integrity: 'a korrupció', pensions: 'a nyugdíjak', energy: 'a környezet', europe: 'az európai kapcsolatok', family: 'a családok helyzete', rural: 'a vidék', taxes: 'az adók' }[i]; tell(c, [`${N} ezren tüntettek ${at(R)}: ${S} miatt vonultak utcára`, `Tüntetés ${at(R)} ${S} miatt`, `Megtelt a tér ${at(R)}: „elég volt”`], [[`A szervezők ${N} ezer résztvevőről beszélnek.`, `Órákig állt a forgalom, a tömeget ${N} ezresre becsülik.`], [`A téma megítélése az országos felmérésekben is romlik.`, 'Civil szervezetek és szakszervezetek is csatlakoztak.']], clamp(0.4 + +t.data.size / 110, 0, 0.85), -0.4, {}, true); mediaPush(w.nation, i, 0.3);
        ask(c, 'pm', `Tüntetéshullám: ${ISSUES[i]}`, `A tüntetők tárgyalást és azonnali lépéseket követelnek.`, [
          o('talk', 'Tárgyalás a szervezőkkel', 'A kormány megbeszélésre hívta a szervezőket.', [appr(gov(w)?.pm ?? '', 1), issue(i, 0.1), capital(-4)], { openness: 0.9, patience: 0.4 }),
          o('give', 'Engedmény: célzott program', 'A kormány gyors programot jelentett be.', [cost(0.15), support(mainParty(w), 0.022), capital(-6)], { pragmatism: 0.7, ambition: 0.1 }, 0.15),
          o('ignore', 'A tüntetés figyelmen kívül hagyása', 'A kormányszóvivő szerint politikai akcióról van szó.', [support(mainParty(w), -0.014)], { openness: -0.7, temper: 0.2 }),
          o('order', 'Szigorúbb gyülekezési szabályok', 'A kormány a közrendre hivatkozva korlátozna.', [shock('trust', -0.02, 20), support(mainParty(w), 0.008, ['elderly', 'rural']), support(mainParty(w), -0.035, ['young', 'graduates'])], { temper: 0.8, integrity: -0.7 }),
        ], 8);
        if (op && isPlayerParty(w, op)) askOpp(c, op, i); }
      else { const x = ch(c), grow = (x === 'ignore' ? 0.5 : x === 'order' ? 0.62 : x === 'talk' ? 0.2 : 0.1); if (r.bool(grow) && t.stage < 5) { t.data.size = Math.round(+t.data.size * r.range(1.15, 1.9)); tell(c, [`Újabb tüntetés: már ${num(+t.data.size)} ezren`, 'Nem csillapodik a tiltakozás'], [['A szervezők heti rendszerességet ígérnek.', 'Vidéki városokban is megmozdulásokat tartottak.'], ['Több ismert művész is felszólalt.', 'A menethez gazdák és diákok is csatlakoztak.']], clamp(0.45 + +t.data.size / 120, 0, 0.9), -0.6); shiftSupport(w.nation, mainParty(w), -0.02); clear(c); t.data.choice = x; if (+t.data.size > 80 && r.bool(0.3)) startThread(w, 'newparty', { cause: String(t.data.last), delay: 40, data: { issue: i, child: 1 } }); wait(c, 9, 25); } else { tell(c, ['Elcsendesedtek az utcák', 'Lezárult a tüntetéshullám'], [[x === 'talk' ? 'A felek munkacsoportot hoztak létre.' : x === 'give' ? 'A szervezők részsikerként értékelik a bejelentett programot.' : 'A szervezők szerint a választáson folytatódik a vita.']], 0.33, 0.1); end(c); } }
    },
  },
  crime: {
    topic: 'society', issue: 'safety', cool: 1.6, hazard: (w) => clamp(0.2 + 3 * (0.55 - w.nation.perf.safety), 0.05, 1.6), start: (c) => { c.t.region = pickRegion(c.w, c.r, (x) => x.pop * (0.6 + x.unemp)).id; c.t.data.what = c.r.pick(['online csalások', 'kábítószer-kereskedelem', 'fémlopások', 'utcai rablások', 'idősek elleni csalások', 'uzsorahálózatok']); return true; },
    step: (c) => {
      const { w, t, r } = c, R = region(w.nation, t.region);
      if (t.stage === 0) { tell(c, [`Megszaporodtak a bűncselekmények ${at(R)}`, `Riasztó számok: ${t.data.what} ${at(R)}`], [[`A rendőrség szerint a legtöbb ügyben ${t.data.what} a gyanú.`], ['A polgármester állandó rendőri jelenlétet kér.', 'A lakók önkéntes járőrszolgálatot szerveznek.']], 0.42, -0.5, {}, true); addShock(w, 'safety', -0.05, 8);
        ask(c, 'interior', `Romló közbiztonság ${at(R)}`, `A helyiek gyors választ várnak: ${t.data.what}.`, [
          o('force', 'Rendőri erősítés', 'Száz új rendőr áll szolgálatba a térségben.', [cost(0.02), shock('safety', 0.05, 10)], { temper: 0.4, ambition: 0.2 }, 0.02),
          o('root', 'Megelőzés: munka, iskola, áldozatvédelem', 'Hosszabb távú program indul.', [cost(0.03), shock('safety', 0.03, 30), shock('human', 0.003, 30)], { patience: 0.8, openness: 0.3 }, 0.03),
          o('law', 'Büntetések szigorítása', 'A kormány törvénymódosítást készít elő.', [shock('trust', -0.004, 14), support(mainParty(w), 0.012, ['elderly', 'rural'])], { temper: 0.6, openness: -0.4 }),
        ]); }
      else { tell(c, r.bool(0.6) ? [`Sikeres rajtaütés ${at(R)}`, 'Javultak a bűnügyi adatok'] : ['Nem javult a közbiztonság', `Továbbra is félnek a lakók ${at(R)}`], [['A nyomozók egy szervezett csoportot derítettek fel.', 'A statisztika csak lassan követi az intézkedéseket.']], 0.3, 0); end(c); }
    },
  },
  // ------------------------------------------------ politika
  scandal: {
    topic: 'scandal', issue: 'integrity', cool: 0.8, hazard: (w) => { const g = gov(w); return clamp(0.5 + 1.6 * (0.6 - eco(w).trust) + (g ? 0.05 * ((w.day - g.since) / 365) : 0) + 0.8 * (w.nation.effect['p:media'] ?? 0), 0.2, 2); },
    start: (c) => { const { w, t, r } = c, n = w.nation; const a = pickActor(r, fictional(c), (x) => (0.05 + x.exposure ** 2) * (0.3 + x.fame) * (inGov(n, x.party) ? 2 : 1)); const j = press(w, r); if (!a || !j) return false; t.actors = [a.id, j.id]; const K: [string, string][] = [['túlárazott közbeszerzés', 'egy baráti cég rendre nyert a tárca közbeszerzésein'], ['eltitkolt vagyon', 'a vagyonnyilatkozatból egy külföldi ingatlan hiányzik'], ['plágium', 'a doktori disszertáció több fejezete idézet nélkül átvett szöveg'], ['összeférhetetlenség', 'a döntéseiből a családja vállalkozása is profitált'], ['kiszivárgott hangfelvétel', 'egy felvételen a választókról lekicsinylően beszél'], ['szolgálati visszaélés', 'magáncélra használta az intézményi keretet'], ['befolyással üzérkedés', 'pénzért ígért kedvező elbírálást']]; const k = r.pick(K); t.data.what = k[0]; t.data.txt = k[1]; t.data.guilt = r.f() < 0.25 + 0.7 * a.exposure ? 1 : 0; return true; },
    step: (c) => {
      const { w, t, r } = c, n = w.nation, a = actor(n, t.actors[0]), j = actor(n, t.actors[1]); if (!a || !j || !a.party) return end(c);
      const P = party(n, a.party)!, g = inGov(n, a.party), lead = actor(n, P.leader);
      if (t.stage === 0) { tell(c, [`${a.name}: ${t.data.what} gyanúja`, `${cap(String(t.data.what))}? Kínos kérdések ${rag(a.name, 'hoz')}`], [[`${j.name} cikke szerint ${t.data.txt}.`, `${j.name} dokumentumokra hivatkozva azt írja: ${t.data.txt}.`], [`${a.name} (${P.short}) rágalomnak nevezte az állítást.`, `A politikus stábja egyelőre nem válaszolt a kérdésekre.`]], 0.45 + 0.3 * a.fame, -0.5, {}, true); a.approval -= 5; remember(n, a, { day: w.day, kind: 'leleplező cikk', who: j.id, v: -0.8 }); mediaPush(n, 'integrity', 0.2);
        ask(c, 'party:' + a.party, `Botrány: ${a.name}`, `${cap(String(t.data.txt))} – állítja a sajtó. Hogyan reagál a párt?`, [
          o('deny', 'Kiállás a politikus mellett', 'A párt politikai támadásról beszél.', [mem(a.id, lead?.id ?? '', 'kiállt mellettem', 0.7), pty(P.id, 'credibility', t.data.guilt ? -0.05 : -0.005), pty(P.id, 'cohesion', 0.01)], { loyalty: 0.8, integrity: -0.6 }),
          o('probe', 'Független vizsgálat és felfüggesztés', 'A vizsgálat végéig visszavonul a nyilvánosságtól.', [mem(a.id, lead?.id ?? '', 'felfüggesztett', -0.4), pty(P.id, 'credibility', 0.012)], { integrity: 0.8, patience: 0.4 }),
          o('sack', 'Azonnali menesztés', 'A párt megvált a politikustól.', [mem(a.id, lead?.id ?? '', 'elejtett', -1), resign(a.id), pty(P.id, 'credibility', 0.018), pty(P.id, 'cohesion', -0.03)], { temper: 0.5, loyalty: -0.6 }),
        ], 5, true); }
      else if (t.stage === 1) { const x = ch(c); if (x === 'sack') { because(w, 'out:' + a.id, [a.q ? 'távozott a tisztségből' : `távozott, mert a ${P.short} megvált tőle, miután vele szemben ${t.data.what} gyanúja merült fel a sajtóban (kitalált szereplő, kitalált ügy)`, ...mine(c)], 240); a.role = 'volt politikus'; a.active = r.bool(0.3); vacateOffices(w, a, a.q ? 'távozott a tisztségből' : 'a pártja megvált tőle (kitalált szereplő, kitalált ügy)'); tell(c, [`Távozik ${a.name}`, `${a.name} politikai pályája véget érhet`], [['A távozó politikus hálátlanságról beszélt.', 'Közleményben jelentette be, hogy visszavonul.']], 0.48, -0.1); if (!a.active === false && a.traits.ambition > 0.6 && r.bool(0.4)) { startThread(w, 'newparty', { cause: String(t.data.last), actors: [a.id], delay: r.int(60, 200), data: { child: 1, issue: a.issue } }); because(w, 'founder:' + a.id, [`az alapítótól korábbi pártja, a ${P.short} megvált; ezután saját mozgalmat szervezett (kitalált szereplő)`], 400); } return end(c); }
        t.data.x = x; if (t.data.guilt) { tell(c, [`Újabb bizonyítékok ${a.name} ügyében`, `Tanúk erősítették meg a vádakat: ${a.name}`], [['Az ügyészség adatgyűjtést rendelt el.', 'Egy volt munkatárs a nyilvánosság elé állt.'], [`${oppName(w)} a lemondást követeli.`]], 0.55 + 0.25 * a.fame, -0.7); a.approval -= 8; shiftSupport(n, P.id, x === 'deny' ? -0.055 : -0.02); if (g) addShock(w, 'trust', -0.012, 14); } else { tell(c, [`Helyreigazítás: megdőltek a vádak ${a.name} ellen`, `Tisztázta magát ${a.name}`], [['A lap elnézést kért a pontatlanságokért.', 'A bíróság első fokon a politikusnak adott igazat.']], 0.42, 0.3); a.approval += 6; j.fame = clamp01(j.fame - 0.05); shiftSupport(n, P.id, 0.008); return end(c); } wait(c, 12, 40); }
      else { const jail = r.bool(0.35); tell(c, jail ? [`Vádat emeltek ${a.name} ellen`, `Bíróság előtt ${a.name}`] : [`Lemondott ${a.name}`, `${a.name} a politikából is távozik`], [[jail ? 'A politikus ártatlannak vallja magát.' : 'Döntését a családja védelmével indokolta.']], 0.56, -0.3); because(w, 'out:' + a.id, [a.q ? 'távozott a tisztségből' : `${jail ? 'távozott a közéletből, miután vádat emeltek ellene' : 'lemondott, és távozott a közéletből'}: a sajtóban felmerült gyanú (${t.data.what}) a modellben megerősítést nyert (kitalált szereplő, kitalált ügy)`], 240);
        if (n.government) n.government.ministers = n.government.ministers.filter((m) => m.actor !== a.id); a.active = false; a.role = 'volt politikus'; vacateOffices(w, a, a.q ? 'távozott a tisztségből' : 'lemondott, és távozott a közéletből (kitalált szereplő, kitalált ügy)'); if (P.leader === a.id) startThread(w, 'leadership', { actors: [], cause: String(t.data.last), delay: 3, data: { party: P.id, child: 1, forced: 1 } }); end(c); }
    },
  },
  coalition: {
    topic: 'politics', issue: 'integrity', cool: 0.6, hazard: (w) => { const g = gov(w); return g && g.parties.length > 1 && !g.caretaker ? clamp(2.6 * (0.95 - g.coherence), 0.2, 2.8) : 0; },
    start: (c) => { const { w, t, r } = c, n = w.nation, g = gov(w)!; const p = r.pick(g.parties.slice(1)); const P = party(n, p)!; t.data.p = p; const l = [...POLICY.values()].filter((q) => q.issue === P.focusIssue); const q = l.length ? r.pick(l) : r.pick([...POLICY.values()]); t.data.pol = q.id; t.data.dir = r.bool(q.base > (q.min + q.max) / 2 ? 0.35 : 0.65) ? 1 : -1; t.data.issue = q.issue; t.actors = [P.leader, n.parties.find((x) => x.id === g.parties[0])!.leader]; return true; },
    step: (c) => {
      const { w, t, r } = c, n = w.nation, g = gov(w), P = party(n, String(t.data.p)); if (!g || !P || !g.parties.includes(P.id)) return end(c);
      const q = POLICY.get(String(t.data.pol))!, up = +t.data.dir > 0, L = actor(n, P.leader), pm = pmA(w), want = up ? q.up : q.down;
      if (t.stage === 0) { tell(c, [`Koalíciós vita: a ${P.short} ${rag(want, 't')} követel`, `Feszültség a kormányban: ${q.name.toLowerCase()} a tét`], [real(L) ? [`A ${P.short} javaslata a koalíciós egyeztetés napirendjére került.`, `A kérdésről a kormánypártok tárgyalnak.`] : [`${L?.name} szerint a párt választói ezért adtak bizalmat.`, `„A koalíció nem lehet egyoldalú” – üzente ${L?.name}.`], [real(L, pm) ? `A ${P.short} ${seatsOf(n, P.id)} mandátummal tagja a kormánytöbbségnek.` : `A miniszterelnök és ${L?.name} viszonya ${relate(L!, pm!) < -10 ? 'régóta terhelt' : 'eddig kiegyensúlyozott volt'}.`]], 0.5, -0.3);
        ask(c, 'pm', `A ${P.short} követelése: ${want}`, `Ha elutasítod, a partner a kormánytöbbséget is kockára teheti (${seatsOf(n, P.id)} mandátum).`, [
          o('yes', 'A követelés teljesítése', 'A kormány beépíti a javaslatot a programjába.', [{ t: 'policy', id: q.id, v: up ? 2 : -2 }, mem(L?.id ?? '', pm?.id ?? '', 'teljesített ígéret', 0.8), rel(L?.id ?? '', pm?.id ?? '', 8), capital(-5)], { pragmatism: 0.6, loyalty: 0.3 }),
          o('swap', 'Csereajánlat: később, máshol engedünk', 'Kompromisszum született egy későbbi ütemezésről.', [mem(L?.id ?? '', pm?.id ?? '', 'ígéret', 0.2), capital(-2)], { patience: 0.6, openness: 0.4 }),
          o('no', 'Elutasítás', 'A miniszterelnök szerint a koalíciós szerződés nem tartalmaz ilyet.', [mem(L?.id ?? '', pm?.id ?? '', 'elutasítás', -0.7), rel(L?.id ?? '', pm?.id ?? '', -14)], { temper: 0.5, integrity: 0.2 }),
        ], 8, true); }
      else { const x = ch(c); g.coherence = clamp(g.coherence + (x === 'yes' ? 0.08 : x === 'swap' ? 0.01 : -0.14), 0.05, 0.95); const quit = x !== 'yes' && L && pm && g.coherence < 0.35 && r.bool(clamp(0.2 - relate(L, pm) / 90 + 0.5 * (0.4 - g.coherence), 0.05, 0.85));
        if (quit) { const y = [`koalíciós vita: a ${P.short} követelését (${want}) a kormányfő ${x === 'no' ? 'elutasította' : 'későbbre halasztotta'}`, `a kormány egysége ${num(g.coherence, 2)}-re csökkent (0,35 alatt a partner kilépése lehetséges)`, `a ${P.short} ${seatsOf(n, P.id)} mandátummal távozott; a kormány mögött ${g.parties.filter((p) => p !== P.id).reduce((s, p) => s + seatsOf(n, p), 0)} képviselő maradt a ${n.mps.length}-ból`, ...mine(c)];
          because(w, 'coalition:' + P.id, y); for (const m of g.ministers) if (actor(n, m.actor)?.party === P.id) because(w, 'minister:' + m.post, [`a ${P.short} kilépett a kormányból, miniszterei távoztak`, y[0]], 200);
          const out = g.ministers.map((m) => actor(n, m.actor)).filter((x) => x?.party === P.id); g.parties = g.parties.filter((p) => p !== P.id); g.ministers = g.ministers.filter((m) => actor(n, m.actor)?.party !== P.id); tell(c, [`Kilépett a kormányból a ${P.short}`, `Felbomlott a koalíció: távozik a ${P.short}`], [[real(L) ? 'A párt felmondta a koalíciós szerződést.' : `${L!.name}: „Nem adjuk a nevünket ehhez.”`, real(...out) ? 'A párt miniszterei távoztak a tisztségükből.' : 'A miniszterek még aznap benyújtották a lemondásukat.'], [`A kormány mögött ${g.parties.reduce((s, p) => s + seatsOf(n, p), 0)} képviselő maradt.`]], 0.88, -0.6); startThread(w, 'confidence', { cause: String(t.data.last), delay: r.int(5, 18), data: { child: 1 } }); }
        else tell(c, [`Elült a koalíciós vihar`, `Megegyeztek a kormánypártok`], [[real(L, pm) ? (x === 'no' ? 'A kormánypártok együttműködése a javaslat nélkül folytatódik.' : 'A kormánypártok megállapodtak a vitatott kérdésben.') : x === 'no' ? 'A kisebbik párt egyelőre lenyelte az elutasítást, de számon tartja.' : 'Közös sajtótájékoztatón méltatták a megállapodást.']], 0.38, 0.2); end(c); }
    },
  },
  confidence: {
    topic: 'parliament', issue: 'integrity', cool: 1.2, hazard: (w) => { const g = gov(w); if (!g || g.caretaker || w.nation.formation) return 0; const s = g.parties.reduce((a, p) => a + seatsOf(w.nation, p), 0); return s * 2 <= w.nation.mps.length ? 1.6 : 0.02 + 0.3 * Math.max(0, 0.3 - w.nation.approval / 100); }, start: (c) => !!opposition(c.w) && !!gov(c.w),
    step: (c) => {
      const { w, t } = c, n = w.nation, op = party(n, opposition(w)), L = actor(n, op?.leader); if (!op || !L || !gov(w) || gov(w)!.caretaker) return end(c);
      t.actors = [L.id, gov(w)!.pm]; tell(c, [`Bizalmatlansági indítványt nyújt be a ${op.short}`, real(L) ? 'Öt nap múlva szavaznak a kormány elleni indítványról' : `${L.name} megbuktatná a kormányt`], [[w.countries[w.focus].inst.noConfidence === 'constructive' ? (real(L) ? `Az alkotmány konstruktív indítványt ír elő; az indítványban megnevezett jelölt ${L.name}.` : `Az alkotmány konstruktív indítványt ír elő: a javaslat szerint ${L.name} lenne a miniszterelnök.`) : 'Az indítvány elfogadása a kormány bukását jelentené.']], 0.72, -0.4);
      { const g = gov(w)!, gs = g.parties.reduce((a, p) => a + seatsOf(n, p), 0); because(w, 'confidence', [gs * 2 <= n.mps.length ? `a kormány kisebbségben van: ${gs} mandátum a ${n.mps.length}-ból` : `a kormány megítélése ${num(Math.round(n.approval))}% (30% alatt nő a bizalmatlansági indítvány esélye)`, `az indítványról a legnagyobb ellenzéki párt, a ${op.short} döntött`], 8); }
      n.schedule.push({ day: w.day + 5, what: 'noconfidence', data: { by: op.id, candidate: L.id, cause: String(t.data.last) } }); end(c);
    },
  },
  leadership: {
    topic: 'party', issue: 'integrity', cool: 0.9, hazard: (w) => { let h = 0; for (const p of w.nation.parties) if (p.active && seatsOf(w.nation, p.id) > 0) h += (0.25 + 1.3 * (w.nation.support[p.id] ?? 0)) * Math.max(0, 0.58 - p.cohesion) * 1.7 + 0.03; return clamp(h, 0, 0.7); },
    start: (c) => { const { w, t, r } = c, n = w.nation; if (!t.data.party) { const p = r.weighted(n.parties.filter((x) => x.active && !isResidual(x) && politicians(n, x.id).length > 2), (x) => 0.05 + Math.max(0, 0.62 - x.cohesion) + (actor(n, x.leader)!.approval < 40 ? 0.2 : 0)); if (!p) return false; t.data.party = p.id; } const P = party(n, String(t.data.party)); if (!P) return false; if (!t.data.forced && w.day - (n.effect['lead:' + P.id] ?? -9999) < 800) return false; n.effect['lead:' + P.id] = w.day; const l = politicians(n, P.id).filter((a) => a.id !== P.leader); if (!l.length) return false; const L = actor(n, P.leader); const a = pickActor(r, l, (x) => (0.1 + x.traits.ambition ** 2) * (0.2 + x.fame) * (L ? clamp(0.6 - relate(x, L) / 90, 0.1, 1.8) : 1) * (1.2 - x.traits.loyalty)); if (!a) return false; t.actors = [a.id, P.leader]; return true; },
    step: (c) => {
      const { w, t, r } = c, n = w.nation, P = party(n, String(t.data.party)), a = actor(n, t.actors[0]), L = actor(n, t.actors[1]); if (!P || !a) return end(c);
      const forced = !!t.data.forced || !L?.active;
      if (t.stage === 0 && !forced && L) { const g = L.mem.filter((m) => m.who === a.id).length + a.mem.filter((m) => m.who === L.id).length; tell(c, [real(a) ? `Tisztújítás jöhet a ${P.short} élén: ${a.name} is jelölt` : `${a.name} kihívja a pártelnököt a ${P.short} élén`, real(a, L) ? `Napirenden a ${P.short} elnöki tisztsége` : `Nyílt hatalmi harc a ${P.short} vezetésében`], [real(a) ? [`Az elnöki tisztségre ${a.name} is jelölt.`, `A párt elnöki tisztségére két jelölt van: ${L.name} és ${a.name}.`] : [`${a.name} szerint a párt elvesztette a kapcsolatot a választóival.`, `„Új irány kell” – jelentette ki ${a.name}.`], [real(a, L) ? 'Az elnök személyéről a párt kongresszusa dönthet.' : g > 2 ? `A két politikus között korábbi sérelmek is állnak.` : `${L.name} eddig egységesnek mondta a pártot.`]], 0.4 + 0.35 * clamp01((n.support[P.id] ?? 0) * 3), -0.2);
        ask(c, 'party:' + P.id, real(a) ? `Tisztújítás a ${P.short} élén` : `Kihívó a párt élén: ${a.name}`, `A párton belüli egység ${Math.round(P.cohesion * 100)}%-os. ${real(a) ? `Az elnöki tisztség másik jelöltje ${a.name}.` : `${a.name} tisztújítást követel.`}`, [
          o('vote', 'Tisztújítás kiírása', 'A küldöttek dönthetnek.', [pty(P.id, 'cohesion', 0.03)], { integrity: 0.6, openness: 0.4 }),
          o('deal', real(a) ? 'Alelnöki tisztség a másik jelöltnek' : 'Egyezség: alelnöki poszt a kihívónak', real(a) ? 'A másik jelölt bekerül a párt szűk vezetésébe.' : 'A kihívó bekerül a szűk vezetésbe.', [rel(a.id, L.id, 22), mem(a.id, L.id, 'egyezség', 0.6), pty(P.id, 'cohesion', 0.05), pty(P.id, 'credibility', -0.01)], { pragmatism: 0.8 }),
          o('purge', real(a, L) ? 'A párt vezetésének átalakítása' : 'A kihívó háttérbe szorítása', real(a) ? 'A másik jelölt nem kap tisztséget a párt vezetésében.' : real(L) ? 'A kihívó kikerül a párt vezetéséből.' : 'A kihívót megfosztják pozícióitól.', [rel(a.id, L.id, -40), mem(a.id, L.id, 'megaláztatás', -1), pty(P.id, 'cohesion', -0.05)], { temper: 0.8, integrity: -0.4 }),
        ], 7); return; }
      const x = ch(c) || 'vote';
      if (forced || x === 'vote') { const s = (z: Actor) => 0.9 * z.fame + 0.5 * z.skills.rhetoric + 0.012 * (z.approval - 45) + 0.4 * z.traits.charisma + r.n(0, 0.25); const run = politicians(n, P.id).filter((z) => z.id === a.id || z.fame > 0.35).filter((z) => forced ? z.id !== t.actors[1] : z.id === a.id).slice(0, 4); const best = [...run].sort((p, q) => s(q) - s(p))[0] ?? a; const win = forced || !L || s(best) > s(L) + 0.18;
        if (win) {
          // elnöki rendszerben a pártvezetés változása nem érinti a közvetlenül választott elnököt; parlamenti rendszerben a kormányfői tisztség az új pártelnökre száll
          const old = L, head = !!old && gov(w)?.pm === old.id, fixed = head && w.countries[w.focus].inst.system === 'presidential', swap = head && !fixed && w.player?.actor !== old!.id, title = old?.role ?? 'miniszterelnök';
          const gone = forced && L ? whyOf(w, 'out:' + L.id, false).map((q) => `az előző elnök ${q}`) : []; if (forced && L && !gone.length && !n.because?.['leader:' + P.id]) gone.push(!L.active ? (L.q ? 'az előző elnök távozott a tisztségből' : 'az előző elnök távozott a közéletből (kitalált szereplő)') : L.party !== P.id ? 'az előző elnök már nem a párt tagja' : '');
          because(w, 'leader:' + P.id, [...gone, forced ? 'az elnöki tisztség megüresedett: a párt kongresszusa új elnököt választott' : `tisztújítás a ${P.short} élén: a küldöttek többsége a kihívót választotta a hivatalban lévő elnökkel szemben`, `a párt egysége ${num(P.cohesion, 2)}${P.cohesion < 0.58 ? ' (0,58 alatt nő a vezetőváltás esélye)' : ''}, támogatottsága ${pct(n.support[P.id] ?? 0)}`, 'a küldöttek szavazatát a jelöltek ismertsége és megítélése adja (véletlen taggal)', ...mine(c)], 2);
          if (swap) because(w, 'pm', [`a kormányt vezető ${P.short} új elnököt választott`, 'parlamentáris rendszerben a kormányfői tisztség a kormányt vezető párt új elnökére szállt'], 2);
          P.leader = best.id; if (gov(w)?.pm !== best.id) best.role = swap ? title : 'pártelnök'; best.since = w.day; best.fame = clamp01(best.fame + 0.2); if (swap) gov(w)!.pm = best.id;
          if (old && !fixed) { old.role = 'volt pártelnök'; if (old.id === w.player?.actor) old.role = 'képviselő'; } P.cohesion = clamp(P.cohesion + r.range(-0.08, 0.08), 0.2, 0.9); P.credibility = clamp(P.credibility + 0.03, 0.1, 0.9); tell(c, [`${best.name} a ${P.short} új elnöke`, `Vezetőváltás: ${best.name} került a ${P.short} élére`], [real(best) ? [`Az új elnök megválasztásáról a párt kongresszusa döntött.`, `A párt új elnöke ${best.name}.`] : [`${best.name} ${ISSUES[best.issue]} ügyét jelölte meg fő feladatként.`, 'Az új elnök a megosztottság lezárását ígérte.']], 0.55 + 0.35 * clamp01((n.support[P.id] ?? 0) * 2), 0.2); P.focusIssue = best.issue; shiftSupport(n, P.id, r.range(-0.02, 0.07)); }
        else { forget(w, 'leader:' + P.id); tell(c, [`${L!.name} maradt a ${P.short} elnöke`, real(L) ? `A ${P.short} elnöke továbbra is ${L!.name}` : `Megvédte pozícióját ${L!.name}`], [[`A ${real(a) ? 'másik jelölt' : 'kihívó'} a szavazatok ${Math.round(clamp(38 + r.n(0, 7), 18, 49))} százalékát kapta.`]], 0.45, 0.1); P.cohesion = clamp(P.cohesion + 0.03, 0.2, 0.92); } end(c); }
      else { forget(w, 'leader:' + P.id); tell(c, x === 'purge' ? [real(a) ? `Átalakult a ${P.short} vezetése` : `Kizárták a vezetésből: ${a.name}`, real(a, L) ? `Változás a ${P.short} vezetésében` : `Leszámolás a ${P.short} vezetésében`] : [`Egyezség a ${P.short} vezetésében`], [[x === 'purge' ? (real(a) ? 'A párt vezetőségének összetétele megváltozott.' : 'A kihívó nem zárta ki, hogy saját mozgalmat alapít.') : real(a, L) ? 'A párt vezetése megállapodott a tisztségek elosztásáról.' : 'A két politikus közös fotóval zárta le a vitát.']], 0.4, x === 'purge' ? -0.3 : 0.2); if (x === 'purge' && a.traits.ambition > 0.5 && r.bool(0.45)) { startThread(w, 'newparty', { cause: String(t.data.last), actors: [a.id], delay: r.int(20, 120), data: { child: 1, issue: a.issue, split: P.id } }); because(w, 'founder:' + a.id, [`a ${P.short} vezetése háttérbe szorította a tisztújítást követelő kihívót, aki ezután saját pártot szervezett`, `a ${P.short} egysége ekkor ${num(P.cohesion, 2)}`, ...mine(c)], 320); } end(c); }
    },
  },
  newparty: {
    topic: 'party', issue: 'integrity', cool: 1.8, // az új párt esélye a pártrendszer átjárhatóságán múlik (dokumentált választási ingadozás és választási rendszer: polity/renewal.ts), nem a zaj mértékén (effect.loose):
    // két nagy párt pillanatnyi fölénye egy képlékeny pártrendszerben nem zárja el az utat az új belépő elől
    hazard: (w) => { const n = w.nation, k = n.parties.filter((p) => p.active).length; const open = permeability(w.countries[n.id]); return clamp((52 - n.satisfaction) * 0.03 + (k < 5 && open > 0.8 ? 0.35 : 0.08) - 0.05 * Math.max(0, k - 7) + (noContest(w.countries[n.id]) ? 0 : 0.6 * loners(n)), 0, 1.1) * open; }, // a párt nélküli („egyéb”) szavazók új mozgalommal megszólíthatók, ahol van valódi politikai verseny: ugyanaz a tag, mint a többi ország modelljében (polity/renewal.ts: entryChance)
    start: (c) => { const { w, t, r } = c, n = w.nation; if (n.parties.filter((p) => p.active).length > 10) return false; if (!t.data.issue) t.data.issue = worst(w, r.shuffle(['living', 'housing', 'integrity', 'energy', 'rural', 'health', 'education', 'europe', 'jobs', 'family'] as IssueId[]).slice(0, 5)); const k = String(t.data.issue) as IssueId; const N: Record<string, string[]> = { living: ['Tisztes Megélhetés', 'Bér és Kenyér', 'Szolidaritás Népe'], housing: ['Otthont Mindenkinek', 'Lakhatási Fordulat', 'Új Falak'], integrity: ['Tiszta Lap', 'Átlátszó Állam', 'Számadás'], energy: ['Zöld Horizont', 'Élő Folyók', 'Holnap Föld'], rural: ['Falvak Szövetsége', 'Tanyavilág', 'Vidék Hangja'], health: ['Gyógyuló Ország', 'Egészség Pártja'], education: ['Tudás Köre', 'Nyitott Iskola'], europe: ['Közös Európa', 'Európai Középút'], jobs: ['Munka Pártja 21', 'Dolgozók Fóruma'], family: ['Családok Ligája', 'Három Nemzedék'], safety: ['Rend és Biztonság'], pensions: ['Idősek Szava'], taxes: ['Könnyebb Teher'] }; const free = (N[k] ?? N.integrity).filter((x) => !n.parties.some((p) => p.name.startsWith(x))); t.data.name = free.length ? r.pick(free) : r.pick(['Megújulás', 'Fordulat', 'Közép', 'Remény', 'Egyensúly', 'Nemzedék', 'Kapocs']) + ' ' + ymd(w.day).y; const own = actor(n, t.actors[0]); if (!own) { const f = createActor(n, r, poolOf(n.id), 'politician', 'mozgalomvezető', null, ymd(w.day).y, { fame: r.range(0.2, 0.5) }); f.traits.ambition = Math.max(0.6, f.traits.ambition); f.issue = k; t.actors = [f.id]; } return true; },
    step: (c) => {
      const { w, t, r } = c, n = w.nation, a = actor(n, t.actors[0]), nm = String(t.data.name), i = t.data.issue as IssueId; if (!a) return end(c);
      if (t.stage === 0) { tell(c, [`Új mozgalom indul: ${nm}`, real(a) ? `Mozgalom indul ${nm} néven` : `${a.name} mozgalmat szervez ${nm} néven`], [[real(a) ? `A mozgalom fő témája: ${ISSUES[i]}.` : `${a.name} szerint a pártok évek óta magukra hagyják azokat, akiknek ${the(ISSUES[i])} ${ISSUES[i]} ügye a legfontosabb.`], [t.data.split ? `Több helyi szervezet is átlépne a ${party(n, String(t.data.split))?.short ?? 'régi párt'} soraiból.` : 'Néhány hét alatt több ezren jelentkeztek önkéntesnek.']], 0.44, 0.1, {}, true); mediaPush(n, i, 0.2); wait(c, 25, 80); }
      else { const need = clamp(0.25 + (54 - n.satisfaction) * 0.02 + a.traits.charisma * 0.5 + a.fame * 0.4, 0.1, 0.92); if (!r.bool(need)) { tell(c, [`Elhalt a ${nm} mozgalom`, `Nem lesz párt ${nm} néven`], [['A szervezők a pénz- és időhiányra hivatkoztak.', 'A belső viták szétfeszítették a mozgalmat.']], 0.3, -0.1); return end(c); }
        const id = 'U' + n.seq++, colors = ['#d8a13a', '#9a6fd0', '#4fb3a1', '#d4688f', '#6d8fe8', '#c2784f', '#8fae4a', '#5fa8d3'].filter((x) => !n.parties.some((p) => p.active && p.color === x)); const P = makeParty({ id, name: nm, short: nm.split(' ').slice(0, 2).join(' '), color: colors.length ? r.pick(colors) : '#999999', founded: ymd(w.day).y }, false, r); P.focusIssue = i; P.org = 0.15; P.funds = r.int(60, 220); P.members = r.int(300, 2500); P.credibility = clamp(0.5 + 0.2 * a.traits.integrity, 0.3, 0.8); n.parties.push(P);
        a.party = id; a.kind = 'politician'; staffParty(n, P, r, poolOf(n.id), ymd(w.day).y, 4); const dummy = actor(n, P.leader); if (dummy) dummy.role = 'alelnök'; P.leader = a.id; a.role = 'pártelnök'; a.active = true; const old = t.data.split ? party(n, String(t.data.split)) : null, sp = old ? clamp(+(t.data.share ?? 0), 0, 0.6) : 0; const s0 = clamp(0.014 + 0.06 * a.fame + 0.05 * a.traits.charisma + 0.05 * Math.max(0, 0.5 - n.perf[i]) + 0.004 * Math.max(0, 52 - n.satisfaction) + 0.45 * sp * (n.support[old?.id ?? ''] ?? 0), 0.01, sp ? 0.26 : 0.16); if (old) P.from = old.id;
        // területi mintázat: a szintje a körzetenként legerősebb párthoz mért országos átlag (nem követi körzetről körzetre a legerősebb pártot), a formája a kiváló pártnál
        // az anyapárt bázisa, az új mozgalomnál saját, régiónként közös erősségek; a mértékét a választói modell igazítja az ország területi különbségeihez (model.ts: geo0)
        { const others = n.parties.filter((p) => p.active && p.id !== id), top = (x: typeof n.cons[number]): number => Math.max(...others.map((p) => x.base[p.id] ?? -9)), reg: Record<string, number> = {};
          let M = 0, E = 0, pm = 0, pe = 0; for (const x of n.cons) { M += top(x) * x.electors; E += x.electors; const b = old ? x.base[old.id] ?? -9 : -9; if (b > -9) { pm += b * x.electors; pe += x.electors; } } M /= E || 1; pm /= pe || 1;
          const lvl = M - 3.3 - 1.8 * (1 - permeability(w.countries[n.id])) + s0 * 20;
          for (const x of n.cons) { const b = old ? x.base[old.id] ?? -9 : -9; x.base[id] = lvl + (b > -9 ? b - pm : 0.15 * (reg[x.region] ??= r.n(0, 1))) + r.n(0, 0.16); } }
        // az önálló mozgalomhoz a gyűjtősor szavazóinak egy része is csatlakozik (az alapító karizmája szerint): körzetenként annyi kerül át, amennyi onnan hiányzik
        const un = old ? 0 : loners(n), j = un > 0 ? 0.15 + 0.3 * a.traits.charisma : 0;
        if (j > 0) for (const q of n.parties) if (q.active && isResidual(q)) for (const x of n.cons) { const b = x.base[q.id]; if (b === undefined || b <= -9) continue; const k = j * partyless(q, n.support[q.id] ?? 0); x.base[id] = dlog(dexp(x.base[id]) + k * dexp(b)); x.base[q.id] = b + dlog(1 - k); }
        for (const g of n.groups) g.aff[id] = (g.salience[i] - 0.08) * 4 + r.n(0, 0.12);
        because(w, 'party:' + id, [`a mozgalom fő ügye: ${ISSUES[i]} (az ügy megítélése ${num(n.perf[i], 2)}, az ország elégedettsége ${num(Math.round(n.satisfaction))}/100)`, old ? `a ${old.short} soraiból vált ki${sp ? `: a kiváló áramlat súlya a pártban ${num(Math.round(sp * 100))}%` : ''}; a ${old.short} támogatottsága ekkor ${pct(n.support[old.id] ?? 0)}` : `az országban ${n.parties.filter((p) => p.active).length - 1} párt működött; a pártrendszer átjárhatósága ${num(permeability(w.countries[n.id]), 2)}`, `a mozgalom párttá alakulásának esélyét az elégedetlenség és az alapító ismertsége növeli (véletlen taggal); a párt induló támogatottsága a modellben ${pct(s0)}`, un > 0.05 && `a választók ${pct(un)}-a egyik szervezett párthoz sem tartozott („egyéb”): közülük minden ${num(Math.max(2, Math.round(1 / j)))}. az új párthoz csatlakozott`]);
        if (old) { shiftSupport(n, old.id, -(0.12 + 0.9 * sp)); old.cohesion = clamp(old.cohesion + (sp ? 0.06 : -0.04), 0.2, 0.95); if (sp) for (const f of old.factions) if (f.issue === i) f.loyalty = 0.6; let k = 0; const max = Math.round(seatsOf(n, old.id) * (sp ? sp * r.range(0.5, 0.9) : r.range(0.04, 0.16))); for (const m of [...n.mps].sort((x, y) => x.loyalty - y.loyalty)) if (k < max && m.party === old.id && m.loyalty < 0.62 + sp && m.actor !== old.leader && m.actor !== n.government?.pm && m.actor !== w.player?.actor) { m.party = id; k++; const cc = n.cons.find((x) => x.id === m.cid); if (cc?.mp) cc.mp.party = id; } if (k) t.data.mps = k; }
        tell(c, [`Megalakult a ${nm}`, `Új párt a színen: ${nm}`], [[`Az alakuló kongresszus ${rag(a.name, 't')} választotta elnöknek.`], [t.data.mps ? `${t.data.mps} országgyűlési képviselő is átült az új párt soraiba.` : `A párt a következő választáson országos listát állítana.`]], 0.6, 0.2); end(c); }
    },
  },
  courtcase: {
    topic: 'parliament', issue: 'integrity', cool: 1.5, hazard: (w) => (w.nation.bills.some((b) => b.stage === 'law' && w.day - b.day < 240) ? 0.5 : 0),
    start: (c) => { const { w, t, r } = c; const l = w.nation.bills.filter((b) => b.stage === 'law' && b.changes.length && w.day - b.day < 240 && !b.special); if (!l.length) return false; const b = r.pick(l); t.data.bill = b.id; t.data.title = b.title; t.actors = [inst(w, 'az alkotmánybíróság elnöke')?.id ?? '']; return true; },
    step: (c) => { const { w, t, r } = c, n = w.nation, b = n.bills.find((x) => x.id === t.data.bill); if (!b) return end(c); if (t.stage === 0) { tell(c, [`Alkotmánybírósághoz fordultak: ${b.title}`, `Megtámadták a törvényt: ${b.title}`], [[real(actor(n, party(n, opposition(w))?.leader)) ? `${TheW(oppName(w))} kérte a törvény vizsgálatát; a beadvány tárgya a jogkorlátozás arányossága.` : `${oppName(w)} képviselői szerint a szabályozás aránytalanul korlátoz jogokat.`, 'Egyetemi jogászok is aggályosnak tartják a törvényt.']], 0.42, -0.2); wait(c, 40, 110); } else { if (r.bool(0.18 + 0.25 * eco(w).trust)) { for (const x of b.changes) n.policy[x.policy] = x.from; b.note = 'megsemmisítve'; tell(c, [`Megsemmisítette az Alkotmánybíróság: ${b.title}`, `Elbukott a törvény az Alkotmánybíróságon`], [['A testület a felkészülési idő hiányát kifogásolta.', 'Az indoklás szerint a szabályozás sérti az arányosság követelményét.']], 0.6, -0.4); } else tell(c, [`Alkotmányos a törvény: ${b.title}`], [['A testület elutasította az indítványt.']], 0.33, 0.1); end(c); } },
  },
  referendum: {
    topic: 'politics', issue: 'living', cool: 2.6, hazard: (w) => (w.nation.campaign ? 0 : clamp(0.12 + (50 - w.nation.satisfaction) * 0.03, 0.05, 0.9)),
    start: (c) => { const { w, t, r } = c; const l = [...POLICY.values()].filter((p) => Math.abs(w.nation.policy[p.id] - p.base) > p.step * 1.5 || p.id === 'pensionage' || p.id === 'workmigr'); const p = r.pick(l); t.data.pol = p.id; t.data.issue = p.issue; t.data.dir = w.nation.policy[p.id] >= p.base ? -1 : 1; t.actors = [party(w.nation, opposition(w))?.leader ?? '']; return !!opposition(w); },
    step: (c) => {
      const { w, t, r } = c, n = w.nation, p = POLICY.get(String(t.data.pol))!, what = +t.data.dir > 0 ? p.up : p.down, op = party(n, opposition(w));
      if (t.stage === 0) { tell(c, [`Aláírásgyűjtés indul: népszavazás a kérdésről – ${p.name.toLowerCase()}`, `Népszavazást kezdeményeznek: ${what}`], [[`A kötelező népszavazáshoz kétszázezer érvényes aláírás kell.`], [`A kezdeményezés élén a ${op?.short ?? 'civil mozgalom'} áll.`]], 0.46, 0); wait(c, 60, 110); }
      else if (t.stage === 1) { const sig = Math.round(clamp(120 + (56 - n.satisfaction) * 9 + 160 * (op?.org ?? 0.4) + r.n(0, 40), 40, 620)); if (sig < 200) { tell(c, ['Nem gyűlt össze elég aláírás a népszavazáshoz'], [[`Mintegy ${sig} ezer érvényes aláírást adtak le, a szükséges kétszázezer helyett.`]], 0.36, -0.1); return end(c); } tell(c, [`${sig} ezer aláírás: népszavazás lesz`, `Kiírták a népszavazást: ${what}`], [['A köztársasági elnök kitűzte az időpontot.', 'Mindkét oldal megkezdte a kampányt.']], 0.62, 0.1); n.schedule.push({ day: w.day + r.int(55, 90), what: 'referendum', data: { policy: p.id, dir: t.data.dir, by: op?.id ?? '', cause: String(t.data.last), title: what } }); end(c); }
    },
  },
  alliance: {
    topic: 'party', issue: 'integrity', cool: 1.6, hazard: (w) => { const c = w.countries[w.focus], d = c.nextElection - w.day; return d > 60 && d < 420 && small(w).length >= 2 ? 2.2 : 0; }, start: (c) => !!closePair(c.w),
    step: (c) => { const { w, t, r } = c, n = w.nation, s = closePair(w); if (t.stage === 0 && !s) return end(c); if (t.stage === 0 && s) { t.data.a = s[0].id; t.data.b = s[1].id; t.actors = [s[0].leader, s[1].leader]; tell(c, [`Összefogásról tárgyal a ${s[0].short} és a ${s[1].short}`, `Közös indulásról egyeztet két kisebb párt`], [[`Külön-külön egyik pártnak sincs biztos esélye a bejutásra.`]], 0.4, 0.1); wait(c, 15, 45); } else { const a = party(n, String(t.data.a)), b = party(n, String(t.data.b)); if (!a?.active || !b?.active) return end(c); const la = actor(n, a.leader)!, lb = actor(n, b.leader)!; const ok = !isPlayerParty(w, a.id) && !isPlayerParty(w, b.id) && close(n, a, b) && r.bool(clamp(0.45 + relate(la, lb) / 120 + 0.3 * (la.traits.pragmatism - 0.5), 0.08, 0.9)); if (ok) { because(w, 'party:' + b.id, [`összefogás a választás előtt: külön-külön egyik párt bejutása sem volt biztos (${a.short} ${pct(n.support[a.id] ?? 0)}, ${b.short} ${pct(n.support[b.id] ?? 0)}; ${n.electoral.threshold > 0 ? `a bejutási küszöb ${pct(n.electoral.threshold, 0)}` : 'bejutási küszöb nincs, a modell az 5% alatti pártokat tekinti veszélyeztetettnek'})`, `a két párt illeszkedése ${num(compat(n, a, b), 2)}`, `a választásig ${w.countries[w.focus].nextElection - w.day} nap volt hátra`]); mergeInto(w, a.id, b.id); tell(c, [`Egyesült a ${a.short} és a ${b.short}`, `Közös listán indul a ${a.short} és a ${b.short}`], [[`Az elnöki tisztséget ${la.name} tölti be.`]], 0.55, 0.3); } else tell(c, [`Megszakadtak a tárgyalások a ${a.short} és a ${b.short} között`], [[real(la, lb) ? 'A két párt külön-külön készül a választásra.' : `${lb.name} szerint a másik fél nem egyenrangú partnerként kezelte őket.`]], 0.38, -0.2); end(c); } },
  },
  ministerrow: {
    topic: 'politics', issue: 'taxes', cool: 0.9, hazard: (w) => { const g = gov(w); return g && !g.caretaker ? 0.5 + 0.8 * Math.max(0, eco(w).deficit - 0.035) * 20 : 0; },
    start: (c) => { const { w, t, r } = c, n = w.nation, g = gov(w); if (!g) return false; const f = g.ministers.find((m) => m.post === 'finance'), o2 = r.pick(g.ministers.filter((m) => m.post !== 'finance' && m.actor !== w.player?.actor)); if (!f || !o2 || f.actor === w.player?.actor) return false; t.actors = [f.actor, o2.actor]; t.data.post = o2.post; const m = Object.entries(ISSUE_POST).find((x) => x[1] === o2.post); t.data.issue = m ? m[0] : 'taxes'; return !!actor(n, f.actor); },
    step: (c) => { const { w, t } = c, n = w.nation, a = actor(n, t.actors[0]), b = actor(n, t.actors[1]); if (!a || !b || !gov(w)) return end(c); const M = POSTS[t.data.post as PostId] ?? 'érintett tárca', rl = real(a, b); if (t.stage === 0) { tell(c, rl ? [`Két tárca eltérő költségvetési igénye a kormány előtt`, `Költségvetési egyeztetés a kormányülésen: ${theW(M)} többletforrást kér`] : [`Összecsapott a két miniszter: ${a.name} és ${b.name}`, `Pénzügyi vita a kormányülésen: ${b.name} többet kér`], [[real(b) ? `${TheW(M)} és a pénzügyi tárca álláspontja eltér a források elosztásáról.` : `${b.name} nyilvánosan bírálta a pénzügyi tárcát.`, real(a) ? 'A pénzügyi tárca tervében a jelenlegi keretek szerepelnek.' : `${a.name} szerint „a kívánságlista nem költségvetés”.`]], 0.42, -0.3); ask(c, 'pm', rl ? 'Két tárca vitája a költségvetési keretekről' : 'Vita két miniszter között', rl ? `${TheW(M)} többletforrást kér; a pénzügyi tárca tervében a jelenlegi keretek szerepelnek.` : `${b.name} többletforrást kér a tárcájának, ${a.name} tartaná a kereteket.`, [
      o('fin', rl ? 'A költségvetési keretek megtartása' : `${a.name} támogatása`, rl ? 'A tárcák kerete nem változik.' : 'A miniszterelnök a fegyelmezett költségvetés mellé állt.', [mem(b.id, gov(w)!.pm, 'nem állt mellém', -0.5), mem(a.id, gov(w)!.pm, 'támogatott', 0.5), cost(-0.03)], { integrity: 0.4, pragmatism: 0.4 }, -0.03),
      o('line', rl ? 'Többletforrás a tárcának' : `${b.name} támogatása`, rl ? `${TheW(M)} többletforrást kap.` : 'A tárca többletforrást kap.', [mem(a.id, gov(w)!.pm, 'felülbírált', -0.5), mem(b.id, gov(w)!.pm, 'támogatott', 0.5), cost(0.1), issue(t.data.issue as IssueId, 0.05)], { openness: 0.5 }, 0.1),
      o('quiet', rl ? 'A vita lezárása a keretek változtatása nélkül' : 'Mindkettőjük rendreutasítása', rl ? 'A kérdés lekerült a kormányülés napirendjéről.' : 'A miniszterelnök zárt ajtók mögött rendezte a vitát.', [rel(a.id, gov(w)!.pm, -6), rel(b.id, gov(w)!.pm, -6), appr(gov(w)!.pm, 0.8)], { temper: 0.5, ambition: 0.3 }),
    ], 7); } else end(c); },
  },
  // ------------------------------------------------ külvilág
  eufunds: {
    topic: 'diplomacy', issue: 'europe', cool: 1.6, hazard: (w) => (w.countries[w.focus].orgs.includes('EU') ? clamp(0.5 + 1.6 * (0.55 - eco(w).trust), 0.15, 1.6) : 0), start: (c) => { c.t.data.eur = c.r.int(4, 26) * 100; c.t.data.topic = c.r.pick(['közbeszerzési verseny', 'bírósági önállóság', 'vagyonnyilatkozatok ellenőrzése', 'ügyészi együttműködés', 'víz- és energiapolitika', 'akadémiai szabadság']); c.t.actors = [inst(c.w, 'EU-főtárgyaló')?.id ?? '']; return true; },
    step: (c) => {
      const { w, t, r } = c, A = actor(w.nation, t.actors[0]);
      if (t.stage === 0) { tell(c, [`${num(+t.data.eur)} millió euró sorsa dőlhet el Brüsszelben`, `Feltételeket szabott Brüsszel: ${t.data.topic}`], [[`A Bizottság a következő kifizetést ${theW(String(t.data.topic))} ügyében vállalt lépésekhez köti.`], [`${A?.name ?? 'A főtárgyaló'} szerint hetek kérdése a megállapodás.`]], 0.5, -0.1, {}, true);
        ask(c, 'foreign', `Uniós források: ${t.data.topic}`, `${num(+t.data.eur)} millió euró vár kifizetésre.`, [
          o('reform', 'A kért reform vállalása', 'A kormány törvénymódosítást ígért határidővel.', [{ t: 'policy', id: 'anticorr', v: 1 }, { t: 'flag', k: 'euRel', v: 12 }, cost(-0.0009 * +t.data.eur), support(mainParty(w), 0.006, ['graduates', 'young'])], { integrity: 0.6, pragmatism: 0.4 }),
          o('bargain', 'Alku: részleges vállalás', 'A felek részmegállapodást kötöttek.', [{ t: 'flag', k: 'euRel', v: 3 }, cost(-0.0004 * +t.data.eur)], { pragmatism: 0.8, patience: 0.3 }),
          o('fight', 'Konfrontáció és jogi út', 'A kormány az uniós bírósághoz fordul.', [{ t: 'flag', k: 'euRel', v: -14 }, support(mainParty(w), 0.012, ['rural', 'elderly']), support(mainParty(w), -0.02, ['graduates', 'young']), shock('premium', 0.002, 14)], { temper: 0.8, openness: -0.5 }),
        ], 12); }
      else { const x = ch(c); tell(c, x === 'fight' ? ['Befagytak az uniós kifizetések'] : ['Megérkezett az uniós pénz', 'Zöld utat kapott a kifizetés'], [[x === 'fight' ? 'A beruházások egy része hazai pénzből folytatódik.' : 'A pénzből utak, iskolák és hálózatok épülhetnek.', r.bool(0.5) ? 'Az ellenzék a részletek nyilvánosságát kéri.' : 'A piac kedvezően fogadta a hírt.']], 0.44, x === 'fight' ? -0.4 : 0.4); end(c); }
    },
  },
  neighbour: {
    topic: 'diplomacy', issue: 'europe', cool: 1.1, hazard: (w) => (w.intl ? 0 : 0.55), // a vitákat a nemzetközi modul indítja a két ország helyzetéből (dispute)
    start: (c) => { const { w, t, r } = c, nb = neighbours(w); if (!nb.length) return false; t.country = r.weighted(nb, (x) => 1.2 - (w.rel[relKey(w.focus, x)] ?? 0) / 100)!; t.data.topic = r.pick(['egy határ menti hulladéklerakó', 'a kisebbségi iskolák finanszírozása', 'egy közös folyó vízszintje', 'a teherforgalom korlátozása', 'egy kiadatási ügy', 'egy vitatott történelmi emlékmű', 'a határellenőrzés visszaállítása', 'a mezőgazdasági behozatal tilalma']); t.actors = [inst(w, 'nagykövet')?.id ?? '']; return true; },
    step: (c) => {
      const { w, t, r } = c, C = ctry(t.country!), A = actor(w.nation, t.actors[0]);
      if (t.stage === 0) { tell(c, [`Diplomáciai vita: ${C} és ${t.data.topic}`, `Bekérették a nagykövetet: feszültség ${withCountry(C)}`], [[`A vita tárgya ${t.data.topic}.`], [`${A?.name ?? 'A nagykövet'} csendes egyeztetést javasolt.`, `${inCountry(C)} is belpolitikai üggyé vált a kérdés.`]], 0.44, -0.4); ask(c, 'foreign', `Vita ${withCountry(C)}`, `Tárgya: ${t.data.topic}.`, [
        o('quiet', 'Csendes diplomácia', 'A két külügyminiszter zárt körben egyeztet.', [foreign(t.country!, 5)], { patience: 0.9, temper: -0.4 }),
        o('summit', 'Miniszterelnöki találkozó', 'A vezetők közös bejelentést ígértek.', [foreign(t.country!, 10), capital(-3), appr(gov(w)?.pm ?? '', 0.8)], { openness: 0.6, ambition: 0.4 }),
        o('hard', 'Nyilvános tiltakozás és viszontlépés', 'A kormány hasonló intézkedéssel válaszolt.', [foreign(t.country!, -16), support(mainParty(w), 0.010, ['rural', 'elderly']), shock('trade', -0.0015, 10)], { temper: 0.8 }),
      ], 10); }
      else { const x = ch(c), ok = x !== 'hard' && r.bool(x === 'summit' ? 0.75 : 0.6); tell(c, ok ? [`Rendezték a vitát ${withCountry(C)}`, `Megállapodás ${withCountry(C)}: vegyes bizottság dönt`] : [`Elhúzódó vita ${withCountry(C)}`], [[ok ? 'A felek szakértői testületet hoztak létre.' : 'A határ menti vállalkozások a veszteségeikre figyelmeztetnek.']], 0.36, ok ? 0.4 : -0.3); const k = relKey(w.focus, t.country!); w.rel[k] = clamp((w.rel[k] ?? 0) + (ok ? 6 : -5), -100, 100); end(c); }
    },
  },
  summit: {
    topic: 'diplomacy', issue: 'europe', cool: 0.9, hazard: () => 0.7,
    start: (c) => { const { w, t, r } = c; const L = Object.values(w.countries).filter((x) => x.id !== w.focus && x.eco.gdp > 60); t.country = r.weighted(L, (x) => Math.sqrt(x.eco.gdp) * (1 + (w.rel[relKey(w.focus, x.id)] ?? 0) / 100) * (neighbours(w).includes(x.id) ? 3 : 1))!.id; t.data.topic = r.pick(['energiaegyüttműködés', 'közös egyetemi program', 'beruházásvédelmi egyezmény', 'vasúti összeköttetés', 'gyógyszeripari együttműködés', 'védelmi ipari közös vállalat', 'digitális kereskedelem', 'vízgazdálkodási partnerség']); return true; },
    step: (c) => {
      const { w, t, r } = c, C = ctry(t.country!);
      if (t.stage === 0) { tell(c, [`${cap(theCountry(C))} együttműködést ajánl: ${t.data.topic}`, `Csúcstalálkozó készül ${withCountry(C)}: ${t.data.topic}`], [[`A téma: ${t.data.topic}.`], ['A tárgyalások előkészítése hetek óta folyik.', 'A megállapodás mindkét fél exportjának kedvezhet.']], 0.4, 0.3); const big = w.countries[t.country!].eco.gdp > 1500 ? 2 : 1; ask(c, 'foreign', `Ajánlat: ${C} – ${t.data.topic}`, 'Milyen mélységű együttműködésre törekszünk?', [
        o('deep', 'Átfogó megállapodás', 'A felek többéves egyezményt írtak alá.', [foreign(t.country!, 16), shock('trade', 0.0012 * big, 40), shock('tfp', 0.0003 * big, 60), cost(0.03)], { ambition: 0.5, openness: 0.7 }, 0.03),
        o('pilot', 'Kísérleti program', 'Kisebb közös projekttel indul az együttműködés.', [foreign(t.country!, 7), shock('trade', 0.0005 * big, 30)], { patience: 0.5, pragmatism: 0.4 }),
        o('decline', 'Udvarias elutasítás', 'A kormány más irányokat tart fontosabbnak.', [foreign(t.country!, -6)], { openness: -0.7 }),
      ], 12); }
      else { const x = ch(c); if (x !== 'decline') { w.treaties.push({ kind: String(t.data.topic), a: w.focus, b: t.country!, day: w.day, v: x === 'deep' ? 2 : 1 }); if (r.bool(0.6)) tell(c, [`Életbe lépett az egyezmény: ${C}`, `Az első eredmények: ${t.data.topic} ${withCountry(C)}`], [['A kamara szerint több tucat vállalkozás jelentkezett.', 'A közös munkacsoport féléves jelentést ígér.']], 0.32, 0.4); } end(c); }
    },
  },
  refugees: {
    topic: 'world', issue: 'safety', cool: 3, hazard: (w) => (w.intl ? 0 : 0.05 + 0.5 * Math.min(1, w.wars.length * 0.25) + 0.15 * w.global.temp), start: (c) => { if (!c.t.data.n) c.t.data.n = c.r.int(4, 60); return true; }, // a nemzetközi modul a tényleges vándorlási áramlásból indítja (n: ezer fő, from: a legnagyobb kibocsátó ország)
    step: (c) => {
      const { w, t } = c; if (t.stage === 0) { tell(c, [`Menekülthullám: ${num(+t.data.n)} ezren érkezhetnek`, 'Megnőtt a nyomás a határokon'], [[t.data.from ? `Az elmúlt évben a legtöbben innen érkeztek: ${ctry(String(t.data.from))}.` : w.wars.length ? `A fegyveres konfliktusok elől egyre többen indulnak útnak.` : 'Az aszály és a gazdasági összeomlás hajtja el az embereket otthonukból.']], 0.6, -0.4); ask(c, 'interior', 'Menekülthullám', `${num(+t.data.n)} ezer ember ellátásáról és eljárásáról kell dönteni.`, [
        o('host', 'Befogadás és gyors elhelyezés', 'Ideiglenes szállásokat nyitnak, a gyerekek iskolába járhatnak.', [cost(0.004 * +t.data.n), { t: 'flag', k: 'euRel', v: 5 }, { t: 'flag', k: 'border', v: 0.6 }, ...(t.data.real ? [] : [shock('migr', 0.0004 * +t.data.n / 10, 12)]), support(mainParty(w), -0.015, ['rural', 'elderly']), support(mainParty(w), 0.012, ['graduates', 'young'])], { openness: 0.9, integrity: 0.4 }, 0.004 * +t.data.n),
        o('share', 'Közös európai elosztás kezdeményezése', 'A kormány tehermegosztást javasolt.', [cost(0.002 * +t.data.n), { t: 'flag', k: 'euRel', v: 7 }], { pragmatism: 0.6, patience: 0.4 }, 0.002 * +t.data.n),
        o('close', 'A határ lezárása', 'Megerősítették a határvédelmet.', [cost(0.05), { t: 'flag', k: 'euRel', v: -8 }, { t: 'flag', k: 'border', v: -0.8 }, support(mainParty(w), 0.022, ['rural', 'elderly', 'workers']), support(mainParty(w), -0.02, ['graduates', 'young'])], { openness: -0.9, temper: 0.4 }, 0.05),
      ], 6, true); } else { tell(c, ['Csökkent az érkezők száma', 'Lassan rendeződik a helyzet a határon'], [['A segélyszervezetek a téli ellátásra készülnek.', 'A menedékkérelmek elbírálása hónapokig tart.']], 0.32, 0.1); end(c); }
    },
  },
  // --- nemzetközi kapcsolatok: a szálat a nemzetközi modul indítja, a helyzetet a világ állapota írja le ---
  council: {
    topic: 'diplomacy', issue: 'europe', cool: 0.1, hazard: () => 0, start: () => true,
    step: (c) => {
      const { w, t } = c, d = dossierOf(w, String(t.data.id));
      if (t.stage === 0) {
        if (!d) return end(c); const b = councilBrief(w, d), un = d.rule === 'unan', P = mainParty(w);
        ask(c, 'foreign', b.title, b.body, [
          o('yes', 'Igen szavazat', 'A kormány támogatja a javaslatot.', [{ t: 'flag', k: 'euRel', v: 2 }], { pragmatism: 0.5, openness: 0.4 }),
          o('abst', 'Tartózkodás', un ? 'A kormány nem akadályozza meg a döntést, de nem is áll mögé.' : 'A kormány nem támogatja a javaslatot, de nem is szavaz ellene.', [], { patience: 0.5 }),
          o('no', un ? 'Vétó' : 'Nem szavazat', un ? 'A kormány megakasztja a döntést; a javaslatot támogató tagállamokkal romlik a viszony.' : 'A kormány a javaslat ellen szavaz.', [support(P, 0.008, ['rural', 'elderly']), support(P, -0.008, ['graduates', 'young']), capital(-2)], { temper: 0.7, openness: -0.6 }),
        ], Math.max(3, Math.min(10, d.due - w.day - 2)), true);
      } else { const x = ch(c); if (d && x) d.you = x === 'yes' ? 1 : x === 'no' ? -1 : 0; end(c); }
    },
  },
  dispute: {
    topic: 'diplomacy', issue: 'europe', cool: 0.1, hazard: () => 0, start: () => true,
    step: (c) => {
      const { w, t, r } = c, d = disputeOf(w, String(t.data.id)); if (!d || d.over) return end(c);
      const other = d.a === w.focus ? d.b : d.a, C = ctry(other), P = mainParty(w), x = ch(c), leave = () => { delete d.wait; d.next = w.day + 30; end(c); }; t.country = other;
      if (t.stage === 0) {
        tell(c, [`Diplomáciai vita: ${C}`, `Jegyzékváltás ${withCountry(C)}`], [[`A vita tárgya ${d.what}.`], [`${inCountry(C)} is belpolitikai üggyé vált a kérdés.`, 'A külügyminisztérium bekérette a nagykövetet.']], 0.46, -0.4);
        ask(c, 'foreign', `Vita ${withCountry(C)}`, `A vita tárgya ${d.what}. A megbékélés esélye a két ország viszonyán és a kormányok külpolitikai irányán múlik.`, [
          o('quiet', 'Csendes diplomácia', 'A két külügyminisztérium zárt körben egyeztet.', [], { patience: 0.9, temper: -0.4 }),
          o('meet', 'Kormányfői találkozó', 'A két kormányfő személyesen tárgyal; a megegyezés esélye nagyobb, de a kudarc is látványosabb.', [capital(-3)], { openness: 0.6, ambition: 0.4 }),
          o('hard', 'Nyilvános tiltakozás, a nagykövet hazarendelése', 'A kormány keményen lép fel; a vita mélyül.', [support(P, 0.010, ['rural', 'elderly'])], { temper: 0.8 }),
        ], 10);
      } else if (t.stage === 1) {
        if (x === 'hard') escalate(w, d);
        else if (r.bool(clamp(calm(w, d) + (x === 'meet' ? 0.4 : 0.25), 0.05, 0.95))) { settle(w, d, x === 'meet' ? 'A két kormányfő találkozóján megállapodás született.' : 'A csendes egyeztetés eredményt hozott.'); return end(c); }
        ask(c, 'foreign', `Elhúzódó vita ${withCountry(C)}`, `A vita tárgya ${d.what}; a jelenlegi fokozat: ${STAGE[d.st]}.`, [
          o('mediate', 'Közvetítő felkérése', 'A kormány egy harmadik felet kér fel közvetítésre.', [capital(-1)], { pragmatism: 0.7, patience: 0.4 }),
          o('concede', 'Engedmény a megegyezésért', 'A kormány enged a vitatott kérdésben; a vita lezárul, de itthon gyengeségnek látszhat.', [support(P, -0.010, ['rural', 'elderly']), foreign(other, 6)], { pragmatism: 0.5, temper: -0.6 }),
          o('counter', 'Gazdasági ellenlépések', 'A kormány korlátozza a másik ország áruinak forgalmát; a kétoldalú kereskedelem visszaesik.', [support(P, 0.012, ['rural', 'elderly', 'workers'])], { temper: 0.9, openness: -0.5 }),
        ], 10, true); // az elhúzódó vita sorsáról a kormányfő dönt akkor is, ha a külügyeket a miniszterére bízta
      } else {
        if (x === 'concede') { settle(w, d, 'A kormány engedett a vitatott kérdésben.', 4); return end(c); }
        if (x === 'counter') { while (d.st < 3) escalate(w, d); return leave(); }
        if (r.bool(clamp(calm(w, d) + 0.3, 0.05, 0.95))) { settle(w, d, 'A közvetítés eredményt hozott.'); return end(c); }
        leave();
      }
    },
  },
  gap: {
    topic: 'society', issue: 'housing', cool: 2.2, hazard: (w) => 0.5 + 0.8 * Math.max(0, 0.45 - w.nation.perf.housing), start: (c) => { const { w, t, r } = c; const L: [IssueId, string][] = [['housing', 'lakhatási'], ['education', 'oktatási'], ['health', 'egészségügyi'], ['family', 'népesedési'], ['rural', 'vidéki'], ['pensions', 'nyugdíjrendszeri']]; const x = r.weighted(L, (q) => 0.15 + Math.max(0, 0.65 - w.nation.perf[q[0]]))!; t.data.issue = x[0]; t.data.adj = x[1]; t.actors = [inst(w, r.bool() ? 'egyetemi rektor' : 'civil szervezet vezetője')?.id ?? '']; return true; },
    step: (c) => {
      const { w, t, r } = c, i = t.data.issue as IssueId, d = w.countries[w.focus].demo, e = eco(w), A = actor(w.nation, t.actors[0]); const F: Record<string, string> = { housing: `a lakások ára ${num(4 + 9 * (1 - e.housing), 1)} évnyi átlagkeresetnek felel meg`, education: `a tanulók ${num(38 - 28 * e.human, 0)} százaléka gyenge szövegértő`, health: `a várható élettartam ${num(d.life, 1)} év`, family: `az élveszületések száma évi ${num(d.birth * d.pop * 1000, 0)} ezer`, rural: 'száz településből harminchatban nincs állandó háziorvos', pensions: `száz aktív korúra ${num((100 * d.o) / d.w, 0)} időskorú jut` };
      if (t.stage === 0) { tell(c, [`Riasztó ${t.data.adj} jelentés: ${F[i]}`, `Friss kutatás: ${F[i]}`], [[`${A?.name ?? 'A kutatás vezetője'} szerint a folyamat öt éven belül nehezen fordítható vissza.`], ['A jelentés átfogó programot javasol.', 'Az adatok nemzetközi összevetésben is kedvezőtlenek.']], 0.4, -0.3); mediaPush(w.nation, i, 0.35); if (r.bool(0.5) && gov(w)) { const post = ISSUE_POST[i]; ask(c, post, `${cap(String(t.data.adj))} jelentés`, `${cap(F[i])}. A szakma programot vár.`, [
        o('prog', 'Átfogó program kidolgozása', 'Munkacsoport alakult határidőkkel és forrással.', [cost(0.08), shock(i === 'health' ? 'health' : i === 'housing' ? 'housing' : 'human', 0.018, 40), capital(-3)], { patience: 0.7, integrity: 0.4 }, 0.08),
        o('camp', 'Látványos, gyors intézkedés', 'Egyszeri pályázat a legrosszabb helyzetű térségeknek.', [cost(0.05), support(mainParty(w), 0.008)], { ambition: 0.5, patience: -0.6 }, 0.05),
        o('deny', 'A jelentés módszertanának vitatása', 'A tárca szerint az adatok félrevezetők.', [shock('trust', -0.004, 12), mem(A?.id ?? '', gov(w)!.pm, 'lekezelt', -0.4)], { temper: 0.4, openness: -0.7 }),
      ], 14); } else end(c); } else end(c);
    },
  },
  // ------------------------------------------------ belső használatú szálak (nem sorsolódnak)
  coalitiontalk: {
    topic: 'politics', issue: 'integrity', cool: 1, hazard: () => 0, start: (c) => !!c.w.nation.formation,
    step: (c) => {
      const { w, t } = c, n = w.nation, f = n.formation, P = party(n, String(t.data.p)), F = party(n, f?.formateur); if (!f || !P || !F || f.done) return end(c); const of = f.offers[P.id];
      if (ch(c)) { const x = ch(c); clear(c); if (x === 'yes') { of.accepted = true; f.partners.push(P.id); tell(c, [`Koalíciós megállapodás: ${F.short} és ${P.short}`], [['A felek aláírták a szándéknyilatkozatot.']], 0.6, 0.2); return end(c); } if (x === 'no') { of.accepted = false; tell(c, [`${P.short}: nem lépünk koalícióra`], [['A párt ellenzékben folytatja.']], 0.5, -0.1); return end(c); }
        // több követelés: a formateur mérlegel
        const L = actor(n, F.leader)!; if (c.r.bool(clamp(0.35 + 0.4 * L.traits.pragmatism + 0.12 * f.round - 0.12 * t.stage, 0.05, 0.9))) { const miss = of.asks.posts.filter((q) => !of.posts.includes(q)); if (miss[0]) of.posts.push(miss[0]); const mp = of.asks.policies.find((q) => !of.policies.some((y) => y.policy === q.policy)); if (mp) of.policies.push(mp); } else { tell(c, [real(L) ? `${TheW(F.short)} nem módosította a koalíciós ajánlatot` : `${L.name}: „Ennél többet nem tudunk adni.”`], [['A tárgyalás a végéhez közeledik.']], 0.42, -0.2); } }
      const names = of.posts.map((x) => POSTS[x as PostId]).join(', '), pol = of.policies.map((x) => { const d = POLICY.get(x.policy)!; return x.target > n.policy[x.policy] ? d.up : d.down; }).join('; ');
      ask(c, 'party:' + P.id, `Koalíciós ajánlat: ${F.short}`, `Tárcák: ${names || 'nincs'}. Programpontok: ${pol || 'egyelőre semmi konkrét'}.`, [
        o('yes', 'Elfogadom az ajánlatot', 'A párt kormányra lép.', [], { pragmatism: 0.8 }), o('more', 'Többet kérek', 'A párt újabb követeléseket nyújtott be.', [], { ambition: 0.6 }), o('no', 'Ellenzékben maradunk', 'A párt elutasította az ajánlatot.', [], { integrity: 0.4 }),
      ], 6, true);
    },
  },
  debate: {
    topic: 'election', issue: 'living', cool: 1, hazard: () => 0, start: (c) => !!c.w.nation.campaign,
    step: (c) => {
      const { w, t, r } = c, n = w.nation, P = party(n, w.player?.party); if (!n.campaign || !P) return end(c); const me = actor(n, P.leader)!, rv = party(n, String(t.data.rival ?? '')) ?? n.parties.filter((p) => p.active && p.id !== P.id && !isResidual(p)).sort((a, b) => (n.support[b.id] ?? 0) - (n.support[a.id] ?? 0))[0], R = actor(n, rv?.leader); if (!rv || !R) return end(c); /* gyűjtősorral nincs vita: ahol nincs más párt, a vita elmarad */ const op = real(R) ? `${the(rv.short)} ${rv.short} szóvivője` : R.name; t.data.rival = rv.id; // valós pártelnök helyett a pártja kitalált szóvivője vitázik, ahogy a műsorban is
      t.actors = [me.id, R.id];
      const list = topIssues(n).slice(0, 3), x = ch(c);
      if (x) { // kő–papír–olló jellegű, de az ellenfél személyiségéből következtethető válasz
        const mv = String(t.data.move), i = String(t.data.issue) as IssueId, known = 0.5 * me.skills.policy + 0.3 * me.skills.rhetoric + (w.day - (n.effect.prep ?? -99) < 21 ? 0.12 : 0), gv = inGov(n, P.id) ? n.perf[i] - 0.5 : 0.5 - n.perf[i]; const beat: Record<string, string> = { facts: 'attack', story: 'facts', attack: 'story' };
        const s = clamp(0.32 + known * 0.5 + gv * 0.9 + (beat[x] === mv ? 0.24 : beat[mv] === x ? -0.2 : 0.02) + (x === 'facts' ? 0.2 * (me.skills.policy - 0.5) : x === 'story' ? 0.25 * (me.traits.charisma - 0.5) : 0.2 * (me.traits.temper - 0.4)) + r.n(0, 0.06), 0, 1); t.data.sum = +(t.data.sum ?? 0) + s; t.data.log = String(t.data.log ?? '') + (s > 0.62 ? '+' : s > 0.42 ? '=' : '-'); clear(c); t.data.round = +(t.data.round ?? 0) + 1;
        w.player!.log.push({ day: w.day, text: `Tévévita, ${ISSUES[i]}: ${s > 0.62 ? 'te nyerted a kört' : s > 0.42 ? 'kiegyenlített kör' : `${op} nyerte a kört`}.` });
      }
      const k = +(t.data.round ?? 0); if (k >= 3) { holdDebate(w, +t.data.sum / 3); return end(c); }
      const i = list[k]; t.data.issue = i; const wt: Record<string, number> = { facts: 0.2 + R.skills.policy, story: 0.2 + R.traits.charisma, attack: 0.1 + R.traits.temper }; const mv = r.weighted(Object.keys(wt), (q) => wt[q])!; t.data.move = mv; const tell2: Record<string, string> = { facts: `${cap(op)} vastag dossziét tesz maga elé, és számokat sorol.`, story: `${cap(op)} egy vidéki család történetével kezdi.`, attack: `${cap(op)} feléd fordul: „Miért nem válaszolt eddig a kérdéseinkre?”` };
      const s = ask(c, 'party:' + P.id, `Tévévita, ${k + 1}. kör: ${ISSUES[i]}`, tell2[mv], [
        o('facts', 'Adatokkal válaszolok', 'Tényekkel és tervvel érveltél.', [], { patience: 0.6 }), o('story', 'Emberi történetet mondok', 'Személyes hangot választottál.', [], { charisma: 0.7 } as never), o('attack', 'Számon kérem az ellenfelet', 'Támadásba mentél át.', [], { temper: 0.8 }),
      ], 2, true); s.mine = true; t.next = w.day;
    },
  },
};

/** a párt nélküli szavazók aránya: a gyűjtősorok támogatottságából az a rész, amely mögött nincs párt (world/residual.ts: partyless) */
const loners = (n: Nation): number => n.parties.reduce((a, p) => a + (p.active ? (n.support[p.id] ?? 0) * partyless(p, n.support[p.id] ?? 0) : 0), 0);
function small(w: World) { const n = w.nation, th = n.electoral.threshold; return n.parties.filter((p) => p.active && !isResidual(p) && !HOME[n.id]?.[p.short] && (n.support[p.id] ?? 0) < Math.max(0.05, th * 1.5) && (n.support[p.id] ?? 0) > 0.008).sort((a, b) => (n.support[b.id] ?? 0) - (n.support[a.id] ?? 0)); }
/** Két párt elég közel áll-e egy összefogáshoz: rokon pártok, vagy a táboruk és a vezetőik viszonya ezt megengedi; ellenséges viszonyban soha. */
const close = (n: Nation, a: Party, b: Party): boolean => (a.relations[b.id] ?? 0) + (b.relations[a.id] ?? 0) > -20 && (kindred(n, a, b) || compat(n, a, b) > 0.15);
/** A küszöb körüli pártok közül az egymáshoz legközelebb álló pár (ha van ilyen). */
function closePair(w: World): [Party, Party] | null { const n = w.nation, s = small(w); let best: [Party, Party] | null = null, bv = -Infinity; for (let i = 0; i < s.length; i++) for (let j = i + 1; j < s.length; j++) { if (!close(n, s[i], s[j])) continue; const v = compat(n, s[i], s[j]); if (v > bv) { bv = v; best = [s[i], s[j]]; } } return best; }
/** Pártok egyesülése: szavazótábor, képviselők és szereplők az első párthoz kerülnek. */
export function mergeInto(w: World, keep: string, gone: string, rename = true): void {
  const n = w.nation, a = party(n, keep)!, b = party(n, gone)!; const sa = n.support[keep] ?? 0.01, sb = n.support[gone] ?? 0.01, f = 0.72; // a tábor egy része elvész
  const add = dlog(1 + (sb * f) / sa); for (const c of n.cons) c.base[keep] = (c.base[keep] ?? -6) + add;
  for (const m of n.mps) if (m.party === gone) m.party = keep; for (const c of n.cons) if (c.mp?.party === gone) c.mp.party = keep; for (const x of Object.values(n.actors)) if (x.party === gone) { x.party = keep; if (x.role === 'pártelnök') x.role = 'alelnök'; }
  unseatParty(n, gone, keep); b.active = false; b.into = keep; if (rename) { if (a.short.length + b.short.length < 20) a.short = `${a.short}–${b.short}`; a.name = `${a.name} – ${b.name}`.slice(0, 80); } a.members += b.members; a.funds += b.funds; a.org = clamp01(a.org + b.org * 0.4); a.cohesion = clamp(a.cohesion - 0.08, 0.2, 0.9); for (const g of n.groups) delete g.aff[gone]; delete n.support[gone]; for (const [k, v] of Object.entries(n.localControl)) if (v === gone) n.localControl[k] = keep;
}
/** Ellenzéki reakció nagy ügyekre, ha a játékos ellenzéki pártot vezet. */
export function askOpp(c: Ctx, p: string, i: IssueId): void {
  const { w, t } = c, P = party(w.nation, p)!; const s = w.nation.situations; const main = s[s.length - 1];
  const keep = t.next; ask(c, 'party:' + p, `Ellenzéki válasz: ${ISSUES[i]}`, 'A kormány nyomás alatt van. Milyen hangot üssön meg a pártod?', [
    o('attack', 'Kemény kormánybírálat', 'A párt a kormány felelősségét hangsúlyozza.', [support(mainParty(w), -0.012), pty(p, 'credibility', -0.006), issue(i, 0.15)], { temper: 0.5 }),
    o('plan', 'Saját szakpolitikai javaslat', 'A párt kidolgozott tervvel állt elő.', [pty(p, 'credibility', 0.022), support(p, 0.008), pty(p, 'funds', -12)], { patience: 0.6 }),
    o('join', 'Közös fellépés más pártokkal', 'Közös nyilatkozat született.', [support(p, 0.005), pty(p, 'cohesion', 0.01)], { openness: 0.7 }),
  ], 6); t.next = Math.max(keep, t.next); void main; void P; void thread;
}
