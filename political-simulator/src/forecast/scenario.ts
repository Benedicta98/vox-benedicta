/** Forgatókönyvek: alapállapot egy kiinduló választásból, a felhasználó módosításai (feltevések) és ezek összehasonlítása. */
import { electionOf, homeParty, partyLists } from './data.ts';
import { prepare, simulate, type McResult, type Prep } from './model.ts';
import { labelOf } from './names.ts';
import type { Alliance, PartyIn, Scenario, Uncertainty } from './types.ts';

/** A kiinduló választás megismétlése: minden, belföldön legalább 1 százalékot elért pártlista a saját mintájával és arányával. */
export function defaultScenario(base: number): Scenario {
  const e = electionOf(base), hp = homeParty(e);
  return { name: `A ${base}. évi eredmény megismétlése`, base, parties: partyLists(e).filter((l) => l.home / hp >= 0.01).map((l) => ({ id: l.id, name: labelOf(l.id, l.name, base), share: l.home / hp, from: [l.id], parties: l.parties ?? 1 })) };
}
/** Egy párt arányának eltolása százalékpontban; a különbözet a többi párt és az „egyéb” között arányosan oszlik meg (feltevés). */
export function shiftShare(s: Scenario, id: string, points: number): Scenario {
  const p = s.parties.find((x) => x.id === id); if (!p) throw new Error(`Nincs „${id}” azonosítójú párt a forgatókönyvben.`);
  const to = Math.min(1, Math.max(0, p.share + points / 100)), rest = 1 - p.share, k = rest > 0 ? (1 - to) / rest : 0;
  return { ...s, parties: s.parties.map((x) => ({ ...x, share: x.id === id ? to : x.share * k })) };
}
/** Új párt felvétele körzeti minta nélkül (minden körzetben az országos arányával); az arányt a többiek arányosan adják át (feltevés). */
export function addParty(s: Scenario, id: string, name: string, share: number): Scenario {
  if (s.parties.some((p) => p.id === id)) throw new Error(`Már van „${id}” azonosítójú párt.`); const k = 1 - share;
  return { ...s, parties: [...s.parties.map((x) => ({ ...x, share: x.share * k })), { id, name, share, from: [], parties: 1 }] };
}
/**
 * Közös lista: a tagok egy listán indulnak. Feltevés: a tagok szavazóinak `transfer` hányada szavaz a közös listára, a többi
 * az „egyéb” részévé válik; a közös lista a tagok forrásainak együttes körzeti mintáját örökli; a küszöb a pártok számától függ.
 */
export function jointList(s: Scenario, members: string[], transfer: number, name?: string): Scenario {
  const m = members.map((id) => { const p = s.parties.find((x) => x.id === id); if (!p) throw new Error(`Nincs „${id}” azonosítójú párt a forgatókönyvben.`); return p; });
  if (m.length < 2) throw new Error('A közös listához legalább két párt kell.'); if (!(transfer >= 0 && transfer <= 1)) throw new Error('Az átszavazási arány 0 és 100 százalék között legyen.');
  const id = members.join('+'), joint: PartyIn = { id, name: name ?? m.map((p) => p.name).join(' + '), share: transfer * m.reduce((a, p) => a + p.share, 0), from: [...new Set(m.flatMap((p) => p.from))], parties: m.reduce((a, p) => a + p.parties, 0), mail: m.every((p) => p.mail !== undefined) ? m.reduce((a, p) => a + p.mail!, 0) : undefined };
  const alliances = (s.alliances ?? []).map((a): Alliance => ({ ...a, members: [...new Set(a.members.map((x) => (members.includes(x) ? id : x)))] })).filter((a) => a.members.length > 1);
  const at = s.parties.findIndex((p) => members.includes(p.id)), parties = s.parties.filter((p) => !members.includes(p.id)); parties.splice(at, 0, joint);
  return { ...s, parties, alliances };
}
/** Közös egyéni jelöltek hozzáadása (a listák külön maradnak). */
export function addAlliance(s: Scenario, members: string[], transfer: number): Scenario { return { ...s, alliances: [...(s.alliances ?? []).filter((a) => !a.members.some((x) => members.includes(x))), { members, transfer }] }; }

/** Egy összehasonlítandó változat: az alapforgatókönyv módosításai. Minden mezője a felhasználó feltevése. */
export interface Tweak { name: string; /** eltolás százalékpontban, pártonként */ shift?: Record<string, number>; joint?: { members: string[]; transfer: number }; alliance?: Alliance; /** az érvényes szavazatok számának szorzója */ turnout?: number; mailScale?: number }
/** A módosítások alkalmazása: előbb az eltolások, aztán a közös lista vagy a közös jelöltek, végül a részvétel. */
export function applyTweak(s: Scenario, t: Tweak): Scenario {
  let r: Scenario = { ...s, name: t.name }; for (const [id, x] of Object.entries(t.shift ?? {})) if (x) r = shiftShare(r, id, x);
  if (t.joint) r = jointList(r, t.joint.members, t.joint.transfer); if (t.alliance) r = addAlliance(r, t.alliance.members, t.alliance.transfer);
  if (t.turnout !== undefined) r = { ...r, turnout: (s.turnout ?? 1) * t.turnout }; if (t.mailScale !== undefined) r = { ...r, mailScale: (s.mailScale ?? 1) * t.mailScale };
  return r;
}
export interface Compared { name: string; scenario: Scenario; prep: Prep; result: McResult }
/** Az alapforgatókönyv és a változatok futtatása azonos bizonytalansági beállítással és azonos maggal. */
export function compare(base: Scenario, tweaks: Tweak[], u: Uncertainty): Compared[] {
  return [base, ...tweaks.map((t) => applyTweak(base, t))].map((scenario) => { const prep = prepare(scenario); return { name: scenario.name, scenario, prep, result: simulate(prep, u) }; });
}
/**
 * A kutatási átlag beírása a forgatókönyvbe: a kutatásban szereplő pártok aránya a kutatásból jön; a többi párt aránya változatlan,
 * de együtt legfeljebb a fennmaradó rész lehet (különben arányosan csökken). `normalize`: a kutatott pártok arányának 100 százalékra
 * arányosítása – feltevés: a bizonytalanok és a nem kutatott pártok szavazói a kutatott pártok között arányosan oszlanak meg.
 */
export function withPollShares(s: Scenario, shares: Record<string, number>, normalize: boolean): Scenario {
  const known = s.parties.filter((p) => p.id in shares); if (!known.length) throw new Error('A kutatások egyetlen pártja sem szerepel a forgatókönyvben: a pártoszlopok neve egyezzen a forgatókönyv pártjainak azonosítójával.');
  const sum = Object.values(shares).reduce((a, b) => a + b, 0), k = normalize && sum > 0 ? 1 / sum : 1, rest = Math.max(0, 1 - known.reduce((a, p) => a + shares[p.id] * k, 0)), other = s.parties.reduce((a, p) => a + (p.id in shares ? 0 : p.share), 0), ko = other > rest ? rest / other : 1;
  return { ...s, parties: s.parties.map((p) => ({ ...p, share: p.id in shares ? shares[p.id] * k : p.share * ko })) };
}
