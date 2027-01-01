/**
 * Az amerikai pálya- és homokozó-fül közös, megjelenítés nélküli része: a próbalefutás (megengedett-e egy parancs, és ha nem, miért nem), a pálya kezdőlapjának ellenőrzése, a megpályázható tisztségek listája, a heti munkamegosztás
 * elosztása, a motor szövegeinek megjelenítés előtti igazítása, a homokozó szabályértékeinek ellenőrzése. Kép- és megjelenítésfüggőség nélkül: Node-ból is tesztelhető (tests/usa-ui-career.test.ts, tests/usa-ui-sandbox.test.ts).
 * Itt semmi nem ír a világba: a parancsok kizárólag az `App.us` útján futnak le.
 */
import type { World } from '../world/types.ts';
import type { OfficeKey, UsCommand, UsLevel } from '../usa/types.ts';
import { badPartyName, badPlayerName, canRun, careerExec, startOptions, trial, type StartOption } from '../usa/career.ts';
import { sandboxExec } from '../usa/sandbox.ts';
import { levelOf, parseOffice, USPS } from '../usa/office.ts';
import { countyCols } from '../usa/data.ts';
import * as US from '../usa/view.ts';
import { art } from '../i18n/hungarian.ts';

// ---------------------------------------------------------------- gyorsítótár és próbalefutás
const MEMO = new WeakMap<World, { k: string; n: number; m: Map<string, unknown> }>();
/** Napra és parancsszámra érvényes tároló: ugyanazon a napon, újabb parancs nélkül a kérdésnek ugyanaz a válasza. `hold`: futó óra mellett a korábbi választ is elfogadja (a küldött parancsot a motor úgyis ellenőrzi). */
export function memo<T>(w: World, key: string, f: () => T, hold = false): T {
  const k = `${w.day}|${w.commands.length}`; let c = MEMO.get(w); if (!c || (c.k !== k && !(hold && c.n === w.commands.length && c.m.has(key)))) MEMO.set(w, (c = { k, n: w.commands.length, m: new Map() }));
  if (!c.m.has(key)) c.m.set(key, f()); return c.m.get(key) as T;
}
/** Végrehajtaná-e most a motor a parancsot: `null`, ha igen, különben a magyar ok. A motor saját próbája (career.ts: `trial`) a világ másolatán fut le, a valódi állapothoz és a parancsnaplóhoz nem nyúl. */
export const dry = (w: World, c: UsCommand): string | null => memo(w, 'dry|' + JSON.stringify(c), () => trial(w, (v) => (c.c.startsWith('sb-') ? sandboxExec(v, c) : careerExec(v, c))));
/** Az első végrehajtható parancs a jelöltek közül; ha egyik sem az, az első elutasítás oka. Ha három különböző próba ugyanazt az okot adja, az általános akadály, a többit nem nézi meg. */
export function probe(w: World, L: readonly UsCommand[]): { at: number; why: string } { let why = '', same = 0; for (let i = 0; i < L.length; i++) { const e = dry(w, L[i]); if (e === null) return { at: i, why: '' }; if (!why) why = e; else if (e === why && ++same >= 2) break; } return { at: -1, why: why || 'Most nincs ilyen lehetőség.' }; }

// ---------------------------------------------------------------- a motor szövegei
/** A megye magyar megjelölése az adatcsomag angol neve helyett (a pálya naplójának megyei tisztségeinél); az azonos nevű megyék magyar neve is azonos. */
let CTY: Map<string, number> | null = null;
const countyOf = (w: World, n: string): string => { const i = (CTY ??= new Map(countyCols().name.map((x, k) => [x, k]))).get(n); return i === undefined ? n : US.unitRef(w, 'cty:' + i)?.n ?? n; };
/** A motor szövege a képernyőre: az „a(z)” névelő feloldása (az egybetűs pártrövidítéseknél is a betű neve szerint), és a kormánytag-jelölés belső kódja helyett a tisztség neve. */
export const say = (w: World, t: string): string => art(t.replace(/(megyei (?:testületi tag|vezető|ügyész)|seriff) \(([^,)]+)/g, (_m, a: string, n: string) => `${a} (${countyOf(w, n)}`).replace(/kormánytag \(([A-Z]{2,6})\)/g, (_m, c: string) => US.titleOf(w.us!, 'C:' + c)).replace(/([Aa])\(z\) (?=[FLMNRSXY](?!\p{L}))/gu, '$1z '));
export const capital = (s: string): string => (s ? s[0].toUpperCase() + s.slice(1) : s);

// ---------------------------------------------------------------- a pálya kezdőlapja
/** A kezdőlap kitöltött mezői; a felületi állapotban él, a mentésbe nem kerül. */
export interface Form { name: string; sx: 0 | 1; age: number; st: number; q: string; party: string; cu: string; of: string; as: 'seat' | 'run' | '' }
export const AGE: readonly [number, number] = [21, 74];
export const blank = (): Form => ({ name: '', sx: 1, age: 38, st: -1, q: '', party: '', cu: '', of: '', as: '' });
/** A tagállamban működő élő pártok, a várható országos arány szerint. */
export const partiesIn = (w: World, st: number): US.PartyRow[] => US.parties(w).filter((p) => p.end === undefined && (!p.only || p.only === US.stateName(st)));
/** Kinek nyílik a hely: a párthoz nem kötött hely bárkié, a párthoz kötött csak a párt tagjáé. Helyi testületben a két nagy párton kívüli játékosnak a motor dönti el, melyik tömbhöz húz, ezért ott a hely választható marad. */
export function seatFits(w: World, o: StartOption, party: string): boolean { if (o.k === 'run' || o.p === undefined || o.p === party) return true; const top = w.us!.env.top; return !top.includes(party) && /^(CC|CB|SB):/.test(o.of); }
/** A kezdési lehetőségek a tisztségek képernyőn használt nevével; a betölthető tagállami törvényhozási helyek állnak elöl. */
export const optionsIn = (w: World, st: number, hold = false): StartOption[] => (st < 0 ? [] : memo(w, 'start|' + st, () => startOptions(w, st).map((o) => ({ ...o, t: US.titleOf(w.us!, o.of) })).sort((a, b) => Number(/^S[UL]:/.test(b.of) && b.k === 'seat') - Number(/^S[UL]:/.test(a.of) && a.k === 'seat')), hold));
export const isOpen = (o: StartOption): boolean => o.k === 'seat' || o.note === 'a nevezés nyitva áll';
/** A kitöltés hiányai sorrendben; üres, ha az űrlap elküldhető. A név elutasítását a motor szabálya adja. */
export function formGaps(w: World, f: Form): { k: 'name' | 'age' | 'st' | 'party' | 'of'; t: string }[] {
  const o: { k: 'name' | 'age' | 'st' | 'party' | 'of'; t: string }[] = [], bad = f.name.trim() ? badPlayerName(f.name) : 'Add meg a szereplő teljes nevét (legalább két szó).'; if (bad) o.push({ k: 'name', t: bad });
  if (!Number.isInteger(f.age) || f.age < AGE[0] || f.age > AGE[1]) o.push({ k: 'age', t: `Az életkor ${AGE[0]} és ${AGE[1]} év közötti lehet.` });
  if (!(f.st >= 0)) { o.push({ k: 'st', t: 'Válassz tagállamot.' }); return o; } if (f.party !== '' && f.party !== '-' && !partiesIn(w, f.st).some((p) => p.p.id === f.party)) o.push({ k: 'party', t: 'Ez a párt ebben a tagállamban nem működik.' }); if (f.party === '') o.push({ k: 'party', t: 'Válassz pártot, vagy indulj függetlenként.' });
  if (!f.of || !f.as) o.push({ k: 'of', t: 'Válaszd ki, hol kezdődjön a pálya.' }); return o;
}
/** Az űrlapból a `start` parancs (a `-` a független indulás jele az űrlapon). */
export const startCmd = (w: World, f: Form, year: number): UsCommand => { void w; return { c: 'start', lv: levelOf(f.of), as: f.as === 'run' ? 'run' : 'seat', of: f.of, st: f.st, party: f.party === '-' ? '' : f.party, name: f.name.trim(), sx: f.sx, b: year - f.age, ...(f.cu && f.party !== '-' ? { cu: f.cu } : {}) }; };
/** Egy áramlat leírása: a párt egészétől a négy iránytengely közül melyik kettőn tér el a leginkább, és merre. */
export function leanOf(pos: readonly { x: US.Val }[], ref: readonly { x: US.Val }[], ends: readonly (readonly [string, string])[]): string {
  const d = pos.map((p, i) => ({ i, d: (p.x.v ?? 0) - (ref[i]?.x.v ?? 0) })).filter((x) => Math.abs(x.d) >= 0.02).sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, 2); return d.length ? `a párt egészénél ${d.map((x) => ends[x.i][x.d < 0 ? 0 : 1]).join(', ')}` : 'a párt egészének irányához közel';
}

// ---------------------------------------------------------------- megpályázható tisztségek
/** Egy megpályázható tisztség; `n`: testületnél a helyek száma (a sor az első olyan helyé, amelyre most lehet indulni). */
export interface RunRow { of: OfficeKey; t: string; lv: UsLevel; ok: boolean; why: string; day: number; until: number; n: number }
const bodyOf = (of: OfficeKey): string => (/^(CC|CB|SB):/.test(of) ? of.slice(0, of.lastIndexOf('-')) : of);
/** A játékos tagállamának és megyéjének választott tisztségei: előbb azok, amelyekért most indulhat, a nevezési határidő szerint; utánuk a többi a motor indokával (`canRun`). */
export function runRows(w: World, hold = false): RunRow[] {
  return memo(w, 'runs', () => {
    const c = US.playerView(w)?.card; if (!c) return []; const B = new Map<string, RunRow>();
    for (const of of US.electiveOffices(w, c.st, c.home ? Number(c.home.slice(4)) : -1)) {
      const k = bodyOf(of), was = B.get(k); if (was) was.n++; if (was?.ok) continue; const r = canRun(w, of); if (was && !r.ok) continue;
      const F = US.filing(w, of); B.set(k, { of, t: US.titleOf(w.us!, of), lv: levelOf(of), ok: r.ok, why: r.why, day: F?.day ?? 0, until: F?.until ?? 0, n: was?.n ?? 1 });
    }
    return [...B.values()].sort((a, b) => Number(b.ok) - Number(a.ok) || (a.ok ? (a.until || 1e9) - (b.until || 1e9) : 0));
  }, hold);
}
/** A tisztség területének kulcsa a térképhez és az adatlaphoz; az országos tisztségeké az ország. */
export function unitOfOffice(of: OfficeKey): string {
  const r = parseOffice(of); switch (r.k) { case 'P': case 'VP': case 'C': case 'J': return 'us'; case 'H': return `cd:${USPS[r.st]}-${r.i}`; case 'M': case 'CC': return 'pl:' + r.i; case 'SB': return 'sd:' + r.i; case 'CE': case 'SH': case 'DA': case 'CB': return 'cty:' + r.i; default: return 'st:' + r.st; }
}

// ---------------------------------------------------------------- heti munkamegosztás
export const EFFORT_HU: readonly [string, string][] = [['Adománygyűjtés', 'a kampánykassza gyarapodik'], ['Terepmunka', 'a jelölti erő és a hivatal megítélése javul'], ['Média', 'az ismertség nő'], ['Pártmunka', 'a párt tagállami szervezete erősödik']];
/** A négy egész százalék összege mindig 100: az `i`. csúszka új értéke mellé a többi három az addigi arányában osztozik (ha mind nulla volt, egyenlően). */
export function rebalance(e: readonly number[], i: number, v: number): number[] {
  const x = Math.max(0, Math.min(100, Math.round(v))), rest = 100 - x, s = e.reduce((a, b, k) => a + (k === i ? 0 : b), 0), raw = e.map((b, k) => (k === i ? x : s > 0 ? (b / s) * rest : rest / 3)), o = raw.map((b) => Math.floor(b)); o[i] = x;
  let left = 100 - o.reduce((a, b) => a + b, 0); const ord = raw.map((b, k) => ({ k, f: b - Math.floor(b) })).filter((q) => q.k !== i).sort((a, b) => b.f - a.f || a.k - b.k); for (let q = 0; left > 0; q++, left--) o[ord[q % 3].k]++; return o;
}
/** A tárolt arányokból (0…1) egész százalékok, 100-as összeggel. */
export const percents = (eff: readonly number[]): number[] => { const o = eff.map((x) => Math.round(x * 100)); o[o.indexOf(Math.max(...o))] += 100 - o.reduce((a, b) => a + b, 0); return o; };

// ---------------------------------------------------------------- homokozó
/** A homokozó szűkebb tartománya azoknál a szabályoknál, amelyeknél a szabálykönyvé bővebb (sandbox.ts: `rule`; ott nem nyilvános, ezért a tests/usa-ui-sandbox.test.ts a határokat a motor válaszával veti össze). */
const SB_RANGE: Readonly<Record<string, readonly [number, number]>> = { 'house.size': [50, 600], 'house.term': [2, 6], 'senate.term': [2, 12] };
/** Egy szabály szerkesztése a homokozóban: a megengedett értékek, vagy `why`, ha a szabály ott nem írható át. A tiltást a motor mondja ki: a mostani értékkel végzett próbán a szerkeszthető szabály válasza az, hogy már most is ez. */
export function ruleForm(w: World, scope: number, r: US.RuleRow): US.RuleEdit & { why?: string } {
  const e = memo(w, `edit|${scope}|${r.k}`, () => US.ruleEdit(scope, r.k) ?? { t: 'x' as const }), L = scope < 0 ? SB_RANGE[r.k] : undefined, o = L ? { ...e, lo: L[0], hi: L[1] } : e, no = dry(w, { c: 'sb-rule', scope, key: r.k, v: r.raw });
  if (no !== 'A szabály már most is ez.' && no !== null) return { ...o, why: no }; return e.t === 'x' ? { ...o, why: 'Kódolt dátumszabály: a modell a szövegét nem ellenőrzi, ezért a felületen nem írható át.' } : o;
}
/** A beírt új érték a parancs típusában, vagy a hiba szövege. */
export function ruleValue(e: US.RuleEdit, s: string): { v: number | string } | { bad: string } {
  const t = s.trim().replace(',', '.'); if (e.t === 'b') return t === '0' || t === '1' ? { v: Number(t) } : { bad: 'Válassz értéket.' }; if (e.t === 'e') return e.opts!.some(([k]) => k === s) ? { v: s } : { bad: 'Válassz értéket.' };
  if (e.t === 'd') return /^(0[1-9]|1[0-2])-(0[1-9]|1\d|2[0-8])$/.test(t) ? { v: t } : { bad: 'A nap hónap-nap alakú, például 01-15 (a nap legfeljebb 28).' };
  const n = Number(t); if (!t || !Number.isFinite(n)) return { bad: 'Írj be egy számot.' }; if (e.int && !Number.isInteger(n)) return { bad: 'Csak egész szám adható meg.' }; if (n < (e.lo ?? 0) || (e.hi !== undefined && n > e.hi)) return { bad: `A megengedett tartomány: ${rangeHu(e)}.` }; return { v: n };
}
export const rangeHu = (e: US.RuleEdit): string => (e.hi === undefined ? `legalább ${e.lo ?? 0}` : `${e.lo ?? 0}–${e.hi}`);
/** Miért nem módosítható egy hely a homokozóból: `null`, ha módosítható. A betöltő jellegét a nézet mondja meg, az indoklást a motor elutasítása adja; fajtánként egyszer kérdezi meg, a zárójelben álló konkrét tisztség nélkül. */
const SHIELD = new Map<string, string>();
export function shield(w: World, b: US.OfficeBrief): string | null {
  const k = b.h.me ? 'me' : b.h.tag === 'valós' ? 'real' : b.h.id && !b.h.tag ? 'unk' : b.k === 'P' || b.k === 'VP' ? 'top' : ''; if (!k) return null; let t = SHIELD.get(k); if (t === undefined) { t = dry(w, { c: 'sb-seat', of: b.of, party: w.us!.env.top[0] }) ?? 'Ez a tisztség nem módosítható.'; SHIELD.set(k, (t = t.replace(/ \(.*\)\.$/, '.'))); } return t;
}
/** Az új párt nevének ellenőrzése (üres névnél a teendő). */
export const partyNameGap = (w: World, n: string): string | null => (n.trim() ? badPartyName(w.us!, n) : 'Írd be a párt nevét.');
