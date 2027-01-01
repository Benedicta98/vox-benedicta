/**
 * Az országmodulok szabályainak tiszta, állapotot nem módosító függvényei: választási naptár, államfőválasztás napja,
 * kormányalakítási és bizalmi szabály, intézménynevek, a generált szövegek országhoz igazítása.
 * Az eseménymotor és a kormányalakítás innen kérdezheti le az országfüggő szabályt (canNoConfidence, formationRule, term, blockedKinds).
 */
import type { Country, CountryRules, InstitutionSpec, World } from '../world/types.ts';
import { dayOf, weekday, ymd } from '../core/calendar.ts';
import { rag, the, The, translative } from '../i18n/hungarian.ts';
import { WORLD } from '../people/db.ts';

type Who = World | Country | undefined;
const countryOf = (x: Who): Country | undefined => (x && 'countries' in x ? x.countries[x.focus] : x);
/** egy ország (vagy a játszott ország) modulszabályai; levezetett országnál nincs */
export const rulesOf = (x: Who): CountryRules | undefined => countryOf(x)?.inst.rules;

// --- naptár ---
export const onOrBefore = (day: number, wd: number): number => day - ((weekday(day) - wd + 7) % 7);
export const onOrAfter = (day: number, wd: number): number => day + ((wd - weekday(day) + 7) % 7);
export const nearestWeekday = (day: number, wd: number): number => { const a = onOrBefore(day, wd), b = onOrAfter(day, wd); return day - a <= b - day ? a : b; };
/** naptári hónapok hozzáadása; a hónap végén túli nap a hónap utolsó napjára esik */
export function addMonths(day: number, months: number): number {
  const t = ymd(day), k = t.m - 1 + months, y = t.y + Math.floor(k / 12), m = ((k % 12) + 12) % 12 + 1; let d = dayOf(y, m, t.d);
  while (ymd(d).m !== m) d--;
  return d;
}
/** rögzített naptári szabály napja egy adott évben: a november első hétfőjét követő kedd, illetve október harmadik hétfője */
export function fixedDay(R: CountryRules, y: number): number {
  const first = onOrAfter(dayOf(y, R.cal.month ?? 11, 1), 1);
  return R.cal.pick === 'thirdMon' ? first + 14 : first + 1;
}
/** A következő rendes alsóházi választás napja az előző választás napjából, az ország naptárszabálya szerint. */
export function nextRegular(c: Country, last: number): number {
  const R = c.inst.rules, term = c.inst.lower.termMonths;
  if (!R) return last + Math.round(term * 30.4375);
  if (R.cal.rule === 'fixed_date') {
    const n = R.cal.everyYears ?? 4, t = ymd(last);
    if (R.cal.pick === 'thirdMon') return fixedDay(R, t.y + n); // az előző választás utáni n-edik naptári év
    let y = t.y; while (y % n || fixedDay(R, y) <= last) y++;
    return fixedDay(R, y);
  }
  const anniversary = addMonths(last, term);
  if (R.cal.rule === 'fixed_term') { // a ciklus kezdete (modell: a választás utáni 30. nap) után 46–48 hónappal
    const lo = addMonths(last + 30, term - 2), hi = addMonths(last + 30, term); let d = nearestWeekday(anniversary, R.cal.weekday);
    while (d < lo) d += 7; while (d > hi) d -= 7;
    return d;
  }
  return onOrBefore(anniversary, R.cal.weekday);
}
/** előrehozott választás napja a feloszlatás napjából: a szabály szerinti ablakban, a szavazás szokásos hétnapján */
export function snapDay(R: CountryRules, from: number, want = 75): number {
  const [lo, hi] = R.cal.snap, d = onOrAfter(from + Math.min(Math.max(want, lo), hi), R.cal.weekday);
  return d - from > hi && d - 7 - from >= lo ? d - 7 : d;
}
/** az államfőválasztás (első forduló vagy a választógyűlés) napja a megbízatás végéből */
export const headDay = (R: CountryRules, until: number): number => (R.head.by === 'direct' ? onOrBefore(until - R.head.lead, R.head.weekday) : until - R.head.lead);
/** Az államfőválasztás (első forduló vagy a választógyűlés ülése) tényleges napja: rendes esetben a szabály szerinti nap; megüresedéskor a megbízatás vége előtti utolsó szabályos nap, amely után a második forduló még belefér (modell). */
export function headVoteDay(R: CountryRules, until: number, today: number): number {
  const d = headDay(R, until); if (d >= today) return d;
  return Math.max(today, R.head.by === 'direct' ? onOrBefore(until - R.head.runoff - 3, R.head.weekday) : until - 10);
}
/** a megbízatás vége a hivatalba lépés napjából: rögzített beiktatási nap (január 20.) vagy a megbízatás hossza */
export function headTermEnd(inst: InstitutionSpec, since: number): number {
  const R = inst.rules, e = addMonths(since, inst.head.termMonths);
  if (!R?.head.fixed) return e;
  const y = ymd(e).y, a = dayOf(y, R.head.fixed[0], R.head.fixed[1]), b = dayOf(y + 1, R.head.fixed[0], R.head.fixed[1]); return Math.abs(a - e) <= Math.abs(b - e) ? a : b;
}
/**
 * A kezdőnapon hivatalban lévő államfő megbízatásának vége és megkezdett ciklusainak száma a dokumentált hivatalba lépésből (data/people/world.json):
 * a megbízatás a legutóbbi hivatalba lépés évfordulóin újul meg. Ha nincs dokumentált adat, null. `q`: csak ennek a személynek a sorai számítanak (ahol a forrás több, egymást átfedő bejegyzést ad a tisztségre).
 */
export function headTermAt(id: string, inst: InstitutionSpec, startIso: string, startDay: number, parse: (s: string) => number, q?: string): { until: number; terms: number } | null {
  // elnöki rendszerben az államfő egyben kormányfő: ha az államfői sor hiányzik (korábbi kezdőnap), a kormányfői sor adja a megbízatást
  const at = (k: string) => (WORLD.offices[id] ?? []).filter((r) => r[0] === k && (!q || r[1] === q) && r[2] <= startIso && (!r[3] || r[3] > startIso)).sort((a, b) => (a[2] < b[2] ? 1 : -1))[0];
  const cur = at('hos') ?? (inst.system === 'presidential' ? at('hog') : undefined); if (!cur) return null;
  const term = inst.head.termMonths, from = parse(cur[2] as string); let until = addMonths(from, term), k = 1; while (until <= startDay) { until = addMonths(until, term); k++; }
  // Ugyanannak a személynek a korábbi, megszakított hivatali időszakai is ciklusnak számítanak. A kormányfői sorok csak ott, ahol az elnök maga a kormányfő (a mostani kormányfői sor is az övé, vagy a forrás az elnökséget
  // csak kormányfői sorként adja meg): egy korábbi miniszterelnökség más elnök alatt nem elnöki ciklus. Ugyanaz az időszak a kétféle sorban (akár eltérő kezdőnappal) egyszer számít.
  const hog = inst.system === 'presidential' && (cur[0] === 'hog' || at('hog')?.[1] === cur[1]), spans: [string, string][] = [];
  for (const r of WORLD.offices[id] ?? []) { const a = r[2] as string, b = r[3] as string | null;
    if ((r[0] !== 'hos' && !(hog && r[0] === 'hog')) || r[1] !== cur[1] || !b || b > (cur[2] as string) || spans.some(([x, y]) => a < y && x < b)) continue;
    spans.push([a, b]); k += Math.max(1, Math.round((parse(b) - parse(a)) / (term * 30.44))); }
  return { until, terms: k };
}
/** a felsőház saját naptárú (az alsóháztól független) választásának következő napja */
export function nextUpper(R: CountryRules, after: number): number | null {
  const o = R.upper?.own; if (!o) return null;
  const [m, nth, every, phase] = o; let y = ymd(after).y;
  for (;;) { if (((y % every) + every) % every === phase) { const d = onOrAfter(dayOf(y, m, 1), R.cal.weekday) + (nth - 1) * 7; if (d > after) return d; } y++; }
}

// --- kormány, bizalom, események ---
/** benyújtható-e bizalmatlansági indítvány (elnöki rendszerben nem) */
/** Kiírhat-e a kormányfő a saját döntéséből előrehozott választást? (Modul nélküli országban igen: az általános szabály.) */
export const canDissolve = (x: Who): boolean => (rulesOf(x)?.cal.early ?? 'pm') === 'pm';
export const canNoConfidence = (x: Who): boolean => (countryOf(x)?.inst.noConfidence ?? 'simple') !== 'none';
/** van-e a magyarhoz hasonló, aláírásgyűjtéssel kikényszeríthető országos népszavazás */
export const canCitizenReferendum = (x: Who): boolean => rulesOf(x)?.ref ?? true;
/** megtámadható-e törvény bíróság előtt úgy, hogy az megsemmisítheti */
export const canJudicialReview = (x: Who): boolean => rulesOf(x)?.review ?? true;
/** az országban értelmetlen eseményszálak (src/events/kinds.ts azonosítói) */
export function blockedKinds(x: Who): string[] {
  const c = countryOf(x); if (!c?.inst.rules) return [];
  return [canNoConfidence(c) ? '' : 'confidence', canCitizenReferendum(c) ? '' : 'referendum', canJudicialReview(c) ? '' : 'courtcase'].filter(Boolean);
}
export interface FormationRule { investiture: InstitutionSpec['investiture']; noConfidence: InstitutionSpec['noConfidence']; appoint: string; minority: boolean; onDefeat: 'formation' | 'dissolve_or_resign'; cohabitation: boolean; dissolveBy: CountryRules['cal']['early'] | 'unknown' }
/** kormányalakítás és -buktatás szabálya: kell-e beiktatási szavazás és milyen többséggel, ki nevez ki, mi történik a kormány bukása után */
export function formationRule(x: Who): FormationRule {
  const c = countryOf(x), R = c?.inst.rules, i = c?.inst;
  return { investiture: i?.investiture ?? 'all', noConfidence: i?.noConfidence ?? 'simple', appoint: R?.gov.appoint ?? 'az államfő', minority: !!R?.gov.minority, onDefeat: R?.gov.onDefeat ?? 'formation', cohabitation: !!R?.gov.cohab, dissolveBy: R?.cal.early ?? 'unknown' };
}

// --- nevek ---
export type TermKey = 'constitutionalCourt' | 'currency' | 'head' | 'headRep' | 'pm' | 'lower' | 'upper' | 'legislature' | 'mp';
/** intézmény vagy tisztség magyar neve az adott országban; modul nélkül a magyar megfelelő */
export function term(x: Who, key: TermKey): string {
  const c = countryOf(x), i = c?.inst, R = i?.rules;
  switch (key) {
    case 'constitutionalCourt': return R?.t.court ?? 'Alkotmánybíróság';
    case 'currency': return R?.t.currency ?? (c?.id === 'HUN' ? 'forint' : 'dollár');
    case 'head': return i?.head.title ?? 'köztársasági elnök';
    case 'headRep': return R?.head.rep ?? i?.head.title ?? 'köztársasági elnök';
    case 'pm': return i?.pmTitle ?? 'miniszterelnök';
    case 'lower': return i?.lower.name ?? 'Országgyűlés';
    case 'upper': return i?.upper?.name ?? '';
    case 'legislature': return R?.t.legislature ?? i?.lower.name ?? 'Országgyűlés';
    case 'mp': return R?.t.mp ?? 'országgyűlési képviselő';
  }
}

const SUFFIX: Record<string, Parameters<typeof rag>[1]> = { hoz: 'hoz', hez: 'hoz', höz: 'hoz', on: 'n', en: 'n', ön: 'n', nak: 'nak', nek: 'nak', tól: 'tol', től: 'tol', ot: 't', et: 't', öt: 't', gal: 'val', kel: 'val', ról: 'rol', ről: 'rol', ban: 'ban', ben: 'ban', ba: 'ba', be: 'ba', ból: 'bol', ből: 'bol', ra: 'ra', re: 'ra', ért: 'ert', ig: 'ig', ként: 'kent', t: 't' };
/** rendhagyóan ragozott idegen szavak */
const IRREG: Record<string, Record<string, string>> = { zloty: { t: 'zlotyt', val: 'zlotyval' } };
const lower1 = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1), upper1 = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
/** egy szóalak cseréje: névelő, kis- és nagybetű, rag megtartásával */
function swap(text: string, re: RegExp, to: string, o: { proper?: boolean; keepArticle?: boolean } = {}): string {
  return text.replace(re, (_m, art: string | undefined, head: string, suf: string | undefined) => {
    const cap = head.charAt(0) !== head.charAt(0).toLowerCase(), base = o.proper ? to : cap ? upper1(to) : lower1(to);
    let word = base;
    if (suf === 'i') word = base + 'i'; else if (suf === 'ké' || suf === 'vá' || suf === 'vé') word = translative(base); else if (suf && SUFFIX[suf]) word = IRREG[base]?.[SUFFIX[suf]] ?? rag(base, SUFFIX[suf]); else if (suf) word = base + suf;
    if (!art) return word;
    const a = art.trim(), A = a.charAt(0) === 'A'; return `${A ? The(base) : the(base)} ${word}`;
  });
}
/**
 * A generált hírszöveg országhoz igazítása: a csak Magyarországon értelmes intézménynevek helyére az ország saját intézménye kerül.
 * A csere idempotens (kétszer futtatva ugyanazt adja), és csak a modullal rendelkező, nem magyar országokban dolgozik.
 */
export function localize(text: string, c: Country | undefined): string {
  const R = c?.inst.rules; if (!c || !R || c.id === 'HUN' || !text) return text;
  let s = text; const i = c.inst;
  if (R.t.court !== 'Alkotmánybíróság') s = swap(s, /(\b[Aa]z? )?(?<!Szövetségi |szövetségi )([Aa]lkotmánybíróság)(hoz|on|nak|tól|ot|gal|ról|ban|ba|ra|ig)?(?![a-záéíóöőúüű])/g, R.t.court, { proper: true });
  if (R.t.currency !== 'forint') s = swap(s, /(\b[Aa]z? )?(forint)(ot|ban|ba|ra|ról|tól|ig|ért|nak)?(?![a-záéíóöőúüű])/g, R.t.currency);
  if (i.head.title !== 'köztársasági elnök') s = swap(s, /(\b[Aa]z? )?([Kk]öztársasági elnök)(i|öt|nek|kel|höz|től|ről|ként)?(?![a-záéíóöőúüű])/g, R.head.rep ?? i.head.title); // ahol az uralkodó nevében képviselő jár el, az ő tisztsége áll a szövegben
  if (i.pmTitle !== 'miniszterelnök') s = swap(s, /(\b[Aa]z? )?(?<![a-záéíóöőúüű-])([Mm]iniszterelnök)(i|öt|nek|kel|höz|től|ről|ként|ké)?(?![a-záéíóöőúüű-])/g, i.pmTitle);
  s = s.replace(/országgyűlési képviselő/g, R.t.mp).replace(/Országgyűlési képviselő/g, upper1(R.t.mp));
  s = swap(s, /(\b[Aa]z? )?(Országgyűlés)(hez|ben|nek|ből|től|ről|t|be|re)?(?![a-záéíóöőúüű])/g, i.lower.name, { proper: true });
  return s;
}
/** Elnöki rendszer elektori testülettel: az elnöki megbízatás rögzített vége. Idő előtti megüresedéskor a hivatalban lévő elnök napja (`president.until`) előbbre kerül, a megbízatás azonban nem jár le:
 *  az utód kitölti (country.ts: headTakesOffice), ezért a közben esedékes félidős választás nem elnökválasztás. Másutt a hivatalban lévő államfő megbízatásának vége. */
export const headTermEnds = (w: World): number => { const n = w.nation, e = n.effect.cmTermEnd, u = n.president.until; return w.countries[n.id].inst.rules?.head.by === 'college' && !n.actors[n.president.actor]?.active && e && e > w.day ? Math.max(e, u) : u; };
