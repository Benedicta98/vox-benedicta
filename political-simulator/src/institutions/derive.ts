/** Országmodul előállítása az országadatokból; a kézzel ellenőrzött választási szabályok felülírják a levezetettet. */
import HEAD_LIST from '../../data/world/head-terms.json' with { type: 'json' };
import type { ElectoralKind, InstitutionSpec, SystemKind } from '../world/types.ts';
import type { CountryRow } from '../world/data.ts';
import { KNOWN } from '../world/known.ts';
import { MODULES } from './modules/index.ts';

export type Rule = [ElectoralKind, number, InstitutionSpec['electoral']['formula'], number?];
/** Közismert, a választási törvényekben rögzített alapszabályok; [rendszer, küszöb, képlet, egyéni helyek] */
export const RULES: Record<string, Rule> = {
  DEU: ['mmp', 0.05, 'saintelague', 299], NZL: ['mmp', 0.05, 'saintelague', 71], FRA: ['tworound', 0, 'dhondt'], GBR: ['fptp', 0, 'dhondt'], USA: ['fptp', 0, 'dhondt'],
  CAN: ['fptp', 0, 'dhondt'], IND: ['fptp', 0, 'dhondt'], AUS: ['irv', 0, 'dhondt'], TWN: ['parallel', 0.05, 'hare', 73], ITA: ['parallel', 0.03, 'hare', 147], ESP: ['pr_regional', 0.03, 'dhondt'], PRT: ['pr_regional', 0, 'dhondt'],
  POL: ['pr_regional', 0.05, 'dhondt'], CZE: ['pr_regional', 0.05, 'droop'], SVK: ['pr', 0.05, 'droop'], AUT: ['pr', 0.04, 'dhondt'], ROU: ['pr', 0.05, 'dhondt'], BGR: ['pr', 0.04, 'hare'],
  HRV: ['pr_regional', 0.05, 'dhondt'], SRB: ['pr', 0.03, 'dhondt'], SVN: ['pr', 0.04, 'droop'], NLD: ['pr', 0.0067, 'dhondt'], BEL: ['pr_regional', 0.05, 'dhondt'], SWE: ['pr', 0.04, 'saintelague'],
  DNK: ['pr', 0.02, 'saintelague'], NOR: ['pr', 0.04, 'saintelague'], FIN: ['pr_regional', 0, 'dhondt'], GRC: ['pr', 0.03, 'hare'], TUR: ['pr_regional', 0.07, 'dhondt'], ISR: ['pr', 0.0325, 'dhondt'],
  UKR: ['pr', 0.05, 'hare'], JPN: ['parallel', 0, 'dhondt', 289], KOR: ['parallel', 0.03, 'hare', 254], BRA: ['pr_regional', 0, 'dhondt'], ARG: ['pr_regional', 0.03, 'dhondt'], MEX: ['parallel', 0.03, 'hare', 300],
  ZAF: ['pr', 0, 'droop'], RUS: ['parallel', 0.05, 'hare', 225], IDN: ['pr_regional', 0.04, 'saintelague'], EST: ['pr', 0.05, 'dhondt'], LVA: ['pr', 0.05, 'saintelague'], LTU: ['parallel', 0.05, 'hare', 71], ISL: ['pr', 0.05, 'dhondt'], CHE: ['pr_regional', 0, 'droop'],
};

/** A törvényhozás (alsóház) magyar neve: ahol van meghonosodott név, azt használja, különben a típusnév fordítását. */
const HOUSE: Record<string, string> = { HUN: 'Országgyűlés', KAZ: 'Kurultaj', DEU: 'Bundestag', AUT: 'Nemzeti Tanács', CHE: 'Nemzeti Tanács', SVK: 'Nemzeti Tanács', POL: 'Szejm', RUS: 'Állami Duma', DNK: 'Folketing', SWE: 'Riksdag', NOR: 'Storting', ISL: 'Althing', ISR: 'Kneszet', IND: 'Lok Szabha', IRL: 'Dáil', GBR: 'Alsóház', CAN: 'Alsóház', FRA: 'Nemzetgyűlés', KOR: 'Nemzetgyűlés', VNM: 'Nemzetgyűlés', BGR: 'Nemzetgyűlés', SRB: 'Nemzetgyűlés', SVN: 'Nemzetgyűlés', NLD: 'Második Kamara', UKR: 'Legfelsőbb Rada', TUR: 'Nagy Nemzetgyűlés', HRV: 'Szábor', LVA: 'Saeima', LTU: 'Szejmasz', EST: 'Riigikogu', PRT: 'Köztársasági Gyűlés', CHN: 'Országos Népi Gyűlés', PRK: 'Legfelsőbb Népi Gyűlés', CUB: 'Nemzetgyűlés', IRN: 'Medzslisz' };
export const houseName = (id: string, en: string): string => HOUSE[id] ?? (/National Assembly|National People|Assembly of People/.test(en) ? 'Nemzetgyűlés' : /National Council/.test(en) ? 'Nemzeti Tanács' : /Shura/.test(en) ? 'Súra Tanács' : /Legislative Assembly/.test(en) ? 'Törvényhozó Gyűlés' : /Representatives|Deputies|House of|Legislative Chamber|Delegates/.test(en) ? 'Képviselőház' : 'Parlament');
/** államfői megbízatás hónapban, ahol nem öt év */
/** az államfői megbízatás hossza és a megbízatások megengedett száma országonként (másodlagos forrás: data/world/head-terms.json, készíti a tools/data/head-terms.mjs); ahol nincs adat, a játék általános szabálya érvényes (5 év, két megbízatás: modellfeltevés) */
export const listed = (id: string): { max: number; years?: number; text: string } | undefined => (HEAD_LIST.rows as Record<string, { max: number; years?: number; text: string }>)[id];
const HEAD_TERM: Record<string, number> = { USA: 48, BRA: 48, ARG: 48, CHL: 48, COL: 48, NGA: 48, GHA: 48, HND: 48, GTM: 48, ECU: 48, CRI: 48, DOM: 48, TWN: 48, MEX: 72, PHL: 72, FIN: 72, AUT: 72, VEN: 72, LBN: 72, RUS: 72, EGY: 72, IRL: 84, ITA: 84, ISR: 84, KAZ: 84, ISL: 48, IRN: 48, ROU: 60, LVA: 48 };
/** Országmodul ráépítése a levezetett alapra: a kézzel rögzített szabályok felülírják a levezetettet. A mandátumszám a dokumentált eredményből marad, ha van. */
function withModule(spec: InstitutionSpec, id: string): InstitutionSpec {
  const M = MODULES[id]; if (!M) return spec;
  const by = M.rules.head.by;
  // a választási rendszer, a létszám és a megbízatás hossza a beépített szabálytáblából és az adatcsomagokból jön (a modul ugyanazt rögzíti; a frissebb, forrásolt adatcsomag az erősebb)
  return {
    ...spec, source: 'országmodul: alkotmány és választási törvény, jogszabályhely szerint (src/institutions/modules)', federal: M.federal,
    lower: { name: M.lower.name, seats: spec.lower.seats || M.lower.seats, termMonths: spec.lower.termMonths || M.lower.termMonths, elected: true },
    upper: M.upper ? { name: M.upper.name, seats: M.upper.seats, termMonths: M.upper.termMonths, elected: M.upper.elected } : null,
    head: { title: M.head.title, by: by === 'hereditary' ? 'hereditary' : by === 'assembly' ? 'parliament' : 'people', termMonths: M.head.termMonths, veto: M.head.veto },
    pmTitle: M.gov.pmTitle, investiture: M.gov.investiture, noConfidence: M.gov.noConfidence, rules: JSON.parse(JSON.stringify(M.rules)) as typeof M.rules, // másolat: két játszma nem osztozhat módosítható adaton
  };
}
/** Régi mentés országának intézményi adatai a modul szerint; a mandátumszám a mentésé marad. */
export const moduleSpec = (spec: InstitutionSpec, id: string): InstitutionSpec => withModule(spec, id);
export function deriveInstitutions(r: CountryRow): InstitutionSpec { return withModule(deriveBase(r), r.id); }
function deriveBase(r: CountryRow): InstitutionSpec {
  const sys = (r.sys === 'other' ? 'parliamentary' : r.sys) as SystemKind;
  const kn = KNOWN[r.id], seats = Math.max(9, kn?.doc ? kn.rows.reduce((a, p) => a + p[2], 0) : r.lower?.seats ?? 100), term = Math.min(7, Math.max(2, r.lower?.term ?? 4)) * 12;
  const how = r.lower?.how ?? '', es = r.lower?.sys ?? '';
  const elected = sys !== 'absolute' && sys !== 'transitional' && !!r.lower && !/^\(all (appointed|indirectly)/.test(how);
  let rule = RULES[r.id];
  if (!rule) {
    if (!elected) rule = ['none', 0, 'dhondt'];
    else if (/proportional/.test(es)) rule = ['pr', 0.04, 'dhondt'];
    else if (/mixed/.test(es)) rule = ['parallel', 0.05, 'hare', r.lower?.smc ?? Math.round(seats / 2)];
    else rule = ['fptp', 0, 'dhondt'];
  }
  const smc = rule[0] === 'fptp' || rule[0] === 'tworound' || rule[0] === 'irv' ? seats : rule[0] === 'pr' || rule[0] === 'pr_regional' || rule[0] === 'none' ? 0 : Math.min(seats, rule[3] ?? Math.round(seats / 2));
  const presidential = sys === 'presidential' || sys === 'semipresidential';
  const crown = sys === 'monarchy' || sys === 'absolute';
  return {
    version: '2026.12', source: RULES[r.id] ? 'választási törvény alapszabályai + World Factbook' : 'World Factbook „electoral system” mező (levezetett)', system: sys, federal: !!r.federal,
    lower: { name: houseName(r.id, r.lower?.name ?? ''), seats, termMonths: term, elected },
    upper: r.upper ? { name: r.upper.name || 'Felsőház', seats: r.upper.seats ?? 50, termMonths: (r.upper.term ?? 6) * 12, elected: /elected/.test(r.upper.how ?? '') } : null,
    electoral: { kind: rule[0], threshold: rule[1], formula: rule[2], smcSeats: smc, listSeats: seats - smc, winnerCompensation: false },
    head: { title: crown ? 'uralkodó' : 'elnök', by: crown ? 'hereditary' : presidential ? 'people' : 'parliament', termMonths: crown ? 1200 : HEAD_TERM[r.id] ?? (listed(r.id)?.years ?? 5) * 12, veto: sys === 'presidential' ? 'strong' : crown ? 'none' : 'suspensive' },
    pmTitle: sys === 'presidential' ? 'elnök' : r.id === 'DEU' || r.id === 'AUT' ? 'kancellár' : 'miniszterelnök',
    investiture: sys === 'presidential' ? 'none' : 'all', noConfidence: sys === 'presidential' ? 'none' : ['DEU', 'ESP', 'BEL', 'POL', 'SVN'].includes(r.id) ? 'constructive' : 'simple',
    amendment: 'twothirds_all', referendumQuorum: 0.5, localTermMonths: 48,
  };
}
/** a szavazatarányt mandátumaránnyá torzító kitevő (többségi rendszerekben a köbszabály enyhébb változata) */
export const seatPower = (k: ElectoralKind): number => (k === 'fptp' || k === 'tworound' || k === 'irv' ? 1.9 : k === 'parallel' ? 1.35 : 1.03);
