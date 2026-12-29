# Earth: Catastrophe — architecture

This document is the binding contract between the workstreams. The code in `sim/core/` is
the source of truth; where this text and the code disagree, the code wins and this file
gets fixed.

**The foundation of this game is the Global Political Simulator** (`political-simulator/`,
the owner's other project): the same kernel, the same country ids, the same shock / news /
studio vocabulary, so that the two can run as one game later. §15 is the contract for that;
it applies to every workstream.

## 1. Layers

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ Presentation                                                                 │
│   app/        browser preview: 3D globe, map layers, local cinematic view,   │
│               HUD, timeline, news channel, assistant chat                    │
│   unreal/     Unreal Engine 5 project + bridge plugin (final cinematic       │
│               renderer), fed by tools/bridge-server.js: HTTP/JSON + SSE on   │
│               127.0.0.1:8792 (docs/BRIDGE_PROTOCOL.md)                       │
├──────────────────────────────────────────────────────────────────────────────┤
│ Observers (pure, deterministic, no state changes in the simulation)          │
│   sim/news/       news desk: simulation facts → stories → text (hu/en)       │
│   sim/assistant/  natural-language analyst over the simulation API           │
│   sim/scenarios/  scenario definitions (historical, sandbox presets, crisis) │
├──────────────────────────────────────────────────────────────────────────────┤
│ Simulation core  (runs in Node and in the browser; no DOM, no I/O)           │
│   sim/core/     engine, state schema, events, impact, metrics, saves,        │
│                 timeline & branches, RNG, geometry                           │
│   sim/world/    static world model built from the data pack                  │
│   sim/modules/  hazard, infrastructure, epidemic and society modules         │
├──────────────────────────────────────────────────────────────────────────────┤
│ Data                                                                         │
│   data/world/world.json   world data pack (docs/WORLD_DATA.md)               │
│   tools/geodata/          reproducible build pipeline with download cache    │
└──────────────────────────────────────────────────────────────────────────────┘
```

Dependency rule: a layer may import only from layers below it. `sim/**` never imports from
`app/**`, never touches `window`, `document`, `fetch`, `fs`, timers or the wall clock
(the only exception is `sim/world/load-node.js`, the Node loader). The presentation layer
never writes simulation state: it reads state and issues **commands**.

## 2. Determinism

Same world pack + same module list + same seed + same commands ⇒ bit-identical state
(`sim.hash()`) in Node and in every browser. Rules for **all code under `sim/`**:

* No `Math.random()`, `Date.now()`, `new Date()` without an argument, `performance.now()`
  (except the opt-in profiler in the engine), timers, or I/O.
* Random numbers only from `sim.rng('<moduleId>[.<purpose>]')`. The generator is the
  political simulator's (`sim/foundation/rng.js`); a stream offers both method families:
  `next()` / `f()` uniform [0,1), `range(a, b)`, `int(n)` → [0, n) and `int(a, b)` → [a, b]
  inclusive, `chance(p)` / `bool(p)`, `pick(arr)`, `weighted(weights)` → index and
  `weighted(items, fn)` → item, `normal(mean, sd)` / `n(mean, sd)`, `exp(rate)`,
  `poisson(lambda)`, `powerLaw(min, max, alpha)`, `shuffle(arr)`. Seeds are strings.
* Iterate arrays and typed arrays in index order. Do not rely on `Map`/`Set` iteration
  unless insertion order is itself deterministic. Sort with a total order (add an id
  tie-break).
* State must be JSON-serialisable: numbers, strings, booleans, `null`, arrays, plain
  objects and typed arrays. No `Map`, `Set`, class instances, functions, `undefined`,
  `NaN` or `Infinity` in state (`sim.serialize()` throws on those).
* Anything a module needs to remember goes into its private state object
  (`state.modules[id]`), never into module-level variables. Derived, static, recomputable
  data goes into `world.derived[id]` via `buildStatic(world)`.
* **Deterministic maths only.** `Math.exp/log/pow/sin/cos/…` may differ in the last bit
  between JS engines, so they are banned in `sim/`, together with the `**` operator and
  `Math.hypot/cbrt`. Import from `sim/core/dmath.js` instead: `dexp, dlog, dlog10, dlog2,
  dpow, dsqrt, dsin, dcos, dtan, datan, datan2, dasin, dacos, dtanh, dcbrt, dhypot, sigmoid,
  logit, clamp, clamp01, lerp, approach, sq, gauss, smoothstep, PI, TWO_PI, DEG2RAD,
  RAD2DEG` (angles in radians). Note `dpow(a, b)` returns 0 for `a <= 0`. Write `x * x`
  for squares. Allowed directly: `Math.sqrt, abs, min, max, floor, ceil, round, trunc, sign,
  imul, fround, PI`. `tests/core/foundation.test.js` scans `sim/` and fails on a violation.
  Presentation code (`app/`) is free to use `Math.*`.

## 3. Time

One tick = one simulated hour. `sim.tick` (hours since start), `sim.elapsedDays`
(fractional days since start), `sim.day` (**the political simulator's day number**: whole
days since 1970-01-01, see `sim/foundation/calendar.js` — `iso(day)`, `fmtDate(day, 'hu')`,
`parseDay('2030-01-01')`), `sim.date` (UTC `Date`), `sim.year`, `sim.hour` (UTC),
`sim.dayOfYear`, `sim.yearFrac` (0..1). One political day = 24 ticks.
Modules choose a `cadence` in ticks (1 = hourly, 24 = daily, 168 = weekly) and optionally
an `offset`; `step` runs when `tick % cadence === offset`.

Performance budget on the real world pack: the whole module set must average **≤ 1.5 ms
per tick** in a quiet world (a simulated year in ≈ 15 s headless), so:
hourly work must be proportional to the number of active events / touched cells; full-grid
passes belong in daily (or slower) steps; precompute static things in `buildStatic`.

## 4. Shared state (the blackboard)

Defined in `sim/core/schema.js` — read it. Four parts, all reachable from `sim`:

| Access | Content |
|---|---|
| `sim.cities.<col>[cityId]` | per-city columns (population, damage, alert, infrastructure integrity & service …) |
| `sim.countries.<col>[countryId]` | per-country columns (population, deaths, economy, services, health, epidemic summary …) |
| `sim.fields.<name>[cellIndex]` | Float32 grid fields on the 1° grid (temperature, rain, wind, flood, fire, ash …) |
| `sim.globals.<name>` | planet-wide scalars |

Every column/field names one **owner** module that may write it. Everyone else reads, or
goes through the owner's API. Two deliberate exceptions, both "add only":
`sim.globals.aerosolCooling` (volcano/impactor add, climate decays it) and
`sim.fields.cropStress` / `sim.fields.flood` / `sim.fields.precip` (other hazards may add;
the owner drains/decays).

Module-private state: `sim.mod('<id>')` (= `state.modules[id]`). Other modules must not
read it directly — expose what is needed through `queries` or shared columns.

Static world: `sim.world` (`sim/world/world.js`): `grid`, `layers.{elevation, elevMax,
ruggedness, landFrac, country, plate, boundaryDistKm, boundaryType, coastDistKm}`,
`countries`, `cities`, `plates`, `plateBoundaries`, `volcanoes`, `airports`, `ports`,
`powerPlants`, `rivers`, `countryEnergyMix`, and derived helpers: `resilience[country]`
(0..1), `gdpPerCap[country]`, `cityCountry[city]`, `cityCell[city]`, `cellCities[cell]`,
`countryCities[country]`, `countryCells[country]`, `cellRuralPop[cell]`, `isLand(cell)`,
`countryAt`, `nearestCountry`, `forCitiesWithin`, `nearestCity`, `largestCityWithin`,
`describePlace`, `oceanAt`, `findPlace`. Grid helpers: `sim.world.grid.index(lat, lon)`,
`latOf(i)`, `lonOf(i)`, `cellAreaKm2(i)`, `forNeighbors(i, fn, diagonal)`,
`forCellsWithin(lat, lon, radiusKm, fn)`. Geometry: `sim/core/geo.js`.

## 5. Module interface

```js
// sim/modules/<package>/<name>.js
export default {
  id: 'geology.earthquake',       // must equal EVENT_TYPES[type].module for the types it owns
  version: 1,                     // bump when the private state shape changes (+ migrate)
  cadence: 1, offset: 0,          // ticks
  eventTypes: ['earthquake'],     // catalogue types this module owns

  buildStatic(world) { return {/* derived static data → world.derived[id] */}; },
  init(sim) { return {/* private state, JSON-serialisable */}; },
  step(sim, st) { /* advance: natural occurrence + evolution of own active events */ },

  // Start an event of an owned type. `params` follow the catalogue (already clamped);
  // anything missing is chosen by the module. opts: { lat, lon, cause, name }.
  // Must return the created event, or null when it cannot happen there.
  spawn(sim, st, params, opts) { return sim.events.create('earthquake', { ... }); },

  commands: { 'quake:something': (sim, st, payload) => ({ ok: true }) },   // player / AI actions
  signals:  { 'event:created': (sim, st, { event }) => {} },               // react to signals
  queries:  { hazardMap: (sim, st, args) => data },                        // read-only, for UI / assistant / news
  metrics:  { 'geology.energy': (sim, st) => number },                     // extra daily global series
  archiveEvent(sim, st, ev) { return {/* compact summary kept in ev.data */}; },
  migrate(oldState, fromVersion, sim) { return newState; },
};
```

Each package exports its modules in execution order from `sim/modules/<package>/index.js`;
`sim/index.js` → `defaultModules()` concatenates the packages. Natural (unprompted)
occurrence of hazards must respect `sim.config.naturalHazards` (off ⇒ only spawned events)
and scale with `sim.config.hazardRate`.

### Module map and execution order

| # | Module id | Package | Owns (events · state) |
|---|---|---|---|
| 1 | `atmosphere.climate` | atmosphere | `climate_shift` · temp, tempAnom, precip, windU/V, soil, snow, climate globals |
| 2 | `geology.earthquake` | geology | `earthquake` (incl. aftershocks) · shake |
| 3 | `geology.volcano` | geology | `volcanic_eruption` · ash, ashAir |
| 4 | `geology.tsunami` | geology | `tsunami` |
| 5 | `geology.landslide` | geology | `landslide`, `subsidence` |
| 6 | `cosmic.impactor` | cosmic | `meteor_impact` |
| 7 | `cosmic.solar` | cosmic | `solar_storm`, `geomagnetic_storm` · kp |
| 8 | `cosmic.astro` | cosmic | `cosmic_event` · ozoneLoss |
| 9 | `atmosphere.cyclone` | atmosphere | `tropical_cyclone` |
| 10 | `atmosphere.convective` | atmosphere | `thunderstorm`, `tornado_outbreak`, `lightning_strike` |
| 11 | `atmosphere.extremes` | atmosphere | `heatwave`, `cold_wave`, `blizzard` |
| 12 | `atmosphere.drought` | atmosphere | `drought` · cropStress |
| 13 | `atmosphere.wildfire` | atmosphere | `wildfire` · fire, burned, smoke |
| 14 | `atmosphere.flood` | atmosphere | `flood` · flood (drains all standing water) |
| 15 | `infrastructure.grid` | infrastructure | `blackout`, `comms_outage`, `water_crisis` · city services, country service aggregates, repairs |
| 16 | `infrastructure.transport` | infrastructure | `transport_disruption` · airTraffic, airTrafficIndex |
| 17 | `infrastructure.industry` | infrastructure | `industrial_accident` · contam |
| 18 | `health.system` | epidemic | `health_system_overload` · hospCap, hospLoad, treats injured |
| 19 | `epidemic.core` | epidemic | `epidemic` · epiPrev, epiCases, immunity, vaccinated, deathsEpi |
| 20 | `epidemic.policy` | epidemic | npi, travel (AI health policy + player commands) |
| 21 | `society.economy` | society | `supply_chain_disruption`, `food_crisis`, `economic_crisis`, `humanitarian_crisis` · gdp, labor, agri, food, stability, trust, trade, price/trade globals |
| 22 | `society.recovery` | society | rebuilds `damage`, rehouses `displaced` |
| 23 | `crisis.response` | society | alert, evacuated, budget, aid (AI governments + player commands) |

## 6. Events

Catalogue: `sim/core/event-types.js` (types, categories, labels hu/en, parameters with
units and ranges, phases). Store: `sim/core/events.js` (`sim.events`).

* `sim.events.create(type, { lat, lon, params, cause, name, severity, radiusKm, phase, data })`
  — only the owning module calls this (normally inside `spawn`).
* `sim.spawn(type, params, { lat, lon, cause, name })` — anyone may call it to trigger an
  event through its owner; returns `null` if the owner is absent or declines. Always pass
  `cause` when the new event is a consequence: that builds the causal chain the timeline
  and the news desk show.
* Life cycle: `forecast → onset → peak → decay → recovery → ended` (`sim.events.setPhase`,
  `sim.events.end`). The owner drives it up to `recovery`; the engine ends events in
  `recovery` once the places they hit are repaired (or the type's `recoveryMaxDays` is
  over). Events with nothing to repair should be ended by their owner.
* Keep `ev.lat/lon`, `ev.radiusKm`, `ev.severity` (0..1) and the derived catalogue
  `ev.params` current while the event evolves — the UI, the news desk and the Unreal bridge
  read exactly these. `ev.severity` guide: 0.1 minor/local, 0.3 serious, 0.5 major national
  disaster, 0.7 historic catastrophe, 0.9+ civilisation-scale.
* `sim.events.log(ev, kind, extra)` records key moments (landfall, wave arrival at a city,
  category change, peak …) — short, structured, language-free.
* `sim.events.nearestActive(lat, lon, types, maxKm)` finds the event responsible for a
  shared-field condition, to be used as `cause`. `sim.cities.lastEvent[city]` holds the
  event that last damaged a city.
* Hazards with lead time (cyclone track, tsunami in transit, flood crest, CME in transit,
  eruption unrest, approaching fire front, meteor with warning time, heat/cold wave
  forecast) keep `ev.threats = [{ city, eta, level, hazard }]` current (sorted by `eta`
  tick, ≤ ~40 entries, `level` 0..1 = expected severity at that city). `crisis.response`
  uses it to warn and evacuate; the UI and the news desk show it.
* Working data in `ev.data`; it is dropped at archive time unless the module returns a
  compact summary from `archiveEvent` (e.g. a cyclone track).

## 7. Impact service — hazard → consequences

`sim.impact` (`sim/core/impact.js`). Hazard modules compute **physical intensity**; the
impact service turns it into damage, infrastructure integrity loss, deaths, injuries,
displacement and economic loss with one consistent set of vulnerability curves
(`HAZARDS`, units documented there):

```js
sim.impact.city(ev, 'shaking', cityId, mmi);                 // one city
sim.impact.cell(ev, 'flood', cellIndex, depthM);             // rural population of a grid cell
sim.impact.area(ev, 'wind', lat, lon, radiusKm, (distKm, lat, lon, cityId) => windMs);  // cities + rural cells in a circle
sim.impact.infra(ev, cityId, 'power', lossFraction);         // direct hit on one system
sim.impact.casualties(ev, countryId, deaths, { city, injured, displaced, lossUsd });
sim.impact.loss(ev, countryId, usd);
```

Peak hazards are idempotent per event and place (only an intensity higher than before adds
consequences), so a module may simply call every tick with the current intensity.
Rate hazards (`heat`, `cold`) accrue per day: pass `{ days }`. `opts.exposure` (0..1) is
the share of the city actually reached (tsunami inundation zone, tornado path …);
`opts.lethality` scales deaths. Warnings (`cities.alert`) and evacuation
(`cities.evacuated`) reduce casualties automatically — in the city itself, and at 60 % of
their effect in the rural cells whose nearest city of the same country (within 350 km,
`world.cellWarnCity`) it is. Hazard modules must therefore not model official rural
warnings themselves; what they may model is spontaneous flight from a danger people can
see or feel (a volcano in unrest, the sea drawing back).

Country-wide mortality that has no place (an epidemic, a famine) goes through
`sim.impact.casualties(ev, country, deaths, { spread: true })`, or — for a module that owns
its own death column — `sim.impact.thinCities(country, deaths)` before it lowers
`countries.pop`: both take the cities' share out of `cities.pop`, so city and country
totals stay consistent.

Hazard modules never write `cities.damage`, `*Int`, `pop`, `deaths` … themselves.

## 8. Cascades (who triggers what)

Coupling is through the shared state wherever the influence is continuous, and through
`sim.spawn(..., { cause })` where one event physically gives birth to another.

**The producing module spawns** (it owns the physics of the trigger):

| Producer | Spawns |
|---|---|
| earthquake | aftershocks (own type); `tsunami` (shallow submarine/coastal thrust or normal, M ≳ 7.3; `sourceAmplitudeM` from magnitude); `landslide` (strong shaking on rugged terrain) |
| volcanic_eruption | `tsunami` (island / coastal, large VEI); `landslide`/lahar; `wildfire` (ignition: volcanic) |
| landslide | `tsunami` (large slide into water), `flood` (kind: dam) |
| meteor_impact | `tsunami` (ocean impact), `wildfire` (ignition: impact), `earthquake` (impact shaking for large bodies) |
| solar_storm | `geomagnetic_storm` (after the CME transit time) |
| thunderstorm | `lightning_strike` → `wildfire` (ignition: lightning) when fuel is dry; `tornado_outbreak` |
| tropical_cyclone | `tornado_outbreak` (optional) |
| drought | `water_crisis` (cause: drought) when long and severe |
| industrial_accident (dam_failure) | `flood` (kind: dam) |

**The consuming module reads shared state** and, when it declares its own event, sets
`cause` with `sim.events.nearestActive(...)` or `sim.cities.lastEvent[city]`:

| Shared state written by | Read by → consequence |
|---|---|
| any hazard → `sim.impact` → `cities.*Int`, `damage`, `injured`, `displaced` | `infrastructure.grid` computes services, cascades between systems (no power → water, comms, hospitals degrade), declares `blackout` / `comms_outage` / `water_crisis`; `health.system` treats the injured and overloads; `society.recovery` rebuilds |
| volcano → `fields.ashAir` | `infrastructure.transport`: aviation grounded → `transport_disruption` (cause: ash) |
| volcano / impactor / astro → `globals.aerosolCooling`, `sunlight`, `ozoneLoss` | `atmosphere.climate` cools the planet → `fields.cropStress` → `society.economy` (harvest, food prices, `food_crisis`) |
| cyclone / thunderstorm → `fields.precip` (add), surge & tsunami → `fields.flood` | `atmosphere.flood` routes water, declares `flood` (cause: the storm) and drains |
| climate / extremes → `fields.temp`, `tempAnom`, `soil`, `snow` | wildfire (fuel dryness), drought, epidemic seasonality, grid load (heat/cold demand peaks → `blackout`) |
| flood / tsunami / earthquake → `cities.water` low, `displaced` high | `epidemic.core`: outbreaks of water-borne bacterial profiles (cause: the flood/quake) |
| `geology.earthquake` → `fields.shake`; flood, tsunami → `fields.flood` at plant sites | `infrastructure.industry`: `industrial_accident` (nuclear / chemical / dam) |
| `cosmic.solar` → `globals.kp` + `sim.impact` (`geomagnetic`) | grid: high-latitude blackouts; transport: aviation & navigation disruption; comms |
| `epidemic.core`/`policy` → `countries.epiPrev`, `npi`, `travel` | economy: `labor`, `trade`; transport: `airTraffic`; health system load |
| `infrastructure.*` → `countries.power/transport/airTraffic`, ports | economy: output, `supply_chain_disruption`, trade partners suffer too |
| `society.economy` → `countries.food`, `stability`, `gdp` | recovery speed, health capacity, `humanitarian_crisis`, compliance with measures (`trust`) |

Consequences must differ in space and time: use distances, travel times, local
resilience, seasons and delays (harvest loss is felt months later, an epidemic after a
flood starts after days to weeks, supply shocks travel along trade links).

## 9. Commands, config, signals

* `sim.command(type, payload, { atTick, by })` — external input (player, scenario,
  assistant). Applied at the start of the given tick, recorded in `state.commands.log`
  (replays reproduce it; this is also the hook for future lock-step multiplayer).
* `sim.exec(type, payload)` — immediate, unlogged; for AI logic inside modules.
* Built-in command types: `spawn` `{ eventType, lat, lon, params, name }` and `config`
  `{ key: value, … }`. Module commands are namespaced: `'crisis:evacuate'`, `'epi:setPolicy'` …
  Handlers validate their payload and return `{ ok: true, … }` or `{ ok: false, error }`.
* Cross-package commands that other modules rely on (owners may add more and must document
  them in their package README):
  `health:surge` `{ country, beds, days }` (temporary extra hospital capacity — field
  hospitals, medical aid); `epi:setPolicy` `{ country, npi?, travel? }`;
  `crisis:warn` `{ city, level }`, `crisis:evacuate` `{ city, fraction }`.
* Every module that defines player commands also exposes `queries.commands` returning a
  machine-readable catalogue, so the UI and the assistant can offer the actions without
  hard-coding them:
  `[{ type, label: {hu,en}, describe: {hu,en}, target: 'city'|'country'|'event'|'global',
  params: { name: { kind: 'number'|'enum'|'bool', label: {hu,en}, min, max, step, default, options, unit } },
  costUsd?: number|null }]`. The payload always carries the target id under the key named by
  `target` (`city`, `country`, `event`) plus the params.
* Every module with something to show exposes read-only `queries` (documented in the
  package README) returning plain data: arrays indexed by city/country id, per-cell
  Float32Arrays for map layers, lists of records. Queries must not allocate large arrays on
  every call when the UI polls them (cache per tick).
* Government AI inside modules acts only where `sim.aiControls(countryId)` is true (AI
  enabled and the country is not the player's).
* `sim.config` (`DEFAULT_CONFIG` in `engine.js`): `mode`, `naturalHazards`, `hazardRate`,
  `aiGovernments`, `player`, `warmingPerDecade`. Modules may read further keys they
  document; unknown keys default sensibly.
* Signals: `sim.emit(name, payload)`; modules subscribe via `signals`, outside listeners
  via `sim.on(name | '*', fn)`. Engine signals: `event:created`, `event:phase`,
  `event:log`, `event:ended` (`{ event, … }`), `command:applied`, `config:changed`,
  `politics:changed`, and `day` (`{ tick }`, at every midnight — for observers that must not
  depend on how many ticks one `step()` call advances).
  Module signals are namespaced (`epi:scope`, `grid:cascade` …) and documented by the module.

## 10. Metrics, saves, timeline

* `sim.metrics` records daily global and weekly per-country series
  (`series(name)`, `latest(name)`, `countrySeries(name, id)`, `countrySnapshot(name, tick)`).
  Modules add global series through `metrics`.
* `sim.serialize()` → versioned JSON save (`format`, `version`, `state` with base64 typed
  arrays); `Simulation.restore(save, { world, modules })`. Bump `SAVE_VERSION` + add a
  migration when the shared schema changes; bump the module `version` + `migrate` when a
  private state changes.
* `Timeline` (`sim/core/timeline.js`): keyframes, `seek(tick)` (replay), `fork(name)`
  (alternative history), `switchTo`, `compare(metricNames)`; a player command issued in the
  past forks automatically.
* Open export formats (tools/cli.js, UI): JSON saves, CSV metric series, GeoJSON events.

## 11. Observers: news desk, assistant, scenarios

Pure consumers of the simulation API (`sim.events`, `sim.metrics`, shared state,
`sim.query`, signals). They keep their own serialisable store and never mutate simulation
state; the assistant and scenarios act only through `sim.command` / `Timeline.command`.
Texts are produced at display time from language-free fact records, in Hungarian and
English.

## 12. Presentation contract

The browser preview (`app/`) and Unreal read: `sim.world`, the shared state, `sim.events`
(active + archive), `sim.metrics`, module `queries`. They act only through commands.
Every visual effect must be bound to simulation state (an event's position, radius, phase,
params; a field value; a city column) — nothing is animated "for show" without a
simulation fact behind it. All fictional broadcasts and maps carry a visible
"fictional simulation" label.

## 13. Extensibility

* **Mods**: a mod is an extra module object (new event types can be added to the catalogue
  at load time), a pathogen profile, a scenario file or a data pack. Module order is
  explicit, state is namespaced by module id, and saves record module versions.
* **Multiplayer**: all inputs are tick-stamped commands and the simulation is
  deterministic — the basis for lock-step or server-authoritative play; `sim.hash()` is
  the desync check.

## 14. Conventions

* ES modules, plain JavaScript with JSDoc types, no build step for `sim/`; no runtime
  dependencies in `sim/`. Node ≥ 22.
* Tests: `node:test` + `node:assert/strict`, in `tests/<area>/*.test.js`; run with
  `npm test`. Module tests use the real world pack (`loadWorld()` from
  `sim/world/load-node.js`, cached per process) and only the modules they need.
  Every module needs: a determinism test (same seed ⇒ same `sim.hash()`), a save/restore
  continuity test, behaviour tests with plausibility bounds, and a cascade test where it
  takes part in one.
* Code and comments in English. Player-facing text in Hungarian and English.
* The fictional television channel is **Meridián** — the political simulator's channel
  (`CHANNEL` in `sim/foundation/contract.js`); never hard-code another brand.
* Units: SI, km for distances on the globe, °C, m/s, USD, people as (fractional) numbers.

## 15. Political foundation (link to the Global Political Simulator)

The political simulator lives in `political-simulator/` (TypeScript; world = one JSON state;
`tick(w)` = one day; `exec(w, command)`; `rngOf(w, stream)`; 197 sovereign countries with a
monthly macro-economy, parties, governments, diplomacy; the Meridián television system).
**It is never modified from this project.** Earth: Catastrophe builds on it as follows.

**Kernel — `sim/foundation/` (generated, do not edit).** `tools/sync-foundation.js` reads the
political simulator (a checkout in `$GPS_DIR` or `../political-simulator`, or the git ref
`origin/claude/gps-2-0`), strips the TypeScript types and writes `rng.js`, `dmath.js`,
`calendar.js`, `hash.js` verbatim, plus `contract.js` (`SHOCK_KEYS`, `NEWS_TOPICS`, `ISSUES`,
`CHANNEL`, `STUDIO_FORMAT`, `STUDIO_VERSION`, `SPEECH_CHARS_PER_SEC`, `GPS_WORLD_FORMAT`,
`GPS_DATA_VERSION`) and `countries.js` (`GPS_COUNTRY`: id → `{ id, iso2, hu, en, sovereign }`).
`SOURCE.json` records the commit. A test fails when the snapshot is stale.

**Seed and streams.** An Earth stream `sim.rng(name)` is exactly the political stream
`rngOf(w, 'earth:' + name)`: state `[a, b, c, d]` (plain array) under
`state.rng['earth:' + name]`, seeded from `seed + '/earth:' + name`. A world seed therefore
produces the same catastrophes standalone and inside the political simulator.

**Countries.** Every country of the data pack carries `gpsId` (the political simulator's id,
`null` for the ten entities it does not know), `sovereign`, and its Hungarian name
(`nameHu`) from the political simulator. `world.byGps[id]` → country index. Four codes
differ: XKX→KOS, PSE→PSX, ESH→SAH, SSD→SDS (`sim/link/countries.js`).

**politics → Earth: `sim.politics(countryIndex)`** returns
`{ linked, governance, trust, stability, health, infra, war }` (all 0..1). When a political
world is linked these are its values (`politicalSnapshot(w)` → logged command
`link:political` → `state.politics`); otherwise a stand-in derived from the data pack.
Modules must take the *political* inputs of their models from here, not invent their own:
* `society.economy` — starting value and drift target of `countries.trust` / `stability`;
  war (`war > 0`) depresses trade and stability;
* `crisis.response` — how fast and how well an AI government reacts scales with `governance`;
* `health.system` — surge capacity and care quality scale with `health`;
* `epidemic.policy` — compliance with measures scales with `trust`;
* `society.recovery` — rebuilding speed scales with `governance` and `infra`.

**Earth → politics: `PoliticalFeed`** (`sim/link/political.js`) turns each day into
`{ day, shocks: [{ country, key, v, hl, src: 'earth' }], news: [{ topic, title, body, w,
tone, country, data }], deaths: [{ country, deaths }], decisions: [{ country, kind, type,
sev }], global }` — `shocks` are the arguments of the political simulator's `addShock()`,
`news` of its `news()`. `SHOCK_MODEL` maps the country columns (`lossUsd`, `deaths`,
`deathsEpi`, `displaced`, `power`, `transport`, `health`, `airTraffic`, `trade`, `labor`,
`agri`, `food`, `npi`, `epiPrev`, `hospLoad/hospCap`, `trust`) to the 17 shock channels;
keep those columns meaningful. `applyFeed(w, feed, { addShock, news })` applies a feed.

**Joint run: `EarthLink`.** `EarthLink.create({ w, world, modules, createSimulation })`
starts an Earth simulation on the political seed and day; `link.day(w, host)` after each
political `tick(w)` advances 24 Earth ticks and applies the feed; `toIsland()` /
`fromIsland()` give the Earth part of a joint save (`World.earth`). Tested against the real
political simulator in `tests/link/gps-live.test.js`.

**Television.** One channel, Meridián. The news desk writes its programmes so that they
can be released in the political simulator's studio format (`STUDIO_FORMAT` `gps-studio`,
version 1, `kind: 'program'`: people, cues with `say` text, screens `title | cards | bars |
map | quote | line`, permanent SIMULATION label) and played by the same external studio.

