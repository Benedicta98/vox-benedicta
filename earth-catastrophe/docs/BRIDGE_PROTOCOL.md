# Bridge protocol

`tools/bridge-server.js` runs a simulation and serves it to external renderers (first of all the
Unreal project, see `UNREAL.md`) over plain HTTP. The conventions follow the political simulator's
Unreal bridge: versioned JSON, `/v1` paths, local machine only, permanent source label. That bridge
uses port 8791, this one **8792**, so both can run side by side.

```bash
node tools/bridge-server.js --scenario hist-1991-pinatubo --speed 2     # 2 simulated hours per second
node tools/bridge-server.js --save game.json --paused                   # clients step it
node tests/bridge/client.js http://127.0.0.1:8792                       # prints the stream
```

The server owns the state. Clients mirror it and may issue commands; they never compute it.

## Envelope

Every answer and every streamed message starts with the same fields:

```json
{ "format": "earth-catastrophe-bridge", "version": 1, "kind": "status",
  "source": { "engine": "earth-catastrophe", "scenario": "sandbox", "seed": "7", "status": "simulated",
              "label": "SZIMULÁCIÓ", "labelEn": "SIMULATION",
              "note": "Fiktív szimuláció. Nem előrejelzés és nem valós esemény.",
              "noteEn": "Fictional simulation. Neither a forecast nor a real event." },
  "tick": 2 }
```

- **`source.label` must stay on screen** while anything made from the data is visible. It is
  `TESZTADAT` / `TEST DATA` for the invented test world. Scenes also carry
  `disclaimer: { hu: "Fiktív szimuláció", en: "Fictional simulation" }`.
- Clients must refuse a `version` they do not know and ignore unknown fields. New fields do not
  raise the version; changed or removed ones do.
- Kinds: `hello snapshot delta deltas fields world time events terrain local-scene status scenarios
  command hash save error bye`, and `scene` for the file format below.

Units: 1 tick = 1 simulated hour. Shares are 0..1, angles degrees, bearings clockwise from north,
distances km, heights and depths m, wind m/s. `day` is the political simulator's day number
(1970-01-01 = 0), `elapsedDays` counts from the start of the run. Seeds are strings. Numbers are
rounded for transport; `/v1/hash` and `/v1/save` give the exact state.

## Reading

`tick=N` (marked ⏪) answers for a past moment: the server re-simulates it from a keyframe and sets
`replay: true` where the answer is a snapshot or a scene.

| GET | answer |
|---|---|
| `/v1` | `hello` + status: world, modules, event types, endpoints |
| `/v1/status` | session, cursor, speed, clock |
| `/v1/scenarios` | scenarios that `POST /v1/session` accepts |
| `/v1/snapshot` ⏪ | full state. `fields=flood,fire`, `bits=8\|16`, `allCities=1`, `archive=N`, `hash=1` |
| `/v1/delta?since=CURSOR` | everything since the cursor (polling clients) |
| `/v1/stream` | the same as server-sent events. `fields=…&every=TICKS`, `since=CURSOR` |
| `/v1/time` ⏪ | clock and sub-solar point; with `lat=&lon=` also the local sun |
| `/v1/events` ⏪ | active events. `type=`, `category=`, `archive=N` ended ones |
| `/v1/scene` ⏪ | local scene: `event=ID`, `city=ID` or `lat=&lon=`; `radius=KM`, `samples=N`, `terrain=1`, `cities=N` |
| `/v1/terrain` | `lat=&lon=&radius=&samples=`: height patch |
| `/v1/cinematic` | keyframed scene file: `event=ID` or `lat=&lon=`; `from= to= hours= lead= sample= radius= centre=auto\|event\|city` |
| `/v1/fields` ⏪ | `names=flood,shake`: grid layers |
| `/v1/world` | static data: cities, countries, `layers=elevation` |
| `/v1/hash` ⏪ | state hash |
| `/v1/save` | save game; `timeline=1` with keyframes |

## Controlling

Bodies are JSON; numbers may also be given in the query. All answers are `status` or `command`.
With `--read-only` every POST is answered with 403 `read_only`.

| POST | body |
|---|---|
| `/v1/session` | `{ "scenario"?, "variant"?, "seed"?, "startDate"?, "config"? }`: new game |
| `/v1/session/load` | a save, or `{ "save": … }` |
| `/v1/step` | `{ "ticks": 24 }` (1–24000); `/v1/advance?days=1` is the political bridge's spelling |
| `/v1/speed` | `{ "ticksPerSecond": 2 }`, 0 pauses |
| `/v1/pause`, `/v1/resume` | – |
| `/v1/command` | `{ "type": "spawn", "payload": { "eventType": "flood", "lat": 47.5, "lon": 19.05, "params": { "depthM": 4 } }, "atTick"? }` |

```json
{ "format": "earth-catastrophe-bridge", "version": 1, "kind": "command", "source": {}, "tick": 0,
  "ok": true, "seq": 1, "atTick": 1, "type": "spawn" }
```

`ok` means *queued*. The outcome arrives as a signal in the delta of the tick that applied it:
`{ "t": 1, "name": "command:applied", "seq": 1, "command": "spawn", "by": "client", "result": { "ok": true, "eventId": 1 } }`.
Types and payloads are the simulation's own commands (`sim.command`, see `ARCHITECTURE.md`).

## Following the simulation

A cursor `s1:42` names session and message number. First call `/v1/delta` without one:

```json
{ "kind": "deltas", "cursor": "s1:41", "reset": true, "snapshot": { "kind": "snapshot" }, "deltas": [] }
```

then `/v1/delta?since=s1:41`. `reset: true` always comes with a snapshot that replaces everything: the
session changed, or the client was away for too long. Otherwise apply `deltas` in order:

```json
{ "kind": "delta", "tick": 3, "fromTick": 0,
  "time": { "tick": 3, "day": 21915, "elapsedDays": 0.125, "date": "2030-01-01T03:00:00.000Z",
            "year": 2030, "dayOfYear": 0.125, "hour": 3, "sun": { "lat": -23.002, "lon": 135.849 } },
  "events": {
    "created": [ { "id": 1, "type": "flood", "category": "atmospheric", "name": "Toy flood 1", "lat": 30.4, "lon": 25.06,
                   "country": 1, "startTick": 1, "endTick": -1, "phase": "forecast", "phaseTick": 1, "severity": 0.18,
                   "radiusKm": 300, "params": { "depthM": 1 }, "causeId": -1, "rootId": 1,
                   "impact": { "deaths": 0, "injured": 0, "displaced": 0, "lossUsd": 0, "affected": 0, "cities": 0 },
                   "threats": [ { "city": 6, "eta": 13, "level": 0.885, "hazard": "flood" } ], "track": [[30.4, 25.02]] } ],
    "updated": [], "ended": [] },
  "cities": [], "signals": [], "cursor": "s1:1" }
```

- `updated` and `ended` rows hold `id` plus the changed fields only.
- `cities` rows are complete. A snapshot lists only cities that differ from an untouched one:
  a city never mentioned has `damage` 0 and `power` 1.
- `globals` holds changed values only; `countries` rows come about once per simulated day.
- `signals` are notices (phase changes, arrivals, applied commands), not needed to keep the state.

`/v1/stream` sends `hello`, `snapshot`, then `delta` events; `id:` is the cursor, so a browser-style
client resumes with `Last-Event-ID`. A client that reads too slowly gets a new snapshot instead of a
growing queue. `bye` announces shutdown. Reference reducer: `sim/bridge/client-state.js`.

**Grid layers** (`fields`, `layers`): `{ w, h, enc, offset, scale, min, max, data }`, row 0 = north,
column 0 = 180° W, `value = offset + scale · sample`; `enc` is `u8`, `u16le` (base64) or `const`
(`value` only).

## Local scene

What a renderer needs to show one place now. Positions are km east and north of the origin and
metres above sea level.

```json
{ "kind": "local-scene", "sceneVersion": 1, "tick": 3,
  "disclaimer": { "hu": "Fiktív szimuláció", "en": "Fictional simulation" },
  "time": { "date": "2030-01-01T03:00:00.000Z", "sunLocal": { "elevationDeg": -28.65, "azimuthDeg": 101.28, "localSolarHour": 4.614 } },
  "origin": { "lat": 30.4, "lon": 25.06, "radiusKm": 375, "nearestCity": { "id": 6, "name": "Betaburg", "distKm": 51.8 }, "offshore": false },
  "terrain": { "ref": "d374…:33", "n": 33, "path": "/v1/terrain?lat=30.4&lon=25.06&radius=375&samples=33" },
  "weather": { "tempC": 0, "precipMmDay": 0, "windMs": 0, "windFromDeg": 0, "cloudCoverHint": 0.15 },
  "sky": { "sunlight": 1, "smoke": 0, "ashAir": 0, "ashMm": 0, "kp": 1, "aurora": 0 },
  "ground": { "floodM": 0.8551, "fire": 0, "burned": 0, "shakeMmi": 0, "contam": 0 },
  "focusEventId": 1,
  "cities": [ { "id": 6, "name": "Betaburg", "eastKm": 51.79, "northKm": 0, "pop": 7000000, "damage": 0, "power": 1, "floodM": 0.8551 } ],
  "events": [ { "id": 1, "type": "flood", "eastKm": 0, "northKm": 0,
                "effects": { "kind": "flood", "intensity": 0.018, "phaseWeight": 0.1, "ageTicks": 2, "distKm": 0, "bearingDeg": 0,
                             "values": { "depthM": 1, "waterM": 0.8551, "flowSpeedMs": 0.7241, "areaKm2": 47124, "rainMmH": 0 } } } ],
  "cameras": [ { "mode": "satellite", "pos": [0, -24.75, 825000], "lookAt": [0, 0, 0], "focalLengthMm": 35, "move": "push_in" } ] }
```

`terrain.ref` changes only when the ground does: load the patch again only then. `cameras` has one
rig for each of `satellite aerial street radar news free`.

`effects.values` by kind (all numbers; 0 / 1 for yes / no):

| kind | values |
|---|---|
| earthquake | magnitude, depthKm, mmi, mmiSimulated (0 = estimated from distance), pgaG, shaking, strongMotionS, pWaveDelayS, sWaveDelayS |
| tsunami | sourceAmplitudeM, maxRunupM, waterM, flowSpeedMs, waveSpeedMs, frontRadiusKm |
| flood | depthM, waterM, flowSpeedMs, areaKm2, rainMmH |
| cyclone | category, maxWindMs, pressureHpa, galeRadiusKm, eyewallRadiusKm, localWindMs, localWindFromDeg, rotation (+1 anticlockwise), insideEye, headingDeg, rainMmH, surgeM |
| volcano | vei, plumeKm, eruptionRateM3s, erupting, driftToDeg, driftMs, ashAir, ashMm |
| wildfire | areaKm2, perimeterKm, burning, burned, smoke, windMs, spreadToDeg |

Further kinds are listed in `sim/bridge/effects.js`. Simulated: everything read from the state.
Derived for rendering by textbook formulas: peak acceleration, wave delays, strong-motion duration,
flow speeds, local cyclone wind, plume drift, `cloudCoverHint`.

## Scene files

`/v1/cinematic` and `tools/cli.js export-scene` write a self-contained film of one event
(`format: "earth-catastrophe-scene"`, `version: 1`). Main parts:

- `origin`, `terrain` (`n × n` `elevationM` and `land`, row 0 = north edge), `cities`, `event`;
- `track`: arrays over `track.ticks`: `sun`, `event` (phase, position, severity, impact),
  `effects { kind, intensity[], values }`, `cities { id: { damage[], power[], floodM[], … } }`,
  `fields { name: { centre[], mean[], max[] } }`, `wind`, `globals`;
- `shots`: camera shots without gaps: `kind`, `fromTick`, `toTick`, `keys [{ tick, pos, lookAt }]`, `lens`;
- `related` (other events nearby, with the frames in which they are active), `moments`, `playback`.

Place, unless given: earthquakes, tsunamis and cyclones are filmed at the worst-hit city, everything
else at the event, widened to include that city when it is near.

The world grid has 1° cells (about 110 km). Terrain is interpolated from it, raised to the known
elevation under cities (scenes up to 400 km) and given a cone at catalogued volcanoes.
`terrain.detail` gives scales for invented small relief. It is not a survey of the real landscape.

## Determinism

The same save, event and options give a byte-identical scene file: the scene is made by
re-simulating from the start with the logged commands, and the re-simulation is checked against the
hash of the save. If it does not match (other modules or world data), the answer is 409
`history_not_reproducible`, never a wrong film. Speed, number of clients, polling and streaming do
not influence the simulation. `sim/bridge` obeys the same maths rules as the rest of `sim/`.

## Errors and access

Errors have an HTTP status and `{ "kind": "error", "error": "future_tick", "message": "…" }`:
400 `bad_parameter bad_place bad_tick bad_save invalid_json cannot_start`, 403 `forbidden read_only`,
404 `not_found no_event no_place`, 405 `method_not_allowed`,
409 `future_tick window_in_future history_not_reproducible fixed_game`, 413 `body_too_large`,
503 `server_closing`.

The server binds to loopback addresses only and refuses to start on others. Requests with an
`Origin` header, a foreign `Host` or a cross-site `Sec-Fetch-Site` are answered with 403, so no web
page can read or steer it. There is no other authentication: any program on the machine may connect.

Tests: `node --disable-warning=ExperimentalWarning --test "tests/bridge/*.test.js"`.
