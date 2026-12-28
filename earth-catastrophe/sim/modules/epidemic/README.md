# Health system and epidemics

Three modules, in execution order: `health.system` (every 6 hours), `epidemic.core` and `epidemic.policy` (daily).
Everything here is an abstract game model with invented pathogen profiles; no parameter describes a real disease.

| File | Content |
|---|---|
| `health.js` | beds, load, surge, care of the injured, excess deaths, `health_system_overload` |
| `core.js` | the epidemic day: drivers, imports, events, waves, natural emergence, queries |
| `seir.js` | compartment kernel (S W E I H R V, two groups per country) |
| `vaccine.js` | preparation, supply ramp-up, sharing, giving of doses |
| `policy.js` | AI governments, `epi:setPolicy`, compliance and fatigue |
| `pathogens.js` | the profiles, selected by `id` or by `{ role, agent }` |
| `mobility.js`, `env.js`, `shared.js` | travel network, seasons, helpers |

## Behaviour worth knowing

* The seasonal illness circulates whenever `config.naturalHazards` is on and `hazardRate > 0`. It counts in
  `epiCases`, `epiPrev` and `deathsEpi`; a single epidemic's own figures are in its event's `params`.
* `spawn('epidemic', { pathogenId?, role?, agent?, seedCases? }, { lat, lon })`: without a selector the `pandemic`
  profile is used. Pandemic profiles have one worldwide event: spawning them again adds cases to the running event and
  returns it. Regional, waterborne and seasonal profiles can have several events.
* A country belongs to the event of the country that infected it. An event ends as `ended`, `endemic` (the illness
  keeps circulating without an event and gets a new one if it turns deadly again) or `season_over`; see `params.outcome`.
* Event log kinds: `seeded`, `scope`, `peak`, `wave`, `immunity_drift`, `vaccine_ready`, `contained`, `endemic`, `season_over`.
* Epidemic deaths are taken from `countries.pop` and counted in `deathsEpi`, and mirrored in `ev.impact.deaths` and
  `ev.countries`. `cities.pop` does not change (it belongs to `core.impact`).
* Deaths of injured people and of everyday patients without a bed go through `sim.impact` into `countries.deaths`.
* `threats` entries of an epidemic (`hazard: 'epidemic'`) name the cities likely to be reached next; `level` stays ≤ 0.35.
* Water-borne outbreaks after a disaster also occur with `naturalHazards` off: they are consequences.

## Commands (`queries.commands` of each module)

| Command | Payload | Module |
|---|---|---|
| `health:surge` | `{ country, beds, days }` → `{ ok, beds, days, costUsd }` | `health.system` |
| `epi:setPolicy` | `{ country, npi?, travel?, vaccination?, response?, share?, priority?: 'risk'\|'even', days?, auto? }` | `epidemic.policy` |
| `epi:fundVaccine` | `{ boost?, days?, pathogenId? }` | `epidemic.core` |

`epi:setPolicy` holds for `days`; by default 90 days in AI-run countries and until changed elsewhere. `auto: true` ends it.
No money is deducted here: `countries.budget` belongs to `crisis.response`, and the price of measures is what
`society.economy` makes of `npi` and `travel`.

## Queries

* `health.system`: `country {country}`, `surgeCost {country, beds, days}`
* `epidemic.core`: `pathogens`, `status`, `country {country}`, `history {country}` (last 120 days), `casesByCountry {pathogenId}`,
  `routes {event}`, `patients`, `burden`, `eventOf {country}`
* `epidemic.policy`: `country {country}`, `programmes`

Signals: `epi:scope { event, scope }`, `epi:vaccine { event, pathogenId }`.
Metrics: `epidemic.newCases`, `epidemic.newDeaths`, `epidemic.patients`, `epidemic.meanNpi`, `health.excessDeaths`.
