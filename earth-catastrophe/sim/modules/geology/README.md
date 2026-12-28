# Geological hazard modules

Execution order: `geology.earthquake`, `geology.volcano`, `geology.tsunami`, `geology.landslide`.
`common.js` holds the helpers this package shares with `sim/modules/cosmic`.

| Module | Model | Spawns |
|---|---|---|
| `earthquake` | truncated Gutenberg–Richter rates per boundary type, finite rupture along the fault, attenuation in MMI, Omori/Båth aftershock sequences (`params.aftershockOf`), strain release after M ≥ 7.3 | `tsunami`, `landslide`, `subsidence` (liquefaction) |
| `volcano` | VEI rates × activity per volcano, unrest (`forecast`) → `onset` → climax (`peak`) → `decay`; coarse and fine ash moved by the wind every 3 h; sulphate added to `aerosolCooling` over weeks | `landslide` (lahar), `tsunami`, `wildfire` |
| `tsunami` | shortest travel-time paths at √(g·h) on the ocean grid, solved once at the start; spreading, shelves, bays, rupture direction, sea walls | – |
| `landslide` | slopes × people × wetness of the day; subsidence under pumped, mined or karst cities | `tsunami`, `flood` (kind `dam`, days later) |

Weak earthquakes (M < 6 that shake no city) do not become events; they are in `recent`.
An impact quake (cause `meteor_impact`) raises no tsunami of its own: the impactor does.

## Queries

| Module | Query | Returns |
|---|---|---|
| `geology.earthquake` | `recent` | `[{ tick, lat, lon, magnitude, depthKm, eventId }]`, latest 240, `eventId` −1 without event |
| | `hazardMap` | Float32Array per cell, 0..1 (static) |
| | `aftershockOutlook { event, magnitude, days }` | `{ expected, probability }` |
| `geology.volcano` | `activity` | `[{ volcanoId, eventId, phase, vei, plumeKm, climaxAt }]` |
| | `hazard` | Float32Array per volcano, 0..1 (static) |
| `geology.tsunami` | `arrivals { event }` | `[{ city \| cell, eta, runupM, arrived }]` while the event is active |
| | `travelTime { event }` | Float32Array per cell, hours after the start, −1 = not reached (cached for the last event asked) |
| `geology.landslide` | `dams` | `[{ eventId, lat, lon, volumeMm3 }]` valleys dammed by debris |

Metrics: `geology.quakesM5`, `geology.eruptions`, `geology.landslides`.

Event log kinds: `rupture`, `aftershock`, `unrest`, `eruption_start`, `climax`, `generated`, `arrival`, `valley_dammed`.
