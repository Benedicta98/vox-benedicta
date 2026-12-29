// Scenario definitions — data only (see index.js for how they are applied).
//
// A scenario is a starting configuration plus a list of tick-stamped steps that are queued as
// commands with `by: 'scenario'` when the game starts. Nothing else is scripted: what the
// events do afterwards is decided by the simulation modules, so two runs of the same
// scenario with different seeds or different player decisions end differently.
//
// Fields
//   id, kind: 'sandbox' | 'observer' | 'crisis' | 'historical' | 'althistory'
//   title, summary, briefing: { hu, en }
//   year (historical reference year), region: { hu, en }
//   startDate (ISO, UTC), seed, config (merged over DEFAULT_CONFIG)
//   player: { kind: 'country', iso3 } | { kind: 'city', city: 'Name' } | { kind: 'org' }
//   focus: { lat, lon, altitudeKm }   camera target when the scenario starts
//   steps: [{ day, spawn: '<eventType>', lat, lon, params }            → 'spawn' command
//           { day, command: '<type>', city?: 'Name', iso3?: 'XXX', payload }  → module command
//           { day, config: { … } }]                                     → 'config' command
//          `day` is counted from the start date (fractions allowed; 1 tick = 1 hour).
//   goals: [{ hu, en }]               what the player should try to achieve (crisis scenarios)
//   facts: [{ label: {hu,en}, value: {hu,en} }]   documented reference figures of the real event
//   sources: [{ title, url? }]        where those figures come from
//   disclaimer: { hu, en }
//   variants: [{ id, title, summary, config?, steps? (replace), extraSteps? (append) }]
//          alternative-history versions of the same scenario.
//
// Historical scenarios are abstract, educational reconstructions: the documented physical
// parameters of the event are replayed on the game's present-day world model (today's
// population, cities and infrastructure). They are not forecasts and not exact re-enactments.
// Epidemic scenarios use the game's fictional pathogen profiles only.

const HIST_NOTE = {
  hu: 'Oktatási célú, absztrakt rekonstrukció: az esemény dokumentált fizikai jellemzőit a játék mai világmodelljén játssza le (mai népesség, városok és infrastruktúra). A szimuláció eredménye ezért eltérhet a történelmi adatoktól – az összevetéshez a dokumentált számok alább olvashatók. Fiktív szimuláció, nem előrejelzés.',
  en: 'An abstract, educational reconstruction: the documented physical characteristics of the event are replayed on the game\'s present-day world model (today\'s population, cities and infrastructure). The simulated outcome may therefore differ from the historical record — the documented figures are listed below for comparison. A fictional simulation, not a forecast.',
};

const ALT_NOTE = {
  hu: 'Gondolatkísérlet: egy dokumentált történelmi esemény fizikai jellemzői a mai világban. A kimenetel a szimuláció modelljeiből adódik; fiktív szimuláció, nem előrejelzés.',
  en: 'A thought experiment: the physical characteristics of a documented historical event placed in today\'s world. The outcome follows from the simulation models; a fictional simulation, not a forecast.',
};

const EPI_NOTE = {
  hu: 'A járvány a játék kitalált kórokozóprofiljával fut, amely csak játékmechanikai jellemzőket tartalmaz (terjedés gyorsasága, súlyosság, lappangás). Nem valós kórokozó modellje.',
  en: 'The epidemic runs on one of the game\'s invented pathogen profiles, which carry gameplay traits only (speed of spread, severity, incubation). It does not model a real pathogen.',
};

const f = (hu, en, vhu, ven) => ({ label: { hu, en }, value: { hu: vhu, en: ven === undefined ? vhu : ven } });

export const SCENARIOS = [
  // ============================================================ sandbox & observer presets
  {
    id: 'sandbox-quiet-lab',
    kind: 'sandbox',
    title: { hu: 'Csendes bolygó – laboratórium', en: 'Quiet planet — laboratory' },
    summary: {
      hu: 'A természet magától nem okoz katasztrófát: csak az történik, amit te indítasz el. Ideális a láncreakciók tiszta megfigyeléséhez.',
      en: 'Nature causes no disasters by itself: only what you start happens. Ideal for watching chain reactions in isolation.',
    },
    briefing: {
      hu: 'Válassz eseményt a katasztrófa-eszköztárból, jelöld ki a helyét a földgömbön, majd figyeld, hogyan terjednek tovább a következmények az infrastruktúrán, az egészségügyön és a gazdaságon át. Az idővonalon visszatekerhetsz, és másként dönthetsz.',
      en: 'Pick an event from the disaster toolbox, place it on the globe and watch the consequences travel through infrastructure, health care and the economy. Rewind on the timeline and decide differently.',
    },
    startDate: '2030-01-01T00:00:00Z', seed: 2030,
    config: { mode: 'sandbox', naturalHazards: false, aiGovernments: true },
    steps: [],
  },
  {
    id: 'sandbox-restless-decade',
    kind: 'sandbox',
    title: { hu: 'Nyugtalan évtized', en: 'Restless decade' },
    summary: {
      hu: 'Háromszoros természeti veszélygyakoriság és gyorsuló felmelegedés. A világ magától is bajban van – te még ronthatsz vagy javíthatsz rajta.',
      en: 'Three times the usual rate of natural hazards and accelerating warming. The world is in trouble by itself — you can make it worse or better.',
    },
    briefing: {
      hu: 'A szimuláció gyakoribb földrengésekkel, viharokkal, aszályokkal és járványkitörésekkel fut, miközben az éghajlat évtizedenként 0,4 °C-kal melegszik. Hosszú távú megfigyelésre és összehasonlító futtatásokra való.',
      en: 'The simulation runs with more frequent earthquakes, storms, droughts and outbreaks while the climate warms by 0.4 °C per decade. Meant for long observation and comparative runs.',
    },
    startDate: '2030-01-01T00:00:00Z', seed: 7,
    config: { mode: 'sandbox', naturalHazards: true, hazardRate: 3, warmingPerDecade: 0.4, aiGovernments: true },
    steps: [],
  },
  {
    id: 'observer-living-planet',
    kind: 'observer',
    title: { hu: 'Élő bolygó', en: 'Living planet' },
    summary: {
      hu: 'Beavatkozás nélkül figyeled a Földet: a természeti események, a járványok és a kormányok döntései maguktól alakítják a világot.',
      en: 'Watch the Earth without intervening: natural events, epidemics and government decisions shape the world by themselves.',
    },
    briefing: {
      hu: 'Megfigyelő mód. Gyorsítsd fel az időt, kövesd a hírcsatornát és a térképrétegeket, és nézd, hogyan birkózik meg a civilizáció a változó körülményekkel.',
      en: 'Observer mode. Speed up time, follow the news channel and the map layers, and see how civilisation copes with changing conditions.',
    },
    startDate: '2030-01-01T00:00:00Z', seed: 11,
    config: { mode: 'observer', naturalHazards: true, hazardRate: 1, warmingPerDecade: 0.25, aiGovernments: true },
    steps: [],
  },

  // ============================================================ crisis management
  {
    id: 'crisis-nankai',
    kind: 'crisis',
    title: { hu: 'Nankai-árok: a nagy rengés', en: 'Nankai Trough: the great earthquake' },
    summary: {
      hu: 'Japán kormányaként egy erős előrengés után napjaid vannak felkészülni a régóta várt óriásrengésre és a szökőárra.',
      en: 'As the government of Japan you have days after a strong foreshock to prepare for the long-expected megathrust earthquake and tsunami.',
    },
    briefing: {
      hu: 'A Nankai-árok mentén erős földrengés pattan ki. A szeizmológusok szerint megnőtt egy még nagyobb rengés esélye. Rendelj el riasztást és kitelepítést a csendes-óceáni part városaiban, készítsd fel a kórházakat, és a rengés után állítsd helyre az ellátórendszereket. A szökőár percek alatt eléri a legközelebbi partokat.',
      en: 'A strong earthquake strikes along the Nankai Trough. Seismologists say the chance of an even larger one has risen. Issue warnings and evacuations in the Pacific coast cities, prepare the hospitals and restore the lifelines afterwards. The tsunami reaches the nearest coasts within minutes.',
    },
    region: { hu: 'Japán, csendes-óceáni partvidék', en: 'Japan, Pacific coast' },
    startDate: '2030-03-01T00:00:00Z', seed: 3101,
    config: { mode: 'crisis', naturalHazards: true, hazardRate: 0.5, aiGovernments: true },
    player: { kind: 'country', iso3: 'JPN' },
    focus: { lat: 33.4, lon: 135.6, altitudeKm: 2600 },
    steps: [
      { day: 2.3, spawn: 'earthquake', lat: 33.25, lon: 135.95, params: { magnitude: 6.9, depthKm: 22, faultType: 'thrust' } },
      { day: 5.6, spawn: 'earthquake', lat: 32.95, lon: 134.9, params: { magnitude: 8.9, depthKm: 18, faultType: 'thrust' } },
    ],
    goals: [
      { hu: 'Az előrengés utáni napokban riaszd és telepítsd ki a veszélyeztetett parti városokat.', en: 'Warn and evacuate the threatened coastal cities in the days after the foreshock.' },
      { hu: 'Tartsd működőképesen az egészségügyi ellátást a sérültek hulláma alatt.', en: 'Keep health care working through the wave of injured.' },
      { hu: 'Állítsd helyre az áram- és vízellátást a nagyvárosokban, mielőtt másodlagos válság alakul ki.', en: 'Restore power and water in the large cities before a secondary crisis develops.' },
    ],
    disclaimer: { hu: 'Kitalált forgatókönyv valós földtani környezetben. Fiktív szimuláció, nem előrejelzés.', en: 'An invented scenario in a real geological setting. A fictional simulation, not a forecast.' },
  },
  {
    id: 'crisis-hurricane-season',
    kind: 'crisis',
    title: { hu: 'Rekord hurrikánszezon', en: 'Record hurricane season' },
    summary: {
      hu: 'Nemzetközi segélyszervezetként négy nagy vihar között kell elosztanod a szűkös erőforrásokat a Karib-térségben és a Mexikói-öbölben.',
      en: 'As an international relief organisation you must divide scarce resources between four major storms in the Caribbean and the Gulf of Mexico.',
    },
    briefing: {
      hu: 'Az atlanti szezon csúcsán egymást érik a trópusi ciklonok. Kövesd az előrejelzett pályákat, küldj segítséget és egészségügyi kapacitást a legsebezhetőbb országokba, és készülj arra, hogy az egyik vihar okozta kár még tart, amikor a következő megérkezik.',
      en: 'At the peak of the Atlantic season tropical cyclones follow one another. Track the forecast paths, send aid and medical capacity to the most vulnerable countries, and expect the damage of one storm to be still unrepaired when the next arrives.',
    },
    region: { hu: 'Karib-térség és Mexikói-öböl', en: 'Caribbean and Gulf of Mexico' },
    startDate: '2030-08-15T00:00:00Z', seed: 815,
    config: { mode: 'crisis', naturalHazards: true, hazardRate: 0.6, aiGovernments: true },
    player: { kind: 'org' },
    focus: { lat: 20, lon: -72, altitudeKm: 6500 },
    steps: [
      { day: 3, spawn: 'tropical_cyclone', lat: 14.5, lon: -52, params: { category: 3, headingDeg: 288 } },
      { day: 12, spawn: 'tropical_cyclone', lat: 16.5, lon: -60.5, params: { category: 4, headingDeg: 296 } },
      { day: 20, spawn: 'tropical_cyclone', lat: 21.5, lon: -86, params: { category: 5, headingDeg: 338 } },
      { day: 28, spawn: 'tropical_cyclone', lat: 13, lon: -44, params: { category: 2, headingDeg: 285 } },
    ],
    goals: [
      { hu: 'Juttass segítséget a partot érés előtt azokba az országokba, amelyek maguktól nem tudnak felkészülni.', en: 'Get aid before landfall to the countries that cannot prepare by themselves.' },
      { hu: 'Előzd meg a vízellátás összeomlását követő járványkitöréseket.', en: 'Prevent the outbreaks that follow a collapse of water supply.' },
      { hu: 'Oszd be a költségvetést: a szezon még hetekig tart.', en: 'Budget carefully: the season lasts for weeks yet.' },
    ],
    disclaimer: { hu: 'Kitalált forgatókönyv. Fiktív szimuláció, nem előrejelzés.', en: 'An invented scenario. A fictional simulation, not a forecast.' },
  },
  {
    id: 'crisis-manila',
    kind: 'crisis',
    title: { hu: 'Manila: tájfun, aztán földrengés', en: 'Manila: typhoon, then earthquake' },
    summary: {
      hu: 'Városvezetőként egy 5-ös kategóriájú tájfunra készülsz – a helyreállítás közepén pedig megmozdul a város alatti törésvonal.',
      en: 'As city leader you prepare for a category 5 typhoon — and in the middle of the recovery the fault under the city moves.',
    },
    briefing: {
      hu: 'A Fülöp-tengeren szupertájfun közeledik Luzon felé. Néhány napod van a riasztásra és a kitelepítésre. Amikor a víz visszahúzódik és az áramellátás még akadozik, erős földrengés rázza meg a nagyvárost. Összetett katasztrófa egyetlen város szemszögéből.',
      en: 'A super typhoon approaches Luzon over the Philippine Sea. You have a few days for warnings and evacuation. When the water recedes and power is still patchy, a strong earthquake shakes the metropolis. A compound disaster from the viewpoint of one city.',
    },
    region: { hu: 'Fülöp-szigetek, Luzon', en: 'Philippines, Luzon' },
    startDate: '2030-10-20T00:00:00Z', seed: 1020,
    config: { mode: 'crisis', naturalHazards: true, hazardRate: 0.4, aiGovernments: true },
    player: { kind: 'city', city: 'Manila' },
    focus: { lat: 14.6, lon: 123.5, altitudeKm: 3200 },
    steps: [
      { day: 1.5, spawn: 'tropical_cyclone', lat: 13.6, lon: 132.5, params: { category: 5, headingDeg: 282 } },
      { day: 10.4, spawn: 'earthquake', lat: 14.62, lon: 121.08, params: { magnitude: 7.2, depthKm: 12, faultType: 'strike-slip' } },
    ],
    goals: [
      { hu: 'Telepítsd ki a veszélyeztetett lakosságot a tájfun partot érése előtt.', en: 'Evacuate the people at risk before the typhoon makes landfall.' },
      { hu: 'A földrengés idejére legyen újra működő kórházi kapacitás.', en: 'Have working hospital capacity again by the time of the earthquake.' },
      { hu: 'Kérj nemzetközi segítséget, ha a város erőforrásai kimerülnek.', en: 'Ask for international help when the city\'s resources run out.' },
    ],
    disclaimer: { hu: 'Kitalált forgatókönyv valós földrajzi környezetben. Fiktív szimuláció, nem előrejelzés.', en: 'An invented scenario in a real geographical setting. A fictional simulation, not a forecast.' },
  },
  {
    id: 'crisis-pandemic-hundred-days',
    kind: 'crisis',
    title: { hu: 'Az első száz nap', en: 'The first hundred days' },
    summary: {
      hu: 'Nemzetközi egészségügyi szervezetként egy új, gyorsan terjedő kitalált kórokozó világjárvánnyá válását próbálod lassítani.',
      en: 'As an international health organisation you try to slow a new, fast-spreading invented pathogen on its way to becoming a pandemic.',
    },
    briefing: {
      hu: 'Egy nagyvárosban ismeretlen légúti megbetegedések halmozódnak. A légi közlekedés napok alatt más kontinensekre viszi a fertőzést. Hangold össze az országok intézkedéseit, erősítsd a kórházi kapacitást ott, ahol a legnagyobb a terhelés, és indíts oltási programot, amint lehet – miközben a korlátozások a gazdaságot és az ellátási láncokat is megterhelik.',
      en: 'Unexplained respiratory illness clusters in a large city. Air travel carries the infection to other continents within days. Coordinate national measures, reinforce hospital capacity where the load is greatest and start vaccination as soon as possible — while restrictions strain the economy and supply chains.',
    },
    region: { hu: 'Világszerte', en: 'Worldwide' },
    startDate: '2030-01-10T00:00:00Z', seed: 110,
    config: { mode: 'crisis', naturalHazards: true, hazardRate: 0.3, aiGovernments: true },
    player: { kind: 'org' },
    focus: { lat: -6.2, lon: 106.8, altitudeKm: 9000 },
    steps: [
      { day: 3, spawn: 'epidemic', lat: -6.21, lon: 106.85, params: { seedCases: 200 }, pathogen: { agent: 'virus', role: 'pandemic' } },
    ],
    goals: [
      { hu: 'Lassítsd a terjedést annyira, hogy a kórházak ne omoljanak össze.', en: 'Slow the spread enough for hospitals not to collapse.' },
      { hu: 'Támogasd a gyenge egészségügyi rendszerű országokat.', en: 'Support the countries with weak health systems.' },
      { hu: 'Találd meg az egyensúlyt a korlátozások és a gazdasági kár között.', en: 'Find the balance between restrictions and economic damage.' },
    ],
    disclaimer: EPI_NOTE,
  },
  {
    id: 'crisis-carpathian-summer',
    kind: 'crisis',
    title: { hu: 'Kárpát-medencei nyár', en: 'Carpathian Basin summer' },
    summary: {
      hu: 'Magyarország kormányaként egyetlen nyár alatt dunai árvízzel, hőhullámmal, heves zivatarokkal és aszállyal kell megbirkóznod.',
      en: 'As the government of Hungary you face a Danube flood, a heatwave, severe thunderstorms and a drought in a single summer.',
    },
    briefing: {
      hu: 'Június elején rekordközeli árhullám érkezik a Dunán. Alig vonul le, tartós hőhullám kezdődik, amely megterheli az áramhálózatot és a kórházakat, majd heves zivatarrendszer söpör végig a Dunántúlon. A nyár végére a csapadékhiány a termést fenyegeti. Oszd be az erőforrásokat az egymásra torlódó veszélyek között.',
      en: 'In early June a near-record flood wave arrives on the Danube. It has barely passed when a long heatwave begins, straining the power grid and the hospitals, then a severe storm system sweeps across Transdanubia. By late summer the lack of rain threatens the harvest. Divide your resources between the overlapping hazards.',
    },
    region: { hu: 'Magyarország és a Kárpát-medence', en: 'Hungary and the Carpathian Basin' },
    startDate: '2030-05-28T00:00:00Z', seed: 528,
    config: { mode: 'crisis', naturalHazards: true, hazardRate: 0.4, aiGovernments: true },
    player: { kind: 'country', iso3: 'HUN' },
    focus: { lat: 47.2, lon: 19.3, altitudeKm: 1500 },
    steps: [
      { day: 4, spawn: 'flood', lat: 47.6, lon: 18.9, params: { kind: 'river', depthM: 4.2, radiusKm: 240, durationDays: 18 } },
      { day: 38, spawn: 'heatwave', lat: 46.9, lon: 19.8, params: { peakAnomC: 11, durationDays: 20, radiusKm: 850 } },
      { day: 47, spawn: 'thunderstorm', lat: 46.9, lon: 17.9, params: { gustMs: 42, hailCm: 6, rainMmH: 90, radiusKm: 190 } },
      { day: 56, spawn: 'drought', lat: 46.6, lon: 20.4, params: { intensity: 0.8, durationDays: 110, radiusKm: 600 } },
    ],
    goals: [
      { hu: 'Védd meg a Duna menti városokat az árhullám tetőzése előtt.', en: 'Protect the cities along the Danube before the flood crests.' },
      { hu: 'A hőhullám alatt tartsd működésben az áramellátást és az egészségügyet.', en: 'Keep power and health care running through the heatwave.' },
      { hu: 'Mérsékeld az aszály hatását az élelmiszer-ellátásra.', en: 'Limit the effect of the drought on food supply.' },
    ],
    disclaimer: { hu: 'Kitalált forgatókönyv valós földrajzi környezetben. Fiktív szimuláció, nem előrejelzés.', en: 'An invented scenario in a real geographical setting. A fictional simulation, not a forecast.' },
  },

  // ============================================================ historical reconstructions
  {
    id: 'hist-2004-indian-ocean',
    kind: 'historical',
    year: 2004,
    title: { hu: 'Indiai-óceáni földrengés és szökőár, 2004', en: 'Indian Ocean earthquake and tsunami, 2004' },
    summary: {
      hu: 'A Szumátra partjainál kipattant óriásrengés szökőárja órák alatt végigsöpört az Indiai-óceán partjain, ahol akkor nem működött riasztórendszer.',
      en: 'The tsunami of the giant earthquake off Sumatra swept the coasts of the Indian Ocean within hours; no warning system existed there at the time.',
    },
    briefing: {
      hu: '2004. december 26-án 00:58-kor (UTC) 9,1-es magnitúdójú földrengés pattant ki Szumátra északnyugati partjainál. A szökőár Indonéziát percek alatt, Thaiföldet, Srí Lankát és Indiát egy-két óra múlva, Kelet-Afrikát hét óra elteltével érte el. Az alapváltozatban a kormányok – a történelmi helyzethez hasonlóan – nem adnak ki előzetes riasztást; az alternatív változat működő riasztórendszerrel fut.',
      en: 'At 00:58 UTC on 26 December 2004 a magnitude 9.1 earthquake struck off the north-west coast of Sumatra. The tsunami reached Indonesia within minutes, Thailand, Sri Lanka and India in one to two hours and East Africa after seven. In the base version governments — as in the historical situation — issue no advance warning; the alternative version runs with a working warning system.',
    },
    region: { hu: 'Indiai-óceán', en: 'Indian Ocean' },
    startDate: '2004-12-25T00:00:00Z', seed: 20041226,
    config: { mode: 'observer', naturalHazards: false, aiGovernments: false },
    focus: { lat: 5, lon: 92, altitudeKm: 7000 },
    steps: [
      { day: 1 + 1 / 24, spawn: 'earthquake', lat: 3.316, lon: 95.854, params: { magnitude: 9.1, depthKm: 30, faultType: 'thrust', ruptureKm: 1300, strikeDeg: 338, ruptureShare: 0.95 } },
    ],
    facts: [
      f('Időpont', 'Time', '2004. december 26., 00:58 UTC', '26 December 2004, 00:58 UTC'),
      f('Magnitúdó', 'Magnitude', 'Mw 9,1 (egyes elemzések szerint 9,3)', 'Mw 9.1 (9.3 in some analyses)'),
      f('Fészekmélység', 'Focal depth', 'kb. 30 km', 'about 30 km'),
      f('Halottak és eltűntek', 'Dead and missing', 'kb. 228 000 fő 14 országban', 'about 228,000 in 14 countries'),
      f('Otthonukat elhagyni kényszerültek', 'Displaced', 'kb. 1,7 millió fő', 'about 1.7 million'),
      f('Legnagyobb partra futási magasság', 'Maximum run-up', '30 m felett (Aceh tartomány)', 'over 30 m (Aceh province)'),
      f('Anyagi kár', 'Economic damage', 'kb. 10 milliárd USD (akkori áron)', 'about USD 10 billion (2004 prices)'),
    ],
    sources: [
      { title: 'USGS Earthquake Hazards Program — M 9.1 2004 Sumatra–Andaman Islands earthquake', url: 'https://earthquake.usgs.gov/earthquakes/eventpage/official20041226005853450_30' },
      { title: 'NOAA NCEI/WDS Global Historical Tsunami Database', url: 'https://www.ngdc.noaa.gov/hazard/tsu_db.shtml' },
      { title: 'Telford, Cosgrave & Houghton (2006): Joint Evaluation of the International Response to the Indian Ocean Tsunami — Synthesis Report. Tsunami Evaluation Coalition' },
    ],
    disclaimer: HIST_NOTE,
    variants: [
      {
        id: 'warning-system',
        title: { hu: 'Mi lett volna, ha működik riasztórendszer?', en: 'What if a warning system had existed?' },
        summary: {
          hu: 'A kormányok a rengés után riasztást adnak ki és kitelepítik a veszélyeztetett partszakaszokat. A távolabbi partokon órák állnak rendelkezésre.',
          en: 'Governments issue warnings after the earthquake and evacuate the threatened coasts. Distant shores have hours to act.',
        },
        config: { aiGovernments: true },
      },
    ],
  },
  {
    id: 'hist-2011-tohoku',
    kind: 'historical',
    year: 2011,
    title: { hu: 'Tóhokui földrengés és szökőár, 2011', en: 'Tōhoku earthquake and tsunami, 2011' },
    summary: {
      hu: 'Japán legerősebb műszeresen mért földrengése, pusztító szökőárral és a fukusimai atomerőmű-balesettel.',
      en: 'Japan\'s strongest instrumentally recorded earthquake, with a devastating tsunami and the Fukushima nuclear accident.',
    },
    briefing: {
      hu: '2011. március 11-én 05:46-kor (UTC) 9,0–9,1-es magnitúdójú rengés pattant ki Honsú keleti partjainál. A szökőár fél órán belül elérte a partot, helyenként 40 méteres magasságig futott fel, és elárasztotta a Fukusima Daiicsi atomerőművet. A rekonstrukció a rengéstől indul; a szökőár, az ipari baleset és az ellátási zavarok a modellekből következnek.',
      en: 'At 05:46 UTC on 11 March 2011 a magnitude 9.0–9.1 earthquake struck off the east coast of Honshu. The tsunami reached the coast within half an hour, ran up to 40 metres in places and flooded the Fukushima Daiichi nuclear power plant. The reconstruction starts from the earthquake; the tsunami, the industrial accident and the supply disruptions follow from the models.',
    },
    region: { hu: 'Japán, Tóhoku régió', en: 'Japan, Tōhoku region' },
    startDate: '2011-03-10T00:00:00Z', seed: 20110311,
    config: { mode: 'observer', naturalHazards: false, aiGovernments: true },
    focus: { lat: 38.3, lon: 141.5, altitudeKm: 2400 },
    steps: [
      { day: 1 + 6 / 24, spawn: 'earthquake', lat: 38.297, lon: 142.373, params: { magnitude: 9.1, depthKm: 29, faultType: 'thrust', ruptureKm: 450, strikeDeg: 200, ruptureShare: 0.55 } },
    ],
    facts: [
      f('Időpont', 'Time', '2011. március 11., 05:46 UTC', '11 March 2011, 05:46 UTC'),
      f('Magnitúdó', 'Magnitude', 'Mw 9,0–9,1'),
      f('Fészekmélység', 'Focal depth', 'kb. 29 km', 'about 29 km'),
      f('Halottak és eltűntek', 'Dead and missing', 'kb. 19 700 halott és 2 500 eltűnt', 'about 19,700 dead and 2,500 missing'),
      f('Legnagyobb partra futási magasság', 'Maximum run-up', 'kb. 40 m (Mijako térsége)', 'about 40 m (near Miyako)'),
      f('Kitelepítettek', 'Evacuees', 'több mint 400 000 fő', 'more than 400,000'),
      f('Anyagi kár', 'Economic damage', 'kb. 235 milliárd USD (Világbank-becslés)', 'about USD 235 billion (World Bank estimate)'),
      f('Ipari baleset', 'Industrial accident', 'Fukusima Daiicsi, INES 7', 'Fukushima Daiichi, INES 7'),
    ],
    sources: [
      { title: 'USGS Earthquake Hazards Program — M 9.1 2011 Great Tohoku Earthquake, Japan', url: 'https://earthquake.usgs.gov/earthquakes/eventpage/official20110311054624120_30' },
      { title: 'Fire and Disaster Management Agency of Japan — damage reports on the 2011 off the Pacific coast of Tōhoku Earthquake' },
      { title: 'NOAA NCEI/WDS Global Historical Tsunami Database', url: 'https://www.ngdc.noaa.gov/hazard/tsu_db.shtml' },
    ],
    disclaimer: HIST_NOTE,
    variants: [
      {
        id: 'no-warning',
        title: { hu: 'Mi lett volna riasztás és kitelepítés nélkül?', en: 'What if there had been no warning and evacuation?' },
        summary: {
          hu: 'A hatóságok nem adnak ki szökőár-riasztást, a parti lakosság a helyén marad.',
          en: 'The authorities issue no tsunami warning and the coastal population stays in place.',
        },
        config: { aiGovernments: false },
      },
    ],
  },
  {
    id: 'hist-2010-haiti',
    kind: 'historical',
    year: 2010,
    title: { hu: 'Haiti földrengés, 2010', en: 'Haiti earthquake, 2010' },
    summary: {
      hu: 'Közepesen nagy, sekély fészkű rengés közvetlenül egy sűrűn lakott, sérülékeny főváros mellett – a sebezhetőség szerepének iskolapéldája.',
      en: 'A moderately large, shallow earthquake right next to a densely populated, vulnerable capital — a textbook case of the role of vulnerability.',
    },
    briefing: {
      hu: '2010. január 12-én 21:53-kor (UTC) 7,0-es magnitúdójú rengés pattant ki mintegy 25 kilométerre Port-au-Prince-től, 13 kilométer mélyen. A pusztítás mértékét nem a rengés ereje, hanem az épületek és az ellátórendszerek sérülékenysége határozta meg. Az alternatív változat ugyanezt a rengést egy felkészültebb ország nagyvárosa alá helyezi.',
      en: 'At 21:53 UTC on 12 January 2010 a magnitude 7.0 earthquake struck about 25 km from Port-au-Prince at a depth of 13 km. The scale of destruction was set not by the strength of the shaking but by the fragility of buildings and lifelines. The alternative version puts the same earthquake under a large city of a better-prepared country.',
    },
    region: { hu: 'Haiti', en: 'Haiti' },
    startDate: '2010-01-12T00:00:00Z', seed: 20100112,
    config: { mode: 'observer', naturalHazards: false, aiGovernments: true },
    focus: { lat: 18.5, lon: -72.4, altitudeKm: 900 },
    steps: [
      { day: 22 / 24, spawn: 'earthquake', lat: 18.457, lon: -72.533, params: { magnitude: 7.0, depthKm: 13, faultType: 'strike-slip' } },
    ],
    facts: [
      f('Időpont', 'Time', '2010. január 12., 21:53 UTC', '12 January 2010, 21:53 UTC'),
      f('Magnitúdó', 'Magnitude', 'Mw 7,0', 'Mw 7.0'),
      f('Fészekmélység', 'Focal depth', '13 km'),
      f('Halálos áldozatok', 'Deaths', 'a becslések 100 000 és 316 000 fő között szórnak', 'estimates range from 100,000 to 316,000'),
      f('Otthonukat elhagyni kényszerültek', 'Displaced', 'kb. 1,5 millió fő', 'about 1.5 million'),
      f('Anyagi kár', 'Economic damage', 'kb. 8 milliárd USD – az ország éves GDP-jét meghaladó összeg', 'about USD 8 billion — more than the country\'s annual GDP'),
    ],
    sources: [
      { title: 'USGS Earthquake Hazards Program — M 7.0 Haiti region, 2010', url: 'https://earthquake.usgs.gov/earthquakes/eventpage/usp000h60h' },
      { title: 'Government of the Republic of Haiti (2010): Haiti Earthquake PDNA — Assessment of damage, losses, general and sectoral needs' },
    ],
    disclaimer: HIST_NOTE,
    variants: [
      {
        id: 'resilient-city',
        title: { hu: 'Ugyanez a rengés egy felkészültebb nagyváros alatt', en: 'The same earthquake under a better-prepared city' },
        summary: {
          hu: 'Azonos magnitúdó és mélység a japán Kóbe–Oszaka térségében: mennyit számít az építési mód és az ellátórendszerek ellenálló képessége?',
          en: 'The same magnitude and depth in the Kobe–Osaka area of Japan: how much do building standards and resilient lifelines matter?',
        },
        steps: [
          { day: 22 / 24, spawn: 'earthquake', lat: 34.6, lon: 135.05, params: { magnitude: 7.0, depthKm: 13, faultType: 'strike-slip' } },
        ],
        focus: { lat: 34.6, lon: 135.2, altitudeKm: 900 },
      },
    ],
  },
  {
    id: 'hist-1991-pinatubo',
    kind: 'historical',
    year: 1991,
    title: { hu: 'A Pinatubo kitörése, 1991', en: 'Eruption of Mount Pinatubo, 1991' },
    summary: {
      hu: 'A 20. század második legnagyobb vulkánkitörése: sikeres előrejelzés és kitelepítés, majd mérhető globális lehűlés.',
      en: 'The second-largest volcanic eruption of the 20th century: a successful forecast and evacuation, then measurable global cooling.',
    },
    briefing: {
      hu: '1991. június 15-én a Fülöp-szigeteki Pinatubo 6-os erősségű kitörése mintegy 20 millió tonna kén-dioxidot juttatott a sztratoszférába. A kitörést megelőző hetekben tízezreket telepítettek ki. A következő két évben a Föld átlaghőmérséklete körülbelül fél fokkal csökkent. Figyeld a hamufelhő terjedését, a légi közlekedés zavarait és az éghajlati hatást.',
      en: 'On 15 June 1991 the VEI 6 eruption of Pinatubo in the Philippines injected about 20 million tonnes of sulphur dioxide into the stratosphere. Tens of thousands had been evacuated in the preceding weeks. Over the next two years the Earth\'s mean temperature fell by about half a degree. Watch the ash cloud spread, air traffic being disrupted and the effect on climate.',
    },
    region: { hu: 'Fülöp-szigetek, Luzon', en: 'Philippines, Luzon' },
    startDate: '1991-06-08T00:00:00Z', seed: 19910615,
    config: { mode: 'observer', naturalHazards: false, aiGovernments: true },
    focus: { lat: 15.13, lon: 120.35, altitudeKm: 2200 },
    steps: [
      { day: 1, spawn: 'volcanic_eruption', lat: 15.13, lon: 120.35, params: { vei: 6, durationDays: 9, unrestDays: 5.25 } },
    ],
    facts: [
      f('Csúcskitörés', 'Climactic eruption', '1991. június 15.', '15 June 1991'),
      f('Kitörési index', 'Explosivity index', 'VEI 6'),
      f('Kitörési felhő magassága', 'Plume height', 'kb. 35 km', 'about 35 km'),
      f('Sztratoszférába jutott kén-dioxid', 'Sulphur dioxide injected', 'kb. 20 millió tonna', 'about 20 million tonnes'),
      f('Halálos áldozatok', 'Deaths', 'kb. 850 fő', 'about 850'),
      f('Előzetesen kitelepítettek', 'Evacuated beforehand', 'legalább 60 000 fő', 'at least 60,000'),
      f('Globális lehűlés', 'Global cooling', 'kb. 0,5 °C 1991–1993 között', 'about 0.5 °C in 1991–1993'),
    ],
    sources: [
      { title: 'Newhall, Hendley & Stauffer (1997): The Cataclysmic 1991 Eruption of Mount Pinatubo, Philippines. USGS Fact Sheet 113-97', url: 'https://pubs.usgs.gov/fs/1997/fs113-97/' },
      { title: 'Smithsonian Institution Global Volcanism Program — Pinatubo', url: 'https://volcano.si.edu/volcano.cfm?vn=273083' },
    ],
    disclaimer: HIST_NOTE,
    variants: [
      {
        id: 'no-evacuation',
        title: { hu: 'Mi lett volna előrejelzés és kitelepítés nélkül?', en: 'What if there had been no forecast and evacuation?' },
        summary: { hu: 'A hatóságok nem rendelnek el kitelepítést a kitörés előtt.', en: 'The authorities order no evacuation before the eruption.' },
        config: { aiGovernments: false },
      },
    ],
  },
  {
    id: 'hist-2010-eyjafjallajokull',
    kind: 'historical',
    year: 2010,
    title: { hu: 'Az Eyjafjallajökull kitörése, 2010', en: 'Eruption of Eyjafjallajökull, 2010' },
    summary: {
      hu: 'Közepes erősségű izlandi kitörés, amely áldozatok nélkül is napokra megbénította Európa légi közlekedését.',
      en: 'A moderate Icelandic eruption that, without casualties, paralysed European air traffic for days.',
    },
    briefing: {
      hu: '2010. április 14-én robbanásos szakaszba lépett az Eyjafjallajökull kitörése. A finom hamut a magaslégköri szél Európa fölé sodorta; április 15. és 21. között mintegy százezer járatot töröltek. A forgatókönyv azt mutatja meg, hogyan lesz egy helyi természeti eseményből kontinensnyi infrastrukturális zavar.',
      en: 'On 14 April 2010 the eruption of Eyjafjallajökull entered its explosive phase. High-altitude winds carried the fine ash over Europe; about a hundred thousand flights were cancelled between 15 and 21 April. The scenario shows how a local natural event becomes a continent-wide infrastructure disruption.',
    },
    region: { hu: 'Izland és Európa', en: 'Iceland and Europe' },
    startDate: '2010-04-12T00:00:00Z', seed: 20100414,
    config: { mode: 'observer', naturalHazards: false, aiGovernments: true },
    focus: { lat: 58, lon: -5, altitudeKm: 5200 },
    steps: [
      { day: 2.05, spawn: 'volcanic_eruption', lat: 63.63, lon: -19.62, params: { vei: 4, durationDays: 38 } },
    ],
    facts: [
      f('Robbanásos szakasz kezdete', 'Start of explosive phase', '2010. április 14.', '14 April 2010'),
      f('Kitörési index', 'Explosivity index', 'VEI 4'),
      f('Törölt járatok', 'Flights cancelled', 'kb. 100 000 (április 15–21.)', 'about 100,000 (15–21 April)'),
      f('Érintett utasok', 'Passengers affected', 'kb. 10 millió fő', 'about 10 million'),
      f('Légitársaságok bevételkiesése', 'Airline revenue lost', 'kb. 1,7 milliárd USD (IATA-becslés)', 'about USD 1.7 billion (IATA estimate)'),
      f('Halálos áldozatok', 'Deaths', 'nem volt', 'none'),
    ],
    sources: [
      { title: 'Smithsonian Institution Global Volcanism Program — Eyjafjallajökull', url: 'https://volcano.si.edu/volcano.cfm?vn=372020' },
      { title: 'EUROCONTROL (2010): Ash-cloud of April and May 2010 — Impact on Air Traffic' },
      { title: 'IATA Economic Briefing (May 2010): The impact of Eyjafjallajökull\'s volcanic ash plume' },
    ],
    disclaimer: HIST_NOTE,
    variants: [
      {
        id: 'vei6',
        title: { hu: 'Mi lett volna, ha százszor nagyobb a kitörés?', en: 'What if the eruption had been a hundred times larger?' },
        summary: { hu: 'Ugyanott VEI 6 erősségű kitörés: a hamu és az éghajlati hatás már nem csak a repülést érinti.', en: 'A VEI 6 eruption at the same place: the ash and the climate effect reach far beyond aviation.' },
        steps: [
          { day: 2.05, spawn: 'volcanic_eruption', lat: 63.63, lon: -19.62, params: { vei: 6, durationDays: 38 } },
        ],
      },
    ],
  },
  {
    id: 'hist-2005-katrina',
    kind: 'historical',
    year: 2005,
    title: { hu: 'A Katrina hurrikán, 2005', en: 'Hurricane Katrina, 2005' },
    summary: {
      hu: 'A Mexikói-öbölben 5-ös kategóriájúra erősödött vihar vihardagálya átszakította New Orleans gátjait.',
      en: 'The storm surge of a hurricane that had reached category 5 over the Gulf of Mexico breached the levees of New Orleans.',
    },
    briefing: {
      hu: '2005. augusztus 28-án a Katrina a Mexikói-öböl közepén érte el legnagyobb erősségét, majd másnap 3-as kategóriájú hurrikánként ért partot Louisianában. A legtöbb áldozatot nem a szél, hanem a vihardagály és a gátszakadások okozták. A rekonstrukció az öböl közepéről indítja a vihart; a pályát és a partot érést a légköri modell alakítja.',
      en: 'On 28 August 2005 Katrina reached peak intensity over the central Gulf of Mexico and made landfall in Louisiana the next day as a category 3 hurricane. Most deaths were caused not by wind but by storm surge and levee failures. The reconstruction starts the storm in the central Gulf; track and landfall are shaped by the atmospheric model.',
    },
    region: { hu: 'Mexikói-öböl, az Egyesült Államok déli partvidéke', en: 'Gulf of Mexico, US Gulf Coast' },
    startDate: '2005-08-27T00:00:00Z', seed: 20050829,
    config: { mode: 'observer', naturalHazards: false, aiGovernments: true },
    focus: { lat: 28, lon: -89.5, altitudeKm: 2600 },
    steps: [
      { day: 1.5, spawn: 'tropical_cyclone', lat: 26.3, lon: -89.05, params: { category: 5, headingDeg: 352, sizeFactor: 1.6 } },
    ],
    facts: [
      f('Partot érés', 'Landfall', '2005. augusztus 29., Louisiana (3-as kategória)', '29 August 2005, Louisiana (category 3)'),
      f('Legnagyobb erősség', 'Peak intensity', '5-ös kategória, 902 hPa', 'category 5, 902 hPa'),
      f('Vihardagály', 'Storm surge', '7–8 m Mississippi állam partjainál', '7–8 m on the Mississippi coast'),
      f('Halálos áldozatok', 'Deaths', '1 392 fő (az NHC 2023-as felülvizsgálata; korábban 1 833)', '1,392 (NHC 2023 revision; previously 1,833)'),
      f('Anyagi kár', 'Economic damage', 'kb. 125 milliárd USD (akkori áron)', 'about USD 125 billion (2005 prices)'),
      f('Kitelepítettek', 'Evacuees', 'több mint 1 millió fő', 'more than 1 million'),
    ],
    sources: [
      { title: 'Knabb, Rhome & Brown: Tropical Cyclone Report — Hurricane Katrina (AL122005). National Hurricane Center', url: 'https://www.nhc.noaa.gov/data/tcr/AL122005_Katrina.pdf' },
      { title: 'NOAA National Centers for Environmental Information — Billion-Dollar Weather and Climate Disasters' },
    ],
    disclaimer: HIST_NOTE,
    variants: [
      {
        id: 'early-evacuation',
        title: { hu: 'Mi lett volna korábbi, teljes kitelepítéssel?', en: 'What if evacuation had been earlier and complete?' },
        summary: { hu: 'New Orleans csaknem teljes lakosságát már a vihar megerősödésekor kitelepítik.', en: 'Almost the whole population of New Orleans is evacuated as soon as the storm strengthens.' },
        extraSteps: [
          { day: 1.55, command: 'crisis:warn', city: 'New Orleans', payload: { level: 3 } },
          { day: 1.6, command: 'crisis:evacuate', city: 'New Orleans', payload: { fraction: 0.95 } },
        ],
      },
      {
        id: 'no-response',
        title: { hu: 'Mi lett volna riasztás nélkül?', en: 'What if there had been no warning?' },
        summary: { hu: 'A hatóságok nem adnak ki riasztást és nem rendelnek el kitelepítést.', en: 'The authorities issue no warning and order no evacuation.' },
        config: { aiGovernments: false },
      },
    ],
  },
  {
    id: 'hist-2013-haiyan',
    kind: 'historical',
    year: 2013,
    title: { hu: 'A Haiyan (Yolanda) tájfun, 2013', en: 'Typhoon Haiyan (Yolanda), 2013' },
    summary: {
      hu: 'A valaha partot ért egyik legerősebb trópusi ciklon a Fülöp-szigetek középső részén.',
      en: 'One of the most intense tropical cyclones ever to make landfall, in the central Philippines.',
    },
    briefing: {
      hu: '2013. november 8-án a Haiyan csúcserősségén érte el Samar és Leyte szigetét. A legtöbb áldozatot a Tacloban városát elöntő vihardagály követelte. A rekonstrukció a Fülöp-tengerről indítja a vihart két nappal a partot érés előtt.',
      en: 'On 8 November 2013 Haiyan struck Samar and Leyte at peak intensity. Most deaths were caused by the storm surge that inundated the city of Tacloban. The reconstruction starts the storm over the Philippine Sea two days before landfall.',
    },
    region: { hu: 'Fülöp-szigetek', en: 'Philippines' },
    startDate: '2013-11-05T00:00:00Z', seed: 20131108,
    config: { mode: 'observer', naturalHazards: false, aiGovernments: true },
    focus: { lat: 11, lon: 127.5, altitudeKm: 2800 },
    steps: [
      { day: 1.2, spawn: 'tropical_cyclone', lat: 8.6, lon: 134.5, params: { category: 5, headingDeg: 284 } },
    ],
    facts: [
      f('Partot érés', 'Landfall', '2013. november 8., Guiuan (Kelet-Samar)', '8 November 2013, Guiuan (Eastern Samar)'),
      f('Legnagyobb tartós szél', 'Peak sustained wind', '230 km/h (10 perces, JMA); 315 km/h (1 perces, JTWC)', '230 km/h (10-minute, JMA); 315 km/h (1-minute, JTWC)'),
      f('Legalacsonyabb légnyomás', 'Minimum pressure', '895 hPa'),
      f('Halottak és eltűntek', 'Dead and missing', 'több mint 6 300 halott és mintegy 1 000 eltűnt', 'more than 6,300 dead and about 1,000 missing'),
      f('Otthonukat elhagyni kényszerültek', 'Displaced', 'kb. 4 millió fő', 'about 4 million'),
      f('Anyagi kár', 'Economic damage', 'kb. 3 milliárd USD a Fülöp-szigeteken', 'about USD 3 billion in the Philippines'),
    ],
    sources: [
      { title: 'National Disaster Risk Reduction and Management Council (Philippines): Final Report re Effects of Typhoon "Yolanda" (Haiyan)' },
      { title: 'Japan Meteorological Agency — RSMC Tokyo Best Track Data' },
    ],
    disclaimer: HIST_NOTE,
    variants: [
      {
        id: 'no-response',
        title: { hu: 'Mi lett volna riasztás nélkül?', en: 'What if there had been no warning?' },
        summary: { hu: 'A hatóságok nem adnak ki riasztást és nem rendelnek el kitelepítést.', en: 'The authorities issue no warning and order no evacuation.' },
        config: { aiGovernments: false },
      },
    ],
  },
  {
    id: 'hist-2003-heatwave',
    kind: 'historical',
    year: 2003,
    title: { hu: 'Európai hőhullám, 2003', en: 'European heatwave, 2003' },
    summary: {
      hu: 'Csendes katasztrófa: a 2003-as nyár hősége több tízezer többlethalálozást okozott Nyugat- és Dél-Európában.',
      en: 'A silent disaster: the heat of summer 2003 caused tens of thousands of excess deaths in western and southern Europe.',
    },
    briefing: {
      hu: '2003 augusztusának első két hetében Franciaország nagy részén napokon át 35–40 °C-ot mértek. A hőség az időseket és a nagyvárosok lakóit sújtotta leginkább, megterhelte a kórházakat és az áramtermelést, a mezőgazdaságban pedig súlyos terméskiesést okozott. A hőhullámnak nincs látványos pusztítása – a következményei a statisztikákban jelennek meg.',
      en: 'In the first two weeks of August 2003 much of France recorded 35–40 °C for days. The heat hit the elderly and city dwellers hardest, strained hospitals and power generation and caused severe harvest losses. A heatwave has no spectacular destruction — its consequences appear in the statistics.',
    },
    region: { hu: 'Nyugat- és Dél-Európa', en: 'Western and southern Europe' },
    startDate: '2003-07-28T00:00:00Z', seed: 20030801,
    config: { mode: 'observer', naturalHazards: false, aiGovernments: false },
    focus: { lat: 46.5, lon: 3.5, altitudeKm: 3200 },
    steps: [
      { day: 4, spawn: 'heatwave', lat: 46.5, lon: 3.5, params: { peakAnomC: 11, durationDays: 14, radiusKm: 1150 } },
      { day: 2, spawn: 'drought', lat: 46, lon: 6, params: { intensity: 0.7, durationDays: 90, radiusKm: 1200 } },
    ],
    facts: [
      f('Időszak', 'Period', '2003. június–augusztus, csúcs augusztus 1–15.', 'June–August 2003, peak 1–15 August'),
      f('Többlethalálozás Európában', 'Excess deaths in Europe', 'több mint 70 000 fő', 'more than 70,000'),
      f('Többlethalálozás Franciaországban', 'Excess deaths in France', 'kb. 15 000 fő (augusztus 1–20.)', 'about 15,000 (1–20 August)'),
      f('Hőmérsékleti anomália', 'Temperature anomaly', 'a nyári átlag 3–5 °C-kal a sokévi átlag felett', 'summer mean 3–5 °C above the long-term average'),
      f('Mezőgazdasági és egyéb kár', 'Agricultural and other losses', 'kb. 13 milliárd euró', 'about EUR 13 billion'),
    ],
    sources: [
      { title: 'Robine et al. (2008): Death toll exceeded 70,000 in Europe during the summer of 2003. Comptes Rendus Biologies 331(2), 171–178', url: 'https://doi.org/10.1016/j.crvi.2007.12.001' },
      { title: 'UNEP (2004): Impacts of Summer 2003 Heat Wave in Europe. Environment Alert Bulletin 2' },
    ],
    disclaimer: HIST_NOTE,
    variants: [
      {
        id: 'heat-plans',
        title: { hu: 'Mi lett volna hőségriadó-tervekkel?', en: 'What if heat-health action plans had existed?' },
        summary: {
          hu: 'A kormányok riasztást adnak ki és megerősítik az egészségügyi ellátást – ahogyan azt a 2003 után bevezetett hőségtervek előírják.',
          en: 'Governments issue alerts and reinforce health care — as the heat plans introduced after 2003 prescribe.',
        },
        config: { aiGovernments: true },
      },
    ],
  },
  {
    id: 'hist-2013-chelyabinsk',
    kind: 'historical',
    year: 2013,
    title: { hu: 'A cseljabinszki meteor, 2013', en: 'The Chelyabinsk meteor, 2013' },
    summary: {
      hu: 'Egy mintegy 20 méteres kisbolygó előjelzés nélkül robbant fel egy milliós város közelében – a sérüléseket a lökéshullám által betört ablakok okozták.',
      en: 'An asteroid about 20 metres across exploded without warning near a city of a million — the injuries were caused by windows shattered by the blast wave.',
    },
    briefing: {
      hu: '2013. február 15-én 03:20-kor (UTC) egy kőmeteorit lapos szögben, mintegy 19 km/s sebességgel lépett a légkörbe, és közel 30 kilométer magasan robbant szét. A felszabaduló energia körülbelül 500 kilotonna TNT-nek felelt meg. A test a Nap irányából érkezett, ezért senki sem észlelte előre.',
      en: 'At 03:20 UTC on 15 February 2013 a stony meteoroid entered the atmosphere at a shallow angle at about 19 km/s and broke up at an altitude of nearly 30 km. The energy released was equivalent to about 500 kilotons of TNT. The object came from the direction of the Sun, so nobody saw it coming.',
    },
    region: { hu: 'Oroszország, Dél-Urál', en: 'Russia, Southern Urals' },
    startDate: '2013-02-14T00:00:00Z', seed: 20130215,
    config: { mode: 'observer', naturalHazards: false, aiGovernments: true },
    focus: { lat: 54.9, lon: 61.2, altitudeKm: 1400 },
    steps: [
      { day: 1 + 3.33 / 24, spawn: 'meteor_impact', lat: 54.82, lon: 61.12, params: { diameterM: 19, velocityKms: 19, angleDeg: 18, density: 'stone', leadDays: 0 } },
    ],
    facts: [
      f('Időpont', 'Time', '2013. február 15., 03:20 UTC', '15 February 2013, 03:20 UTC'),
      f('Átmérő', 'Diameter', 'kb. 19–20 m', 'about 19–20 m'),
      f('Belépési sebesség', 'Entry speed', 'kb. 19 km/s', 'about 19 km/s'),
      f('Felszabadult energia', 'Energy released', 'kb. 500 kilotonna TNT', 'about 500 kilotons TNT'),
      f('Robbanás magassága', 'Airburst altitude', 'kb. 30 km', 'about 30 km'),
      f('Sérültek', 'Injured', 'kb. 1 500 fő (főként üvegszilánkoktól)', 'about 1,500 (mostly from flying glass)'),
      f('Megrongált épületek', 'Buildings damaged', 'több mint 7 000', 'more than 7,000'),
      f('Halálos áldozatok', 'Deaths', 'nem volt', 'none'),
    ],
    sources: [
      { title: 'Popova et al. (2013): Chelyabinsk Airburst, Damage Assessment, Meteorite Recovery, and Characterization. Science 342(6162), 1069–1073', url: 'https://doi.org/10.1126/science.1242642' },
      { title: 'NASA/JPL Center for Near Earth Object Studies — Fireball and Bolide Data', url: 'https://cneos.jpl.nasa.gov/fireballs/' },
    ],
    disclaimer: HIST_NOTE,
    variants: [
      {
        id: 'steep-entry',
        title: { hu: 'Mi lett volna meredekebb belépési szöggel?', en: 'What if the entry had been steeper?' },
        summary: { hu: 'Ugyanaz a test 60 fokos szögben érkezik: mélyebbre hatol, a lökéshullám erősebb a felszínen.', en: 'The same object arrives at 60 degrees: it penetrates deeper and the blast is stronger at the surface.' },
        steps: [
          { day: 1 + 3.33 / 24, spawn: 'meteor_impact', lat: 54.82, lon: 61.12, params: { diameterM: 19, velocityKms: 19, angleDeg: 60, density: 'stone', leadDays: 0 } },
        ],
      },
    ],
  },
  {
    id: 'hist-1908-tunguska',
    kind: 'historical',
    year: 1908,
    title: { hu: 'A tunguszkai esemény, 1908', en: 'The Tunguska event, 1908' },
    summary: {
      hu: 'A feljegyzett történelem legnagyobb kozmikus légrobbanása több mint kétezer négyzetkilométernyi szibériai erdőt döntött ki.',
      en: 'The largest cosmic airburst in recorded history flattened more than two thousand square kilometres of Siberian forest.',
    },
    briefing: {
      hu: '1908. június 30-án reggel egy 50–60 méteres test robbant fel 5–10 kilométer magasan a Köves-Tunguszka folyó fölött. A robbanás ereje 10–15 megatonna TNT-nek felelt meg; a szinte lakatlan vidéken megerősített halálos áldozat nem volt. A rekonstrukció a mai világmodellen fut: a térség ma is ritkán lakott. Az alternatív változat ugyanezt a testet egy nagyváros fölé helyezi.',
      en: 'On the morning of 30 June 1908 an object 50–60 metres across exploded 5–10 km above the Stony Tunguska river. The blast was equivalent to 10–15 megatons of TNT; in the almost uninhabited region there were no confirmed deaths. The reconstruction runs on today\'s world model: the area is still sparsely populated. The alternative version puts the same object above a large city.',
    },
    region: { hu: 'Oroszország, Közép-Szibéria', en: 'Russia, Central Siberia' },
    startDate: '1908-06-29T00:00:00Z', seed: 19080630,
    config: { mode: 'observer', naturalHazards: false, aiGovernments: true },
    focus: { lat: 60.9, lon: 101.9, altitudeKm: 2200 },
    steps: [
      { day: 1 + 0.25 / 24, spawn: 'meteor_impact', lat: 60.886, lon: 101.894, params: { diameterM: 55, velocityKms: 15, angleDeg: 35, density: 'stone', leadDays: 0 } },
    ],
    facts: [
      f('Időpont', 'Time', '1908. június 30., kb. 00:14 UTC (helyi idő szerint 7:14)', '30 June 1908, about 00:14 UTC (7:14 local time)'),
      f('A test mérete', 'Size of the object', 'kb. 50–60 m', 'about 50–60 m'),
      f('Felszabadult energia', 'Energy released', '10–15 megatonna TNT (a becslések 3 és 30 Mt között szórnak)', '10–15 megatons TNT (estimates range from 3 to 30 Mt)'),
      f('Robbanás magassága', 'Airburst altitude', '5–10 km'),
      f('Kidőlt erdő', 'Forest flattened', 'kb. 2 150 km², mintegy 80 millió fa', 'about 2,150 km², some 80 million trees'),
      f('Halálos áldozatok', 'Deaths', 'megerősített áldozat nem volt', 'no confirmed deaths'),
    ],
    sources: [
      { title: 'Longo (2007): The Tunguska Event. In: Comet/Asteroid Impacts and Human Society, Springer, 303–330' },
      { title: 'Boslough & Crawford (2008): Low-altitude airbursts and the impact threat. International Journal of Impact Engineering 35(12), 1441–1448', url: 'https://doi.org/10.1016/j.ijimpeng.2008.07.053' },
    ],
    disclaimer: HIST_NOTE,
    variants: [
      {
        id: 'over-city',
        title: { hu: 'Mi lett volna egy nagyváros fölött?', en: 'What if it had happened above a large city?' },
        summary: {
          hu: 'Ugyanaz a test Szentpétervár fölött robban fel – gyakran idézett gondolatkísérlet arról, mit jelent néhány órányi eltérés.',
          en: 'The same object explodes above Saint Petersburg — an often-quoted thought experiment about what a few hours\' difference means.',
        },
        steps: [
          { day: 1 + 0.25 / 24, spawn: 'meteor_impact', lat: 59.94, lon: 30.31, params: { diameterM: 55, velocityKms: 15, angleDeg: 35, density: 'stone', leadDays: 0 } },
        ],
        focus: { lat: 59.94, lon: 30.31, altitudeKm: 1400 },
      },
    ],
  },

  // ============================================================ alternative history: "what if it happened today?"
  {
    id: 'alt-tambora-today',
    kind: 'althistory',
    year: 1815,
    title: { hu: 'Tambora ma: a nyár nélküli év', en: 'Tambora today: the year without a summer' },
    summary: {
      hu: 'A feljegyzett történelem legnagyobb vulkánkitörése a mai, nyolcmilliárdos, összekapcsolt világban.',
      en: 'The largest volcanic eruption in recorded history in today\'s connected world of eight billion people.',
    },
    briefing: {
      hu: 'Az indonéz Tambora 1815. áprilisi, 7-es erősségű kitörése után 1816-ban az északi féltekén elmaradt a nyár: fagyok, terméskiesés és éhínség következett Európában és Észak-Amerikában. Mi történne ma? Kövesd a hamuhullást, a légi közlekedés leállását, a globális lehűlést, majd hónapokkal később az élelmiszerárak és a társadalmi stabilitás alakulását.',
      en: 'After the VEI 7 eruption of Tambora in Indonesia in April 1815, the northern hemisphere had no summer in 1816: frosts, failed harvests and famine followed in Europe and North America. What would happen today? Follow the ashfall, the grounding of aviation, the global cooling and, months later, food prices and social stability.',
    },
    region: { hu: 'Indonézia, Sumbawa – majd az egész világ', en: 'Indonesia, Sumbawa — then the whole world' },
    startDate: '2030-04-01T00:00:00Z', seed: 1815,
    config: { mode: 'observer', naturalHazards: true, hazardRate: 0.5, aiGovernments: true },
    focus: { lat: -8.25, lon: 118, altitudeKm: 4200 },
    steps: [
      { day: 4, spawn: 'volcanic_eruption', lat: -8.25, lon: 118.0, params: { vei: 7, durationDays: 12, unrestDays: 5 } },
    ],
    facts: [
      f('Csúcskitörés', 'Climactic eruption', '1815. április 10–11.', '10–11 April 1815'),
      f('Kitörési index', 'Explosivity index', 'VEI 7'),
      f('Kidobott anyag', 'Erupted volume', 'kb. 150 km³ (tefra)', 'about 150 km³ (tephra)'),
      f('Halálos áldozatok a térségben', 'Deaths in the region', 'legalább 71 000 fő (kitörés, éhínség, betegségek)', 'at least 71,000 (eruption, famine, disease)'),
      f('Globális lehűlés', 'Global cooling', '0,4–0,7 °C 1816-ban', '0.4–0.7 °C in 1816'),
      f('Következmény', 'Aftermath', '1816: „a nyár nélküli év” – terméskiesés és éhínség az északi féltekén', '1816: the "year without a summer" — crop failure and famine in the northern hemisphere'),
    ],
    sources: [
      { title: 'Oppenheimer (2003): Climatic, environmental and human consequences of the largest known historic eruption: Tambora volcano (Indonesia) 1815. Progress in Physical Geography 27(2), 230–259', url: 'https://doi.org/10.1191/0309133303pp379ra' },
      { title: 'Smithsonian Institution Global Volcanism Program — Tambora', url: 'https://volcano.si.edu/volcano.cfm?vn=264040' },
    ],
    disclaimer: ALT_NOTE,
  },
  {
    id: 'alt-carrington-today',
    kind: 'althistory',
    year: 1859,
    title: { hu: 'Carrington-esemény ma', en: 'A Carrington event today' },
    summary: {
      hu: 'A feljegyzett legerősebb geomágneses vihar 1859-ben távíróvonalakat égetett ki. Ma áramhálózatok, műholdak és a navigáció a tét.',
      en: 'The strongest recorded geomagnetic storm burned out telegraph lines in 1859. Today power grids, satellites and navigation are at stake.',
    },
    briefing: {
      hu: '1859. szeptember 1-jén Richard Carrington rendkívüli napkitörést figyelt meg; a koronakidobódás alig 17,6 óra alatt érte el a Földet. A sarki fény a trópusokig látszott, a távírórendszerek világszerte meghibásodtak. A forgatókönyv hasonló erejű napvihart indít: figyeld a magas szélességek áramhálózatait, a távközlést és a légi közlekedést, majd a kimaradások gazdasági következményeit.',
      en: 'On 1 September 1859 Richard Carrington observed an exceptional solar flare; the coronal mass ejection reached the Earth in just 17.6 hours. Auroras were seen down to the tropics and telegraph systems failed worldwide. The scenario launches a solar storm of similar strength: watch the high-latitude power grids, telecommunications and aviation, then the economic consequences of the outages.',
    },
    region: { hu: 'Az egész Föld, főként a magas szélességek', en: 'The whole Earth, mainly high latitudes' },
    startDate: '2030-08-28T00:00:00Z', seed: 1859,
    config: { mode: 'observer', naturalHazards: true, hazardRate: 0.5, aiGovernments: true },
    focus: { lat: 55, lon: -40, altitudeKm: 16000 },
    steps: [
      { day: 4.47, spawn: 'solar_storm', params: { flareClass: 45, cmeSpeedKms: 2400, earthDirected: true } },
    ],
    facts: [
      f('Napkitörés megfigyelése', 'Flare observed', '1859. szeptember 1., 11:18 UTC', '1 September 1859, 11:18 UTC'),
      f('A koronakidobódás útja', 'CME transit time', 'kb. 17,6 óra', 'about 17.6 hours'),
      f('A kitörés becsült erőssége', 'Estimated flare strength', 'kb. X45 (újabb becslés; a korábbiak X10 felett)', 'about X45 (recent estimate; earlier ones above X10)'),
      f('A vihar becsült erőssége', 'Estimated storm strength', 'Dst kb. −900 nT (a becslések −850 és −1 750 nT között)', 'Dst about −900 nT (estimates from −850 to −1,750 nT)'),
      f('Sarki fény', 'Aurora', 'a 20. szélességi fok környékéig (Karib-térség, Hawaii)', 'down to about 20° latitude (Caribbean, Hawaii)'),
      f('Hatás', 'Effects', 'távíróvonalak meghibásodása, szikrázó berendezések Európában és Észak-Amerikában', 'telegraph failures and sparking equipment in Europe and North America'),
    ],
    sources: [
      { title: 'Cliver & Dietrich (2013): The 1859 space weather event revisited: limits of extreme activity. Journal of Space Weather and Space Climate 3, A31', url: 'https://doi.org/10.1051/swsc/2013053' },
      { title: 'National Research Council (2008): Severe Space Weather Events — Understanding Societal and Economic Impacts. The National Academies Press', url: 'https://doi.org/10.17226/12507' },
    ],
    disclaimer: ALT_NOTE,
  },
  {
    id: 'alt-1918-today',
    kind: 'althistory',
    year: 1918,
    title: { hu: '1918 léptékű világjárvány ma', en: 'A 1918-scale pandemic today' },
    summary: {
      hu: 'Az 1918–1919-es világjárvány a népesség harmadát megfertőzte. Hogyan terjedne egy hasonlóan súlyos, kitalált kórokozó a légi közlekedés korában?',
      en: 'The pandemic of 1918–1919 infected a third of humanity. How would a similarly severe invented pathogen spread in the age of air travel?',
    },
    briefing: {
      hu: 'A 20. század legsúlyosabb világjárványa három hullámban vonult végig a Földön, és a becslések szerint legalább 50 millió ember halálát okozta. A forgatókönyv egy hasonló terjedőképességű és súlyosságú, kitalált kórokozóprofilt indít el a mai világban. Figyeld a hullámokat, a kórházak terhelését, a kormányok intézkedéseit, az oltási programokat – és azt, mibe kerül mindez a gazdaságnak.',
      en: 'The worst pandemic of the 20th century crossed the Earth in three waves and is estimated to have killed at least 50 million people. The scenario releases an invented pathogen profile of similar transmissibility and severity into today\'s world. Watch the waves, hospital load, government measures, vaccination programmes — and what it all costs the economy.',
    },
    region: { hu: 'Világszerte', en: 'Worldwide' },
    startDate: '2030-02-01T00:00:00Z', seed: 1918,
    config: { mode: 'observer', naturalHazards: true, hazardRate: 0.4, aiGovernments: true },
    focus: { lat: 30, lon: 10, altitudeKm: 16000 },
    steps: [
      { day: 5, spawn: 'epidemic', lat: 39.1, lon: -94.6, params: { seedCases: 300 }, pathogen: { agent: 'virus', role: 'severe-pandemic' } },
    ],
    facts: [
      f('Időszak', 'Period', '1918–1919, három hullám', '1918–1919, three waves'),
      f('Megfertőződöttek', 'Infected', 'kb. 500 millió fő – az akkori népesség harmada', 'about 500 million — a third of the population at the time'),
      f('Halálos áldozatok', 'Deaths', 'legalább 50 millió (a becslések 17 és 100 millió között szórnak)', 'at least 50 million (estimates range from 17 to 100 million)'),
      f('Sajátosság', 'Distinctive feature', 'szokatlanul magas halálozás a 20–40 éves felnőttek körében', 'unusually high mortality among adults aged 20–40'),
      f('A világ népessége akkor', 'World population then', 'kb. 1,8 milliárd fő', 'about 1.8 billion'),
    ],
    sources: [
      { title: 'Taubenberger & Morens (2006): 1918 Influenza: the Mother of All Pandemics. Emerging Infectious Diseases 12(1), 15–22', url: 'https://doi.org/10.3201/eid1201.050979' },
      { title: 'Johnson & Mueller (2002): Updating the accounts: global mortality of the 1918–1920 "Spanish" influenza pandemic. Bulletin of the History of Medicine 76(1), 105–115' },
    ],
    disclaimer: {
      hu: `${ALT_NOTE.hu} ${EPI_NOTE.hu}`,
      en: `${ALT_NOTE.en} ${EPI_NOTE.en}`,
    },
    variants: [
      {
        id: 'no-measures',
        title: { hu: 'Mi lenne intézkedések nélkül?', en: 'What if nothing were done?' },
        summary: { hu: 'A kormányok nem vezetnek be korlátozásokat, és nem indítanak oltási programot.', en: 'Governments introduce no restrictions and start no vaccination programmes.' },
        config: { aiGovernments: false },
      },
    ],
  },
  {
    id: 'alt-toba-today',
    kind: 'althistory',
    year: -72000,
    title: { hu: 'Szupervulkán: Toba-léptékű kitörés', en: 'Supervolcano: a Toba-scale eruption' },
    summary: {
      hu: 'A negyedidőszak legnagyobb ismert kitörése 74 ezer éve történt Szumátrán. Civilizációs léptékű próba a mai világnak.',
      en: 'The largest known eruption of the Quaternary took place on Sumatra 74,000 years ago. A civilisation-scale test for today\'s world.',
    },
    briefing: {
      hu: 'A Toba mintegy 74 ezer éve több ezer köbkilométer anyagot dobott ki; a hamu egész Dél-Ázsiát beborította. A forgatókönyv egy 8-as erősségű kitörést indít ugyanott: évekig tartó vulkáni tél, összeomló termések és világméretű ellátási válság várható. A kérdés nem az, hogy lesz-e katasztrófa, hanem az, hogy mi marad működőképes.',
      en: 'About 74,000 years ago Toba erupted thousands of cubic kilometres of material; ash covered all of South Asia. The scenario starts a VEI 8 eruption at the same place: expect years of volcanic winter, failing harvests and a worldwide supply crisis. The question is not whether there will be a catastrophe but what keeps working.',
    },
    region: { hu: 'Indonézia, Szumátra – majd az egész világ', en: 'Indonesia, Sumatra — then the whole world' },
    startDate: '2030-06-01T00:00:00Z', seed: 74000,
    config: { mode: 'observer', naturalHazards: true, hazardRate: 0.5, aiGovernments: true },
    focus: { lat: 2.6, lon: 98.8, altitudeKm: 6500 },
    steps: [
      { day: 2, spawn: 'volcanic_eruption', lat: 2.59, lon: 98.83, params: { vei: 8, durationDays: 14, unrestDays: 4 } },
    ],
    facts: [
      f('Időpont', 'Date', 'kb. 74 000 évvel ezelőtt', 'about 74,000 years ago'),
      f('Kitörési index', 'Explosivity index', 'VEI 8'),
      f('Kidobott anyag', 'Erupted volume', 'legalább 2 800 km³ (magmaegyenérték)', 'at least 2,800 km³ (dense-rock equivalent)'),
      f('Hamutakaró', 'Ash blanket', 'Dél-Ázsia nagy részén több centiméter vastagon', 'several centimetres over much of South Asia'),
      f('Éghajlati hatás', 'Climate effect', 'több évig tartó lehűlés; mértéke vitatott (a modellek 3–5 °C-ot is adnak)', 'cooling for several years; its size is debated (models give up to 3–5 °C)'),
    ],
    sources: [
      { title: 'Chesner, Rose, Deino, Drake & Westgate (1991): Eruptive history of Earth\'s largest Quaternary caldera (Toba, Indonesia) clarified. Geology 19(3), 200–203' },
      { title: 'Smithsonian Institution Global Volcanism Program — Toba', url: 'https://volcano.si.edu/volcano.cfm?vn=261090' },
    ],
    disclaimer: ALT_NOTE,
  },
  {
    id: 'alt-impact-warning',
    kind: 'althistory',
    year: -66000000,
    title: { hu: 'Becsapódás egy év múlva', en: 'Impact in one year' },
    summary: {
      hu: 'A csillagászok egy kilométeres kisbolygót fedeznek fel ütközési pályán. Egy éved van felkészíteni a világot – válságkezelőként vagy megfigyelőként.',
      en: 'Astronomers discover a kilometre-sized asteroid on a collision course. You have one year to prepare the world — as crisis manager or observer.',
    },
    briefing: {
      hu: 'A Föld történetében többször előfordult nagy becsapódás; a legismertebb, a 66 millió évvel ezelőtti Chicxulub-esemény egy mintegy 10 kilométeres testhez köthető. Ez a forgatókönyv jóval kisebb, 1,2 kilométeres kisbolygóval számol, amely egy év múlva a Csendes-óceán északi részébe csapódik: szökőár a partokon, tüzek, majd a légkörbe jutó por miatt globális lehűlés. A figyelmeztetési idő alatt kitelepítés, készletezés és nemzetközi együttműködés dönt a kimenetelről.',
      en: 'Large impacts have happened several times in the Earth\'s history; the best known, the Chicxulub event 66 million years ago, is linked to an object about 10 km across. This scenario assumes a much smaller, 1.2 km asteroid that will strike the North Pacific in one year: tsunami on the coasts, fires, then global cooling from the dust lofted into the atmosphere. During the warning time evacuation, stockpiling and international cooperation decide the outcome.',
    },
    region: { hu: 'Csendes-óceán északi medencéje – majd az egész világ', en: 'North Pacific basin — then the whole world' },
    startDate: '2030-01-01T00:00:00Z', seed: 66,
    config: { mode: 'crisis', naturalHazards: true, hazardRate: 0.5, aiGovernments: true },
    player: { kind: 'org' },
    focus: { lat: 32, lon: -160, altitudeKm: 16000 },
    steps: [
      { day: 2, spawn: 'meteor_impact', lat: 32, lon: -160, params: { diameterM: 1200, velocityKms: 20, angleDeg: 45, density: 'stone', leadDays: 365 } },
    ],
    facts: [
      f('Chicxulub-becsapódás', 'Chicxulub impact', 'kb. 66 millió éve, mintegy 10 km-es test, 180–200 km-es kráter', 'about 66 million years ago, an object about 10 km across, a 180–200 km crater'),
      f('1 km-nél nagyobb földközeli kisbolygók', 'Near-Earth asteroids larger than 1 km', 'a becsült népesség több mint 95%-a ismert; egyik sincs ütközési pályán', 'more than 95% of the estimated population is known; none is on a collision course'),
      f('1 km-es test becsapódásának gyakorisága', 'Frequency of a 1 km impact', 'nagyságrendileg félmillió évente egyszer', 'of the order of once per half a million years'),
    ],
    sources: [
      { title: 'Schulte et al. (2010): The Chicxulub Asteroid Impact and Mass Extinction at the Cretaceous-Paleogene Boundary. Science 327(5970), 1214–1218', url: 'https://doi.org/10.1126/science.1177265' },
      { title: 'NASA/JPL Center for Near Earth Object Studies — Discovery Statistics', url: 'https://cneos.jpl.nasa.gov/stats/' },
    ],
    disclaimer: { hu: 'Kitalált forgatókönyv. Ismert kisbolygó nincs ütközési pályán a Földdel. Fiktív szimuláció, nem előrejelzés.', en: 'An invented scenario. No known asteroid is on a collision course with the Earth. A fictional simulation, not a forecast.' },
    goals: [
      { hu: 'Használd ki a figyelmeztetési időt: telepítsd ki a Csendes-óceán veszélyeztetett partjait.', en: 'Use the warning time: evacuate the threatened coasts of the Pacific.' },
      { hu: 'Készítsd fel az egészségügyet és az élelmiszer-ellátást a becsapódás utáni évekre.', en: 'Prepare health care and food supply for the years after the impact.' },
    ],
  },
];
