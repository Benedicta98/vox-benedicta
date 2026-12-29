/** A tanácsi döntések következményei ügyfajtánként. Külön modul, hogy a szakterületi modulok és a Tanács ne hivatkozzanak körkörösen egymásra a betöltéskor. */
import type { Dossier, World } from '../world/types.ts';
import type { Rng } from '../core/rng.ts';
import type { Tally } from './council.ts';
import { aidOutcome, renewOutcome, sanctionOutcome } from './sanctions.ts';
import { tradeOutcome } from './trade.ts';
import { budgetOutcome, enlargeOutcome } from './enlarge.ts';
import { migrationOutcome } from './migration.ts';
import { energyOutcome, rescueOutcome } from './crises.ts';

export function applyOutcome(w: World, d: Dossier, t: Tally, r: Rng): void {
  switch (d.kind) {
    case 'sanction': return sanctionOutcome(w, d, t);
    case 'renew': return renewOutcome(w, d, t);
    case 'aid': return aidOutcome(w, d, t);
    case 'trade': return tradeOutcome(w, d, t, r);
    case 'enlarge': return enlargeOutcome(w, d, t, r);
    case 'budget': return budgetOutcome(w, d, t);
    case 'migration': return migrationOutcome(w, d, t);
    case 'energy': return energyOutcome(w, d, t);
    case 'rescue': return rescueOutcome(w, d, t);
  }
}
