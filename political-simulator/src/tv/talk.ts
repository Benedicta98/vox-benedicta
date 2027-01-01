/**
 * Érvelésgenerátor: a szereplő jelleméből, pártja helyzetéből és a világ mért adataiból állít elő megszólalásokat.
 * Nem találhat ki számot: minden adat a szimuláció állapotából jön.
 */
import type { Actor, IssueId, Nation, Party, Region, World } from '../world/types.ts';
import type { Rng } from '../core/rng.ts';
import { actor, inGov, party } from '../game/context.ts';
import { cap, fixArt, num, pct, rag, theW, TheW } from '../i18n/hungarian.ts';
import { ISSUES, POLICY } from '../gov/policies.ts';
import { dayOf, ymd } from '../core/calendar.ts';

/** a 12 havi visszatekintés megnevezése; egy évnél rövidebb játszmában a kezdetet mondja */
export const overYear = (n: Nation): string => ((n.series.v.sat?.length ?? 0) > 12 ? 'egy év alatt' : 'a kezdet óta');
export const last = (n: Nation, k: string, back = 0): number => { const v = n.series.v[k]; return v?.length ? v[Math.max(0, v.length - 1 - back)] : 0; };
export const len = (n: Nation, k: string): number => n.series.v[k]?.length ?? 0;
/* A havi idősorok naptára. A motor minden hónap első napján rögzít egy mintát, a kezdőnap hónapja után először (game/tick.ts: monthly), ezért a v[i] minta napja az `series.from` hónapja utáni (i+1). hónap elseje. */
const monthNo = (d: number): number => { const t = ymd(d); return t.y * 12 + t.m - 1; };
/** az adott napon már meglévő utolsó minta sorszáma; −1: a kezdés hónapjában még nincs minta, −2 és kisebb: a nap a kezdés előtti hónapokba esik */
export const sampleIx = (n: Nation, day: number): number => monthNo(day) - monthNo(n.series.from) - 1;
/** az i. minta napja */
export const sampleDay = (n: Nation, i: number): number => { const m = monthNo(n.series.from) + 1 + i; return dayOf(Math.floor(m / 12), (m % 12) + 1, 1); };
/** Az idősor értéke egy adott napon: az utolsó minta, amely nem későbbi a napnál. `undefined`: a napra nincs adat (az első minta előtt, vagy a sor addigra véget ért). */
export const at = (n: Nation, k: string, day: number): number | undefined => { const i = sampleIx(n, day); return i < 0 ? undefined : n.series.v[k]?.[i]; };
export interface Fact { text: string; good: boolean; series?: string }
const dir = (d: number, up: string, down: string, flat: string, eps: number): string => (d > eps ? up : d < -eps ? down : flat);
/** Mért tények egy ügyről, mindig a legfrissebb havi adatból és az egy évvel korábbi összevetésből. */
export function facts(w: World, i: IssueId): Fact[] {
  const n = w.nation, e = w.countries[n.id].eco, d = w.countries[n.id].demo, b = Math.min(12, len(n, 'infl') - 1), yr = b >= 12 ? 'egy év alatt' : b >= 3 ? `${b} hónap alatt` : 'az elmúlt hetekben', D = (k: string) => last(n, k) - last(n, k, b), rel = (k: string) => last(n, k) / Math.max(1e-6, last(n, k, b)) - 1, o: Fact[] = [];
  const idx = (k: string, name: string): void => { const x = last(n, k) || (e as unknown as Record<string, number>)[k], c = D(k) * 100; o.push({ text: c >= 0.8 ? `${name} ${yr} ${num(c, 1)} pontot javult, és ${num(x * 100, 0)} ponton áll a százas skálán` : c <= -0.8 ? `${name} ${yr} ${num(-c, 1)} pontot romlott, és már csak ${num(x * 100, 0)} ponton áll` : x > 0.55 ? `${name} stabilan ${num(x * 100, 0)} ponton áll a százas skálán` : `${name} mindössze ${num(x * 100, 0)} pont a százból, és nem mozdul`, good: (x > 0.55 && c > -0.8) || c > 0.8, series: k }); };
  switch (i) {
    case 'living': { const r = rel('wage') - rel('living'); o.push({ text: `az infláció ${pct(e.infl)}`, good: e.infl < 0.04, series: 'infl' }); if (b >= 3) o.push({ text: `a reálbér ${yr} ${pct(Math.abs(rel('wage')))}-kal ${dir(rel('wage'), 'nőtt', 'csökkent', 'változott', 0.0005)}`, good: rel('wage') > 0.008, series: 'wage' }); if (b >= 3 && Math.abs(r) > 0.004) o.push({ text: `a megélhetés ${r > 0 ? 'könnyebb' : 'nehezebb'} lett: a bérek ${r > 0 ? 'gyorsabban' : 'lassabban'} nőttek a kiadásoknál`, good: r > 0, series: 'living' }); break; }
    case 'jobs': { const c = D('unemp'); o.push({ text: `a munkanélküliség ${e.unemp > 0.075 ? 'már ' : ''}${pct(e.unemp)}${Math.abs(c) > 0.002 ? `, ${yr} ${num(Math.abs(c) * 100, 1)} százalékponttal ${c < 0 ? 'csökkent' : 'nőtt'}` : ''}`, good: e.unemp < 0.055 && c < 0.004, series: 'unemp' }, { text: `a gazdaság ${e.growth >= 0 ? `${pct(e.growth)}-kal bővül` : `${pct(-e.growth)}-kal zsugorodik`}`, good: e.growth > 0.015, series: 'growth' }); break; }
    case 'health': idx('health', 'az egészségügy mutatója'); { const g = 81.5 - d.life; o.push(g > 1.5 ? { text: `a születéskor várható élettartam ${num(d.life, 1)} év, ${num(g, 1)} évvel elmaradva a legfejlettebb országokétól`, good: false } : { text: `a születéskor várható élettartam ${num(d.life, 1)} év`, good: true }); } break;
    case 'education': idx('human', 'az oktatás és a tudásszint mutatója'); break;
    case 'housing': idx('housing', 'a lakhatás megfizethetősége'); break;
    case 'energy': { const c = rel('energy'); o.push({ text: `az energia ára ${yr} ${Math.abs(c) < 0.01 ? 'alig változott' : `${pct(Math.abs(c), 0)}-kal ${c > 0 ? 'nőtt' : 'csökkent'}`}`, good: c < 0.02, series: 'energy' }, { text: `az áramtermelés ${pct(e.energy.clean, 0)}-a tiszta forrásból jön`, good: e.energy.clean > 0.6, series: 'clean' }); break; }
    case 'integrity': idx('trust', 'az intézményekbe vetett bizalom'); break;
    case 'taxes': o.push({ text: `a költségvetés hiánya a GDP ${pct(e.deficit)}-a`, good: e.deficit < 0.035, series: 'deficit' }, { text: `az államadósság a GDP ${pct(e.debt, 0)}-a`, good: e.debt < 0.65 || D('debt') < -0.01, series: 'debt' }); break;
    case 'pensions': o.push({ text: `a lakosság ${pct(d.o, 0)}-a hatvanöt évnél idősebb`, good: d.o < 0.19 }); if (b >= 3) o.push({ text: `a nyugdíjakat ${pct(e.infl)}-os infláció terheli`, good: e.infl < 0.035, series: 'infl' }); break;
    case 'family': o.push({ text: `egy nőre átlagosan ${num(d.tfr, 2)} gyermek jut`, good: d.tfr > 1.6 }); { const c = D('pop') * 1000; if (Math.abs(c) >= 1) o.push({ text: `a népesség ${yr} ${num(Math.abs(c), 0)} ezer fővel ${c > 0 ? 'nőtt' : 'fogyott'}`, good: c > 0, series: 'pop' }); } break;
    case 'europe': { const eu = w.countries[n.id].orgs.includes('EU'); o.push({ text: eu ? `az export a GDP ${pct(e.expo, 0)}-a, döntő része az uniós piacra megy` : `az export a GDP ${pct(e.expo, 0)}-a`, good: true }); break; }
    case 'rural': { const l = [...n.regions].sort((a, b) => b.unemp - a.unemp), z = l[l.length - 1]; if (l.length > 3) { const hi = regUnemp(w, l[0]), lo = regUnemp(w, z); o.push({ text: `${l[0].name} munkanélkülisége ${pct(hi)}, ${z.name} esetében ${pct(lo)}`, good: hi - lo < 0.03 }); } break; }
    case 'safety': o.push({ text: `a közbiztonsági mutató ${n.perf.safety > 0.55 ? 'stabilan' : 'csak'} ${num(n.perf.safety * 100, 0)} ponton áll`, good: n.perf.safety > 0.55 }); break;
  } return o;
}
/** térségi munkanélküliség: a régió az országos rátához viszonyított szorzót tárolja */
export const regUnemp = (w: World, r: Region): number => r.unemp * w.countries[w.nation.id].eco.unemp;
export interface Style { hot: boolean; warm: boolean; dry: boolean; honest: boolean }
export const style = (a: Actor): Style => ({ hot: a.traits.temper > 0.6, warm: a.traits.charisma > 0.6, dry: a.traits.pragmatism > 0.6, honest: a.traits.integrity > 0.55 });
/** ismétléskerülő választó: egy adáson belül egy fordulat csak egyszer hangzik el */
export class Pen {
  private seen = new Set<string>(); r: Rng; /** korábbi adásokban elhangzott mondatok kerülése */ avoid: ((t: string) => boolean) | null = null; constructor(r: Rng) { this.r = r; }
  pick(l: string[]): string { const f = l.filter((x) => !this.seen.has(x.slice(0, 26))), g = this.avoid ? f.filter((x) => !this.avoid!(fixArt(x))) : f; const x = this.r.pick(g.length ? g : f.length ? f : l); this.seen.add(x.slice(0, 26)); return fixArt(x); }
}
/** friss, az ügyhöz tartozó hír a világ archívumából */
const recent = (w: World, i: IssueId, bad: boolean) => [...w.nation.news].reverse().slice(0, 260).find((x) => w.day - x.day < 420 && x.data?.issue === i && x.w > 0.33 && !x.data?.decision && !/döntése:/.test(x.title) && (bad ? x.tone < -0.1 || ['scandal', 'disaster'].includes(x.topic) : x.topic === 'parliament' && !!x.data?.votes && w.nation.bills.some((b) => b.id === x.data!.bill && b.stage === 'law')));
const openPledge = (p: Party, i: IssueId) => p.pledges.find((x) => x.state === 'open' && POLICY.get(x.policy)?.issue === i) ?? null;
export const pledgeText = (x: { policy: string; target: number; from?: number }): string => { const d = POLICY.get(x.policy)!; return `${d.name.charAt(0).toLowerCase() + d.name.slice(1)}: ${x.from !== undefined ? `${num(x.from, d.step < 1 ? 1 : 0)} helyett ` : ''}${num(x.target, d.step < 1 ? 1 : 0)}${/^%/.test(d.unit) ? '' : ' '}${d.unit === 'index' ? 'pont' : d.unit}`; };
/** Egy álláspont két-három mondatban. */
export function argue(w: World, pen: Pen, a: Actor, i: IssueId, o: { opponent?: Actor; opening?: boolean; skip?: string } = {}): string {
  const n = w.nation, P = party(n, a.party), g = inGov(n, a.party), f = facts(w, i).filter((x) => x.text !== o.skip), s = style(a), good = f.filter((x) => x.good), bad = f.filter((x) => !x.good), out: string[] = [], T = ISSUES[i], pl = P ? openPledge(P, i) : null, kept = P?.pledges.filter((x) => x.state === 'kept' && POLICY.get(x.policy)?.issue === i) ?? [], gp = party(n, n.government?.parties[0]), broke = gp?.pledges.filter((x) => x.state === 'broken' && POLICY.get(x.policy)?.issue === i) ?? [];
  if (g) {
    if (good.length) out.push(pen.pick([`Nézzük a tényeket: ${good[0].text}.`, `${cap(good[0].text)}. Ezt a munkát folytatjuk.`, `Erre büszkék vagyunk: ${good[0].text}.`, `A számok mellettünk szólnak, hiszen ${good[0].text}.`]));
    else if (bad.length) out.push(s.honest ? pen.pick([`Nem kerülöm meg: ${bad[0].text}. Ezen dolgozunk.`, `Igen, ${bad[0].text}, és ez nekem sem elég jó.`, `Őszintén szólva ennél többet vártunk: ${bad[0].text}.`]) : pen.pick([`Örökölt gondról beszélünk, még ha ma ${bad[0].text} is.`, `A nemzetközi környezet nehéz, ettől is van, hogy ${bad[0].text}.`, `A fordulathoz idő kell: ma ${bad[0].text}, de az irány jó.`]));
    else if (o.skip) out.push(pen.pick(s.hot ? ['Ez a kérdés félrevezető, és ezt ön is tudja.', 'Hadd fejezzem be, mert ez fontos!'] : s.honest ? ['Értem a kérdést, és nem is akarom szépíteni.', 'Jogos a felvetés.'] : ['Ezt a számot a helyén kell kezelni.', 'Egyetlen adatból ne vonjunk le messzemenő következtetést.']));
    const nw = recent(w, i, false), bt = nw && n.bills.find((b) => b.id === nw.data?.bill)?.title; if (bt && pen.r.bool(0.55)) out.push(pen.pick([`Nemrég elfogadtuk ezt a törvényt: ${bt.toLowerCase()}. A hatása hónapok alatt érik be.`, `Nem csak beszélünk róla: a parlament már megszavazta ezt: ${bt.toLowerCase()}.`]));
    if (kept.length) out.push(pen.pick([`Amit megígértünk, megtettük: ${pledgeText(kept[kept.length - 1])}.`, `Szavunkat tartottuk, ez a vállalásunk már teljesült: ${pledgeText(kept[kept.length - 1])}.`]));
    else if (pl) out.push(pen.pick([`A következő lépés: ${pledgeText(pl)}.`, `A programunkban ez áll: ${pledgeText(pl)}. Ezt végig is visszük.`]));
  } else {
    if (bad.length) out.push(pen.pick(s.hot ? [`Mit mond annak a kormány, akinek ez a valóság: ${bad[0].text}?`, `Ez kudarc, kerek perec: ${bad[0].text}.`, `Elég volt a magyarázatokból! ${cap(bad[0].text)}.`] : [`A helyzet világos: ${bad[0].text}.`, `Az emberek ezt a saját bőrükön érzik: ${bad[0].text}.`, `Nem vagyok elégedett, mert ${bad[0].text}.`]));
    else if (good.length) out.push(s.honest ? pen.pick([`Elismerem, ${good[0].text}. De ebből nem mindenki részesül.`, `Az jó hír, hogy ${good[0].text}, a kérdés az, meddig tart ki.`]) : pen.pick([`A kormány azzal dicsekszik, hogy ${good[0].text}, közben a hétköznapokban ez alig látszik.`, `Papíron ${good[0].text}. A boltban és a rendelőben mást látunk.`]));
    else if (o.skip) out.push(pen.pick(['A mutató egy dolog, a hétköznapi tapasztalat egy másik.', 'A kormány szereti a statisztikát, az emberek viszont a bolti blokkot nézik.', 'Rövid távon ez rendben van. Minket az érdekel, mi lesz öt év múlva.']));
    const nw = recent(w, i, true); if (nw && pen.r.bool(0.55)) out.push(pen.pick([`Emlékezzünk csak erre: ${nw.title.replace(/[„”]/g, '')}. Ez a kormány felelőssége.`, `Alig ült el a por ezután: ${nw.title.replace(/[„”]/g, '')}.`]));
    if (broke.length && gp) out.push(pen.pick([`${TheW(gp.short)} ezt megígérte, és nem teljesítette: ${pledgeText(broke[broke.length - 1])}.`, `Emlékeztetem a kormányt a saját vállalására: ${pledgeText(broke[broke.length - 1])}. Ebből semmi nem lett.`]));
    if (pl) out.push(pen.pick([`Mi ezt tennénk: ${pledgeText(pl)}.`, `Van rá tervünk, mégpedig ez: ${pledgeText(pl)}.`, `A javaslatunk egyszerű: ${pledgeText(pl)}.`]));
  }
  if (!out.length) out.push(pen.pick([`A ${T} ügyében türelem és kitartás kell.`, `A ${T} nem pártkérdés, hanem közös ügy.`]));
  if (o.opponent && out.length < 3) { const q = o.opponent, Q = party(n, q.party); if (s.hot) out.push(pen.pick([`${q.name} pedig feleljen azért, amit mondott!`, `Képviselőtársam, ${q.name} erről mélyen hallgat.`])); else if (Q && Q.id !== a.party) out.push(pen.pick([`Kíváncsi vagyok, ${q.name} mit ajánl helyette.`, `Ebben akár ${theW(Q.short)} is támogathatna minket.`])); }
  if (o.opening) out.unshift(pen.pick(s.warm ? ['Jó estét mindenkinek, aki most otthon ül a képernyő előtt!', 'Köszönöm a szót, és köszönöm, hogy velünk tartanak.', 'Jó estét! Örülök, hogy végre egymás szemébe nézve beszélhetünk.'] : ['Jó estét kívánok!', 'Köszönöm a kérdést.', 'Üdvözlöm a nézőket!']));
  return fixArt(out.slice(0, 3).join(' '));
}
/** Válasz egy személyes vagy politikai kérdésre az emlékezet és a célok alapján. */
export function personal(w: World, pen: Pen, a: Actor): { q: string; a: string } {
  const n = w.nation, s = style(a), P = party(n, a.party), m = [...a.mem].filter((x) => n.actors[x.who as string] && w.day - x.day < 900).sort((x, y) => Math.abs(y.v * y.w) - Math.abs(x.v * x.w))[0], o = m ? actor(n, m.who as string) : undefined, goal = a.goals.length ? pen.r.pick(a.goals.slice(0, 2)).kind : undefined;
  if (m && o && Math.abs(m.v) > 0.25 && pen.r.bool(0.6)) { const y = ymd(m.day), when = w.day - m.day < 40 ? 'a napokban' : `${y.y} ${['telén', 'tavaszán', 'nyarán', 'őszén'][Math.floor((y.m % 12) / 3)]}`; const what = { 'kiállt mellettem': 'a kiállása', felfüggesztett: 'a felfüggesztés', elejtett: 'az, hogy magamra maradtam' }[m.kind] ?? theW(m.kind); return { q: pen.pick([`Milyen ma a viszonya vele: ${o.name}?`, `Hogyan emlékszik arra, ami ${when} ön és ${o.name} között történt?`]), a: fixArt(m.v < 0 ? pen.pick(s.hot ? [`Nem felejtettem el, ami ${when} történt. ${cap(what)} mély nyomot hagyott.`, `${o.name} pontosan tudja, mit gondolok. ${cap(what)} után nehéz bízni.`] : [`${cap(what)} fájt, de a politikában tovább kell lépni.`, `Nem titkolom, hogy ${what} rosszulesett. A közös ügyekben ettől még leülünk.`]) : pen.pick([`Nem felejtem el neki, ami ${when} történt: ${what} sokat jelentett.`, `${o.name} akkor mellém állt, és az ilyesmit én számon tartom.`])) }; }
  const G: Record<string, [string, string[]]> = { leadership: ['Szeretne egyszer az első ember lenni?', ['Aki azt mondja, sosem gondolt rá, az nem mond igazat. Most viszont más a dolgom.', 'Nem széket keresek, hanem feladatot. De felelősség elől nem futok el.', 'Ha egyszer úgy alakul, nem fogok kifogást keresni.', 'A pártomnak ma nem személyi kérdései vannak.']], ministry: ['Vállalna miniszteri tisztséget?', ['Ha hívnak, és van hozzá valódi mozgástér, igen.', 'Szakmai ügyekben tudok a legtöbbet segíteni.']], policy: [`Miért épp ez az ügye: ${ISSUES[a.issue]}?`, ['Mert ott látom a legnagyobb szakadékot a lehetőség és a valóság között.', 'Mert ezzel kerestek meg a legtöbben, mielőtt politikus lettem.']], legacy: ['Mit szeretne, mi maradjon ön után?', ['Néhány olyan intézmény, amely akkor is működik, ha már senki nem emlékszik a nevemre.', 'Az, hogy vitázni lehet harag nélkül.']], unity: ['Lehet még párbeszéd a táborok között?', ['Lehet, de valakinek el kell kezdenie. Én ma este elkezdem.', 'Hetente beszélek olyanokkal, akik sosem szavaznának rám.']], wealth: ['Sokat támadják a vagyona miatt. Mit válaszol?', ['Mindent bevallottam, amit a törvény kér.', 'A vagyonnyilatkozatom nyilvános, olvassák el.']], truth: ['Megéri kimondani a kényelmetlen dolgokat?', ['Rövid távon nem. Hosszú távon csak az éri meg.']], career: ['Meddig marad a politikában?', ['Amíg reggelente van miért bemennem.', 'Erről a választók döntenek.', 'Megígértem otthon, hogy nem ragadok bele. Egyelőre van még elintéznivalóm.', 'Addig, amíg a tükörbe tudok nézni.', 'A politika nem életfogytig tartó munka. Ezt magamnak is szoktam mondani.']] };
  const [q, l] = G[goal ?? 'career'] ?? G.career; void P; return { q, a: pen.pick(l) };
}
export const partyBen = (p: Party): string => rag(theW(p.short), 'ban');
