/**
 * Országmodulok közös alakja. Egy modul egy ország alkotmányából és választási törvényéből kézzel rögzített szabályokat tartalmaz,
 * jogszabályhely szerint hivatkozva. A `rules` rész a motort vezérli (src/institutions/rules.ts, country.ts), a többi a felületen olvasható leírás.
 * A modul pártsemleges: szabályt és intézménynevet rögzít, személyt, pártértékelést és választási eredményt nem.
 */
import type { CountryRules, ElectoralKind, InstitutionSpec, SystemKind } from '../../world/types.ts';

/** megnyitva: a szöveget ebben a fejlesztési szakaszban megnyitottuk; megerősítve: webes keresés a jogszabályhelyet idéző oldalt adott vissza;
 *  megjelölve: a jogszabályhelyet rögzítettük, de a szövegét nem sikerült megnyitni (ellenőrizetlen) */
export type Proof = 'megnyitva' | 'megerősítve' | 'megjelölve';
export interface Cite { ref: string; url?: string; proof: Proof }
export interface Tier { name: string; units: number; note?: string }
export interface CountryModule {
  id: string; asOf: string;
  /** államszerkezet */ form: string; system: SystemKind; federal: boolean;
  head: { title: string; termMonths: number; veto: InstitutionSpec['head']['veto']; how: string; powers: string };
  lower: { name: string; seats: number; termMonths: number; kind: ElectoralKind; threshold: number; formula: InstitutionSpec['electoral']['formula']; smc: number; how: string };
  upper: null | { name: string; seats: number; termMonths: number; elected: boolean; how: string; powers: string };
  gov: { pmTitle: string; investiture: InstitutionSpec['investiture']; noConfidence: InstitutionSpec['noConfidence']; formation: string; removal: string; dissolution: string };
  /** a választási naptár szabálya szövegesen */ calendar: string;
  /** a legutóbbi alsóházi választás dokumentált napja, ha a beépített eredménytáblában nincs meg */ lastElection?: { date: string; src: string; url: string; note: string };
  territory: Tier[]; referendum: string;
  rules: CountryRules;
  sources: Cite[];
  /** jogszabályhely szerint rögzített, de ebben a szakaszban meg nem nyitott (ellenőrizetlen) tételek */ unverified: string[];
  /** modellfeltevések: amit a szabály nem ír elő, de a szimulációhoz dönteni kellett */ model: string[];
  /** ami a modulból hiányzik, vagy amit a motor még nem szimulál */ missing: string[];
}
const FBASE = 'https://raw.githubusercontent.com/factbook/factbook.json/144d6977b2b01ac1cbd220de754c0a005616760b/';
/** a CIA World Factbook kormányzati szakasza (a projekt országadataival azonos állapot) */
export const factbook = (path: string): Cite => ({ ref: 'CIA World Factbook, „Government” szakasz: államforma, államfő választása és megbízatása, kamarák létszáma, megbízatása és megújulása, közigazgatási egységek', url: FBASE + path, proof: 'megnyitva' });
export const seen = (ref: string, url: string): Cite => ({ ref, url, proof: 'megerősítve' });
export const opened = (ref: string, url: string): Cite => ({ ref, url, proof: 'megnyitva' });
export const HEREDITARY: CountryRules['head'] = { by: 'hereditary', lead: 0, runoff: 0, weekday: 0, maxTerms: 0, neutral: true };
