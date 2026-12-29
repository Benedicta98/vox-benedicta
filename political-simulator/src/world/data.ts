/** Beépített, verziózott adatcsomagok betöltése. */
import countriesJson from '../../data/world/countries.json' with { type: 'json' };
import citiesJson from '../../data/geo/cities.json' with { type: 'json' };
import vdemJson from '../../data/world/vdem.json' with { type: 'json' };
import vpartyJson from '../../data/world/vparty.json' with { type: 'json' };
import worldGeo from '../../data/geo/world.json' with { type: 'json' };

export interface ChamberRow { name: string; seats: number | null; how: string; sys: string; term: number | null; last: string; next: string; parties: [string, string, number][] }
type YV = [number | null, number] | null;
export interface CountryRow {
  id: string; iso2: string | null; hu: string; en: string; cont: string; sub: string; lon: number; lat: number; rank: number; sov: number; sovOf?: string; type?: string;
  cap: [string, number | null, number | null]; gov: string; sys: string; federal: number; area: number | null;
  pop: YV; age: (number | null)[]; birth: YV; death: YV; migr: YV; tfr: YV; life: YV; urban: number | null; medAge: YV; eduX: YV; healthX: YV;
  gdp: YV; ppp: YV; pppPc: YV; growth: [number | null, number][]; infl: [number | null, number][]; unemp: [number | null, number][]; debt: [number | null, number][];
  rev: YV; exp: YV; tax: YV; ca: YV; expo: YV; impo: YV; partners: [string, number][]; gini: YV; sectors: (number | null)[]; mil: YV; gen: Record<string, number | null>;
  lower: ChamberRow | null; upper: ChamberRow | null; legis: string; orgs: string[];
}
export const COUNTRY_META = { source: countriesJson.source, url: countriesJson.url, commit: countriesJson.commit, retrieved: countriesJson.retrieved, update: countriesJson.update };
export const COUNTRIES = countriesJson.rows as unknown as CountryRow[];
for (const [id, hu] of Object.entries({ TWN: 'Tajvan', USA: 'Egyesült Államok', SWZ: 'Eszvatini', GBR: 'Egyesült Királyság' })) { const r = COUNTRIES.find((x) => x.id === id); if (r) r.hu = hu; }
export const ROW = new Map(COUNTRIES.map((r) => [r.id, r]));
/** V-Dem országos idősorok (intézményi mutatók 0–100, évente y0…y1) és V-Party pártprofilok; forrás és licenc a fájlok fejében. */
export const VDEM = vdemJson as unknown as { source: string; url: string; license: string; cite: string; retrieved: string; vars: Record<string, string>; y0: number; y1: number; rows: Record<string, Record<string, (number | null)[]>> };
export interface VPartyEntry { n: string; t: (number | null)[][] }
export const VPARTY = vpartyJson as unknown as { source: string; url: string; license: string; cite: string; retrieved: string; dims: string[]; hu: Record<string, VPartyEntry>; rows: Record<string, Record<string, VPartyEntry>> };
export const SOVEREIGN = COUNTRIES.filter((r) => r.sov);
export interface GeoRegion { c: string; id: string; n: string; a: number[][][] }
export const GEO = worldGeo as unknown as { source: string; transform: { scale: [number, number]; translate: [number, number] }; arcs: string; regions: GeoRegion[] };
export type CityRow = [string, string, number, number, number, number];
export const CITIES = citiesJson.rows as unknown as CityRow[];
const EN_ALIAS: Record<string, string> = { USA: 'USA', US: 'USA', UK: 'GBR', UAE: 'ARE', Czechia: 'CZE', 'Czech Republic': 'CZE', 'South Korea': 'KOR', 'North Korea': 'PRK', Turkey: 'TUR', 'Turkey (Turkiye)': 'TUR', China: 'CHN', Burma: 'MMR', 'Cote d’Ivoire': 'CIV', "Cote d'Ivoire": 'CIV', DRC: 'COD', Bosnia: 'BIH', Slovakia: 'SVK', Eswatini: 'SWZ', Russia: 'RUS', Netherlands: 'NLD', Ireland: 'IRL', Serbia: 'SRB', Tanzania: 'TZA', Taiwan: 'TWN' };
const byName = new Map(COUNTRIES.map((r) => [r.en, r.id]));
export const countryByEnglish = (n: string): string | undefined => EN_ALIAS[n] ?? byName.get(n);
