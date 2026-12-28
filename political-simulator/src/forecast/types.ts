/**
 * Az elemző üzemmód adattípusai. A hivatalos választási adat a data/hu/ogy-*.json fájlokból jön
 * (tools/data/hu-elections.mjs, forrás: Nemzeti Választási Iroda); minden más itt felhasználói feltevés vagy modell.
 * Az üzemmód nem olvas játékállapotot: a játék kitalált eseményei és paraméterei ide nem jutnak el.
 */
export interface ListRow { id: string; name: string; /** a listát állító pártok száma: 1 → 5, 2 → 10, 3 vagy több → 15 százalékos küszöb */ parties?: number; thr?: number; minority?: boolean; /** Magyarországon leadott szavazat */ home: number; /** levélszavazat */ mail: number; votes: number }
export interface ConRow { id: string; name: string; seat: string; electors: number; voted: number; valid: number; /** egyéni jelöltek szavazata jelölő szervezetenként */ smc: Record<string, number>; /** pártlistás szavazat a körzetben (ha a forrás közli) */ list?: Record<string, number> }
export interface Official { smc: Record<string, number>; list: Record<string, number>; total: Record<string, number>; fragments?: Record<string, number>; pref: string[]; listSeats: number; prefQuota: number; thr5: number; thr10: number; thr15: number }
export interface Election { status: string; source: string; retrieved: string; id: string; year: number; date: string; /** a választókerületi beosztás: csak azonos beosztású választások vethetők össze körzetenként */ map: string; generated?: string; electorate: { home: number; mail: number }; validList: number; homeValid: number; mailValid: number; urls: string[]; notes: string[]; official: Official; orgs: Record<string, string>; lists: ListRow[]; cons: ConRow[] }

export type Swing = 'auto' | 'uniform' | 'proportional';
/** Egy országos lista a vizsgált (feltételezett) választáson. */
export interface PartyIn {
  id: string; name: string;
  /** országos arány a Magyarországon leadott pártlistás szavazatokból (0–1); a levélszavazat külön feltevés */
  share: number;
  /** a kiinduló választás mely listáinak körzeti mintáját örökli; üres: új párt, nincs körzeti minta */
  from: string[];
  /** a listát állító pártok száma (küszöb) */
  parties: number;
  swing?: Swing;
  /** levélszavazatok száma; ha nincs megadva, a kiinduló választás levélszavazataiból számol */
  mail?: number;
}
/** Közös egyéni jelöltek: a tagok szavazóinak `transfer` hányada szavaz a közös jelöltre, a többi az egyéni szavazástól távol marad. */
export interface Alliance { members: string[]; transfer: number }
export interface Scenario {
  name: string;
  /** a kiinduló választás éve */
  base: number;
  parties: PartyIn[]; alliances?: Alliance[];
  /** az érvényes szavazatok száma a kiinduló választáshoz képest (1 = változatlan) */
  turnout?: number;
  /** a levélszavazatok száma a kiinduló választáshoz képest (1 = változatlan) */
  mailScale?: number;
  /** a belföldi pártlistás szavazatok száma, ha ismert (visszamérés); felülírja a `turnout` hatását a listán */
  homeVotes?: number;
  /** a fel nem sorolt listák levélszavazata, ha ismert (visszamérés) */
  otherMail?: number;
  /** a nemzetiségi listák szavazata, ha ismert (visszamérés); különben a kiinduló választásé */
  minority?: Record<string, number>;
}
/** A bizonytalanság paraméterei. `calibrated`: a körzeti eltérés összetevői adatból becsültek; a `pollSd` mindig a felhasználó feltevése. */
export interface Uncertainty {
  sims: number; seed: string;
  /** az országos arány hibájának szórása egy 50 százalékos pártra, arányban (0,025 = 2,5 százalékpont): feltevés */
  pollSd: number;
  /** a kutatási átlag tényleges mintanagysága (0: nincs mintavételi tag) */
  nEff: number;
  /** a jelöltek körzeti eltérésének összetevői szabványosított egységben: országos, megyei, körzeti */
  g: number; r: number; l: number;
}
