# Society package

| Module | Step | Owns |
|---|---|---|
| `society.economy` | daily | `supply_chain_disruption`, `food_crisis`, `economic_crisis`, `humanitarian_crisis`; `countries.{gdp,gdpPot,labor,agri,food,trade,trust,stability}`; `globals.{foodPriceIndex,tradeIndex}` |
| `society.recovery` | daily | rebuilds `cities.damage`, rehouses `displaced` |
| `crisis.response` | hourly | `cities.{alert,evacuated}`, `countries.{budget,aid}` |

Potential output follows population only; long-term growth belongs to the political simulator.
Trust and stability start at and drift around `sim.politics(country)`.

**Player commands** (catalogue: `queries.commands`, for `crisis.response` filtered by `{ role }` or
the kind of `config.player`; the catalogue filters, the handlers do not reject by role)

| Command | Payload | Roles |
|---|---|---|
| `crisis:warn` | `{ city, level 0..3, hours? }` | country, city |
| `crisis:evacuate` | `{ city, fraction 0..1, hours? }` (0 = come home) | country, city |
| `crisis:deploy` | `{ country, usd, purpose, city? }` — rescue, repair, medical, food, reconstruction | country |
| `crisis:cityRelief` | `{ city, usd, purpose }` | country, city |
| `crisis:appropriate` | `{ country, gdpPct }` | country |
| `crisis:requestAid` | `{ country, needUsd? }` | country |
| `crisis:sendAid` | `{ country, usd, from? }` | country, org |
| `crisis:setPriorities` | `{ country, priority?, delegate? }` | country |
| `recovery:priority` | `{ city, weight }` | country |

For other modules: `crisis:spend { country, usd, purpose }` → `{ ok, paidUsd }`,
`recovery:fund { country, usd }`. This package calls `health:surge` and `grid:priority`.

**Queries**: economy `partners {country}`, `status {country}`; recovery `capitalGap`, `spending`,
`funds`, `status {country}`; response `operations`, `status {country}`, `appeals`, `influence`, `stats`.

**Signal**: `crisis:appeal { country, needUsd }`

**Metrics**: `economy.gdpGapPct`, `economy.crises`, `recovery.lostCapital`, `crisis.evacuated`, `crisis.aid`.

AI governments act only where `sim.aiControls(country)`; the city of a city player is left alone too.
The impact service books deaths at the moment of impact, so search and rescue cannot undo them: it
works through `health:surge` and repair crews. Parameters are gameplay assumptions, collected in
`ECONOMY_PARAMS`, `RECOVERY_PARAMS`, `RESPONSE_PARAMS`.
