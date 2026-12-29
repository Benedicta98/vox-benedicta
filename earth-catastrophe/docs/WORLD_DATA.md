# World data pack — format contract

The simulation never reads raw geodata. A build pipeline (`tools/geodata/`) downloads
open datasets, caches them under `tools/geodata/.cache/` (git-ignored), and writes a
compact, versioned **data pack**. The pack is committed, so the game runs offline.

Two consumers, two outputs:

| Output | Consumer | Contents |
|---|---|---|
| `data/world/world.json` | simulation core (Node + browser) | real-world facts the model needs |
| `app/assets/**` | rendering layer only | textures, border geometry, hi-res relief |

Every dataset must be registered in `tools/geodata/gd/sources.py` (`DATASETS`; a build with an
unregistered download stops) and listed in `docs/ADATFORRASOK.md` (Hungarian) with URL, licence,
version/vintage and retrieval date. `data/world/world.meta.json` carries the same register plus
the observation year of every indicator value. Only public-domain or permissively licensed (CC0, CC BY, ODbL, ISC, MIT)
sources are allowed; nothing that needs a paid account.

## 1. `data/world/world.json`

```jsonc
{
  "format": "earth-catastrophe-world",
  "version": 1,
  "generatedAt": "2026-12-28",            // date only; never used by the simulation
  "grid": {
    "w": 360, "h": 180, "cellDeg": 1,
    // Row-major. Row 0 is the northernmost row (cell centre lat = +89.5),
    // column 0 is the westernmost (cell centre lon = -179.5).
    "layers": {
      "elevation":  { "dtype": "int16",  "data": "<base64>" }, // metres, mean of cell; negative = sea floor depth
      "elevMax":    { "dtype": "int16",  "data": "<base64>" }, // max elevation inside the cell (metres)
      "ruggedness": { "dtype": "uint8",  "data": "<base64>" }, // 0..255, std-dev of hi-res elevation inside the cell, 255 = >=1500 m
      "landFrac":   { "dtype": "uint8",  "data": "<base64>" }, // 0..255 fraction of the cell that is land
      "country":    { "dtype": "int16",  "data": "<base64>" }, // index into countries[], -1 = none/ocean (majority owner of land in cell)
      "plate":      { "dtype": "uint8",  "data": "<base64>" }, // index into plates[], 255 = unknown
      "boundaryDistKm": { "dtype": "uint16", "data": "<base64>" }, // distance to nearest plate boundary, km (capped 65535)
      "boundaryType":   { "dtype": "uint8",  "data": "<base64>" }, // class of that nearest boundary: 0 none,1 subduction,2 collision(convergent continental),3 spreading ridge/rift (divergent),4 transform
      "coastDistKm":    { "dtype": "uint16", "data": "<base64>" }  // distance to nearest coastline (0 on coastal cells), for land and sea cells alike
    }
  },
  "countries": [
    {
      "id": 0,                       // == array index
      "iso3": "HUN", "iso2": "HU",
      "name": "Hungary", "nameHu": "Magyarország",
      "continent": "Europe", "subregion": "Eastern Europe",
      "lat": 47.2, "lon": 19.4,      // label point
      "areaKm2": 93030,
      "pop": 9770000, "popYear": 2019,
      "gdpUsd": 163469000000, "gdpYear": 2019,
      "incomeGroup": 1,              // 1 high, 2 upper-middle, 3 lower-middle, 4 low
      "bedsPer1000": 6.8,            // hospital beds / 1000 people (never null; gaps are filled and flagged in "estimated")
      "physiciansPer1000": 3.3,
      "urbanPct": 71.6,
      "electricityAccessPct": 100,
      "internetPct": 84,
      "airPassengers": 31226848,     // carried per year
      "agriGdpPct": 3.4,
      "tradeGdpPct": 160,
      "lifeExpectancy": 76,
      "estimated": ["physiciansPer1000"], // names of the fields above that were imputed
      "neighbors": [12, 47],         // ids sharing a land border
      "capitalCity": 123,            // index into cities[] or -1
      // optional: the capital when it is not in cities[] (small territories; Burundi, whose
      // capitalCity is still the former capital Bujumbura)
      "capitalPlace": { "name": "Tórshavn", "nameHu": "Tórshavn", "lat": 62.03, "lon": -6.82 }
    }
  ],
  "cities": [
    { "id": 0, "name": "Tokyo", "nameHu": "Tokió", "country": 85, "lat": 35.685, "lon": 139.751,
      "pop": 35676000, "capital": true, "coastal": true, "elev": 40, "admin1": "Tokyo",
      "seaOpen": 0.02 }              // 0..1, two decimals: exposure to the open sea, 0 if not coastal
  ],
  "plates": [ { "id": 0, "code": "PA", "name": "Pacific" } ],
  "plateBoundaries": [
    // polylines, decimated to <= ~0.5 deg vertex spacing
    { "type": 1, "plates": [0, 3], "points": [[lat, lon], [lat, lon]] }
  ],
  "volcanoes": [
    { "id": 0, "name": "Etna", "lat": 37.75, "lon": 15.0, "elev": 3357, "country": 80, "kind": "stratovolcano" }
  ],
  "airports": [ { "id": 0, "iata": "BUD", "name": "Budapest", "lat": 47.43, "lon": 19.26, "city": 55, "rank": 3, "country": 80 } ],
  "ports":    [ { "id": 0, "name": "Rotterdam", "lat": 51.95, "lon": 4.14, "city": 77, "rank": 1, "country": 150 } ],
  "powerPlants": [ { "id": 0, "name": "Paks", "lat": 46.57, "lon": 18.85, "country": 80, "fuel": "nuclear", "mw": 2000 } ],
  "countryEnergyMix": { "HUN": { "nuclear": 0.4, "gas": 0.3 } },   // share of installed MW by fuel, from the plant database
  "rivers": [ { "name": "Danube", "nameHu": "Duna", "rank": 1, "points": [[lat, lon], ...] } ]  // major rivers only, decimated
}
```

Rules:

* `id` always equals the array index; cross references are indices.
* Countries: every sovereign state and inhabited territory in the source (≈ 240 entries
  at 1:50m). Small states that own no grid cell still exist as country entities.
* Cities: all populated places with `pop >= 300 000`, plus every national capital, plus
  enough of the next-largest places per country so that each country with `pop >= 1 M` has
  at least 2 cities. Target 1 200 – 2 000 cities. Sorted by descending population.
  Populations are city agglomerations of about 2010 (the source has nothing newer).
  `coastal` = within 25 km of a coastline. `elev` from the relief model (metres, >= 0).
* Sum of a country's listed city populations must not exceed its `pop` (scale down
  agglomeration figures if needed and note it).
* Indicator values: World Bank (observed in 2000 or later) → CIA World Factbook (same limit) →
  World Bank 1990–1999 for beds, physicians and agriculture → subregion / income-group / world
  median. The last two steps list the field name in `estimated`. A listed observation can still
  be old (2000–2014): see `indicatorYears` in `world.meta.json`.
* The number and the order of countries and cities are frozen: saved games and other modules
  refer to them by index. A capital that would need a new city goes to `capitalPlace`.
* `capitalCity` is the official or executive seat where a country has several (Pretoria,
  Dodoma, Naypyidaw, Yamoussoukro, Porto-Novo, Ramallah).
* `airports[].city` / `ports[].city`: the city the facility is named after (≤ 30 km), else the
  domestic city with the largest pop / (distance + 5 km)² within 60 km / 40 km, else -1. The
  city is always in the facility's `country` (-1 = more than 110 km from any land).
  `iata` is "" when the source has no valid IATA code.
* `cities[].seaOpen`: share of 120 rays (every 3°) from the city's nearest sea point that meet
  no land between 10 km and 400 km, on a 0.05° land mask (Natural Earth 1:50m; single-pixel
  islands count as water, lakes as land, the Caspian as sea). A straight open coast gives at
  most about 0.5; islands within 400 km count as obstacles (Miami 0.15 because of the Bahamas
  and Cuba, Honolulu 0.38).
* No `NaN`/`Infinity`, no `undefined`; unknown strings are `""`.
* Longitudes are in [-180, 180), latitudes in [-90, 90].

## 2. Rendering assets (`app/assets/`)

| File | Purpose |
|---|---|
| `relief_4096x2048.png` | equirectangular elevation, 16 bit packed into R (high byte) and G (low byte) as `elev + 11000` metres; B = land mask (255 land) |
| `earth_day.jpg` | equirectangular day colour map (≥ 4096×2048) — real imagery if licence allows, otherwise generated from the relief (hypsometric + bathymetric tint) |
| `earth_night.jpg` | equirectangular night-lights map (real imagery or generated from city populations) |
| `borders_110m.json`, `borders_50m.json` | country boundary polylines: `{ "lines": [[lat,lon,lat,lon,...], ...] }`, coordinates rounded to 3 decimals |
| `coast_50m.json` | coastline polylines, same structure |
| `admin1_lines.json` | first-level province boundary polylines (optional, loaded when zoomed in) |
| `lakes.json`, `rivers.json` | polygons / polylines for display |
| `countries_50m.json` | per-country simplified polygons for picking & choropleths: `{ "countries": [{ "id": 0, "polygons": [[[lat,lon],...ring], ...] }] }` |

All assets together should stay under ~25 MB.

## 3. Building and checking

```
npm run geodata                                              # full rebuild (cached downloads)
python3 tools/geodata/build_world.py --offline --out DIR     # dry run into DIR/world, DIR/assets
python3 tools/geodata/validate_world.py [--out DIR]          # format, plausibility, provenance
node --test "tests/world/*.test.js"                          # independent facts
EC_WORLD_PACK=DIR/world/world.json node --test "tests/world/*.test.js"
```

Files are replaced atomically. The same cache gives byte-identical output. `--extended-volcanoes`
adds volcanoes that Wikidata types only as islands or calderas (Santorini, Campi Flegrei,
Stromboli ...) but changes their number and ids, so the published pack does not use it.
