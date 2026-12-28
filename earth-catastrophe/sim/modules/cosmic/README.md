# Cosmic hazard modules

Execution order: `cosmic.impactor`, `cosmic.solar`, `cosmic.astro`.

| Module | Model | Spawns |
|---|---|---|
| `impactor` | break-up, airburst or crater, blast, heat, dust (scaling laws of Collins et al. 2005); `leadDays` > 0 gives a `forecast` phase with threatened cities | `tsunami`, `earthquake`, `wildfire` |
| `solar` | X-class flares over the 11-year cycle, CME transit (`forecast`), geomagnetic storm profile; keeps `globals.kp`; lasting grid damage below Dst −200 nT | `geomagnetic_storm` |
| `astro` | gamma-ray burst, nearby supernova (ozone loss, UV, dimming), comet shower; owns `globals.ozoneLoss` | `meteor_impact` |

## Command

`impactor:deflect` `{ event, method: 'kinetic' | 'nuclear' }` — launches a deflection mission
against an approaching body (at most three). Returns `{ ok, chance }` or `{ ok: false, error }`
with `no_such_event`, `too_late` or `limit_reached`. Catalogue: query `commands`.

## Queries

| Module | Query | Returns |
|---|---|---|
| `cosmic.impactor` | `outlook { event }` | `{ hoursLeft, energyMt, radii: { 5, 20, 35 } (kPa → km), chance: { kinetic, nuclear } }` |
| `cosmic.solar` | `status` | `{ kp, activity, auroraLat, inTransit: [{ eventId, eta }] }` |
| | `magneticLatitude` | Float32Array per city, degrees (static) |

Metric: `cosmic.kp`.

Event log kinds: `discovered`, `airburst`, `impact`, `mission_launched`, `mission_failed`, `deflected`, `flare`,
`cme_launched`, `cme_arrival`, `main_phase`, `flash`.
