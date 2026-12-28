// Fictional pathogen profiles.
//
// Every profile is an invented, predefined bundle of abstract GAME parameters: how fast an
// illness moves through a population, how often it needs a hospital bed, how it reacts to the
// season, to programmes and to vaccination. Nothing here describes an organism, no name refers
// to a real disease, and the game offers no way to edit a profile: the player observes and
// responds. In the sandbox a profile and a starting place can be chosen, nothing more.
//
// Parameters:
//   role            'seasonal' | 'outbreak' | 'pandemic' | 'severe-pandemic' | 'waterborne' (scenario selector)
//   agent           'virus' | 'bacterium' (label and scenario selector only)
//   route           'respiratory' | 'contact' | 'waterborne' — selects which modifiers and measures apply
//   r0              reproduction number under reference conditions
//   incubationDays, infectiousDays, hospDays   mean stage durations
//   hospRate        share of infections needing a bed, reference population
//   ifr             share of infections that end in death with full care, reference population
//   riskSkew        how many times worse the at-risk group fares than everybody else
//   untreated       multiplier on a patient's risk when no bed is available
//   seasonAmp       strength of the cold-season effect (respiratory) / warm-season effect (waterborne)
//   waningDays      mean duration of protection after infection
//   vaxWaningDays   mean duration of protection after vaccination
//   resuscept       relative susceptibility once protection has waned (0..1)
//   resevere        relative severity of a repeat infection (0..1)
//   drift           { perYear, fraction } chance per year that `fraction` of the protected lose protection at once
//   burst           clustering of small case numbers (small = most introductions die out)
//   contain         how much an outbreak-response programme can cut spread at full strength (0..1)
//   treat           how much a treatment programme can cut fatality at full strength (0..1)
//   travel          multiplier on spread between countries
//   vaccine         null or { ready, devDays, efficacy }
//   prior           share of the population protected when the profile first appears
//   multi           true: separate outbreaks are separate events; false: one worldwide event
//   background      true for the illness that returns every cold season
//   emergence       { perYear, where } natural occurrence, world total ('spillover' | 'crowding' | 'water' | '')
//   scale           multiplier on event severity (0..1)

const L = (hu, en) => Object.freeze({ hu, en });
const P = (o) => Object.freeze({
  seasonAmp: 0, drift: null, burst: 1, contain: 0, treat: 0, travel: 1, vaccine: null, prior: 0,
  multi: false, background: false, resuscept: 0.7, resevere: 0.4, vaxWaningDays: 500, scale: 1, ...o,
});

/** The predefined profiles, in catalogue order. */
export const PATHOGENS = Object.freeze([
  P({
    id: 'mistral', role: 'seasonal', agent: 'virus', route: 'respiratory',
    name: L('Misztrál-köhögés', 'Mistral cough'),
    describe: L('Enyhe légúti fertőzés, amely minden hideg évszakban visszatér. Ritkán súlyos, de sok embert megbetegít.',
      'A mild respiratory illness that returns every cold season. Rarely severe, but it makes many people ill.'),
    r0: 1.65, incubationDays: 2, infectiousDays: 4, hospDays: 6,
    hospRate: 0.004, ifr: 0.0004, riskSkew: 10, untreated: 1.6,
    seasonAmp: 0.3, waningDays: 700, resuscept: 0.85, resevere: 0.9, burst: 2,
    prior: 0.42, multi: true, background: true, scale: 0.45,
    emergence: { perYear: 0, where: '' },
  }),
  P({
    id: 'vesper9', role: 'pandemic', agent: 'virus', route: 'respiratory',
    name: L('Vesper–9', 'Vesper-9'),
    describe: L('Új, világjárványt okozni képes légúti fertőzés: gyorsan terjed, a veszélyeztetetteket sújtja leginkább, és túlterhelheti a kórházakat.',
      'A new respiratory illness with pandemic potential: it spreads fast, hits people at risk hardest and can overwhelm hospitals.'),
    r0: 2.7, incubationDays: 3.5, infectiousDays: 5, hospDays: 11,
    hospRate: 0.03, ifr: 0.005, riskSkew: 14, untreated: 2.5,
    seasonAmp: 0.16, waningDays: 450, vaxWaningDays: 400, resuscept: 0.7, resevere: 0.3, burst: 0.5,
    drift: { perYear: 0.8, fraction: 0.35 },
    contain: 0.15, treat: 0.25, vaccine: { ready: false, devDays: 330, efficacy: 0.8 },
    emergence: { perYear: 0.03, where: 'spillover' },
  }),
  P({
    id: 'pall', role: 'severe-pandemic', agent: 'virus', route: 'respiratory',
    name: L('A Nagy Lepel', 'The Great Pall'),
    describe: L('Súlyos lefolyású, gyorsan terjedő légúti fertőzés; a súlyos világjárvány-forgatókönyvek profilja.',
      'A severe, fast-spreading respiratory illness; the profile of the severe pandemic scenarios.'),
    r0: 2.3, incubationDays: 2, infectiousDays: 4, hospDays: 9,
    hospRate: 0.07, ifr: 0.02, riskSkew: 3, untreated: 2,
    seasonAmp: 0.22, waningDays: 600, vaxWaningDays: 450, resuscept: 0.65, resevere: 0.3, burst: 0.8,
    drift: { perYear: 0.8, fraction: 0.3 },
    contain: 0.15, treat: 0.25, vaccine: { ready: false, devDays: 420, efficacy: 0.7 },
    emergence: { perYear: 0.004, where: 'spillover' },
  }),
  P({
    id: 'carmine', role: 'outbreak', agent: 'virus', route: 'contact',
    name: L('Kárminláz', 'Carmine fever'),
    describe: L('Közvetlen érintkezéssel, lassan terjedő, de nagyon súlyos fertőzés. Gyors helyi járványelhárítással megfékezhető.',
      'Spreads slowly through close contact but is very severe. A prompt local outbreak response can contain it.'),
    r0: 1.7, incubationDays: 8, infectiousDays: 7, hospDays: 10,
    hospRate: 0.6, ifr: 0.35, riskSkew: 1.5, untreated: 1.4,
    waningDays: 3000, vaxWaningDays: 1500, resuscept: 0.3, burst: 0.4, travel: 0.25,
    contain: 0.65, treat: 0.4, vaccine: { ready: false, devDays: 260, efficacy: 0.85 }, multi: true,
    emergence: { perYear: 0.4, where: 'spillover' },
  }),
  P({
    id: 'slate', role: 'outbreak', agent: 'bacterium', route: 'respiratory',
    name: L('Palatüdő', 'Slate lung'),
    describe: L('Zsúfolt körülmények között terjedő légúti fertőzés. Lassabb a vírusos járványoknál, és kezelési programmal visszaszorítható.',
      'A respiratory illness of crowded places. Slower than the viral epidemics, and a treatment programme pushes it back.'),
    r0: 1.5, incubationDays: 6, infectiousDays: 9, hospDays: 9,
    hospRate: 0.1, ifr: 0.015, riskSkew: 5, untreated: 2.2,
    seasonAmp: 0.15, waningDays: 1500, vaxWaningDays: 1200, resuscept: 0.6, burst: 0.6, travel: 0.4,
    contain: 0.6, treat: 0.75, multi: true,
    emergence: { perYear: 0.15, where: 'crowding' },
  }),
  P({
    id: 'silt', role: 'waterborne', agent: 'bacterium', route: 'waterborne',
    name: L('Iszapkór', 'Silt sickness'),
    describe: L('Szennyezett ivóvízzel terjedő fertőzés. Ott tör ki, ahol összeomlott a vízellátás és sokan váltak otthontalanná; kezelésre jól reagál.',
      'Spreads through unsafe drinking water. It breaks out where the water supply has collapsed and many people are displaced; it responds well to treatment.'),
    r0: 2.4, incubationDays: 2, infectiousDays: 5, hospDays: 4,
    hospRate: 0.12, ifr: 0.006, riskSkew: 3, untreated: 4,
    seasonAmp: 0.15, waningDays: 900, vaxWaningDays: 700, resuscept: 0.6, burst: 1, travel: 0.2,
    contain: 0.45, treat: 0.8, vaccine: { ready: true, devDays: 0, efficacy: 0.6 }, multi: true,
    emergence: { perYear: 0.4, where: 'water' },
  }),
]);

const INDEX = {};
PATHOGENS.forEach((p) => { INDEX[p.id] = p; });

/** Profile by id, or null. */
export const pathogen = (id) => (typeof id === 'string' && Object.hasOwn(INDEX, id) ? INDEX[id] : null);

/** First profile matching a scenario selector { role?, agent? }, or null. */
export function selectPathogen({ role, agent } = {}) {
  if (!role && !agent) return null;
  return PATHOGENS.find((p) => (!role || p.role === role) && (!agent || p.agent === agent)) || null;
}

/**
 * How measures act on each route: largest reduction by national measures (npi) and by people's
 * own caution, and how strongly crowding of displaced people raises spread.
 */
export const ROUTES = Object.freeze({
  respiratory: Object.freeze({ npi: 0.72, caution: 0.38, crowding: 1.2, label: L('légúti', 'respiratory') }),
  contact: Object.freeze({ npi: 0.5, caution: 0.4, crowding: 0.8, label: L('közvetlen érintkezés', 'direct contact') }),
  waterborne: Object.freeze({ npi: 0.12, caution: 0.2, crowding: 0, label: L('ivóvíz útján', 'waterborne') }),
});

const AGENT = { virus: L('vírus', 'virus'), bacterium: L('baktérium', 'bacterium') };
export const ROLE_LABEL = Object.freeze({
  seasonal: L('szezonális', 'seasonal'), outbreak: L('regionális járványkitörés', 'regional outbreak'),
  pandemic: L('világjárvány', 'pandemic'), 'severe-pandemic': L('súlyos világjárvány', 'severe pandemic'),
  waterborne: L('vízzel terjedő', 'waterborne'),
});

/** Plain-data catalogue entry for the UI, the assistant and the news desk. */
export function describePathogen(p) {
  return {
    id: p.id, role: p.role, roleLabel: { ...ROLE_LABEL[p.role] },
    name: { ...p.name }, describe: { ...p.describe },
    agent: p.agent, agentLabel: { ...AGENT[p.agent] },
    route: p.route, routeLabel: { ...ROUTES[p.route].label },
    r0: p.r0, incubationDays: p.incubationDays, infectiousDays: p.infectiousDays,
    hospRate: p.hospRate, hospDays: p.hospDays, ifr: p.ifr,
    seasonal: p.seasonAmp > 0.1, seasonAmp: p.seasonAmp, waningDays: p.waningDays,
    treatable: p.treat, containable: p.contain,
    vaccine: p.vaccine ? { ...p.vaccine } : null,
    background: p.background, naturalPerYear: p.emergence.perYear,
  };
}
