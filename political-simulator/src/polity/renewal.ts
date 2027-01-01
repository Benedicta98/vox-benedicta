/**
 * A pártrendszer megújulása a játszott országon kívül: új pártok megjelenése és a tartósan életképtelen pártok megszűnése.
 *
 * Semmi nem naptár vagy kvóta szerint történik. Új párt ott és akkor jelenik meg,
 *  – ahol a meglévő kínálat hitelét vesztette (a kormánypártok rossz megítélése a kormányzásuk alatt halmozódik, és ellenzékben csak lassan halványul:
 *    ha a kormány és a korábban kormányzó ellenzék egyaránt rossz emléket hagyott, az elégedetlen szavazónak nincs hová mennie),
 *  – ahol egy irányzatnak nincs erős pártja, pedig az ország helyzete keresletet teremt rá,
 *  – és ahol a választási rendszer és a pártkötődés gyengesége ezt megengedi (az utóbbi mércéje az ország dokumentált választási ingadozása: data/world/partysys.json).
 * Az új párt helyét a betöltetlen irányzat adja, a méretét a hiteltelenség; a szavazóit azoktól veszi el, akik a legtöbb hitelt vesztették és a legközelebb állnak hozzá.
 * A tábora (c.base) gyenge: a legtöbb új párt néhány év alatt elfogy, és csak az marad meg, amelyiket a helyzet tartósan a felszínen tartja.
 * Megszűnni az a párt szűnik meg (a kezdőnapon dokumentált is), amely két egymást követő választáson nem jut képviselői helyhez, és a támogatottsága elenyésző.
 *
 * Mérce (V-Party v2, 1970–2019; docs/POLITIKAI_RENDSZER.md): a demokráciákban a legalább 5%-os pártok 66%-a tíz, 59%-a húsz év múlva is legalább 5%-os;
 * a közben megjelent pártok szavazataránya húsz év után alacsony ingadozású rendszerben jellemzően 9%, közepesben 48%, magasban 90%.
 * A modell állandói ehhez a nagyságrendhez igazodnak, de egyetlen országra vagy időpontra sem írnak elő eredményt.
 */
import { isResidual, partyless } from '../world/residual.ts';
import type { Country, LightParty, World } from '../world/types.ts';
import type { Rng } from '../core/rng.ts';
import { clamp, dexp, dlog } from '../core/dmath.ts';
import { ymd } from '../core/calendar.ts';
import { fluidity } from '../world/data.ts';
import { seatPower } from '../institutions/derive.ts';
import { D, ND, scores } from './dims.ts';
import { ARCH, makeIdeo } from './seed.ts';
import { centreOf, crisisOf, logEv, noContest } from './regime.ts';
import { adoptParties, eligible, foldParty, initParty } from './elite.ts';
import { inCountry } from '../i18n/hungarian.ts';
import { NM } from '../diplomacy/state.ts';

const leadGov = (c: Country): LightParty | undefined => [...c.parties].filter((p) => p.inGov).sort((a, b) => b.seats - a.seats)[0];
const c01 = (x: number): number => clamp(x, 0, 1), r3 = (x: number): number => Math.round(x * 1000) / 1000, pc = (x: number): string => `${Math.round(100 * x)}%`;
/** a hiteltelenség emlékezete ellenzékben: havonta ennyi marad meg belőle (felezési idő kb. hat és fél év) */
const FADE = 1 - 1 / 110;
/** az új pártok havi megjelenési esélyének alapszorzója (modellfeltevés; a mérce szerinti nagyságrendhez igazítva) */
const ENTRY = 0.19;
/** eddig számít egy párt újnak (nap): ennyi ideig épülhet gyorsan a tábora, ha képviselethez jut */
const YOUNG = 3653;
/** a fiatal párt táborának havi épülése, ha az irányzata teljesen betöltetlen és a kereslet iránta teljes (modellfeltevés) */
const GROW = 0.004;

/** Mennyire átjárható a pártrendszer új belépő számára (0…1): a dokumentált választási ingadozás, a választási rendszer és a küszöb szerint. */
export function permeability(c: Country): number {
  const e = c.inst.electoral, k = seatPower(e.kind); // egyéni körzetes rendszerben az új párt szavazatai nehezen válnak mandátummá; arányos rendszerben a küszöb a korlát
  return clamp(0.2 + 0.9 * fluidity(c.id) + (k > 1.5 ? -0.12 : k > 1.2 ? 0 : 0.15) - 2 * (k > 1.2 ? 0 : e.threshold ?? 0), 0.05, 1);
}
/** A kormányzás alatt halmozódó hiteltelenség havi lépése: kormányon a rossz megítélés építi, ellenzékben lassan halványul. */
export function stepDiscredit(c: Country, day: number, start = day): void {
  const t = clamp((50 - c.satisfaction) / 26, 0, 1);
  for (const p of c.parties) { if (isResidual(p)) continue;
    // a kezdőnapi kormánypártok múltja a hivatali idejükből becsülhető; az ellenzék korábbi kormányzásáról nincs adat, ezért ott nulláról indul
    if (p.dc === undefined) { p.dc = p.inGov ? r3(t * clamp((day - c.govSince) / 1460, 0, 1)) : 0; p.low = 0; p.born ??= !p.documented && p.ideo?.hist.length && p.ideo.hist[0][0] > start ? p.ideo.hist[0][0] : 0; }
    p.dc = r3(p.inGov ? p.dc + (t - p.dc) / 30 : p.dc * FADE); }
}
/** A meglévő kínálat hiteltelensége 0…1: a pártok hiteltelensége a támogatottságukkal súlyozva. A pártadat nélküli országok kormányzó tömbje is kínálat: kormányoz, tehát hitelt veszíthet. */
export function discredit(c: Country): number {
  let s = 0, d = 0; for (const p of c.parties) if (!isResidual(p)) { s += p.support; d += p.support * (p.dc ?? 0); } return s > 0 ? d / s : 0;
}

/** A párt nélküli szavazók aránya: a gyűjtősorok támogatottságából az a rész, amely mögött nincs párt (world/residual.ts: partyless). */
export function unorganised(c: Country): number { let u = 0, s = 0; for (const p of c.parties) { s += p.support; u += p.support * partyless(p, p.support); } return s > 0 ? u / s : 0; }

interface Niche { key: string; fam: string; v: number[]; vac: number; demand: number; score: number; /** a közelben álló pártok hitelét vesztett szavazótömege */ pool: number; why: string }
/** Kitalált pártnevek irányzatonként (egyik sem valós párt neve; a választás előtt a világ összes ismert pártnevével is összevetjük). */
const NAMES: Record<string, string[]> = {
  radbal: ['Néphatalom Mozgalom', 'Egyenlőség Frontja', 'Közös Ügy Mozgalom'], bal: ['Munka és Méltóság', 'Társadalmi Igazság Mozgalom', 'Szolidáris Holnap'], szocdem: ['Méltányos Ország', 'Szociális Megújulás', 'Jólét és Biztonság Szövetség'],
  zoldbal: ['Zöld Fordulat', 'Élhető Holnap', 'Föld és Jövő Mozgalom'], liberalis: ['Szabad Polgárok Mozgalma', 'Nyitott Ország', 'Szabad Jövő'], centrum: ['Közös Nevező', 'Egyensúly Mozgalom', 'Új Lendület'],
  jobbkozep: ['Polgári Megújulás Mozgalom', 'Rend és Jólét', 'Józan Többség'], konz: ['Hagyomány és Rend', 'Konzervatív Megújulás', 'Nemzeti Örökség Szövetség'], radjobb: ['Nemzeti Ébredés Mozgalom', 'Haza és Rend Szövetség', 'Szuverén Nemzet'],
  libjobb: ['Szabad Gazdaság Mozgalom', 'Kisebb Állam', 'Adófizetők Hangja'], balpop: ['A Nép Hangja Mozgalom', 'Tiszta Lap Szövetség', 'Igazság Most'], vallasi: ['Hit és Család Szövetség', 'Erkölcsi Megújulás'], vallnac: ['Hit és Nemzet Mozgalom', 'Szent Örökség'],
};
const COLOR: Record<string, string> = { radbal: '#b5342e', bal: '#d2504a', szocdem: '#e07b6a', zoldbal: '#5aa646', liberalis: '#e3b23c', centrum: '#9a8fd6', jobbkozep: '#4f8fd6', konz: '#2f5fa8', radjobb: '#3d4a6b', libjobb: '#d98a2b', balpop: '#c2478f', vallasi: '#7d6b4f', vallnac: '#5f4b3a' };
/** távolság a három tartalmi tengelyen és (fél súllyal) a populizmuson */
const nd = (a: number[], b: number[]): number => Math.sqrt(((a[D.econ] - b[D.econ]) ** 2 + (a[D.soc] - b[D.soc]) ** 2 + (a[D.nat] - b[D.nat]) ** 2 + 0.25 * (a[D.pop] - b[D.pop]) ** 2) / 3.25);

/**
 * A betöltetlen irányzatok az ország pártterében: melyik pártcsalád helyén nincs erős párt, és mekkora keresletet teremt rá az ország helyzete.
 * A családok helye az ország saját közepéhez igazodik (egy ország liberálisa nem ugyanott áll, mint egy másiké). A sorrend a pontszám szerinti.
 */
export function niches(w: World, c: Country): Niche[] {
  const ps = c.parties.filter((p) => p.ideo && !isResidual(p)), centre = centreOf(ps), K = crisisOf(c), { E } = scores(c.pol!.i), Dall = discredit(c);
  const tension = clamp(w.global.tension - 0.3, 0, 0.5) + (w.wars.some((x) => x.a === c.id || x.b === c.id) ? 0.3 : 0), rich = clamp(dlog(Math.max(1, c.eco.real / Math.max(0.05, c.demo.pop) / 6)) / 2.0794, 0, 1); // egy főre jutó reál GDP: 6 ezer dollárnál 0, 48 ezernél 1
  const gini = clamp((c.eco.gini - 0.3) / 0.25, 0, 1), slack = clamp((c.eco.unemp - c.eco.nairu) / 0.05, 0, 1), dear = clamp((c.eco.infl - 0.04) / 0.1, 0, 1), tax = clamp((c.eco.rev - 0.36) / 0.12, 0, 1);
  let tot = 0, spread = 0; for (const p of ps) { tot += p.support; spread += p.support * nd(p.ideo!.v, centre); } const polar = clamp((tot ? spread / tot : 0) / 0.22, 0, 1);
  const out: Niche[] = [];
  for (const [key, a] of Object.entries(ARCH)) {
    const v = new Array<number>(ND).fill(0.5); v[D.econ] = c01(0.65 * a.v[0] + 0.35 * centre[D.econ]); v[D.soc] = c01(0.65 * a.v[1] + 0.35 * centre[D.soc]); v[D.nat] = c01(0.65 * a.v[2] + 0.35 * centre[D.nat]);
    v[D.pop] = c01(a.pop + 0.15 * (K - 0.3)); v[D.rad] = c01(a.rad + 0.1 * (K - 0.3)); v[D.dem] = c01(0.7 * a.dem + 0.3 * (0.5 + 0.4 * E)); v[D.law] = c01(0.7 * a.law + 0.3 * (0.45 + 0.4 * E));
    v[D.auth] = c01(0.4 * v[D.soc] + 0.25 * v[D.nat] + 0.35 * (1 - (v[D.dem] + v[D.law]) / 2)); v[D.comp] = c01(0.8 - 0.5 * v[D.rad] - 0.2 * v[D.pop]); v[D.prag] = 0.5; v[D.amb] = 0.6;
    // egy irányzatot az a párt tölt be, amelyiknek hitele is van: a hitelét vesztett párt helyén kihívónak nyílik tér (így cserélődnek le a régi pártok a saját táborukon belül)
    let cov = 0, pool = 0, near = false; for (const p of ps) { const d = nd(v, p.ideo!.v), k = dexp(-((d / 0.17) ** 2)); cov += p.support * (1 - (p.dc ?? 0)) * k; pool += p.support * (p.dc ?? 0) * k; if (d < 0.2) near = true; }
    // vallási alapú irányzat csak ott jelenik meg, ahol a politikának ez már része (van hozzá közel álló párt)
    if ((key === 'vallasi' || key === 'vallnac') && !near) continue;
    const vac = clamp(1 - cov / 0.14, 0, 1); let demand = 0.3, why = '';
    switch (key) {
      case 'radjobb': demand = 0.2 + 0.45 * Dall + 0.3 * K + 0.5 * tension; why = tension > 0.15 ? 'a nemzetközi feszültség a nemzeti hangot erősíti' : 'a hitelét vesztett kínálat a rendszer bírálóinak kedvez'; break;
      case 'balpop': demand = 0.2 + 0.45 * Dall + 0.3 * K + 0.3 * gini; why = gini > 0.4 ? 'nagy jövedelmi egyenlőtlenség' : 'a hitelét vesztett kínálat a rendszer bírálóinak kedvez'; break;
      case 'radbal': case 'bal': demand = 0.15 + 0.4 * slack + 0.3 * gini + 0.25 * dear; why = slack > 0.3 ? 'magas munkanélküliség' : dear > 0.3 ? 'gyors drágulás' : 'a baloldalnak nincs erős pártja'; break;
      case 'szocdem': demand = 0.25 + 0.25 * gini + 0.15 * slack; why = 'a balközépnek nincs erős pártja'; break;
      case 'zoldbal': demand = 0.12 + 0.5 * rich * (1 - K); why = 'jómódú, nyugodt országban a környezet és az életminőség ügye erősödik'; break;
      case 'liberalis': demand = 0.15 + 0.3 * rich + 0.35 * clamp(0.75 - E, 0, 0.5) * 2; why = E < 0.6 ? 'a szabadságjogok szűkülése liberális ellenzéket hív életre' : 'a szabadelvű középnek nincs erős pártja'; break;
      case 'centrum': demand = 0.15 + 0.5 * polar + 0.35 * Dall; why = polar > 0.5 ? 'a pártok messze kerültek a középtől' : 'a nagy pártok hitelvesztése a mérsékelt középnek kedvez'; break;
      case 'jobbkozep': demand = 0.28; why = 'a jobbközépnek nincs erős pártja'; break;
      case 'konz': demand = 0.22 + 0.3 * tension; why = 'a nemzeti konzervatív irányzatnak nincs erős pártja'; break;
      case 'libjobb': demand = 0.1 + 0.4 * tax + 0.2 * dear; why = tax > 0.4 ? 'magas adóterhelés' : 'a piacpárti jobboldalnak nincs erős pártja'; break;
      default: demand = 0.2 + 0.2 * K; why = 'az irányzatnak nincs erős pártja';
    }
    demand = clamp(demand, 0, 1); out.push({ key, fam: a.fam, v, vac, demand, score: vac * demand, pool, why });
  }
  // ha minden irányzat be van töltve, a kihívó ott jelenik meg, ahol a legtöbb csalódott szavazó áll
  return out.sort((x, y) => y.score - x.score || y.pool - x.pool || (x.key < y.key ? -1 : 1));
}

/** Az új párt megjelenésének esélye ebben a hónapban, és az összetevői (a felület és a tesztek számára is). */
export function entryChance(w: World, c: Country, ns: Niche[] = niches(w, c)): { h: number; O: number; D: number; perm: number; best?: Niche } {
  // megszólítható szavazók: akik a kínálatban csalódtak, és akiket eleve gyenge szál köt a pártjukhoz (az ország dokumentált választási ingadozása szerint)
  // a gyűjtősor párt nélküli szavazóit mind megszólíthatja egy új párt, ezért a nagyra nőtt „egyéb” maga is új pártot szül
  const D0 = discredit(c), perm = permeability(c), best = ns[0], U = unorganised(c), avail = U + (1 - U) * (D0 + 0.2 * fluidity(c.id) * (1 - D0)), O = perm * (0.6 * avail + 0.4 * (best?.score ?? 0));
  // az öt évnél fiatalabb pártok már kiszolgálják az újdonság iránti keresletet: ha a legutóbbi új párt megerősödött, nincs hely még egynek; ha elsorvadt, a hely újra szabad
  let novel = 0; for (const p of c.parties) if (p.born && w.day - p.born < 1826) novel += p.support; const room = clamp(1 - novel / (0.12 + 0.3 * perm), 0, 1);
  // elég egyetlen párt, amelyhez képest az új párt alternatíva: korábban két ismert párt kellett, ezért a pártadat nélküli és az egypárti adatú országokban soha nem születhetett új párt
  const ok = !!c.pol && !noContest(c) && c.inst.system !== 'oneparty' && c.inst.lower.elected && c.inst.electoral.kind !== 'none' && c.parties.some((p) => !isResidual(p)) && c.parties.length < 10;
  return { h: ok && best ? ENTRY * O * room : 0, O, D: D0, perm, best };
}

/** Havi lépés a külföldi választói modellben: a hiteltelenség könyvelése, és – ha a helyzet megengedi – egy új párt megjelenése. */
export function stepRenewal(w: World, c: Country, r: Rng): void {
  if (!c.pol || !c.elite) return; stepDiscredit(c, w.day, w.start);
  const ns = niches(w, c), B1 = c.base;
  // A fiatal párt tábora addig épül, amíg az irányzata nincs betöltve és az ország helyzete keresletet tart fenn rá: így nő fel több választáson át az a párt, amelyik valódi
  // hiányt tölt be, és így áll meg a növekedése, amikor a helyét kitöltötte (a betöltöttségbe ő maga is beleszámít). Többségi rendszerben az elveszett szavazattól való félelem fékezi.
  if (B1) for (const p of c.parties) if (p.born && w.day - p.born < 2 * YOUNG && p.ideo && B1[p.id] !== undefined) {
    let best: Niche | undefined, bd = 9; for (const n of ns) { const d = nd(n.v, p.ideo.v); if (d < bd) { bd = d; best = n; } } if (!best || bd > 0.25) continue;
    const add = GROW * best.vac * best.demand * (seatPower(c.inst.electoral.kind) > 1.5 ? 0.5 : 1), rest = 1 - B1[p.id]; if (add <= 0 || rest <= add) continue;
    for (const q of c.parties) if (q !== p && B1[q.id] !== undefined) B1[q.id] *= (rest - add) / rest; B1[p.id] += add; }
  const o = entryChance(w, c, ns); if (!(r.f() < o.h) || !o.best) return;
  const n = o.best, U = unorganised(c), u = r.f(), size = clamp(0.012 + 0.9 * o.O * u * u, 0.012, 0.25), y = ymd(w.day).y; // a legtöbb új párt kicsiben indul, kevés robban be
  // a szavazók onnan jönnek, ahol a legtöbb hitel veszett el, és ahonnan a legrövidebb az út; a gyűjtősor párt nélküli szavazóit sem párthűség, sem hitel nem köti, az irányvonaluk nem ismert (közepes út), a kis pártok szavazóit a saját pártjuk tartja
  const give = c.parties.map((p) => (p.ideo ? p.support * (0.25 + (p.dc ?? 0)) * (0.25 + dexp(-((nd(n.v, p.ideo.v) / 0.22) ** 2))) : p.support * (0.12 + (1.25 * 0.75 - 0.12) * partyless(p, p.support)))), gs = give.reduce((a, x) => a + x, 0) || 1, B = c.base;
  // Mennyi marad meg tartósan az induló támogatottságból: rögzült pártrendszerben az új párt eleinte főként tiltakozó hangulat (a szavazók tábora a régi pártoknál marad, és
  // visszahúz, amíg a párt választáson nem bizonyít); képlékeny rendszerben nincs hová visszahúzódni, az átpártolás valódi.
  const hold = 0.4 + 0.6 * o.perm;
  const lead = leadGov(c); let top: LightParty | undefined, tg = 0;
  c.parties.forEach((p, i) => { const t = Math.min(0.6 * p.support, (size * give[i]) / gs); if (t > tg) { tg = t; top = p; }
    if (p === lead && c.acc && c.acc[7] === c.govNo) c.acc[9] = (c.acc[9] ?? 0) + dlog(1 - t / p.support); // a választási okbontás külön tagja (lásd electionWhy)
    p.support -= t; if (B?.[p.id] !== undefined) B[p.id] = Math.max(0.002, B[p.id] - hold * t); });
  const used = new Set<string>(); for (const o2 of Object.values(w.countries)) for (const p of o2.parties) if (o2 === c || p.documented) used.add(p.name);
  const pool = NAMES[n.key] ?? ['Új Mozgalom'], free = pool.filter((nm) => !used.has(nm)), nm0 = free.length ? free[r.int(0, free.length - 1)] : pool[r.int(0, pool.length - 1)], name = free.length ? nm0 : `${nm0} ${y}`;
  const short = name.split(/[ –-]+/).filter((x) => x.length > 2 || /^\d+$/.test(x)).map((x) => (/^\d+$/.test(x) ? x.slice(2) : x[0].toUpperCase())).join('').slice(0, 5), id = `${c.id}-n${y}${String(ymd(w.day).m).padStart(2, '0')}`;
  const s1 = c.parties.reduce((a, p) => a + p.support, 0), sup = Math.max(0.01, 1 - s1);
  const p: LightParty = { id, name, short: c.parties.some((q) => q.short === short) ? short + String(y).slice(2) : short, color: COLOR[n.key] ?? '#8a8f98', seats: 0, support: sup, inGov: false, documented: false,
    ideo: makeIdeo({ v: n.v, s: 'e'.repeat(ND), ref: 'a szimulációban megjelent új párt' }, w.day) };
  initParty(p); p.dc = 0; p.low = 0; p.born = w.day; p.in = 0; // a mezők sorrendje minden pártnál ugyanaz (a futás sebessége múlik rajta)
  c.parties.push(p); if (B) B[id] = hold * sup;
  adoptParties(w, c); // az alapító (kitalált szereplő) a saját irányvonalával a párt élére áll
  const why = [`a meglévő pártok hitelvesztése: ${Math.round(100 * o.D)}/100`, `betöltetlen irányzat: ${n.fam} (${n.why})`, `a pártrendszer átjárhatósága: ${Math.round(100 * o.perm)}/100 (dokumentált választási ingadozás és választási rendszer)`];
  if (U > 0.2) why.push(`a szavazók ${pc(U)}-a egyik szervezett párthoz sem tartozott`);
  logEv(w, c, { k: 'newparty', t: `Új párt ${inCountry(NM(c.id))}: ${p.name}`, why, fx: [`induló támogatottsága ${pc(sup)}`, top && isResidual(top) ? 'a legtöbb szavazója korábban egyik szervezett párthoz sem tartozott' : top ? `a legtöbb szavazót ${top.short} pártjától vitte el` : 'több párttól vitt el szavazókat'] }, 0.3);
}

/**
 * Választás után: az a párt, amely két egymást követő választáson nem jutott képviselői helyhez, és a támogatottsága elenyésző, beolvad a hozzá
 * legközelebb álló pártba, vagy megszűnik. A kezdőnapon dokumentált pártokra is érvényes: a szimulációban a régi pártok sem örök életűek.
 */
export function afterElectionRenewal(w: World, c: Country, r: Rng): void {
  if (!c.elite) return; const B0 = c.base;
  // Áttörés: az új párt, amely képviselethez jut, a választók szemében esélyes, állandó szereplővé válik – a tábora a megszerzett szavazatok felé épül (a többieké ennyivel fogy).
  // Amelyik kimarad a parlamentből, annak a tábora nem épül: a támogatottsága a következő ciklusban visszacsúszik, és két sikertelen választás után megszűnik (lent).
  if (B0) for (const p of c.parties) if (p.born && w.day - p.born < YOUNG && p.seats > 0 && B0[p.id] !== undefined && p.support > B0[p.id]) {
    const first = !p.in, add = 0.5 * (p.support - B0[p.id]), rest = 1 - B0[p.id]; for (const q of c.parties) if (q !== p && B0[q.id] !== undefined) B0[q.id] *= (rest - add) / rest; B0[p.id] += add;
    if (first) { p.in = w.day;
      logEv(w, c, { k: 'inparl', t: `Bejutott a törvényhozásba az új párt ${inCountry(NM(c.id))}: ${p.name}`, why: [`a választáson a szavazatok ${pc(p.support)}-át kapta`, `${ymd(p.born).y} óta működik; a megjelenésekor a meglévő pártok hitelvesztése és egy betöltetlen irányzat nyitott neki helyet`], fx: [`${p.seats} képviselői hely`, 'a tábora megszilárdul: állandó szereplője lett a pártrendszernek'] }, 0.25); } }
  for (const p of [...c.parties]) { if (!eligible(p) || !p.ideo) continue;
    const low = p.seats === 0 && p.support < 0.03 ? (p.low ?? 0) + 1 : 0; if (p.low !== undefined || low) p.low = low;
    if (low >= 2 && !p.inGov && c.parties.filter(eligible).length > 2) { const B = c.base, b = B?.[p.id] ?? 0, into = foldParty(w, c, p, r, 'két egymást követő választáson nem szerzett képviselői helyet');
      if (B) { delete B[p.id]; if (into && B[into] !== undefined) B[into] += b; }
      if (!into) { const s = c.parties.reduce((a, q) => a + q.support, 0) || 1; for (const q of c.parties) q.support /= s; } } }
}
