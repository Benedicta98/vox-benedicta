// The shared world state ("blackboard").
//
// Modules couple to each other ONLY through this state, through events (`sim.events`,
// `sim.spawn`) and through signals. Each column / field has exactly one owning module that
// may write it freely; every other module reads it, or changes it through the owner's API
// (for example `sim.impact.*`). Module-private data lives in `state.modules[moduleId]`.
//
// Adding a column here is a save-format change: bump SAVE_VERSION in save.js and add a migration.

/**
 * Per-city dynamic columns (struct of arrays, index = city id).
 * init: number, or (world, cityIndex) => number
 */
export const CITY_COLUMNS = {
  pop:       { dtype: 'float64', init: (w, i) => w.cities[i].pop, owner: 'core.impact', doc: 'People alive who belong to the city (includes evacuated and displaced).' },
  deaths:    { dtype: 'float64', init: 0, owner: 'core.impact', doc: 'Cumulative deaths from hazards (not epidemics).' },
  injured:   { dtype: 'float32', init: 0, owner: 'core.impact (adds) / health.system (treats)', doc: 'Injured people currently needing care.' },
  displaced: { dtype: 'float32', init: 0, owner: 'core.impact (adds) / society.recovery (rehouses)', doc: 'People whose homes are unusable.' },
  evacuated: { dtype: 'float32', init: 0, owner: 'crisis.response', doc: 'People temporarily moved out of harm; not exposed to hazards.' },
  alert:     { dtype: 'uint8',   init: 0, owner: 'crisis.response', doc: 'Public warning level: 0 none, 1 advisory, 2 warning, 3 evacuation order.' },
  damage:    { dtype: 'float32', init: 0, owner: 'core.impact (adds) / society.recovery (rebuilds)', doc: 'Building stock damage ratio 0..1.' },
  lastEvent: { dtype: 'int32',   init: -1, owner: 'core.impact', doc: 'Id of the event that most recently damaged the city (for attributing knock-on failures), -1 if none.' },
  // Physical integrity of infrastructure systems, 0..1 (1 = intact). Hazards reduce it, repair restores it.
  powerInt:     { dtype: 'float32', init: 1, owner: 'core.impact (damages) / infrastructure.grid (repairs)', doc: 'Power network integrity.' },
  commsInt:     { dtype: 'float32', init: 1, owner: 'core.impact / infrastructure.grid', doc: 'Communication network integrity.' },
  waterInt:     { dtype: 'float32', init: 1, owner: 'core.impact / infrastructure.grid', doc: 'Water & sanitation integrity.' },
  transportInt: { dtype: 'float32', init: 1, owner: 'core.impact / infrastructure.grid', doc: 'Transport network integrity.' },
  healthInt:    { dtype: 'float32', init: 1, owner: 'core.impact / infrastructure.grid', doc: 'Hospital facility integrity.' },
  // Delivered service level 0..1 = integrity combined with dependencies (no power → no water pumps …).
  power:     { dtype: 'float32', init: 1, owner: 'infrastructure.grid', doc: 'Electricity service level.' },
  comms:     { dtype: 'float32', init: 1, owner: 'infrastructure.grid', doc: 'Communications service level.' },
  water:     { dtype: 'float32', init: 1, owner: 'infrastructure.grid', doc: 'Water & sanitation service level.' },
  transport: { dtype: 'float32', init: 1, owner: 'infrastructure.grid', doc: 'Transport service level.' },
  health:    { dtype: 'float32', init: 1, owner: 'infrastructure.grid', doc: 'Hospital functionality (facilities × power × water × access).' },
};

/** Per-country dynamic columns (index = country id). */
export const COUNTRY_COLUMNS = {
  pop:        { dtype: 'float64', init: (w, i) => w.countries[i].pop, owner: 'core.impact / epidemic.core', doc: 'People alive.' },
  deaths:     { dtype: 'float64', init: 0, owner: 'core.impact', doc: 'Cumulative hazard deaths (all non-epidemic causes).' },
  deathsEpi:  { dtype: 'float64', init: 0, owner: 'epidemic.core', doc: 'Cumulative epidemic deaths.' },
  injured:    { dtype: 'float32', init: 0, owner: 'core.impact / health.system', doc: 'Injured currently needing care (cities + rural).' },
  displaced:  { dtype: 'float32', init: 0, owner: 'core.impact / society.recovery', doc: 'Displaced people (cities + rural).' },
  lossUsd:    { dtype: 'float64', init: 0, owner: 'core.impact', doc: 'Cumulative direct physical damage, USD.' },
  // Population-weighted service aggregates 0..1
  power:      { dtype: 'float32', init: 1, owner: 'infrastructure.grid', doc: 'National electricity service level.' },
  comms:      { dtype: 'float32', init: 1, owner: 'infrastructure.grid', doc: 'National communications service level.' },
  water:      { dtype: 'float32', init: 1, owner: 'infrastructure.grid', doc: 'National water & sanitation service level.' },
  transport:  { dtype: 'float32', init: 1, owner: 'infrastructure.grid', doc: 'National surface transport service level.' },
  health:     { dtype: 'float32', init: 1, owner: 'infrastructure.grid', doc: 'National hospital functionality.' },
  airTraffic: { dtype: 'float32', init: 1, owner: 'infrastructure.transport', doc: 'Aviation operations level 0..1.' },
  trade:      { dtype: 'float32', init: 1, owner: 'society.economy', doc: 'Supply-chain throughput 0..1 (imports/exports actually flowing).' },
  // Economy & society
  gdp:        { dtype: 'float64', init: (w, i) => w.countries[i].gdpUsd, owner: 'society.economy', doc: 'Current annualised output, USD.' },
  gdpPot:     { dtype: 'float64', init: (w, i) => w.countries[i].gdpUsd, owner: 'society.economy', doc: 'Potential (undisturbed) output, USD.' },
  labor:      { dtype: 'float32', init: 1, owner: 'society.economy', doc: 'Available workforce 0..1.' },
  agri:       { dtype: 'float32', init: 1, owner: 'society.economy', doc: 'Agricultural output index (1 = normal harvest).' },
  food:       { dtype: 'float32', init: 1, owner: 'society.economy', doc: 'Food security 0..1.' },
  stability:  { dtype: 'float32', init: (w, i) => 0.55 + 0.4 * w.resilience[i], owner: 'society.economy', doc: 'Social stability 0..1.' },
  trust:      { dtype: 'float32', init: 0.6, owner: 'society.economy', doc: 'Public trust in authorities 0..1 (drives compliance with warnings and measures).' },
  budget:     { dtype: 'float64', init: (w, i) => w.countries[i].gdpUsd * 0.01, owner: 'crisis.response', doc: 'Emergency funds available, USD.' },
  aid:        { dtype: 'float64', init: 0, owner: 'crisis.response', doc: 'Cumulative international aid received, USD.' },
  // Health & epidemic summary (details live in the epidemic module's private state)
  hospCap:    { dtype: 'float32', init: (w, i) => w.countries[i].pop * w.countries[i].bedsPer1000 / 1000, owner: 'health.system', doc: 'Usable hospital beds right now.' },
  hospLoad:   { dtype: 'float32', init: 0, owner: 'health.system', doc: 'Beds needed right now (injured + epidemic patients + baseline).' },
  epiPrev:    { dtype: 'float32', init: 0, owner: 'epidemic.core', doc: 'Currently infectious fraction of the population, all pathogens.' },
  epiCases:   { dtype: 'float64', init: 0, owner: 'epidemic.core', doc: 'Cumulative infections.' },
  immunity:   { dtype: 'float32', init: 0, owner: 'epidemic.core', doc: 'Immune fraction against the dominant pathogen.' },
  vaccinated: { dtype: 'float32', init: 0, owner: 'epidemic.core', doc: 'Vaccinated fraction (dominant pathogen).' },
  npi:        { dtype: 'float32', init: 0, owner: 'epidemic.policy', doc: 'Stringency of public-health measures 0..1.' },
  travel:     { dtype: 'float32', init: 1, owner: 'epidemic.policy', doc: 'International travel openness 0..1.' },
};

/** Dynamic grid fields (Float32, one value per grid cell). */
export const GRID_FIELDS = {
  temp:       { init: 0, owner: 'atmosphere.climate', doc: 'Surface air temperature, daily mean, °C (sea-surface temperature over ocean).' },
  tempAnom:   { init: 0, owner: 'atmosphere.climate', doc: 'Temperature anomaly vs the seasonal normal, °C.' },
  precip:     { init: 0, owner: 'atmosphere.climate', doc: 'Precipitation rate, mm/day.' },
  windU:      { init: 0, owner: 'atmosphere.climate', doc: 'Eastward wind, m/s (lower-troposphere steering flow).' },
  windV:      { init: 0, owner: 'atmosphere.climate', doc: 'Northward wind, m/s.' },
  soil:       { init: 0.5, owner: 'atmosphere.climate', doc: 'Soil moisture 0..1 (land).' },
  snow:       { init: 0, owner: 'atmosphere.climate', doc: 'Snow depth, cm.' },
  flood:      { init: 0, owner: 'atmosphere.flood (+ geology.tsunami, atmosphere.cyclone surge)', doc: 'Standing flood water depth, m.' },
  fire:       { init: 0, owner: 'atmosphere.wildfire', doc: 'Fraction of the cell burning now 0..1.' },
  burned:     { init: 0, owner: 'atmosphere.wildfire', doc: 'Burnt fraction 0..1 (regrows slowly).' },
  smoke:      { init: 0, owner: 'atmosphere.wildfire', doc: 'Smoke concentration index 0..1.' },
  ash:        { init: 0, owner: 'geology.volcano', doc: 'Deposited volcanic ash, mm.' },
  ashAir:     { init: 0, owner: 'geology.volcano', doc: 'Airborne ash concentration index 0..1 (grounds aviation above ~0.2).' },
  cropStress: { init: 0, owner: 'atmosphere.drought (+ others add)', doc: 'Accumulated crop stress this season 0..1.' },
  contam:     { init: 0, owner: 'infrastructure.industry', doc: 'Chemical / radiological contamination index 0..1.' },
  shake:      { init: 0, owner: 'geology.earthquake', doc: 'Strongest recent ground shaking (MMI), fades over days; display only.' },
};

/** Planet-wide scalars. */
export const GLOBALS = {
  globalTempAnom:  { init: 0, owner: 'atmosphere.climate', doc: 'Global mean temperature anomaly vs the start of the run, °C.' },
  ghgForcing:      { init: 0, owner: 'atmosphere.climate', doc: 'Long-term greenhouse warming trend applied so far, °C.' },
  aerosolCooling:  { init: 0, owner: 'atmosphere.climate (volcano and impact modules add to it directly)', doc: 'Stratospheric aerosol / dust cooling, °C (positive = colder).' },
  sunlight:        { init: 1, owner: 'atmosphere.climate', doc: 'Fraction of normal sunlight reaching the surface.' },
  ozoneLoss:       { init: 0, owner: 'cosmic.astro', doc: 'Ozone layer depletion 0..1.' },
  kp:              { init: 1, owner: 'cosmic.solar', doc: 'Planetary geomagnetic index 0..9.' },
  seaLevelM:       { init: 0, owner: 'atmosphere.climate', doc: 'Global mean sea-level change, m.' },
  foodPriceIndex:  { init: 1, owner: 'society.economy', doc: 'World food price index (1 = normal).' },
  tradeIndex:      { init: 1, owner: 'society.economy', doc: 'World trade volume index (1 = normal).' },
  airTrafficIndex: { init: 1, owner: 'infrastructure.transport', doc: 'World aviation activity (1 = normal).' },
};

export const INFRA_SYSTEMS = ['power', 'comms', 'water', 'transport', 'health'];
