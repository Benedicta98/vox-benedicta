/** Kontextusfüggő szövegalkotás: változatválasztás ismétléskerüléssel, helyhatározók, előzményre hivatkozás. */
import type { Actor, IssueId, Nation, News, Option, Region, World } from '../world/types.ts';
import { Rng, hashString } from '../core/rng.ts';
import { rag, the, cap, TheW } from '../i18n/hungarian.ts';
import { fmtDate, ymd } from '../core/calendar.ts';
import { ISSUES, type PostId } from '../gov/policies.ts';
import { SIM, namesReal } from '../game/context.ts';

/** A nemrég használt fordulatok elkerülése: a legrégebben (vagy soha nem) látott változat nyer. */
export function say(n: Nation, r: Rng, variants: string[]): string {
  let best = variants[0], score = -Infinity;
  for (const v of variants) {
    const k = hashString(v.slice(0, 48).replace(/\d+/g, '#')), at = n.used.lastIndexOf(k);
    const s = (at < 0 ? 1e6 : n.used.length - at) + r.f() * 40;
    if (s > score) { score = s; best = v; }
  }
  n.used.push(hashString(best.slice(0, 48).replace(/\d+/g, '#')));
  return best;
}
export const region = (n: Nation, id: string | undefined): Region => n.regions.find((x) => x.id === id) ?? n.regions[0];
export const at = (r: Region): string => (r.name === 'Budapest' ? 'Budapesten' : /vármegye$/.test(r.name) ? r.name.slice(0, -1) + 'ében' : r.name + ' térségében');
export const from = (r: Region): string => (r.name === 'Budapest' ? 'budapesti' : /vármegye$/.test(r.name) ? r.name.replace(/ vármegye$/, '').replace(/^(.)/, (c) => c.toLowerCase()).split('-').map((x) => x.toLowerCase()).join('-') + (/[iy]$/.test(r.name.replace(/ vármegye$/, '')) ? '' : 'i') + ' vármegyei' : r.name + ' térségi');
export const who = (a: Actor | undefined): string => a?.name ?? 'a felelős vezető';
export const titled = (a: Actor | undefined): string => (a ? `${a.name} ${a.role}` : 'a kormány');

/** A tárcák vezetőinek tisztségneve. */
const MINISTER: Record<PostId, string> = { pm: 'miniszterelnök', finance: 'pénzügyminiszter', economy: 'gazdasági miniszter', interior: 'belügyminiszter', justice: 'igazságügyi miniszter', foreign: 'külügyminiszter', defence: 'honvédelmi miniszter', health: 'egészségügyi miniszter', education: 'oktatási miniszter', social: 'szociális és családügyi miniszter', environment: 'környezet- és energiaügyi miniszter', transport: 'közlekedési és beruházási miniszter', agriculture: 'agrárminiszter', culture: 'kulturális miniszter' };
/** Akié a döntés: kitalált szereplőnél a neve, valós személynél a tisztsége („A pénzügyminiszter”, „A Tisza elnökének”), mondat elejére. `office`: a helyzet hatásköre („pm”, tárca vagy „party:<azonosító>”). */
export function decider(w: World, a: Actor, office: string): string {
  if (!a.q) return a.name; const n = w.nation, pm = w.countries[w.focus].inst.pmTitle;
  if (office.startsWith('party:')) { const P = n.parties.find((p) => p.id === office.slice(6)); return P ? `${TheW(P.short)} elnökének` : 'A pártelnök'; }
  return TheW(office === 'pm' || (n.government?.pm === a.id && !n.government.ministers.some((m) => m.post === office && m.actor === a.id)) ? pm : MINISTER[office as PostId] ?? 'illetékes miniszter');
}
/**
 * A döntési lehetőségek szövege, ha a döntéshozó valós személy: [felirat, következmény]. A felirat a tisztség döntése, a következmény intézményi tény; nincs benne
 * kijelentés, indok és szándék. Kulcs: `szálfajta:lehetőség`. Ami itt nem szerepel, annak az eredeti szövege is megfelel a szabálynak.
 */
const PLAIN_OPTION: Record<string, [string, string]> = {
  'layoffs:market': ['A kormány nem avatkozik be', 'Az üzem sorsáról a tulajdonos dönt.'],
  'investment:no': ['Nem versenyez támogatással', 'A beruházás állami támogatás nélkül valósulhat meg.'],
  'bankstress:wait': ['Kivárás a jegybank lépéseire', 'A kormány nem hozott külön intézkedést.'],
  'rating:attack': ['A minősítés hivatalos vitatása', 'A minisztérium a módszertan felülvizsgálatát kérte a hitelminősítőtől.'],
  'strike:no': ['A követelés elutasítása', 'A béremelés nem került be a költségvetésbe.'],
  'disaster:full': ['Teljes mozgósítás és azonnali kártérítés', 'Országos erők segítik a mentést, a károsultak előleget kapnak.'],
  'disaster:local': ['Az önkormányzatok és a biztosítók intézik', 'A helyreállítás a rendes keretekből folyik.'],
  'protest:ignore': ['Nincs külön kormányzati lépés', 'A kormány nem kezdett tárgyalást a szervezőkkel.'],
  'protest:order': ['Szigorúbb gyülekezési szabályok', 'A gyülekezési szabályok módosítása a kormány napirendjére került.'],
  'scandal:deny': ['A politikus megtartja a tisztségeit', 'A párt nem indított vizsgálatot.'],
  'scandal:probe': ['Független vizsgálat és felfüggesztés', 'A politikus tisztségeit a vizsgálat végéig felfüggesztették.'],
  'coalition:swap': ['Csereajánlat későbbi ütemezéssel', 'Kompromisszum született egy későbbi ütemezésről.'],
  'coalition:no': ['Elutasítás', 'A javaslat nem került be a kormány programjába.'],
  'strike:half': ['Részleges emelés és ütemterv', 'Kisebb azonnali emelés most, a többi jövőre esedékes.'],
  'eufunds:reform': ['A kért reform vállalása', 'A kormány határidővel vállalta a törvénymódosítást.'],
  'eufunds:fight': ['Jogi út az uniós bíróság előtt', 'A kormány az uniós bírósághoz fordul.'],
  'neighbour:summit': ['Miniszterelnöki találkozó', 'Megkezdődött a két kormányfő találkozójának előkészítése.'],
  'summit:decline': ['Udvarias elutasítás', 'Nem kezdődnek tárgyalások az egyezményről.'],
  'dispute:hard': ['Nyilvános tiltakozás, a nagykövet hazarendelése', 'A kormány hazarendelte a nagykövetet; a vita mélyül.'],
  'gap:camp': ['Egyszeri, gyors pályázat', 'Egyszeri pályázat a legrosszabb helyzetű térségeknek.'],
  'gap:deny': ['A jelentés módszertanának felülvizsgálata', 'A tárca saját adatközlést készít.'],
  'ministerrow:fin': ['A költségvetési keretek megtartása', 'A tárcák kerete nem változik.'],
  'ministerrow:quiet': ['A vita lezárása a keretek változtatása nélkül', 'A kérdés lekerült a kormányülés napirendjéről.'],
  'coalitiontalk:yes': ['Az ajánlat elfogadása', 'A párt kormányra lép.'],
  'coalitiontalk:more': ['Új tárgyalási kör kérése', 'A párt újabb követeléseket nyújtott be.'],
  'coalitiontalk:no': ['Az ajánlat elutasítása', 'A párt ellenzékben marad.'],
};
export const plainOption = (kind: string, o: Option): Option => { const x = PLAIN_OPTION[`${kind}:${o.id}`]; return x ? { ...o, label: x[0], detail: x[1] } : o; };

/** Egy témához kapcsolódó korábbi fontos esemény a világ történetéből. */
export function precedent(w: World, issue: IssueId | undefined, topic?: string, maxAge = 900): News | null {
  let best: News | null = null, bs = 0;
  for (let i = w.nation.news.length - 1; i >= 0; i--) {
    const x = w.nation.news[i], age = w.day - x.day; if (age > maxAge) break;
    if (age < 3 || (topic && x.topic !== topic) || (issue && x.data?.issue !== issue)) continue;
    const s = x.w * (1 - age / (maxAge * 1.3)); if (s > bs && x.w >= 0.45) { bs = s; best = x; }
  }
  return best;
}
export function backRef(w: World, r: Rng, issue: IssueId | undefined, topic?: string): { text: string; id?: string; sim?: boolean } {
  const p = precedent(w, issue, topic); if (!p) return { text: '' };
  const d = w.day - p.day, when = d < 45 ? 'néhány hete' : d < 330 ? `${ymd(p.day).y === ymd(w.day).y ? 'idén' : 'tavaly'} ${rag(monthName(p.day), 'ban')}` : fmtDate(p.day);
  const t = p.title.replace(/[.!?]$/, '');
  // valós személyt megnevező korábbi hír címe nem idézőjelben áll, és nincs mellette állítás arról, hogy ki mit idéz fel
  if (p.body.includes(SIM) || namesReal(w.nation, t)) return { id: p.id, sim: true, text: say(w.nation, r, [`Előzmény (${when}): ${t}.`, `Az ügy nem előzmény nélküli, korábbi hír (${when}): ${t}.`, `Korábbi fejlemény (${when}): ${t}.`]) };
  return { id: p.id, text: say(w.nation, r, [`Előzmény: „${t}” (${when}).`, `Az ügy nem előzmény nélküli: ${when} már ez volt a hír: „${t}”.`, `Sokan felidézik: „${t}” – ${when}.`]) };
}
const monthName = (d: number): string => ['január', 'február', 'március', 'április', 'május', 'június', 'július', 'augusztus', 'szeptember', 'október', 'november', 'december'][ymd(d).m - 1];
export const issueName = (i: IssueId): string => ISSUES[i];
export { rag, the, cap };
