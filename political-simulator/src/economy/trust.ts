/**
 * K15: az intézményi bizalom a nem játszott országokban, és a jövedelem viszonyítása a világhoz.
 *
 * Korábban a bizalom kizárólag a jövedelem abszolút szintjét követte (25 éves időállandóval): a világ gazdagodásával minden ország bizalma és stabilitása emelkedett, akárhogyan kormányozták, a
 * hatalomátvétel esélye pedig a kezdőnapi dolláron mért jövedelemmel eltűnt. A két szabály mögötti összefüggés keresztmetszeti (a mai országok egymáshoz képest), ezért a jövedelem itt a szimulált világ
 * mediánjához viszonyítva számít, és a bizalom a kormányzást is követi: a korrupciót, a jogok szűkítését, a megszegett játékszabályokat és a hosszú visszaeséseket.
 */
import type { Country, World } from '../world/types.ts';
import { clamp, dexp, dlog, dpow } from '../core/dmath.ts';
import { COUNTRIES, ROW } from '../world/data.ts';
import { cap } from '../i18n/hungarian.ts';
import { I } from '../polity/dims.ts';
import { logEv } from '../polity/regime.ts';
import { pcOf } from '../world/build.ts';

// —— hangolható állandók (dokumentált mérce: a típusváltások üteme azonos típusösszetétel mellett 100 év alatt ne csökkenjen egyik 25 éves szakaszról a másikra; ma 0,39, 0,30, 0,27, 0,25) ——
export const TRUST = {
  /** a világ mediánjövedelmének növekedéséből ennyi (0…1, a logaritmikus növekedés aránya) nem számít a bizalom jövedelemből következő szintjébe */ rel: 1,
  /** a jövedelemhez képest szokatlan korrupció, illetve jogi helyzet hatása a bizalom szintjére */ corr: 0.25, rights: 0.12,
  /** megszegett játékszabályok (megsemmisített vagy elhalasztott választás, hatalomátvétel, megtorlás): egy friss eset hatása, és lecsengése években */ breach: 0.05, fade: 3,
  /** a visszaesések emléke (a halmozott nulla alatti növekedés egységére), legfeljebb `hardMax` */ hard: 0.8, hardMax: 0.1,
  /** a kormányzás összetevője ennyi év alatt közelíti meg a szintjét (a jövedelemé 25 év alatt) */ years: 4,
};
/** A kezdőnapon a jövedelemből becsült szokásos korrupció és jogi helyzet (a V-Dem-mutatójú országokra illesztett egyenes a játék kezdőállapotán; r = −0,66, illetve 0,48). */
const typCorr = (rich: number): number => 0.894 - 0.691 * rich, typRights = (rich: number): number => 0.39 + 0.444 * rich;

const median = (l: number[]): number => { l.sort((a, b) => a - b); return l[l.length >> 1]; };
/** A világ (szuverén országok) egy főre jutó reáljövedelmének mediánja havonta; a kezdő érték a forrásadatokból számol, így régi mentésben is a kezdőnapot jelenti. */
export function stepIncome(w: World): void {
  const m0 = w.inc?.m0 ?? median(COUNTRIES.filter((r) => r.sov && w.countries[r.id]).map((r) => { const pop = r.pop?.[1] ?? 1e6; return (1e6 * (r.ppp?.[1] ?? (pcOf(r) * pop) / 1e6)) / pop; })), l: number[] = [];
  for (const c of Object.values(w.countries)) if (ROW.get(c.id)?.sov) l.push(c.eco.real / c.demo.pop);
  w.inc = { m0, m: Math.round(1e4 * median(l)) / 1e4 };
}
/** Hányszorosára nőtt a világ mediánjövedelme a kezdőnap óta. */
export const incomeGrowth = (w: World): number => (w.inc ? w.inc.m / w.inc.m0 : 1);
/** a jövedelem helyzete 0…1 a kezdőnapi keresztmetszet skáláján (1200 és 75 000 dollár között, vásárlóerő-paritáson) */
export const richOf = (pc: number): number => clamp(dlog(pc / 1.2) / dlog(75 / 1.2), 0, 1);

const RULES: [string, string][] = [['coup', 'hatalomátvétel'], ['annul', 'megsemmisített választás'], ['emergency', 'elhalasztott választás, rendkívüli jogrend'], ['crack', 'megtorlás a tiltakozók ellen']];
/** A bizalom kormányzásból eredő részének összetevői: korrupció, jogok, visszaesések emléke, majd a megszegett szabályok (RULES sorrendjében; ami nem történt meg, vagy régen volt, az nulla). */
function pieces(w: World, c: Country, rich: number): number[] {
  const P = c.pol!, out = [-TRUST.corr * (P.i[I.corr] - typCorr(rich)), TRUST.rights * (P.i[I.rights] - typRights(rich)), -Math.min(TRUST.hardMax, TRUST.hard * (c.rec?.h ?? 0))];
  for (const [k] of RULES) { const at = P.last?.[k], y = at === undefined ? 99 : (w.day - at) / 365.25; out.push(y < 12 ? -TRUST.breach * dexp(-y / TRUST.fade) : 0); }
  return out;
}
/** A kormányzás hatása a bizalomra (a szöveges összetevők nélkül; havonta minden országra fut). */
function level(w: World, c: Country, rich: number): number { if (!c.pol) return 0; let s = 0; for (const x of pieces(w, c, rich)) s += x; return clamp(s, -0.2, 0.15); }
/** Amennyivel a kormányzás a jövedelemből következő szint fölé vagy alá viszi az intézményi bizalmat, összetevőnként. */
export function governance(w: World, c: Country, rich: number): { v: number; parts: [number, () => string][] } {
  const P = c.pol; if (!P) return { v: 0, parts: [] }; const v = pieces(w, c, rich);
  const text: (() => string)[] = [() => `a korrupció ${Math.round(100 * P.i[I.corr])}/100 (a hasonló jövedelmű országok kezdőnapi szintje mintegy ${Math.round(100 * typCorr(rich))}/100)`,
    () => `a polgári jogok érvényesülése ${Math.round(100 * P.i[I.rights])}/100 (a hasonló jövedelmű országok kezdőnapi szintje mintegy ${Math.round(100 * typRights(rich))}/100)`, () => `az elmúlt évek gazdasági visszaesései (növekedés most ${(100 * c.eco.growth).toFixed(1).replace('.', ',').replace('-', '−')}%)`,
    ...RULES.map(([k, t]) => () => { const y = (w.day - P.last![k]) / 365.25; return `megszegett játékszabályok: ${t} ${y < 1 ? 'egy éven belül' : `${Math.round(y)} éve`}`; })];
  return { v: level(w, c, rich), parts: v.map((x, j): [number, () => string] => [x, text[j]]).filter((q, j) => j < 3 || q[0] < 0) };
}
/** a világ jövedelmi mércéjének hatványa: minden országra ugyanaz, ezért csak a mérce változásakor számoljuk újra */
let relAt = NaN, relIs = 1; const relative = (g: number): number => { if (g !== relAt) { relIs = dpow(g, TRUST.rel); relAt = g; } return relIs; };
/** Havi lépés: a bizalom jövedelemből következő része lassan, a kormányzásból következő része gyorsabban mozog. Az első lépésben a kezdő bizalom már tartalmazza a kormányzás részét: nincs ugrás. */
export function stepTrust(w: World, c: Country, dt: number): void {
  const e = c.eco, rich = richOf((e.real / c.demo.pop) / relative(incomeGrowth(w))), now = level(w, c, rich), T = (c.gt ??= { v: now, l: now });
  const dv = (now - T.v) * dt / TRUST.years; e.trust = clamp(e.trust + (0.18 + 0.52 * rich + 0.03 * c.policyStance.reform - (e.trust - T.v)) * dt / 25 + dv, 0.05, 0.95); T.v += dv;
  if (!c.pol || Math.abs(T.v - T.l) < 0.05) return; const up = T.v > T.l, d = Math.round(100 * Math.abs(T.v - T.l)); T.l = T.v;
  const why = governance(w, c, rich).parts.filter(([x]) => (up ? x > 0.005 : x < -0.005)).sort((a, b) => Math.abs(b[0]) - Math.abs(a[0])).slice(0, 3).map((x) => x[1]());
  if (!why.length) why.push(up ? 'a korábbi megrázkódtatások emléke halványul' : 'a korábbi kedvező hatások elmúltak');
  logEv(w, c, { k: up ? 'trustup' : 'trustdn', t: `${cap(ROW.get(c.id)?.hu ?? c.id)}: ${up ? 'erősödő' : 'megrendülő'} bizalom az intézményekben`, why, fx: [`az intézményi bizalom a kormányzás megítélése miatt ${d} ponttal ${up ? 'magasabb' : 'alacsonyabb'} (most ${Math.round(100 * e.trust)}/100)`, up ? 'a kormányzás stabilabb alapokon áll' : 'a kormányzás ingatagabbá válik'] }, 0.3, up ? 0.3 : -0.3);
}
