# Atmosphere package

Weather and climate fields plus the hazards that arise from them. Contract: `docs/ARCHITECTURE.md`.

| File | Content |
|---|---|
| `climatology.js` | climate normals synthesised from the geography (the data pack has none) |
| `climate.js` | `atmosphere.climate`: daily weather generator, soil and snow budget, warming, aerosol, El Niño, sea level; weather patches for the package (`addPatch`) |
| `hydrology.js` | drainage network, discharge normals, bank-full discharge |
| `cyclone.js`, `convective.js`, `extremes.js`, `drought.js`, `wildfire.js`, `flood.js` | the hazard modules |
| `common.js` | shared helpers |

## Things to know

* **Rain.** `atmosphere.climate` rewrites `fields.precip` at every midnight (tick % 24 = 0) after
  it has used the finished day, *including rain other modules added*, for soil, snow and runoff.
  Read storm rain at any other hour.
* **Floods** come from runoff routed one cell per day, from cloudbursts and from surge water left
  in `fields.flood`. All standing water drains here (×0.62 per day). Surge impact on people is
  applied by the cyclone; the coastal flood event covers the water that stays.
* **Landslides** after storms are declared by `geology.landslide` from `precip` and `soil`.
* **`hazardRate`** scales the frequency; with `naturalHazards: false` weather goes on, but only
  consequences of existing events are declared (a cyclone's floods, a lightning fire).
* `aerosolCooling` decays with an e-folding time of 380 days; `sunlight` is derived from it.

## Queries

| Module | Query | Result |
|---|---|---|
| climate | `enso` | El Niño index (±0.5 = event) |
| climate | `normal {lat, lon}` | `{ tempC, precipMmDay }` seasonal normal |
| cyclone | `tracks` | `[{ id, name, basin, track, forecast }]`, points `[tick, lat, lon, wind m/s, cone km]` |
| convective | `ingredients {lat, lon}` | `{ cape, spin, shear }` 0..1 |
| extremes | `thresholds {lat, lon}` | `{ heatC, coldC }` local danger thresholds of the daily mean |
| drought | `index {lat, lon}` | 0..1 |
| wildfire | `danger {lat, lon}` | 0..1 |
| flood | `river {lat, lon}` | `{ discharge, bankFull, mean, basinKm2 }` or null at sea |

Metrics: `climate.tempAnom`, `climate.enso`, `cyclone.active`, `wildfire.burningKm2`.
Signal: `cyclone:surge { eventId }` — a surge is reaching a coast.

## Event log kinds

cyclone `landfall` {lat, lon, category, windMs, city?}, `category` {from, to, windMs}, `dissipated`;
flood `crest` {depthM, areaKm2}; heatwave / cold wave `peak` {tempC, areaKm2}; drought `peak`,
`water_shortage` {city}; wildfire `peak`, `contained` {areaKm2}; tornado `city_hit` {city, ef};
lightning `ignition`, `outage` {city}; climate_shift `progress` {share, tempAnomC}.

Archived `ev.data`: cyclone `{ track, basin, peakWindMs, maxCategory, maxSurgeM }`.
