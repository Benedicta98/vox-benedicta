// Catalogue of event types — the contract between hazard modules, the cascade logic,
// the news desk, the assistant and the UI.
//
// * A module that owns a type implements `spawn(sim, st, params, opts)` accepting exactly
//   the `params` documented here (all optional; missing values are drawn by the module
//   from its random stream or derived from the location).
// * Other modules trigger cascades with `sim.spawn(type, params, { cause: parentEvent })`.
// * The sandbox toolbox builds its forms from `params` (label, range, default).
// * `params` stored on the event (`event.params`) always use these names and units, so the
//   news desk and the UI can read them without knowing the module.
//
// Every event also has: lat, lon (reference point), startTick, phase, severity (0..1),
// impact totals and a causal parent (see events.js).

const num = (hu, en, unit, min, max, def, extra = {}) => ({ kind: 'number', label: { hu, en }, unit, min, max, default: def, ...extra });
const choice = (hu, en, options, def) => ({ kind: 'enum', label: { hu, en }, options, default: def });
const flag = (hu, en, def = false) => ({ kind: 'bool', label: { hu, en }, default: def });
const text = (hu, en) => ({ kind: 'string', label: { hu, en }, default: '' });

export const CATEGORIES = {
  geological:     { label: { hu: 'Geológiai', en: 'Geological' }, color: '#e0703a' },
  atmospheric:    { label: { hu: 'Légköri és éghajlati', en: 'Atmospheric & climate' }, color: '#4aa8e0' },
  cosmic:         { label: { hu: 'Kozmikus', en: 'Cosmic' }, color: '#b58cf0' },
  infrastructure: { label: { hu: 'Infrastrukturális', en: 'Infrastructure' }, color: '#e8c84a' },
  epidemic:       { label: { hu: 'Járványügyi', en: 'Epidemic' }, color: '#5fd0a0' },
  societal:       { label: { hu: 'Társadalmi és gazdasági', en: 'Societal & economic' }, color: '#e06a8a' },
};

/**
 * Life-cycle phases, in order. Not every type uses every phase.
 *  forecast  – the hazard is anticipated or on its way (cyclone forming, tsunami crossing an ocean, CME in transit)
 *  onset     – it has begun and is intensifying
 *  peak      – at or near maximum intensity
 *  decay     – weakening / receding
 *  recovery  – the physical hazard is over; damage is being repaired
 *  ended     – archived
 */
export const PHASES = ['forecast', 'onset', 'peak', 'decay', 'recovery', 'ended'];

export const EVENT_TYPES = {
  // ------------------------------------------------------------------ geological
  earthquake: {
    category: 'geological', module: 'geology.earthquake', icon: 'quake',
    label: { hu: 'Földrengés', en: 'Earthquake' },
    sandbox: true, recoveryMaxDays: 1500,
    params: {
      magnitude: num('Magnitúdó', 'Magnitude', 'Mw', 4, 9.6, 7),
      depthKm: num('Fészekmélység', 'Focal depth', 'km', 3, 650, 15),
      faultType: choice('Vetőtípus', 'Fault type', ['thrust', 'normal', 'strike-slip'], 'thrust'),
      aftershockOf: { kind: 'eventId', label: { hu: 'Főrengés', en: 'Mainshock' }, sandbox: false }, // set on aftershocks
      // Optional rupture geometry for reconstructions; derived from magnitude and the plate boundary if omitted.
      ruptureKm: { kind: 'number', label: { hu: 'Törés hossza', en: 'Rupture length' }, unit: 'km', min: 5, max: 1600, sandbox: false },
      strikeDeg: { kind: 'number', label: { hu: 'Törés csapásiránya', en: 'Rupture strike' }, unit: '°', min: 0, max: 360, sandbox: false },
      ruptureShare: { kind: 'number', label: { hu: 'A törés csapásirányba eső része', en: 'Share of the rupture along strike' }, min: 0, max: 1, sandbox: false },
      submarine: { kind: 'bool', label: { hu: 'Tenger alatti', en: 'Submarine' }, derived: true },   // derived from the location
      maxMmi: { kind: 'number', label: { hu: 'Legnagyobb intenzitás', en: 'Maximum intensity' }, unit: 'MMI', derived: true },
    },
  },
  volcanic_eruption: {
    category: 'geological', module: 'geology.volcano', icon: 'volcano',
    label: { hu: 'Vulkánkitörés', en: 'Volcanic eruption' },
    sandbox: true, recoveryMaxDays: 1500,
    params: {
      vei: num('Kitörési index', 'Explosivity index', 'VEI', 1, 8, 4, { step: 1 }),
      volcanoId: { kind: 'volcanoId', label: { hu: 'Vulkán', en: 'Volcano' } },                     // nearest known volcano if omitted
      volcanoName: { kind: 'string', label: { hu: 'Vulkán neve', en: 'Volcano name' }, derived: true },
      durationDays: num('Időtartam', 'Duration', 'd', 1, 400, 20),
      unrestDays: num('Előjelek ideje a kitörés előtt', 'Unrest before the eruption', 'd', 0, 120, 0),
      plumeKm: { kind: 'number', label: { hu: 'Kitörési felhő magassága', en: 'Plume height' }, unit: 'km', derived: true },
    },
  },
  tsunami: {
    category: 'geological', module: 'geology.tsunami', icon: 'tsunami',
    label: { hu: 'Szökőár', en: 'Tsunami' },
    sandbox: true, recoveryMaxDays: 1200,
    params: {
      sourceAmplitudeM: num('Kezdeti hullámmagasság', 'Source amplitude', 'm', 0.2, 300, 5),
      source: choice('Kiváltó ok', 'Source', ['earthquake', 'landslide', 'volcano', 'impact'], 'earthquake'),
      maxRunupM: { kind: 'number', label: { hu: 'Legnagyobb partra futási magasság', en: 'Maximum run-up' }, unit: 'm', derived: true },
      coastsHit: { kind: 'number', label: { hu: 'Elért partszakaszok', en: 'Coastal cells reached' }, derived: true },
    },
  },
  landslide: {
    category: 'geological', module: 'geology.landslide', icon: 'landslide',
    label: { hu: 'Földcsuszamlás', en: 'Landslide' },
    sandbox: true, recoveryMaxDays: 400,
    params: {
      volumeMm3: num('Térfogat', 'Volume', 'million m³', 0.01, 5000, 5),
      trigger: choice('Kiváltó ok', 'Trigger', ['rain', 'earthquake', 'volcano', 'thaw'], 'rain'),
    },
  },
  subsidence: {
    category: 'geological', module: 'geology.landslide', icon: 'subsidence',
    label: { hu: 'Talajsüllyedés', en: 'Ground subsidence' },
    sandbox: true, recoveryMaxDays: 900,
    params: {
      areaKm2: num('Érintett terület', 'Affected area', 'km²', 0.01, 5000, 2),
      dropM: num('Süllyedés mértéke', 'Vertical drop', 'm', 0.1, 60, 3),
      trigger: choice('Kiváltó ok', 'Trigger', ['groundwater', 'mining', 'karst', 'earthquake'], 'groundwater'),
    },
  },

  // ------------------------------------------------------------------ atmospheric & climate
  tropical_cyclone: {
    category: 'atmospheric', module: 'atmosphere.cyclone', icon: 'cyclone',
    label: { hu: 'Trópusi ciklon', en: 'Tropical cyclone' },
    sandbox: true, recoveryMaxDays: 900,
    params: {
      category: num('Kategória', 'Category', 'Saffir–Simpson', 0, 5, 3, { step: 1 }),   // 0 = tropical storm; updated as the storm evolves
      maxWindMs: { kind: 'number', label: { hu: 'Legnagyobb tartós szél', en: 'Maximum sustained wind' }, unit: 'm/s', derived: true },
      pressureHpa: { kind: 'number', label: { hu: 'Legalacsonyabb légnyomás', en: 'Minimum pressure' }, unit: 'hPa', derived: true },
      radiusKm: { kind: 'number', label: { hu: 'Viharos szél sugara', en: 'Gale radius' }, unit: 'km', derived: true },
      headingDeg: num('Haladási irány', 'Heading', '°', 0, 360, 300),
      // Optional: size of the wind field relative to a typical storm of that strength (drawn at random if omitted).
      sizeFactor: { kind: 'number', label: { hu: 'Méret a szokásoshoz képest', en: 'Size relative to typical' }, min: 0.6, max: 2, sandbox: false },
      name: text('Név', 'Name'),
      landfalls: { kind: 'number', label: { hu: 'Partot érések', en: 'Landfalls' }, derived: true },
    },
  },
  tornado_outbreak: {
    category: 'atmospheric', module: 'atmosphere.convective', icon: 'tornado',
    label: { hu: 'Tornádó', en: 'Tornado outbreak' },
    sandbox: true, recoveryMaxDays: 500,
    params: {
      maxEf: num('Legerősebb tornádó', 'Strongest tornado', 'EF', 0, 5, 3, { step: 1 }),
      count: num('Tornádók száma', 'Number of tornadoes', '', 1, 150, 6, { step: 1 }),
    },
  },
  thunderstorm: {
    category: 'atmospheric', module: 'atmosphere.convective', icon: 'storm',
    label: { hu: 'Heves zivatarrendszer', en: 'Severe thunderstorm complex' },
    sandbox: true, recoveryMaxDays: 120,
    params: {
      gustMs: num('Széllökés', 'Peak gust', 'm/s', 15, 70, 32),
      hailCm: num('Jégméret', 'Hail size', 'cm', 0, 15, 3),
      rainMmH: num('Csapadékintenzitás', 'Rain rate', 'mm/h', 5, 200, 50),
      radiusKm: num('Kiterjedés', 'Extent', 'km', 20, 600, 150),
      strikes: { kind: 'number', label: { hu: 'Villámcsapások száma', en: 'Lightning strikes' }, derived: true },
    },
  },
  lightning_strike: {
    category: 'atmospheric', module: 'atmosphere.convective', icon: 'lightning',
    label: { hu: 'Villámcsapás', en: 'Lightning strike' },
    sandbox: true, recoveryMaxDays: 30,
    params: {
      effect: choice('Következmény', 'Effect', ['ignition', 'outage', 'casualty'], 'ignition'),
    },
  },
  heatwave: {
    category: 'atmospheric', module: 'atmosphere.extremes', icon: 'heat',
    label: { hu: 'Hőhullám', en: 'Heatwave' },
    sandbox: true, recoveryMaxDays: 60,
    params: {
      peakAnomC: num('Csúcs hőmérsékleti eltérés', 'Peak temperature anomaly', '°C', 3, 20, 9),
      durationDays: num('Időtartam', 'Duration', 'd', 3, 90, 12),
      radiusKm: num('Kiterjedés', 'Extent', 'km', 200, 3000, 900),
      peakTempC: { kind: 'number', label: { hu: 'Legmagasabb napi középhőmérséklet', en: 'Highest daily mean temperature' }, unit: '°C', derived: true },
    },
  },
  cold_wave: {
    category: 'atmospheric', module: 'atmosphere.extremes', icon: 'cold',
    label: { hu: 'Extrém hideg', en: 'Cold wave' },
    sandbox: true, recoveryMaxDays: 60,
    params: {
      peakAnomC: num('Csúcs hőmérsékleti eltérés', 'Peak temperature anomaly', '°C', -30, -3, -12),
      durationDays: num('Időtartam', 'Duration', 'd', 3, 60, 10),
      radiusKm: num('Kiterjedés', 'Extent', 'km', 200, 3000, 1000),
      minTempC: { kind: 'number', label: { hu: 'Legalacsonyabb napi középhőmérséklet', en: 'Lowest daily mean temperature' }, unit: '°C', derived: true },
    },
  },
  blizzard: {
    category: 'atmospheric', module: 'atmosphere.extremes', icon: 'snow',
    label: { hu: 'Hóvihar', en: 'Blizzard' },
    sandbox: true, recoveryMaxDays: 60,
    params: {
      snowCm: num('Hómennyiség', 'Snowfall', 'cm', 10, 250, 60),
      windMs: num('Szélsebesség', 'Wind speed', 'm/s', 10, 45, 22),
      durationDays: num('Időtartam', 'Duration', 'd', 1, 10, 3),
      radiusKm: num('Kiterjedés', 'Extent', 'km', 100, 1500, 500),
    },
  },
  drought: {
    category: 'atmospheric', module: 'atmosphere.drought', icon: 'drought',
    label: { hu: 'Aszály', en: 'Drought' },
    sandbox: true, recoveryMaxDays: 700,
    params: {
      intensity: num('Erősség', 'Intensity', '0–1', 0.2, 1, 0.7),      // fraction of normal rainfall withheld
      durationDays: num('Időtartam', 'Duration', 'd', 30, 1500, 240),
      radiusKm: num('Kiterjedés', 'Extent', 'km', 200, 3500, 1200),
      areaKm2: { kind: 'number', label: { hu: 'Érintett terület', en: 'Affected area' }, unit: 'km²', derived: true },
      soilDeficit: { kind: 'number', label: { hu: 'Talajnedvesség-hiány', en: 'Soil-moisture deficit' }, unit: '0–1', derived: true },
    },
  },
  wildfire: {
    category: 'atmospheric', module: 'atmosphere.wildfire', icon: 'fire',
    label: { hu: 'Erdőtűz', en: 'Wildfire' },
    sandbox: true, recoveryMaxDays: 700,
    params: {
      ignition: choice('Gyulladás oka', 'Ignition', ['lightning', 'human', 'volcanic', 'impact', 'infrastructure'], 'human'),
      startSizeKm2: num('Kezdeti tűzterület', 'Initial size', 'km²', 1, 2000, 20),
      areaKm2: { kind: 'number', label: { hu: 'Leégett terület', en: 'Burnt area' }, unit: 'km²', derived: true },
    },
  },
  flood: {
    category: 'atmospheric', module: 'atmosphere.flood', icon: 'flood',
    label: { hu: 'Árvíz', en: 'Flood' },
    sandbox: true, recoveryMaxDays: 700,
    params: {
      kind: choice('Típus', 'Type', ['river', 'flash', 'coastal', 'dam'], 'river'),
      depthM: num('Legnagyobb vízmélység', 'Peak water depth', 'm', 0.3, 15, 2.5),
      radiusKm: num('Kiterjedés', 'Extent', 'km', 20, 1500, 250),
      durationDays: num('Időtartam', 'Duration', 'd', 1, 120, 14),
      areaKm2: { kind: 'number', label: { hu: 'Elöntött terület', en: 'Flooded area' }, unit: 'km²', derived: true },
    },
  },
  climate_shift: {
    category: 'atmospheric', module: 'atmosphere.climate', icon: 'climate',
    label: { hu: 'Tartós éghajlati változás', en: 'Long-term climate shift' },
    sandbox: true, recoveryMaxDays: 0, global: true,
    params: {
      deltaC: num('Globális hőmérséklet-változás', 'Global temperature change', '°C', -8, 8, 2),
      years: num('Időtáv', 'Time span', 'years', 1, 200, 50),
    },
  },

  // ------------------------------------------------------------------ cosmic
  meteor_impact: {
    category: 'cosmic', module: 'cosmic.impactor', icon: 'meteor',
    label: { hu: 'Meteoritbecsapódás', en: 'Meteor impact' },
    sandbox: true, recoveryMaxDays: 3000,
    params: {
      diameterM: num('Átmérő', 'Diameter', 'm', 10, 15000, 150, { log: true }),
      velocityKms: num('Sebesség', 'Velocity', 'km/s', 11, 72, 19),
      angleDeg: num('Belépési szög', 'Entry angle', '°', 10, 90, 45),
      density: choice('Anyag', 'Composition', ['ice', 'stone', 'iron'], 'stone'),
      leadDays: num('Előrejelzési idő', 'Warning time', 'd', 0, 3650, 0),
      energyMt: { kind: 'number', label: { hu: 'Becsapódási energia', en: 'Impact energy' }, unit: 'Mt TNT', derived: true },
      airburst: { kind: 'bool', label: { hu: 'Légköri robbanás', en: 'Airburst' }, derived: true },
      craterKm: { kind: 'number', label: { hu: 'Kráterátmérő', en: 'Crater diameter' }, unit: 'km', derived: true },
      ocean: { kind: 'bool', label: { hu: 'Óceáni becsapódás', en: 'Ocean impact' }, derived: true },
    },
  },
  solar_storm: {
    category: 'cosmic', module: 'cosmic.solar', icon: 'sun',
    label: { hu: 'Napvihar', en: 'Solar storm' },
    sandbox: true, recoveryMaxDays: 30, global: true,
    params: {
      flareClass: num('Fler erőssége', 'Flare strength', 'X-class', 1, 60, 10, { log: true }),
      cmeSpeedKms: num('Koronakidobódás sebessége', 'CME speed', 'km/s', 400, 3200, 1500),
      earthDirected: flag('Földet érő', 'Earth-directed', true),
      arrivalHours: { kind: 'number', label: { hu: 'Érkezés', en: 'Arrival' }, unit: 'h', derived: true },
    },
  },
  geomagnetic_storm: {
    category: 'cosmic', module: 'cosmic.solar', icon: 'aurora',
    label: { hu: 'Geomágneses vihar', en: 'Geomagnetic storm' },
    sandbox: true, recoveryMaxDays: 900, global: true,
    params: {
      kp: num('Kp-index', 'Kp index', '', 5, 9, 8),
      dstNt: num('Dst-index', 'Dst index', 'nT', -2000, -50, -400),
      durationHours: num('Időtartam', 'Duration', 'h', 6, 96, 30),
      auroraLat: { kind: 'number', label: { hu: 'Sarki fény határa', en: 'Aurora boundary latitude' }, unit: '°', derived: true },
    },
  },
  cosmic_event: {
    category: 'cosmic', module: 'cosmic.astro', icon: 'star',
    label: { hu: 'Csillagászati eredetű katasztrófa', en: 'Astronomical catastrophe' },
    sandbox: true, recoveryMaxDays: 6000, global: true,
    params: {
      kind: choice('Típus', 'Type', ['gamma_ray_burst', 'nearby_supernova', 'comet_shower'], 'gamma_ray_burst'),
      intensity: num('Erősség', 'Intensity', '0–1', 0.05, 1, 0.4),
    },
  },

  // ------------------------------------------------------------------ infrastructure
  blackout: {
    category: 'infrastructure', module: 'infrastructure.grid', icon: 'power',
    label: { hu: 'Áramszünet', en: 'Blackout' },
    sandbox: true, recoveryMaxDays: 200,
    params: {
      radiusKm: num('Kiterjedés', 'Extent', 'km', 10, 3000, 300),
      severity: num('Kiesés mértéke', 'Load lost', '0–1', 0.1, 1, 0.8),
      durationHours: num('Várható időtartam', 'Expected duration', 'h', 1, 2000, 36),
      cause: choice('Ok', 'Cause', ['technical', 'storm', 'earthquake', 'geomagnetic', 'cascade', 'heat', 'cold', 'flood'], 'technical'),
      peopleAffected: { kind: 'number', label: { hu: 'Érintett lakosok', en: 'People affected' }, derived: true },
    },
  },
  comms_outage: {
    category: 'infrastructure', module: 'infrastructure.grid', icon: 'comms',
    label: { hu: 'Kommunikációs hálózat meghibásodása', en: 'Communications outage' },
    sandbox: true, recoveryMaxDays: 200,
    params: {
      radiusKm: num('Kiterjedés', 'Extent', 'km', 10, 5000, 400),
      severity: num('Kiesés mértéke', 'Capacity lost', '0–1', 0.1, 1, 0.7),
      durationHours: num('Várható időtartam', 'Expected duration', 'h', 1, 2000, 24),
      cause: choice('Ok', 'Cause', ['technical', 'power', 'storm', 'earthquake', 'geomagnetic', 'cable'], 'technical'),
      peopleAffected: { kind: 'number', label: { hu: 'Érintett lakosok', en: 'People affected' }, derived: true },
    },
  },
  transport_disruption: {
    category: 'infrastructure', module: 'infrastructure.transport', icon: 'transport',
    label: { hu: 'Közlekedési fennakadás', en: 'Transport disruption' },
    sandbox: true, recoveryMaxDays: 200,
    params: {
      mode: choice('Közlekedési mód', 'Mode', ['air', 'sea', 'rail', 'road'], 'air'),
      radiusKm: num('Kiterjedés', 'Extent', 'km', 10, 6000, 800),
      severity: num('Kiesés mértéke', 'Capacity lost', '0–1', 0.1, 1, 0.8),
      durationHours: num('Várható időtartam', 'Expected duration', 'h', 1, 3000, 72),
      cause: choice('Ok', 'Cause', ['technical', 'ash', 'storm', 'snow', 'flood', 'earthquake', 'geomagnetic', 'epidemic', 'strike'], 'technical'),
    },
  },
  water_crisis: {
    category: 'infrastructure', module: 'infrastructure.grid', icon: 'water',
    label: { hu: 'Vízellátási válság', en: 'Water supply crisis' },
    sandbox: true, recoveryMaxDays: 400,
    params: {
      radiusKm: num('Kiterjedés', 'Extent', 'km', 10, 1500, 150),
      severity: num('Kiesés mértéke', 'Supply lost', '0–1', 0.1, 1, 0.6),
      durationHours: num('Várható időtartam', 'Expected duration', 'h', 6, 5000, 240),
      cause: choice('Ok', 'Cause', ['technical', 'drought', 'contamination', 'power', 'flood', 'earthquake'], 'technical'),
      peopleAffected: { kind: 'number', label: { hu: 'Érintett lakosok', en: 'People affected' }, derived: true },
    },
  },
  industrial_accident: {
    category: 'infrastructure', module: 'infrastructure.industry', icon: 'industry',
    label: { hu: 'Ipari baleset', en: 'Industrial accident' },
    sandbox: true, recoveryMaxDays: 4000,
    params: {
      kind: choice('Típus', 'Type', ['chemical', 'nuclear', 'dam_failure', 'oil_spill', 'explosion'], 'chemical'),
      severity: num('Súlyosság', 'Severity', '0–1', 0.05, 1, 0.5),
      facility: { kind: 'string', label: { hu: 'Létesítmény', en: 'Facility' }, derived: true },
      radiusKm: { kind: 'number', label: { hu: 'Érintett körzet', en: 'Affected radius' }, unit: 'km', derived: true },
    },
  },
  supply_chain_disruption: {
    category: 'infrastructure', module: 'society.economy', icon: 'supply',
    label: { hu: 'Ellátási lánc megszakadása', en: 'Supply-chain disruption' },
    sandbox: true, recoveryMaxDays: 700,
    params: {
      sector: choice('Ágazat', 'Sector', ['food', 'energy', 'manufacturing', 'medical', 'shipping'], 'manufacturing'),
      severity: num('Kiesés mértéke', 'Capacity lost', '0–1', 0.05, 1, 0.4),
      durationDays: num('Várható időtartam', 'Expected duration', 'd', 3, 720, 60),
      radiusKm: num('Kiterjedés', 'Extent', 'km', 100, 20000, 2500),
    },
  },

  // ------------------------------------------------------------------ epidemic
  epidemic: {
    category: 'epidemic', module: 'epidemic.core', icon: 'virus',
    label: { hu: 'Járvány', en: 'Epidemic' },
    sandbox: true, recoveryMaxDays: 0,
    params: {
      pathogenId: { kind: 'pathogenId', label: { hu: 'Kórokozóprofil', en: 'Pathogen profile' } },   // one of the predefined fictional profiles
      seedCases: num('Kezdeti esetszám', 'Initial cases', '', 1, 100000, 50, { log: true }),
      // derived, kept current by the module:
      pathogenName: { kind: 'string', label: { hu: 'Kórokozó', en: 'Pathogen' }, derived: true },
      agent: { kind: 'string', label: { hu: 'Kórokozó típusa', en: 'Agent type' }, derived: true },            // 'virus' | 'bacterium'
      scope: { kind: 'string', label: { hu: 'Kiterjedés', en: 'Scope' }, derived: true },                      // 'local' | 'regional' | 'pandemic'
      wave: { kind: 'number', label: { hu: 'Hullám sorszáma', en: 'Wave number' }, derived: true },
      countriesAffected: { kind: 'number', label: { hu: 'Érintett országok', en: 'Countries affected' }, derived: true },
      activeCases: { kind: 'number', label: { hu: 'Aktív fertőzöttek', en: 'Active infections' }, derived: true },
      totalCases: { kind: 'number', label: { hu: 'Összes fertőzés', en: 'Total infections' }, derived: true },
      totalDeaths: { kind: 'number', label: { hu: 'Halálesetek', en: 'Deaths' }, derived: true },
      rEff: { kind: 'number', label: { hu: 'Effektív reprodukciós szám', en: 'Effective reproduction number' }, derived: true },
    },
  },
  health_system_overload: {
    category: 'epidemic', module: 'health.system', icon: 'hospital',
    label: { hu: 'Egészségügyi rendszer túlterhelődése', en: 'Health system overload' },
    sandbox: false, recoveryMaxDays: 400,
    params: {
      country: { kind: 'countryId', label: { hu: 'Ország', en: 'Country' } },
      loadRatio: { kind: 'number', label: { hu: 'Terheltség', en: 'Load ratio' }, unit: '× kapacitás', derived: true },
      cause: { kind: 'string', label: { hu: 'Ok', en: 'Cause' }, derived: true },   // 'epidemic' | 'trauma' | 'mixed' | 'capacity_loss'
    },
  },

  // ------------------------------------------------------------------ societal
  food_crisis: {
    category: 'societal', module: 'society.economy', icon: 'food',
    label: { hu: 'Élelmezési válság', en: 'Food crisis' },
    sandbox: false, recoveryMaxDays: 900,
    params: {
      country: { kind: 'countryId', label: { hu: 'Ország', en: 'Country' } },
      foodSecurity: { kind: 'number', label: { hu: 'Élelmiszer-biztonság', en: 'Food security' }, unit: '0–1', derived: true },
      cause: { kind: 'string', label: { hu: 'Ok', en: 'Cause' }, derived: true },
    },
  },
  economic_crisis: {
    category: 'societal', module: 'society.economy', icon: 'economy',
    label: { hu: 'Gazdasági válság', en: 'Economic crisis' },
    sandbox: false, recoveryMaxDays: 1500,
    params: {
      country: { kind: 'countryId', label: { hu: 'Ország', en: 'Country' } },
      gdpDropPct: { kind: 'number', label: { hu: 'Kibocsátás visszaesése', en: 'Output drop' }, unit: '%', derived: true },
      cause: { kind: 'string', label: { hu: 'Ok', en: 'Cause' }, derived: true },
    },
  },
  humanitarian_crisis: {
    category: 'societal', module: 'society.economy', icon: 'people',
    label: { hu: 'Humanitárius válság', en: 'Humanitarian crisis' },
    sandbox: false, recoveryMaxDays: 1500,
    params: {
      country: { kind: 'countryId', label: { hu: 'Ország', en: 'Country' } },
      displaced: { kind: 'number', label: { hu: 'Otthonukat elhagyni kényszerülők', en: 'Displaced people' }, derived: true },
      cause: { kind: 'string', label: { hu: 'Ok', en: 'Cause' }, derived: true },
    },
  },
};

export function eventTypeInfo(type) {
  const info = EVENT_TYPES[type];
  if (!info) throw new Error(`Unknown event type "${type}"`);
  return info;
}

/** Parameter names a player may set when spawning this type from the sandbox toolbox. */
export function sandboxParams(type) {
  const out = {};
  const params = eventTypeInfo(type).params;
  for (const k of Object.keys(params)) {
    const p = params[k];
    if (p.derived || p.sandbox === false) continue;
    out[k] = p;
  }
  return out;
}

/** Fills missing sandbox params with catalogue defaults and clamps numbers into range. */
export function normalizeParams(type, params = {}) {
  const spec = eventTypeInfo(type).params;
  const out = { ...params };
  for (const k of Object.keys(spec)) {
    const p = spec[k];
    if (p.kind === 'number' && typeof out[k] === 'number') {
      if (p.min !== undefined && out[k] < p.min) out[k] = p.min;
      if (p.max !== undefined && out[k] > p.max) out[k] = p.max;
    }
    if (p.kind === 'enum' && out[k] !== undefined && !p.options.includes(out[k])) out[k] = p.default;
  }
  return out;
}
