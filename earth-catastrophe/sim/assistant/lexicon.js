// Vocabulary of the assistant: word stems in accent-free form, Hungarian and English side by side.
// A stem matches any token that begins with it, so inflected forms need no listing; a stem
// written with a trailing "$" must match the whole token; "a+b" needs both, anywhere.

/** Event types, most specific first (the first hit wins; phrases may have several words). */
export const EVENT_WORDS = [
  ['geomagnetic_storm', ['geomagnes', 'magneses vihar', 'geomagnetic']],
  ['solar_storm', ['napvihar', 'napkitor', 'solar storm', 'solar flare', 'napkitoresek']],
  ['cosmic_event', ['szupernova', 'supernova', 'gammakitor', 'gamma ray', 'gamma sugar', 'kozmikus', 'cosmic']],
  ['meteor_impact', ['meteor', 'aszteroida', 'kisbolygo', 'becsapod', 'asteroid', 'impactor']],
  ['health_system_overload', ['korhazi tulterhel', 'hospital overload', 'health system overload']],
  ['humanitarian_crisis', ['humanitarius', 'humanitarian', 'menekultvalsag', 'refugee crisis']],
  ['food_crisis', ['elelmiszervalsag', 'elelmiszer valsag', 'ehinseg', 'food crisis', 'famine']],
  ['water_crisis', ['vizvalsag', 'vizhiany', 'vizellatasi valsag', 'water crisis', 'water shortage']],
  ['economic_crisis', ['gazdasagi valsag', 'recesszi', 'economic crisis', 'recession']],
  ['supply_chain_disruption', ['ellatasi zavar', 'ellatasi lanc', 'supply chain']],
  ['transport_disruption', ['kozlekedesi fennakad', 'kozlekedesi zavar', 'transport disruption', 'air traffic disruption']],
  ['comms_outage', ['hirkozlesi kies', 'internetkimarad', 'comms outage', 'communications outage', 'internet outage']],
  ['blackout', ['aramszun', 'aramkimarad', 'blackout', 'power outage', 'power cut']],
  ['industrial_accident', ['ipari baleset', 'ipari robban', 'atombaleset', 'nuklearis baleset', 'industrial accident', 'nuclear accident', 'chemical accident']],
  ['landslide', ['foldcsuszam', 'landslide', 'mudslide', 'hegyomlas']],
  ['subsidence', ['talajsully', 'subsidence', 'sinkhole']],
  ['tsunami', ['szokoar', 'cunami', 'tsunami']],
  ['earthquake', ['foldreng', 'utoreng', 'reng', 'earthquake', 'quake', 'aftershock', 'foldmozgas']],
  ['volcanic_eruption', ['vulkan', 'tuzhany', 'volcan', 'eruption', 'kitores']],
  ['tornado_outbreak', ['tornad']],
  ['lightning_strike', ['villamcsap', 'lightning']],
  ['blizzard', ['hovihar', 'blizzard', 'snowstorm']],
  ['cold_wave', ['hideghullam', 'extrem hideg', 'rendkivuli hideg', 'cold wave', 'cold snap']],
  ['heatwave', ['hohullam', 'hoseg', 'kanikul', 'heatwave', 'heat wave']],
  ['drought', ['aszaly', 'drought']],
  ['flood', ['arviz', 'aradas', 'villamarviz', 'flood']],
  ['wildfire', ['erdotuz', 'bozottuz', 'wildfire', 'bushfire', 'forest fire']],
  ['climate_shift', ['eghajlatvaltoz', 'klimavaltoz', 'climate shift', 'climate change']],
  ['thunderstorm', ['zivatar', 'thunderstorm', 'jegeso', 'hailstorm']],
  ['tropical_cyclone', ['ciklon', 'hurrikan', 'tajfun', 'cyclone', 'hurricane', 'typhoon', 'vihar', 'storm$', 'storms$']],
  ['epidemic', ['jarvany', 'vilagjarvany', 'pandemi', 'epidemi', 'outbreak', 'kitort virus', 'virus']],
];

/** Series that can be asked for. fmt: int | usd | pct (ratio) | dec; the first match wins. */
export const METRICS = [
  { id: 'deathsEpi', country: 'deathsEpi', fmt: 'int', hu: 'járványok halálos áldozatai', en: 'deaths from epidemics', w: ['jarvany halal', 'jarvany aldozat', 'jarvanyos halal', 'epidemic death', 'deaths from epidemic', 'pandemic death'] },
  { id: 'grid.peopleWithoutPower', fmt: 'int', hu: 'áramellátás nélkül élők', en: 'people without power', w: ['aram nelkul', 'without power', 'without electricity'] },
  { id: 'epidemic.newCases', fmt: 'int', hu: 'napi új fertőzések', en: 'new infections per day', w: ['uj fertoz', 'napi fertoz', 'new case', 'new infection', 'daily case'] },
  { id: 'hospitalLoad', country: 'hospitalLoad', fmt: 'pct', hu: 'kórházi terheltség', en: 'hospital load', w: ['korhaz', 'hospital', 'terheltseg', 'agykihasznalt'] },
  { id: 'displaced', country: 'displaced', fmt: 'int', hu: 'otthonukat elhagyni kényszerülők', en: 'displaced people', w: ['otthontalan', 'otthon nelkul', 'menekult', 'kitelepitett', 'lakohely', 'displaced', 'homeless', 'refugee'] },
  { id: 'injured', country: 'injured', fmt: 'int', hu: 'ellátásra szoruló sérültek', en: 'injured needing care', w: ['serult', 'sebesult', 'injur', 'wounded'] },
  { id: 'lossUsd', country: 'lossUsd', fmt: 'usd', hu: 'közvetlen anyagi kár', en: 'direct damage', w: ['anyagi kar', 'kar$', 'kart$', 'karok', 'karert', 'mekkora kar', 'karoso', 'vesztesegek osszege', 'damage', 'economic loss', 'cost of the'] },
  { id: 'gdp', country: 'gdpRatio', fmt: 'usd', hu: 'világgazdasági kibocsátás (GDP)', en: 'world output (GDP)', huLocal: 'éves gazdasági kibocsátás, GDP', enLocal: 'annual economic output, GDP', w: ['gdp', 'gazdasagi teljesitmeny', 'gazdasag', 'economy', 'economic output'] },
  { id: 'infectious', country: 'infectious', fmt: 'int', hu: 'fertőzőképes betegek', en: 'currently infectious people', w: ['fertozott', 'fertozes', 'fertozo', 'beteg', 'infect', 'cases$', 'sick$'] },
  { id: 'foodPriceIndex', fmt: 'pct', hu: 'élelmiszerár-index', en: 'food price index', w: ['elelmiszerar', 'food price'] },
  { id: 'food', country: 'food', fmt: 'pct', hu: 'élelmiszer-ellátás', en: 'food security', w: ['elelmiszer', 'food'] },
  { id: 'power', country: 'power', fmt: 'pct', hu: 'áramellátás', en: 'electricity supply', w: ['aramellat', 'aram$', 'villany', 'electricity', 'power supply'] },
  { id: 'water', country: 'water', fmt: 'pct', hu: 'vízellátás', en: 'water supply', w: ['vizellat', 'ivoviz', 'water supply', 'drinking water'] },
  { id: 'comms', country: 'comms', fmt: 'pct', hu: 'hírközlés', en: 'communications', w: ['hirkozles', 'tavkozles', 'internet', 'communications'] },
  { id: 'stability', country: 'stability', fmt: 'pct', hu: 'társadalmi stabilitás', en: 'social stability', w: ['stabilit'] },
  { id: 'globalTempAnom', fmt: 'temp', hu: 'globális hőmérsékleti eltérés', en: 'global temperature anomaly', w: ['homerseklet', 'temperature', 'felmeleged', 'warming'] },
  { id: 'tradeIndex', fmt: 'pct', hu: 'világkereskedelmi index', en: 'world trade index', w: ['kereskedel', 'trade'] },
  { id: 'airTrafficIndex', fmt: 'pct', hu: 'légiforgalmi index', en: 'air traffic index', w: ['legiforgal', 'repulo', 'air traffic', 'flights'] },
  { id: 'activeEvents', fmt: 'int', hu: 'aktív események száma', en: 'number of active events', w: ['aktiv esemeny', 'esemenyek szama', 'hany esemeny', 'active event', 'number of events', 'many events'] },
  { id: 'deaths', country: 'deaths', fmt: 'int', hu: 'halálos áldozatok', en: 'deaths', w: ['halal', 'halott', 'aldozat', 'meghalt', 'haltak meg', 'halt meg', 'elhuny', 'death', 'dead$', 'died', 'casualt', 'killed', 'victim', 'toll$'] },
  { id: 'population', country: 'pop', fmt: 'int', hu: 'népesség', en: 'population', w: ['nepesseg', 'lakossag$', 'lakossaga', 'lakosa', 'hanyan elnek', 'population', 'how many people live'] },
  { id: 'budget', world: false, country: 'budget', fmt: 'usd', hu: 'válságkeret', en: 'emergency budget', w: ['valsagkeret', 'koltsegvetes', 'keret$', 'penzunk', 'budget'] },
  { id: 'vaccinated', world: false, country: 'vaccinated', fmt: 'pct', hu: 'átoltottság', en: 'vaccination coverage', w: ['atoltott', 'beoltott', 'oltottsag', 'vaccinated', 'vaccination'] },
];

/** Player orders: command type → verbs / nouns that ask for it. */
/** A more specific series makes the general one of the same subject superfluous. */
export const METRIC_COVERS = { 'grid.peopleWithoutPower': 'power', foodPriceIndex: 'food', deathsEpi: 'deaths', 'epidemic.newCases': 'infectious', vaccinated: 'population' };

export const ORDER_WORDS = [
  ['crisis:evacuate', ['evakual', 'kitelepit', 'telepits', 'uritsd ki', 'uritsuk ki', 'menekits', 'evacuat']],
  ['crisis:warn', ['riaszd', 'riaszt', 'riassz', 'figyelmeztes', 'adj ki riaszt', 'warn', 'alert$', 'issue a warning']],
  ['crisis:requestAid', ['kerj+segel', 'kerj+segit', 'request+aid', 'ask+aid', 'kerjunk segel', 'segelykeres', 'kerj nemzetkozi', 'kerjunk nemzetkozi', 'segitseg keres', 'request aid', 'request international', 'ask for aid', 'ask for help', 'appeal for']],
  ['crisis:sendAid', ['kuldj+segel', 'kuldj+dollar', 'send+aid', 'send+dollar', 'kuldjunk segel', 'segely kuldes', 'send aid', 'send help', 'send money']],
  ['epi:fundVaccine', ['vakcinaprogram', 'oltoanyag program', 'oltoanyag', 'vakcina', 'vaccine programme', 'vaccine program', 'fund the vaccine', 'fund vaccine', 'vaccine']],
  ['epi:setPolicy', ['lezaras', 'zard le', 'zarjuk le', 'zard+hatar', 'zarj+hatar', 'close+border', 'open+border', 'karanten', 'szigorit', 'enyhits', 'jarvanyugyi intezked', 'korlatozas', 'lockdown', 'restriction', 'public health measure', 'quarantine', 'distancing']],
  ['health:surge', ['korhazi kapacitas', 'korhazi agy', 'tabori korhaz', 'korhaz', 'field hospital', 'hospital capacity', 'hospital bed', 'beds$']],
  ['impactor:deflect', ['terits', 'teritsuk', 'terito', 'terites', 'deflect']],
  ['crisis:appropriate', ['potkoltsegvetes', 'rendkivuli koltsegvetes', 'supplementary budget', 'emergency budget']],
  ['recovery:priority', ['ujjaepites', 'epitsd ujja', 'epitsuk ujja', 'rebuild', 'reconstruct']],
  ['grid:priority', ['aramellatas helyre', 'javitsd', 'javitsuk', 'javitas', 'helyreallit', 'repair', 'restore power', 'restore the power', 'fix the grid']],
  ['crisis:cityRelief', ['segits', 'segitsunk', 'mentocsapat', 'relief to', 'relief for', 'help the city', 'rescue team']],
  ['crisis:deploy', ['penzt', 'veszhelyzeti keret', 'emergency fund', 'deploy fund']],
];

/** Aliases the world pack does not know, folded → folded name in the pack (either language). */
export const PLACE_ALIASES = {
  usa: 'united states of america', amerika: 'united states of america', 'egyesult allamok': 'united states of america', america: 'united states of america', 'united states': 'united states of america', amerikai: 'united states of america',
  uk: 'united kingdom', 'nagy britannia': 'united kingdom', anglia: 'united kingdom', britain: 'united kingdom', 'great britain': 'united kingdom', england: 'united kingdom', hollandia: 'netherlands', holland: 'netherlands',
  'del korea': 'south korea', 'eszak korea': 'north korea', korea: 'south korea', magyar: 'hungary', japani: 'japan', bombay: 'mumbai', peking: 'beijing', becs: 'vienna', kinai: 'china', 'new york city': 'new york',
};

/** Words that are never a place, although a town somewhere has the name. */
export const NOT_PLACES = new Set(('van volt most mi mit mik miert hol hogy hogyan mennyi hany hanyan melyik ki kik mikor a az egy es vagy de ha is nem igen meg le fel be el ra meg ez azt ezt itt ott ota szerint kell lehet legyen '
  + 'mutasd vidd vigyel ugorj menj allj allitsd gyorsits lassits inditsd inditsa kovetkezo elozo nap het honap ev ora nagy kis uj osszes minden vilag fold bolygo sima orszag varos fel mas man nice reading of the to in on at is are was were be do does did what why how when where who which show take go me us we you it its an and or not no yes '
  + 'help stop start play pause day week month year hour now then than from with for by split mobile most bath tours orange male same say best worst last first next one two three four five six seven eight nine ten world country city event load speed faster slower chart report table compare much many people more less can could should would will may let please give tell list all any about happened happening current currently situation status '
  + 'kar halal rajz abra jelentes tabla segits segitseg vess hasonlitsd ossze idovonal ag agak forgatokonyv jatek toltsd tolts tovabb szunet perc sebesseg lepj vissza elore riaszd telepitsd evakuald kuldj kerj hatas hatasa oka okozta tortent tortenik helyzet nalunk nekunk teendo tegyek tegyunk tenni javasolsz lehetoseg power san saint santa del las los la de sur santo port new north south east west central along march mars august bar rama rio nova union victory independence liberty hope').split(' '));

/** Hungarian case endings, longest first (accent-free). */
export const HU_ENDINGS = ['jaban', 'jeben', 'kent', 'ban', 'ben', 'bol', 'bel', 'rol', 'nal', 'nel', 'hoz', 'hez', 'tol', 'nak', 'nek', 'val', 'vel', 'ert', 'ba', 'be', 'ra', 're', 'ig', 'on', 'en', 'ot', 'et', 'at', 'ott', 'ett', 'n', 't', 'i', 's'];

export const NUMBER_WORDS = {
  egy: 1, ket: 2, ketto: 2, harom: 3, negy: 4, ot: 5, hat: 6, het: 7, nyolc: 8, kilenc: 9, tiz: 10, husz: 20, harminc: 30, otven: 50, szaz: 100, fel: 0.5,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twenty: 20, thirty: 30, fifty: 50, hundred: 100, half: 0.5,
};

export const MONTHS = [['januar', 'january', 'jan'], ['februar', 'february', 'feb'], ['marcius', 'march', 'mar'], ['aprilis', 'april', 'apr'], ['majus', 'may'], ['junius', 'june', 'jun'], ['julius', 'july', 'jul'], ['augusztus', 'august', 'aug'], ['szeptember', 'september', 'sep'], ['oktober', 'october', 'oct'], ['november', 'nov'], ['december', 'dec']];
