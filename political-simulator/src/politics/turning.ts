/**
 * A rendszerváltások végrehajtása a játszott ország teljes modelljében (`w.nation`).
 *
 * A közös motor (polity/regime.ts, court.ts) dönt; a végrehajtó függvényei a nézeten tetteket jegyeznek fel (polity/host.ts: Act). A `settle` a nézet sima értékeit visszaírja, majd a tetteket sorban valódi eseménnyé teszi.
 * Itt nincs esély és nincs döntés.
 *
 * Ide kerül (N2 csomag, s3-design.md 6. és 9. szakasz):
 *  – coup: seatJunta (katonai vezetés mint párt nélküli kormány, befagyasztott ház); open: openNation (valódi pártok, választási rendszer, ügyvezetés az alapító választásig);
 *  – seat, vacant: a tisztség átadása (a motor `Pol`-jából valódi szereplő, majd host.ts: embody); aside: leaveOffice és standIn; form: constitution.ts: alignForm;
 *  – emergency: declareEmergency és moveVote; entrench: a `Government.kind` 'state' lesz; defect: a tömb vezetője ellenzéki politikus lesz;
 *  – closeVote: a megalakult kormány után a motor választás utáni szabályai (regime.ts: afterElection) friss nézeten, a `Nation.memo` alapján.
 * A törés napját és fajtáját (`Nation.power.brk`) az első törésnél ez a modul írja.
 *
 * MOST: a settle csak a sima értékeket írja vissza; a tettek a nézeten megmaradnak (host.ts: actsOf), de következményük nincs. A varrat zárva van, ezért ez egyetlen játszmát sem érint.
 */
import type { Actor, PartyId, World, Country, LightParty } from '../world/types.ts';
import { type Act, actsOf, bindSettle, settlePlain } from '../polity/host.ts';

/** A nézet lezárása: előbb a sima értékek, utána a tettek, a feljegyzés sorrendjében. */
export function settle(w: World, v: Country): void { settlePlain(w, v); for (const x of actsOf(v)) carryOut(w, v, x); }
bindSettle(settle);
/** egy tett végrehajtása a teljes modellben */
function carryOut(_w: World, _v: Country, _x: Act): void { /* N2 csomag */ }

const later = (what: string): never => { throw new Error(`${what}: a rendszerváltások végrehajtása még nem készült el (N2 csomag)`); };
/** az országos választás áthelyezése az első törvényes napra `day`-en vagy utána (az államfőé is, ha ugyanaz a szavazás dönt róla) */
export function moveVote(_w: World, _day: number): void { later('moveVote'); }
/** a dokumentált tisztségviselők távozása törésnél: `side`: a kormányoldalé (a pártok maradnak), `all`: a teljes kormányé */
export function leaveOffice(_w: World, _scope: 'side' | 'all'): void { later('leaveOffice'); }
/** a távozó helyére lépő kitalált politikus a pártból (ha nincs ilyen, új szereplő) */
export function standIn(_w: World, _party: PartyId): Actor { return later('standIn'); }
/** a motor által megnevezett új párt valódi megalapítása: szervezet, kitalált elnök, a motor profilja, országos támogatottság */
export function foundReal(_w: World, _row: LightParty): PartyId { return later('foundReal'); }
/** a megalakult kormány után (illetve ahol a választás nem ad kormányt, a választás napján): a motor választás utáni szabályai */
export function closeVote(_w: World): void { later('closeVote'); }
