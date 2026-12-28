# Infrastructure package

| Module | Step | Owns |
|---|---|---|
| `infrastructure.grid` | hourly | `blackout`, `comms_outage`, `water_crisis`; repairs `cities.*Int`; `cities.{power,comms,water,transport,health}` and the country aggregates |
| `infrastructure.transport` | 3 h | `transport_disruption`; `countries.airTraffic`, `globals.airTrafficIndex` |
| `infrastructure.industry` | 6 h | `industrial_accident`; `fields.contam` |

`common.js` holds helpers shared with `sim/modules/society`.

**Services.** Service = integrity × (1 − fault) × dependencies. Batteries, water tanks and hospital
generators bridge the first hours of a blackout (longer in richer countries). Country values: the
listed cities count fully for their own people and half for everybody else; a national shortage of
generation reaches everyone. Repair speed = governance, infrastructure and war from
`sim.politics`, budget, public order, local transport and communications.

**Commands**
* `grid:priority { city, system?, boost? 0..2, hours?, prepaid? }` — player command; crews cost emergency money
* internal: `grid:fault { city, system, loss, hours, cause?, causeClass? }` (service lost without damage),
  `grid:derate { country, fraction, days }`

**Queries**
* grid: `commands`, `services`, `countryServices`, `supply`, `cityStatus {city}`, `outages`, `links {city}`, `stats`, `systems`
* transport: `portLevel` (per country), `portCapacity`, `airports`, `ports`, `closures {mode?, below?}`
* industry: `generationLoss` (per country), `sites {lat, lon, radiusKm} | {country}`

**Signals**: `grid:cascade { origin, cities, event }`, `industry:generation {}`, `industry:accident { event, site }`

**Metrics**: `grid.peopleWithoutPower`, `grid.cascades`, `transport.airportsClosed`,
`transport.portsClosed`, `industry.plantsDown`, all per day.

Parameters are gameplay assumptions, collected in `GRID_PARAMS`, `TRANSPORT_PARAMS`, `SITE_LIMITS`.
