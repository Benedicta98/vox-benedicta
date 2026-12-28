// Country identity shared with the Global Political Simulator.
//
// The political simulator identifies countries by a three-letter id (ISO 3166-1 alpha-3, with
// four Natural-Earth style exceptions). The Earth data pack uses plain ISO codes, so the four
// are translated here. Every Earth country gets `gpsId` (or null if the political simulator has
// no such entity), `sovereign`, and the political simulator's Hungarian name.

import { GPS_COUNTRY } from '../foundation/countries.js';

/** Earth data pack code → political simulator id, where they differ. */
export const ISO_TO_GPS = { XKX: 'KOS', PSE: 'PSX', ESH: 'SAH', SSD: 'SDS' };

/** Political simulator id of an Earth country code, or null. */
export function gpsIdOf(iso3) {
  const id = ISO_TO_GPS[iso3] || iso3;
  return GPS_COUNTRY.has(id) ? id : null;
}

/**
 * Stamps the political identity on the countries of a world data pack (in place) and returns
 * the index { gpsId → country index }.
 */
export function applyPoliticalIdentity(countries) {
  const byGps = {};
  for (let i = 0; i < countries.length; i++) {
    const c = countries[i];
    const id = gpsIdOf(c.iso3);
    const g = id ? GPS_COUNTRY.get(id) : null;
    c.gpsId = id;
    c.sovereign = g ? g.sovereign : false;
    if (g) {
      if (g.hu) c.nameHu = g.hu;
      byGps[id] = i;
    }
  }
  return byGps;
}
