// English realiser: fact records → broadcast English. Mirrors realize-hu.js.

import { quantity, money, fmtNum, fmtDec, pctInt, fmtDate, fmtTime, fmtDuration, weekdayName, sentence as S, joinList, capFirst, roman } from './format.js';
import { enA, enCountryName, enOrdinal } from './grammar-en.js';
import { CHANNEL } from './channel.js';

const q = (n, o) => quantity(n, 'en', o);
const n0 = (n) => fmtNum(n, 'en', 0);
const d1 = (n) => fmtDec(n, 'en', 1);
const usd = (n, o) => money(n, 'en', o);
const pct = (x) => `${pctInt(x)} percent`;
const join = (list) => joinList(list, 'en');
const the = (s) => `the ${s}`;
/** "3 people" / "1 person", with any qualifier. */
const people = (n, o) => `${q(n, o)} ${Math.round(n) === 1 ? 'person' : 'people'}`;
const deathsN = (n, o) => `${q(n, o)} ${Math.round(n) === 1 ? 'death' : 'deaths'}`;
const plural = (n, one, many = `${one}s`) => `${n0(n)} ${Math.round(n) === 1 ? one : many}`;
const has = (n) => (Math.round(n) === 1 ? 'has' : 'have');
const is = (n) => (Math.round(n) === 1 ? 'is' : 'are');

export const lang = 'en';

export function city(c, id) { const x = c.world.cities[id]; return x ? x.name.replace(/\s+/g, ' ') : ''; }
export function country(c, id) { const x = c.world.countries[id]; return x ? x.name : ''; }
export const countryIn = (c, id) => enCountryName(country(c, id));
const nameOf = (f) => { const n = f.name; return (n && typeof n === 'object' ? n.en : n) || ''; };
const GLOBAL_PLACE = { solar_storm: 'on the Sun', geomagnetic_storm: 'in the Earth\'s magnetic field', cosmic_event: 'near the Earth' };

export function place(c, f) {
  if (f.global) return GLOBAL_PLACE[f.type] || 'worldwide';
  if (f.countryLevel) return `in ${countryIn(c, f.country)}`;
  if (f.offshore) {
    if (f.city >= 0 && f.cityDistKm <= 150) return `at sea near ${city(c, f.city)}`;
    if (f.country >= 0) return `off the coast of ${countryIn(c, f.country)}`;
    return `in the ${c.world.oceanAt(f.lat, f.lon).en}`;
  }
  if (f.city >= 0 && f.cityDistKm <= 150) return f.cityDistKm <= 15 ? `in the ${city(c, f.city)} area` : `near ${city(c, f.city)}`;
  if (f.country >= 0) return `in ${countryIn(c, f.country)}`;
  if (f.city >= 0) return `in the wider ${city(c, f.city)} region`;
  return 'in an uninhabited area';
}
const DIRS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
function position(c, f) {
  if (f.global || f.countryLevel || f.city < 0 || f.cityDistKm < 15 || f.bearing < 0) return '';
  return S(`the location is about ${n0(f.cityDistKm)} kilometres ${DIRS[f.bearing]} of ${city(c, f.city)}${f.country >= 0 ? `, ${country(c, f.country)}` : ''}`);
}

const NOUN = {
  earthquake: 'earthquake', volcanic_eruption: 'volcanic eruption', tsunami: 'tsunami', landslide: 'landslide', subsidence: 'ground subsidence',
  tropical_cyclone: 'tropical cyclone', tornado_outbreak: 'tornado', thunderstorm: 'severe thunderstorm complex', lightning_strike: 'lightning strike',
  heatwave: 'heatwave', cold_wave: 'cold wave', blizzard: 'blizzard', drought: 'drought', wildfire: 'wildfire', flood: 'flood',
  climate_shift: 'long-term climate shift', meteor_impact: 'meteor impact', solar_storm: 'solar storm', geomagnetic_storm: 'geomagnetic storm',
  cosmic_event: 'cosmic event', blackout: 'blackout', comms_outage: 'communications outage', transport_disruption: 'transport disruption',
  water_crisis: 'water supply crisis', industrial_accident: 'industrial accident', supply_chain_disruption: 'supply-chain disruption', epidemic: 'epidemic',
  health_system_overload: 'hospital overload', food_crisis: 'food crisis', economic_crisis: 'economic crisis', humanitarian_crisis: 'humanitarian crisis',
};
const FLOOD = { river: 'river flood', flash: 'flash flood', coastal: 'coastal flood', dam: 'dam-break flood' };
const INDUSTRY = { chemical: 'chemical accident', nuclear: 'nuclear accident', dam_failure: 'dam failure', oil_spill: 'oil spill', explosion: 'industrial explosion' };
const COSMIC = { gamma_ray_burst: 'gamma-ray burst', nearby_supernova: 'nearby supernova', comet_shower: 'comet shower' };
const TRANSPORT = { air: 'air traffic disruption', sea: 'shipping disruption', rail: 'rail disruption', road: 'road traffic disruption' };
const SECTOR = { food: 'food supply disruption', energy: 'energy supply disruption', manufacturing: 'industrial supply disruption', medical: 'medical supply disruption', shipping: 'maritime freight disruption' };

export function noun(f) {
  const p = f.p || {};
  switch (f.type) {
    case 'flood': return FLOOD[p.kind] || NOUN.flood;
    case 'industrial_accident': return INDUSTRY[p.kind] || NOUN.industrial_accident;
    case 'cosmic_event': return COSMIC[p.kind] || NOUN.cosmic_event;
    case 'transport_disruption': return TRANSPORT[p.mode] || NOUN.transport_disruption;
    case 'supply_chain_disruption': return SECTOR[p.sector] || NOUN.supply_chain_disruption;
    case 'meteor_impact': return p.airburst ? 'meteor airburst' : NOUN.meteor_impact;
    case 'tornado_outbreak': return p.count > 1 ? 'tornado outbreak' : 'tornado';
    case 'tropical_cyclone': return p.category !== undefined && p.category < 0.5 ? 'tropical storm' : NOUN.tropical_cyclone;
    case 'epidemic': return p.scope === 'pandemic' ? 'pandemic' : 'epidemic';
    default: return NOUN[f.type] || 'event';
  }
}
const bareName = (nm) => nm.replace(/^the\s+/i, '');
export function np(f) {
  const p = f.p || {}, nm = nameOf(f), w = noun(f);
  switch (f.type) {
    case 'earthquake': return p.magnitude ? `magnitude ${fmtNum(p.magnitude, 'en', 1)} ${w}` : w;
    case 'volcanic_eruption': return p.vei ? `VEI ${n0(p.vei)} ${w}` : w;
    case 'tropical_cyclone': return p.category >= 0.5 ? `category ${n0(p.category)} ${w}` : w;
    case 'epidemic': return nm ? `${bareName(nm)} ${w}` : w;
    default: return w;
  }
}
export function subj(f) {
  const nm = nameOf(f);
  if (nm && f.type === 'tropical_cyclone') return `Cyclone ${nm}`;
  if (nm && f.type === 'volcanic_eruption') return `the eruption of ${nm}`;
  if (nm && f.type === 'epidemic') return `the ${bareName(nm)} ${noun(f)}`;
  return `the ${noun(f)}`;
}
export const label = (c, f) => {
  const own = nameOf(f) && (f.type === 'tropical_cyclone' || f.type === 'volcanic_eruption' || f.type === 'epidemic');
  return `${capFirst(own ? subj(f).replace(/^the /, '') : np(f))} – ${place(c, f)}`;
};

const MOMENT = {
  earthquake: ['struck', 'was recorded'], landslide: ['occurred'], lightning_strike: ['caused damage'], meteor_impact: ['occurred'], solar_storm: ['erupted'],
  industrial_accident: ['occurred'], volcanic_eruption: ['began'], tsunami: ['was generated'],
};
const LASTING = {
  tropical_cyclone: ['is churning', 'is raging'], tornado_outbreak: ['is causing destruction'], thunderstorm: ['is raging'], blizzard: ['is raging'],
  wildfire: ['is burning'], epidemic: ['is spreading'], blackout: ['is disrupting daily life'], comms_outage: ['is disrupting communications'],
};

const TRIGGER = { rain: 'rain', earthquake: 'an earthquake', volcano: 'volcanic activity', thaw: 'thawing', landslide: 'a landslide', impact: 'an impact', groundwater: 'groundwater extraction', mining: 'mining', karst: 'karst collapse' };
const CAUSE = {
  technical: 'a technical fault', storm: 'a storm', earthquake: 'an earthquake', geomagnetic: 'a geomagnetic storm', cascade: 'a cascading network failure', heat: 'heat', cold: 'cold', flood: 'flooding',
  power: 'a power failure', cable: 'cable damage', ash: 'volcanic ash', snow: 'snow', epidemic: 'the epidemic', strike: 'industrial action', drought: 'drought', contamination: 'contamination',
  trauma: 'the number of injured', mixed: 'several factors combined', capacity_loss: 'lost hospital capacity',
};
const IGNITION = { lightning: 'lightning', human: 'human activity', volcanic: 'volcanic activity', impact: 'an impact', infrastructure: 'a faulty power line' };
const kmh = (ms) => n0(Math.round(ms * 3.6));

export function details(f) {
  const p = f.p || {}, out = [];
  const add = (cond, text) => { if (cond) out.push(S(text)); };
  switch (f.type) {
    case 'earthquake':
      add(p.depthKm > 0, `the focus was ${d1(p.depthKm)} kilometres deep`);
      add(p.maxMmi >= 5, `the highest estimated intensity on the Mercalli scale is ${roman(p.maxMmi || 1)}`);
      add(p.submarine === true, 'the quake originated beneath the sea floor');
      break;
    case 'volcanic_eruption':
      add(p.plumeKm > 0, `the eruption column is ${d1(p.plumeKm)} kilometres high`);
      add(p.durationDays > 0 && f.phase !== 'ended', `the simulation expects activity to last about ${n0(p.durationDays)} days`);
      break;
    case 'tsunami':
      add(TRIGGER[p.source], `the waves were triggered by ${TRIGGER[p.source]}`);
      add(p.maxRunupM >= 0.1, `the maximum run-up is ${d1(p.maxRunupM)} metres`);
      break;
    case 'landslide':
      add(p.volumeMm3 > 0, `the volume of displaced material is ${d1(p.volumeMm3)} million cubic metres`);
      add(TRIGGER[p.trigger], `it was triggered by ${TRIGGER[p.trigger]}`);
      break;
    case 'subsidence':
      add(p.dropM > 0, `the surface has sunk by ${d1(p.dropM)} metres${p.areaKm2 > 0 ? ` over ${d1(p.areaKm2)} square kilometres` : ''}`);
      add(TRIGGER[p.trigger], `it was triggered by ${TRIGGER[p.trigger]}`);
      break;
    case 'tropical_cyclone':
      add(p.maxWindMs > 0, `the strongest sustained winds reach ${kmh(p.maxWindMs)} kilometres per hour${p.pressureHpa > 0 ? `, with a central pressure of ${n0(p.pressureHpa)} hectopascals` : ''}`);
      add(f.radiusKm > 0, `gale-force winds extend ${n0(f.radiusKm)} kilometres from the centre`);
      break;
    case 'tornado_outbreak':
      add(p.count > 1, `${n0(p.count)} tornadoes have been reported so far`);
      add(p.maxEf !== undefined, `the strongest is rated EF${n0(p.maxEf)}`);
      break;
    case 'thunderstorm':
      add(p.gustMs > 0, `gusts reach ${kmh(p.gustMs)} kilometres per hour`);
      add(p.hailCm >= 1, `hailstones may be up to ${d1(p.hailCm)} centimetres across`);
      add(p.rainMmH > 0, `rain may fall at ${n0(p.rainMmH)} millimetres per hour`);
      break;
    case 'heatwave':
      add(p.peakTempC !== undefined, `the highest daily mean temperature is ${d1(p.peakTempC)} degrees Celsius`);
      add(p.peakAnomC > 0, `at its peak it is ${d1(p.peakAnomC)} degrees warmer than usual`);
      break;
    case 'cold_wave':
      add(p.minTempC !== undefined, `the lowest daily mean temperature is ${d1(p.minTempC)} degrees Celsius`);
      add(p.peakAnomC < 0, `at its coldest it is ${d1(Math.abs(p.peakAnomC))} degrees below the usual level`);
      break;
    case 'blizzard':
      add(p.snowCm > 0, `up to ${n0(p.snowCm)} centimetres of snow may fall`);
      add(p.windMs > 0, `winds are blowing at ${kmh(p.windMs)} kilometres per hour`);
      break;
    case 'drought':
      add(p.intensity > 0, `${pct(p.intensity)} of the usual rainfall is missing`);
      add(p.areaKm2 > 0, `the affected area is ${q(p.areaKm2)} square kilometres`);
      break;
    case 'wildfire':
      add(p.areaKm2 > 0, `the burnt area is ${q(p.areaKm2)} square kilometres`);
      add(IGNITION[p.ignition], `the fire was started by ${IGNITION[p.ignition]}`);
      break;
    case 'flood':
      add(p.depthM > 0, `the greatest water depth is ${d1(p.depthM)} metres`);
      add(p.areaKm2 > 0, `the flooded area is ${q(p.areaKm2)} square kilometres`);
      break;
    case 'climate_shift':
      add(p.deltaC !== undefined, `the model assumes ${d1(Math.abs(p.deltaC || 0))} degrees of ${p.deltaC < 0 ? 'cooling' : 'warming'} over ${n0(p.years || 0)} years`);
      break;
    case 'meteor_impact':
      add(p.diameterM > 0, `the object measured ${n0(p.diameterM)} metres across${p.velocityKms > 0 ? ` and travelled at ${d1(p.velocityKms)} kilometres per second` : ''}`);
      add(p.energyMt > 0, `the energy released equals ${d1(p.energyMt)} megatonnes of TNT`);
      add(p.craterKm > 0, `the crater is ${d1(p.craterKm)} kilometres wide`);
      break;
    case 'solar_storm':
      add(p.flareClass > 0, `the flare is rated X${d1(p.flareClass)}`);
      add(p.earthDirected === true && p.arrivalHours > 0, `the ejected material is expected to reach the Earth ${n0(p.arrivalHours)} hours after the eruption`);
      break;
    case 'geomagnetic_storm':
      add(p.kp > 0, `the Kp index stands at ${d1(p.kp)}`);
      add(p.auroraLat > 0, `aurora is visible down to latitude ${n0(p.auroraLat)}`);
      break;
    case 'cosmic_event': add(p.intensity > 0, `on the simulation's scale of one hundred, its strength is ${pctInt(p.intensity)}`); break;
    case 'blackout': case 'comms_outage': case 'water_crisis':
      add(p.peopleAffected >= 1, `the outage affects ${people(p.peopleAffected)}`);
      add(CAUSE[p.cause], `the cause is ${CAUSE[p.cause]}`);
      add(p.durationHours > 0 && f.phase !== 'ended', `it is expected to last ${fmtDuration(p.durationHours, 'en')}`);
      break;
    case 'transport_disruption':
      add(p.severity > 0, `${pct(p.severity)} of capacity has been lost`);
      add(CAUSE[p.cause], `the cause is ${CAUSE[p.cause]}`);
      break;
    case 'supply_chain_disruption':
      add(p.severity > 0, `${pct(p.severity)} of capacity has been lost`);
      add(p.durationDays > 0 && f.phase !== 'ended', `the disruption is expected to last ${n0(p.durationDays)} days`);
      break;
    case 'industrial_accident':
      add(p.facility, `the facility concerned is ${p.facility}`);
      add(p.radiusKm > 0, `the danger zone has a radius of ${d1(p.radiusKm)} kilometres`);
      break;
    case 'epidemic':
      add(p.totalCases >= 1, `the number of infections recorded so far is ${q(p.totalCases)}${p.activeCases >= 1 ? `, of which ${q(p.activeCases)} ${is(p.activeCases)} active` : ''}`);
      add(p.countriesAffected >= 2, `${n0(p.countriesAffected)} countries are affected`);
      add(p.rEff > 0, `each infected person passes the disease on to ${fmtDec(p.rEff, 'en', 2)} others on average`);
      break;
    case 'health_system_overload':
      add(p.loadRatio > 0, `hospitals are running at ${pct(p.loadRatio)} of capacity`);
      add(CAUSE[p.cause], `the cause is ${CAUSE[p.cause]}`);
      break;
    case 'food_crisis': add(p.foodSecurity !== undefined, `food security stands at ${pct(p.foodSecurity || 0)}`); break;
    case 'economic_crisis': add(p.gdpDropPct > 0, `economic output has fallen by ${d1(p.gdpDropPct)} percent`); break;
    case 'humanitarian_crisis': add(p.displaced >= 1, `${people(p.displaced)} ${has(p.displaced)} been forced from home`); break;
    default:
  }
  return out;
}

export function impact(c, f, early, told = '') {
  const out = [], D = q(f.deaths, { atLeast: true });
  if (told === 'toll') { /* the lead has just said it */ } else if (f.deaths >= 1) {
    out.push(S(c.v('dead', early ? [`first estimates speak of ${D} deaths`, `early figures point to ${deathsN(f.deaths, { atLeast: true })}`]
      : [`the death toll stands at ${D}`, `the event has claimed ${D} ${Math.round(f.deaths) === 1 ? 'life' : 'lives'} so far`, `${deathsN(f.deaths, { atLeast: true })} ${has(f.deaths)} been recorded so far`])));
  } else if (early) out.push(S(c.v('dead0', ['there is no information on deaths at this stage', 'no deaths have been reported so far'])));
  const more = [];
  if (f.injured >= 1) more.push(`the number of injured is ${q(f.injured)}`);
  if (f.displaced >= 1 && told !== 'displaced') more.push(`${people(f.displaced)} ${has(f.displaced)} lost or had to leave their homes`);
  if (more.length) out.push(S(more.join(', and ')));
  if (f.lossUsd >= 1e6 && told !== 'loss') out.push(S(c.v('loss', [`direct damage stands at ${usd(f.lossUsd)}`, `damage is currently put at ${usd(f.lossUsd)}`])));
  if (f.citiesHit >= 2) out.push(S(`the effects are being felt in ${n0(f.citiesHit)} major cities`));
  if (early && f.deaths >= 1) out.push(S(c.v('unc', ['these figures may still change as the assessment continues', 'these are first estimates and may be revised in the coming hours'])));
  return out;
}
export function revision(c, f) {
  const p = f.prev;
  if (!p) return '';
  const a = q(p.deaths, { exact: true }), b = q(f.deaths, { exact: true });
  if (f.deaths > p.deaths && p.deaths >= 1) return S(c.v('rev', [`our previous report gave a toll of ${a}; it is now ${b}`, `the earlier estimate has been revised upwards, from ${a} to ${b}`]));
  if (f.deaths >= 1 && p.deaths < 1) return S('at the time of our previous report no deaths were known');
  if (f.displaced > p.displaced && p.displaced >= 1) return S(`earlier figures spoke of ${q(p.displaced)} displaced`);
  return '';
}
export function worstPlaces(c, f) {
  const t = (f.top || []).filter((x) => x.deaths >= 1);
  if (t.length) return S(`${t.length > 1 ? 'the highest tolls' : 'the highest toll'}: ${join(t.map((x) => `${city(c, x.city)} (${n0(x.deaths)})`))}`);
  const h = (f.top || []).slice(0, 3);
  return h.length ? S(`worst affected: ${join(h.map((x) => city(c, x.city)))}`) : '';
}
export function causeLine(c, f) {
  if (!f.cause) return '';
  return S(c.v('cause', [`it was triggered by ${enA(np(f.cause))} that began ${fmtDate(c.at(f.cause.start), 'en', 'on')}`, `this is the consequence of an earlier event: ${enA(np(f.cause))} ${place(c, f.cause)}`]));
}
export function chainLine(c, f) {
  return f.chainN >= 3 ? S(`the chain so far comprises ${n0(f.chainN)} events in the simulation${f.chainN > f.chainTypes.length ? ', among them' : ':'} ${join(f.chainTypes.map((t) => noun({ type: t, p: {} })))}`) : '';
}
export function threats(c, f, max = 3) {
  // places reached at about the same time share a sentence
  const groups = [];
  for (const t of (f.threats || []).slice(0, max)) {
    const when = t.etaH <= 1 ? '' : fmtDuration(t.etaH, 'en'), g = groups.find((x) => x.when === when);
    if (g) g.list.push(city(c, t.city)); else groups.push({ when, list: [city(c, t.city)] });
  }
  return groups.map((g) => S(g.when ? `it is expected to reach ${join(g.list)} within ${g.when}` : `the danger may reach ${join(g.list)} within an hour`));
}

function breaking(s, f, c) {
  const P = place(c, f), forecast = f.phase === 'forecast', N = capFirst(np(f)), nm = nameOf(f), D = q(f.deaths, { atLeast: true });
  let headline;
  if (forecast) headline = c.v('h', [`Warning: ${np(f)} ${P}`, `${N} expected ${P}`]);
  else if (f.deaths >= 10) headline = c.v('h', [`${N} ${P}: ${D} dead`, `${capFirst(D)} dead: ${np(f)} ${P}`]);
  else if (nm && f.type === 'tropical_cyclone') headline = `${N}: ${nm} ${P}`;
  else if (nm && f.type === 'volcanic_eruption') headline = `${nm} erupts`;
  else headline = c.v('h', [`${N} ${P}`, `${capFirst(noun(f))} ${P}`]);
  const t = `${fmtDate(c.at(f.start), 'en', 'on')} at ${fmtTime(c.at(f.start))} UTC`, moment = MOMENT[f.type];
  let lead;
  if (forecast) lead = S(`the simulation forecasts ${enA(np(f))} ${P}`);
  else if (moment) { const verb = c.v('verb', moment); lead = S(c.v('l', [`${enA(np(f))} ${verb} ${P} ${t}`, `${t}, ${enA(np(f))} ${verb} ${P}`])); }
  else lead = S(`${enA(np(f))} ${c.v('verb', LASTING[f.type] || ['is under way', 'has developed'])} ${P}`);
  return { headline, lead, body: [forecast || moment ? '' : S(`it began ${t}`), position(c, f), ...details(f), ...impact(c, f, true), worstPlaces(c, f), ...threats(c, f), causeLine(c, f), chainLine(c, f)] };
}

const PHASE_H = { onset: ['It has begun', 'Under way'], peak: ['At its peak'], decay: ['Easing', 'Weakening'], recovery: ['Recovery begins'] };
const PHASE_L = { onset: 'the event forecast earlier has begun', peak: 'the event has reached its peak', decay: 'the event is losing strength', recovery: 'the immediate danger has passed and recovery has begun' };
const LOG = {
  landfall: ['Landfall', 'the centre of the storm has made landfall'], arrival: ['It has arrived', 'the hazard has reached the area'], wave_arrival: ['Waves reach the coast', 'the tsunami waves have reached the coast'],
  crest: ['Flood crest', 'the water has reached its highest level'], breach: ['Defences breached', 'the defences have been breached'], contained: ['Contained', 'the event has been contained'], containment: ['Contained', 'the event has been contained'],
  evacuation: ['Evacuation', 'evacuation has begun'], paroxysm: ['Eruption climax', 'the eruption has entered its most violent stage'], collapse: ['Collapse', 'a structural collapse has occurred'], airburst: ['Airburst', 'the object exploded in the atmosphere'],
  impact: ['Impact', 'the object has struck'], cme_arrival: ['Solar material reaches the Earth', 'the coronal mass ejection has reached the Earth\'s magnetic field'], meltdown: ['Meltdown', 'a core meltdown has occurred'], release: ['Contaminants released', 'contaminants have been released'],
};

function finalImpact(c, f) {
  const out = [S(f.deaths >= 1 ? `the final toll is ${q(f.deaths, { exact: true })} dead` : 'according to the simulation the event claimed no lives')];
  if (f.displaced >= 1) out.push(S(`in all, ${people(f.displaced)} lost or had to leave their homes`));
  if (f.lossUsd >= 1e6) out.push(S(`direct damage came to ${usd(f.lossUsd)}`));
  return out;
}

/** Where people were hit: for an event out at sea the worst-hit city, not the source. */
function hitPlace(c, f) {
  const w = (f.top || [])[0];
  return f.offshore && w ? `in the ${city(c, w.city)} area` : place(c, f);
}

function update(s, f, c) {
  if (f.sub === 'country' || f.sub === 'restored') return countryStory(s, f, c);
  if (f.sub === 'indicator') return indicatorStory(s, f, c);
  const P = ['toll', 'displaced', 'loss'].includes(f.sub) ? hitPlace(c, f) : place(c, f), n = noun(f), sb = subj(f), p = f.p || {}, toll = q(f.deaths, { atLeast: true });
  let headline, lead;
  switch (f.sub) {
    case 'toll':
      headline = c.v('h', [`${capFirst(toll)} dead: ${n} ${P}`, `Death toll rises: ${toll} dead ${P}`]);
      lead = S(c.v('l', [`the death toll ${P} has risen to ${toll}`, `${enA(np(f))} ${P} has now claimed ${toll} lives`]));
      break;
    case 'displaced':
      headline = c.v('h', [`${capFirst(q(f.displaced))} displaced: ${n} ${P}`, `Mass displacement ${P}`]);
      lead = S(`${people(f.displaced)} ${has(f.displaced)} lost or had to leave their homes ${P} because of ${sb}`);
      break;
    case 'loss':
      headline = `${capFirst(usd(f.lossUsd))} in damage: ${n} ${P}`;
      lead = S(`direct damage ${P} has reached ${usd(f.lossUsd)}`);
      break;
    case 'severity':
      headline = c.v('h', [`Situation worsens: ${n} ${P}`, `Growing more severe: ${n} ${P}`]);
      lead = S(`${sb} ${P} is having more serious consequences than first indicated`);
      break;
    case 'phase':
      headline = `${c.v('h', PHASE_H[f.phase] || ['New stage'])}: ${n} ${P}`;
      lead = S(`${np(f)} ${P}: ${PHASE_L[f.phase] || 'the event has entered a new stage'}`);
      break;
    case 'category':
      headline = `${capFirst(sb)} strengthens to category ${n0(p.category)}`;
      lead = S(`${sb} has strengthened further ${P} and is now rated category ${n0(p.category)}`);
      break;
    case 'weakened':
      headline = p.category >= 0.5 ? `${capFirst(sb)} weakens to category ${n0(p.category)}` : `${capFirst(sb)} weakens to a tropical storm`;
      lead = S(`${sb} has lost strength ${P}`);
      break;
    case 'scope':
      headline = p.scope === 'pandemic' ? `${capFirst(nameOf(f) ? bareName(nameOf(f)) : 'epidemic')} becomes a pandemic` : `${capFirst(sb)} crosses borders`;
      lead = S(p.scope === 'pandemic' ? `${sb.replace(/pandemic$/, 'outbreak')} has reached pandemic level` : `${sb} has crossed borders and become a regional epidemic`);
      break;
    case 'wave':
      headline = `New wave: ${sb} enters wave ${n0(p.wave)}`;
      lead = S(`infections are rising again: ${sb} is now in its ${enOrdinal(p.wave)} wave`);
      break;
    case 'spread':
      headline = `${capFirst(sb)} now in ${n0(p.countriesAffected)} countries`;
      lead = S(`${sb} has reached further countries and has now been detected in ${n0(p.countriesAffected)}`);
      break;
    case 'cases':
      headline = `${capFirst(q(p.totalCases))} infections: ${sb} spreads`;
      lead = S(`the total number of infections is ${q(p.totalCases)} according to the simulation's epidemic model`);
      break;
    case 'log': {
      const L = LOG[f.log.k] || ['Development', 'there has been a significant development'], at = f.log.city !== undefined ? `near ${city(c, f.log.city)}` : P;
      headline = f.global ? `${L[0]}: ${n}` : `${L[0]}: ${n} ${at}`;
      if (f.log.k === 'arrival' && f.log.city !== undefined) lead = S(`${sb} has reached the ${city(c, f.log.city)} area`);
      else lead = S(`${L[1]}${f.global ? '' : ` ${at}`}${np(f) !== n ? `. The event is ${enA(np(f))}` : ''}`);
      break;
    }
    case 'threat': {
      const t = f.threats.find((x) => x.city === f.threatCity) || { etaH: 0 }, C = city(c, f.threatCity);
      headline = c.v('h', [`${C} under threat: ${sb} approaches`, `${capFirst(sb)} heads for ${C}`]);
      lead = S(t.etaH > 1 ? `${sb} is expected to reach ${C} within ${fmtDuration(t.etaH, 'en')}` : `${sb} may reach ${C} within an hour`);
      break;
    }
    case 'ended':
      headline = c.v('h', [`Over: ${n} ${P}`, `Case closed: ${n} ${P}`]);
      lead = S(`${np(f)} ${P}: the event is over after ${fmtDuration(f.end - f.start, 'en')}`);
      break;
    case 'aftershock':
      headline = `Aftershock ${P}: magnitude ${fmtNum(p.magnitude || 0, 'en', 1)}`;
      lead = S(`another aftershock, of magnitude ${fmtNum(p.magnitude || 0, 'en', 1)}, struck ${P}`);
      break;
    default:
      headline = `Still under way: ${n} ${P}`;
      lead = S(`${np(f)} ${P}: the event has been going on for ${fmtDuration(s.tick - f.start, 'en')}`);
  }
  const final = f.sub === 'ended';
  return { headline, lead, body: [revision(c, f), ...(final ? finalImpact(c, f) : impact(c, f, false, f.sub)), worstPlaces(c, f), ...(final ? [] : details(f)), ...(final || f.sub === 'threat' ? [] : threats(c, f, 2)), f.sub === 'log' ? '' : causeLine(c, f), chainLine(c, f)] };
}

const ASPECT = {
  hosp: { bad: 'hospitals overloaded', ok: 'hospital load back to normal', line: (f) => `hospitals are running at ${pct(f.hospRatio)} of capacity` },
  power: { bad: 'power supply failing', ok: 'power supply restored', line: (f) => `the electricity service level is ${pct(f.power)}` },
  water: { bad: 'water supply failing', ok: 'water supply restored', line: (f) => `the water service level is ${pct(f.water)}` },
  comms: { bad: 'communications failing', ok: 'communications restored', line: (f) => `the communications network is working at ${pct(f.comms)} of capacity` },
  food: { bad: 'food supply deteriorating', ok: 'food supply improving', line: (f) => `food security stands at ${pct(f.food)}` },
  gdp: { bad: 'economy contracts', ok: 'economy recovers', line: (f) => `the economy is running at ${pct(f.gdpRatio)} of its potential` },
  unrest: { bad: 'social stability weakens', ok: 'social stability improves', line: (f) => `the stability index stands at ${pct(f.stability)}` },
};
function countryStory(s, f, c) {
  const A = ASPECT[f.aspect], body = [], dead = f.deaths + f.deathsEpi;
  if (dead >= 1) body.push(S(`${people(dead)} ${has(dead)} died there in disasters and epidemics since the start of the simulation`));
  if (f.aspect !== 'hosp' && f.hospRatio > 1) body.push(S(ASPECT.hosp.line(f)));
  if (f.aspect !== 'power' && f.power < 0.9) body.push(S(ASPECT.power.line(f)));
  if (f.displaced >= 1000) body.push(S(`${people(f.displaced)} are living away from home`));
  if (f.aspect !== 'gdp' && f.gdpRatio < 0.97) body.push(S(ASPECT.gdp.line(f)));
  return { headline: `${country(c, f.country)}: ${f.sub === 'restored' ? A.ok : A.bad}`, lead: S(`in ${countryIn(c, f.country)} ${A.line(f)}`), body };
}
const IND = {
  air: (f) => ['world air traffic', `${pct(f.value)} of normal`], trade: (f) => ['world trade', `${pct(f.value)} of normal`], foodPrice: (f) => ['world food price level', `${pct(f.value)} of the usual level`],
  temp: (f) => ['global mean temperature anomaly', `${f.value > 0 ? '+' : ''}${d1(f.value)} degrees Celsius`], sunlight: (f) => ['sunlight reaching the surface', `${pct(f.value)} of normal`], ozone: (f) => ['ozone layer loss', pct(f.value)],
};
function indicatorStory(s, f, c) {
  const [name, val] = IND[f.ind](f), dead = f.g.deaths + f.g.deathsEpi;
  const tail = f.band === 0 ? 'back within its usual range' : f.band > f.prevBand ? 'moving further from its usual level' : 'moving back towards its usual level';
  return { headline: `${capFirst(name)}: ${val}`, lead: S(`${name}: currently ${val}, ${tail}`), body: [S(`active events worldwide: ${n0(f.g.activeEvents)}`), dead >= 1 ? S(`deaths since the start of the simulation: ${q(dead)}`) : ''] };
}

function liveMap(s, f, c) {
  const P = place(c, f);
  const script = [
    { who: 'anchor', text: S(`let us look at the map: ${np(f)} ${P}`) },
    { who: 'weather', text: [position(c, f) || S(`it is ${P}`), f.radiusKm >= 1 && f.type !== 'tropical_cyclone' ? S(`its reach is ${n0(f.radiusKm)} kilometres from the centre`) : '', ...details(f).slice(0, 2)].filter(Boolean).join(' ') },
  ];
  const th = threats(c, f, 4);
  if (th.length) script.push({ who: 'weather', text: th.join(' ') });
  const w = worstPlaces(c, f);
  if (w) script.push({ who: 'anchor', text: w });
  return { headline: c.v('h', [`Live map: ${noun(f)} ${P}`, `On the map: ${noun(f)} ${P}`]), lead: script[0].text, body: script.slice(1).map((x) => x.text), script };
}

const ALERT = ['', 'an advisory', 'a warning', 'an evacuation order'];
function fieldReport(s, f, c) {
  const x = f.cityState, C = city(c, x.city), r = c.staff.reporter.name;
  const dmg = x.damage >= 0.4 ? 'most buildings are damaged' : x.damage >= 0.15 ? 'many buildings are badly damaged' : x.damage >= 0.03 ? 'several buildings are damaged' : 'most buildings are standing';
  const script = [
    { who: 'anchor', text: S(c.v('hand', [`we go live to our correspondent ${r} in the ${C} area`, `our crew is in the ${C} area with ${r}`])) },
    { who: 'reporter', text: [S(`in the ${C} area ${dmg}${x.damage >= 0.005 ? `; damage to the building stock is ${pct(x.damage)}` : ''}`), x.cityDeaths >= 1 ? S(`${people(x.cityDeaths, { atLeast: true })} ${has(x.cityDeaths)} died in the city`) : S('no deaths are known in the city so far')].join(' ') },
  ];
  const sv = [];
  if (x.power < 0.95) sv.push(`electricity is at ${pct(x.power)}`);
  if (x.water < 0.95) sv.push(`water supply is at ${pct(x.water)}`);
  if (x.comms < 0.95) sv.push(`communications are at ${pct(x.comms)}`);
  if (x.health < 0.95) sv.push(`hospitals are working at ${pct(x.health)} of capacity`);
  script.push({ who: 'reporter', text: sv.length ? S(join(sv)) : S('utilities are working') });
  const pl = [];
  if (x.displaced >= 1) pl.push(S(`${people(x.displaced)} cannot return home`));
  if (x.injured >= 1) pl.push(S(`${q(x.injured)} injured ${is(x.injured)} waiting for treatment`));
  if (x.evacuated >= 1) pl.push(S(`${people(x.evacuated)} had been evacuated beforehand`));
  if (x.alert > 0) pl.push(S(`${ALERT[x.alert]} is in force in the city`));
  if (pl.length) script.push({ who: 'reporter', text: pl.join(' ') });
  return { headline: c.v('h', [`On location: ${C}`, `Our correspondent reports: ${C}`]), lead: S(`after the ${np(f)}, ${r} reports from the ${C} area`), body: script.slice(1).map((y) => y.text), script };
}

function press(s, f, c) {
  const x = f.state, K = country(c, x.country), cmd = f.cmd || {}, L = [];
  L.push({ who: 'anchor', text: S(`we join a government press conference live. Country: ${K}. Subject: ${np(f)}`) });
  L.push({ who: 'spokes', text: [S(x.eventDeaths >= 1 ? `according to the data available to us, ${people(x.eventDeaths, { exact: true })} ${has(x.eventDeaths)} died in the country` : 'we have no information on deaths in the country linked to this event'), x.injured >= 1 ? S(`${q(x.injured)} injured currently need care`) : '', x.displaced >= 1 ? S(`we have to provide shelter for ${people(x.displaced)}`) : ''].filter(Boolean).join(' ') });
  const m = [];
  if (x.alert3) m.push(S(`evacuation orders are in force in ${plural(x.alert3, 'city', 'cities')}`));
  if (x.alert2) m.push(S(`warnings are in force in ${plural(x.alert2, 'city', 'cities')}`));
  if (x.evacuated >= 1) m.push(S(`we have moved ${people(x.evacuated)} to safety`));
  if (x.npi >= 0.15) m.push(S(`the stringency of public-health measures is ${pct(x.npi)}`));
  if (x.travel <= 0.85) m.push(S(`we have limited international travel to ${pct(x.travel)} of its usual volume`));
  if (cmd.surge) m.push(S(`we have ordered extra hospital capacity${cmd.surgeBeds >= 1 ? ` of ${q(cmd.surgeBeds)} beds` : ''}`));
  if (x.aid >= 1e6) m.push(S(`we have received ${usd(x.aid)} in international aid so far`));
  L.push({ who: 'spokes', text: m.length ? m.join(' ') : S('no extraordinary measures are in force so far; we are assessing the situation continuously') });
  if (x.hospRatio >= 0.005) {
    L.push({ who: 'reporter', text: S('are the hospitals coping?') });
    L.push({ who: 'spokes', text: S(`hospitals are running at ${pct(x.hospRatio)} of capacity. ${x.hospRatio > 1 ? 'That exceeds the number of beds available' : 'That is within the available limits'}`) });
  }
  if (Math.min(x.power, x.water) < 0.95) {
    L.push({ who: 'reporter', text: S('when will utilities be restored?') });
    L.push({ who: 'spokes', text: S(`I cannot responsibly give a date. Electricity is at ${pct(x.power)} and water supply at ${pct(x.water)}`) });
  }
  if (x.budget >= 1e6) L.push({ who: 'spokes', text: S(`${usd(x.budget)} is currently available in the emergency fund`) });
  return { headline: c.v('h', [`Press conference: government statement, ${K}`, `${K}: government briefs the press`]), lead: S(`the government of ${countryIn(c, x.country)} has held a briefing. Subject: ${np(f)}`), body: L.slice(1).map((y) => y.text), script: L };
}

const uniq = (a) => a.filter((x, i) => a.indexOf(x) === i);
function studio(s, f, c) {
  const h = f.chain, r = f.rank, g = f.g, A = c.staff.analystA.name, B = c.staff.analystB.name, L = [];
  L.push({ who: 'anchor', text: S(`this is In Focus. With me are disaster analyst ${A} and economic analyst ${B}. Our subject: ${np(f)} ${place(c, f)}`) });
  L.push({ who: 'analystA', text: [S(h.n > 1 ? `we are not talking about a single event but about ${n0(h.n)} events following from one another` : 'we are talking about a single event; the simulation has recorded no knock-on event so far'), h.n > 1 ? S(`the sequence: ${join(uniq(h.events.map((e) => noun(e))))}`) : '', S(h.deaths >= 1 ? `the combined death toll is ${q(h.deaths)}` : 'there are no deaths so far')].filter(Boolean).join(' ') });
  L.push({ who: 'analystB', text: S(h.lossUsd >= 1e6 ? `I would stress the economic side: direct damage is ${usd(h.lossUsd)}, and that covers physical destruction only, without lost output` : 'direct damage is small for now, but lost output may show up later') });
  L.push({ who: 'anchor', text: S('how exceptional is this in the history of the simulation?') });
  L.push({ who: 'analystA', text: S(r.sameType > 1 ? `by death toll it ranks ${enOrdinal(r.rank)} among the ${n0(r.sameType)} events of this type on record` : 'it is the first event of this type in this run, so we have nothing to compare it with') });
  const eco = [];
  if (g.trade < 0.98) eco.push(`world trade is at ${pct(g.trade)} of normal`);
  if (g.air < 0.98) eco.push(`air traffic is at ${pct(g.air)} of normal`);
  if (g.foodPrice > 1.02) eco.push(`food prices are at ${pct(g.foodPrice)} of their usual level`);
  L.push({ who: 'analystB', text: S(eco.length ? `the effect is already visible in the world economy: ${join(eco)}` : 'world economic indicators do not show it yet: trade and air traffic are at their usual levels') });
  L.push({ who: 'analystA', text: S(h.displaced >= 1 ? `the local burden, on the other hand, is very real: ${people(h.displaced)} ${is(h.displaced)} living away from home` : 'the local burden looks manageable at the moment, but the figures may still change') });
  L.push({ who: 'anchor', text: S('thank you. The figures come from the simulation; the assessment is our guests\'') });
  return { headline: `In Focus: ${noun(f)} ${place(c, f)}`, lead: L[0].text, body: L.slice(1).map((x) => `${c.staff[x.who].name}: ${x.text}`), script: L };
}

function epiBriefing(s, f, c) {
  const e = f.epi, L = [], P = f.prevEpi;
  L.push({ who: 'medical', text: [S(`${subj(f)}: total infections number ${q(e.totalCases)}, with ${q(e.activeCases)} active cases at present`), S(`the death toll is ${q(e.totalDeaths)}`)].join(' ') });
  if (P) L.push({ who: 'medical', text: S(e.totalCases <= P.totalCases && e.totalDeaths <= P.totalDeaths ? 'no new infections or deaths have been recorded since our previous briefing' : `since our previous briefing ${q(Math.max(0, e.totalCases - P.totalCases))} new infections and ${q(Math.max(0, e.totalDeaths - P.totalDeaths))} new deaths have been recorded`) });
  if (e.rEff > 0) L.push({ who: 'medical', text: S(`the effective reproduction number is ${fmtDec(e.rEff, 'en', 2)}, which means the epidemic is ${e.rEff > 1.02 ? 'growing' : e.rEff < 0.98 ? 'receding' : 'stagnating'}`) });
  if (e.topCountries.length) L.push({ who: 'medical', text: S(`most active infections: ${join(e.topCountries.map((x) => `${country(c, x.country)} (${q(x.infectious)})`))}`) });
  if (e.hospRatio >= 0.005) L.push({ who: 'medical', text: S(`worldwide, hospitals are running at ${pct(e.hospRatio)} of capacity${e.overloaded ? `, and above capacity in ${plural(e.overloaded, 'country', 'countries')}` : ''}`) });
  L.push({ who: 'medical', text: S(e.anyNpi ? `public-health restrictions are in force in ${plural(e.anyNpi, 'country', 'countries')}${e.strictNpi ? `, and are strict in ${n0(e.strictNpi)}` : ''}` : 'no country has substantial public-health restrictions in force yet') });
  L.push({ who: 'medical', text: S(e.vaccinated >= 0.001 ? `${fmtDec(e.vaccinated * 100, 'en', 1)} percent of the world's population has been vaccinated` : 'practically nobody has been vaccinated so far') });
  return { headline: c.v('h', [`Epidemic: ${q(e.activeCases)} active infections`, `Epidemic briefing: ${q(e.totalCases)} infections, ${deathsN(e.totalDeaths)}`]), lead: L[0].text, body: L.slice(1).map((x) => x.text), script: L };
}

function weather(s, f, c) {
  const L = [{ who: 'weather', text: S(f.events.length ? `at the top of our weather warnings: ${np(f.events[0])} ${place(c, f.events[0])}` : 'there is no large dangerous weather system on the map at present') }];
  f.events.forEach((e, i) => {
    const t = [i ? S(`${np(e)} ${place(c, e)}`) : '', ...details(e).slice(0, 2), ...threats(c, e, 2)].filter(Boolean).join(' ');
    if (t) L.push({ who: 'weather', text: t });
  });
  if (f.more) L.push({ who: 'weather', text: S(`${plural(f.more, 'further weather event')} ${is(f.more)} in progress`) });
  const temp = (t) => S(`in the ${city(c, t.city)} area the daily mean temperature is ${d1(t.temp)} degrees, ${d1(Math.abs(t.anom))} degrees ${t.anom > 0 ? 'above' : 'below'} the usual level`);
  if (f.hot.length) L.push({ who: 'weather', text: f.hot.map(temp).join(' ') });
  if (f.cold.length) L.push({ who: 'weather', text: f.cold.map(temp).join(' ') });
  const H = f.events[0] ? `Weather: ${np(f.events[0])} ${place(c, f.events[0])}` : f.hot[0] ? `Weather: unusual warmth in the ${city(c, f.hot[0].city)} area` : `Weather: unusual cold in the ${city(c, f.cold[0].city)} area`;
  return { headline: H, lead: L[0].text, body: L.slice(1).map((x) => x.text), script: L };
}

function summary(s, f, c) {
  const m = f.m, week = f.period === 'week', dead = m.deaths + m.deathsEpi, L = [], span = week ? 'over the past week' : 'over the past day', from = fmtDate(c.at(f.from), 'en', 'full');
  L.push({ who: 'anchor', text: S(week ? `week ${n0(f.index + 1)} in review. The week began on ${from}` : `the day in review: ${weekdayName(c.at(f.from), 'en')}, ${from}`) });
  L.push({ who: 'anchor', text: S(dead >= 1 ? `${span} ${people(dead)} died in the simulation${m.deathsEpi >= 1 ? `, ${q(m.deathsEpi)} of them in epidemics` : ''}` : `there were no deaths ${span}`) });
  L.push({ who: 'second', text: S(f.startedN ? `${plural(f.startedN, 'new event')} began: ${join(f.byType.map((t) => `${noun({ type: t.type, p: {} })} (${n0(t.n)})`))}` : 'no new events began') });
  f.top.forEach((e) => L.push({ who: 'second', text: S(`${np(e)} ${place(c, e)}${e.deaths >= 1 ? `, with ${deathsN(e.deaths)}` : ''}`) }));
  if (week && f.countries && f.countries.length) L.push({ who: 'anchor', text: S(`the highest tolls by country: ${join(f.countries.map((x) => `${country(c, x.country)} (${n0(x.deaths)})`))}`) });
  const more = [];
  if (m.lossUsd >= 1e6) more.push(S(`direct damage ${span} came to ${usd(m.lossUsd)}`));
  if (m.displacedNow >= 1) more.push(S(`${people(m.displacedNow)} ${is(m.displacedNow)} currently living away from home`));
  if (m.infectious >= 1) more.push(S(`the number of infectious people is ${q(m.infectious)}${m.infectiousPrev >= 1 && q(m.infectiousPrev) !== q(m.infectious) ? `, compared with ${q(m.infectiousPrev)} at the start of the period` : ''}`));
  if (m.trade < 0.98) more.push(S(`world trade is at ${pct(m.trade)} of normal`));
  if (more.length) L.push({ who: 'anchor', text: more.join(' ') });
  const tag = week ? 'The week' : 'The day';
  return { headline: dead >= 1 ? `${tag} in review: ${q(dead)} dead` : f.startedN ? `${tag} in review: ${plural(f.startedN, 'new event')}` : `${tag} in review: no new events`, lead: L[1].text, body: [L[0], ...L.slice(2)].map((x) => x.text), script: L };
}

export const kinds = {
  breaking, update, live_map: liveMap, field_report: fieldReport, press_conference: press, studio, epi_briefing: epiBriefing, weather, daily_summary: summary, weekly_summary: summary,
};

export const CARD = {
  deaths: 'Deaths', injured: 'Injured', displaced: 'Displaced', loss: 'Direct damage', cities: 'Cities affected', magnitude: 'Magnitude', depth: 'Focal depth', category: 'Category', wind: 'Sustained wind',
  vei: 'Explosivity index', runup: 'Run-up height', area: 'Area', depthM: 'Water depth', cases: 'Total infections', active: 'Active cases', rEff: 'Reproduction number', countries: 'Countries affected',
  hosp: 'Hospital load', vacc: 'Vaccinated', npi: 'Countries with measures', power: 'Electricity', water: 'Water', comms: 'Communications', damage: 'Building damage', budget: 'Emergency fund', evacuated: 'Evacuated', stability: 'Stability', gdp: 'Economic output',
  events: 'New events', activeEvents: 'Active events', air: 'Air traffic', trade: 'World trade', foodPrice: 'Food prices', temp: 'Temperature anomaly', people: 'People affected', chain: 'Events in the chain', perPerson: 'people', ofCap: 'of capacity', ofNormal: 'of normal', infectious: 'Infectious people', food: 'Food security',
};
export const spokes = (c, id) => ({ name: 'Government spokesperson', role: `${country(c, id)} – invented speaker` });
export function indicators(g) {
  const out = [`Active events: ${n0(g.activeEvents)}`, `Deaths since the start: ${n0(g.deaths + g.deathsEpi)}${g.deathsDay ? ` (${n0(g.deathsDay)} on the last day)` : ''}`];
  if (g.displaced >= 1) out.push(`Living away from home: ${q(g.displaced)}`);
  if (g.infectious >= 1) out.push(`Infectious people: ${q(g.infectious)}`);
  out.push(`Air traffic: ${pctInt(g.air)}% · world trade: ${pctInt(g.trade)}% · food prices: ${pctInt(g.foodPrice)}%`);
  return out;
}
export const opening = (c, tick, a, n) => S(c.v2(`open${tick}`, [`good day, I am ${a}, and this is ${CHANNEL} News`, `welcome to ${CHANNEL} News with me, ${a}`])) + ' ' + S(`it is ${weekdayName(c.at(tick), 'en')}, ${fmtDate(c.at(tick), 'en', 'full')}, ${fmtTime(c.at(tick))} UTC`) + ' ' + S(n ? 'here are the main developments' : 'there are no significant events on the simulated planet at present');
export const board = (g) => [S(`the state of the world in figures: active events: ${n0(g.activeEvents)}; deaths in disasters and epidemics since the start: ${q(g.deaths + g.deathsEpi)}`), g.displaced >= 1 ? S(`${people(g.displaced)} ${is(g.displaced)} living away from home`) : ''].filter(Boolean).join(' ');
export const closing = (c, tick) => S(c.v2(`close${tick}`, ['we are following events continuously, so stay with us', 'we will be back shortly with more news']));
export const boardTitle = 'The state of the world in figures';
export const seriesTitle = { deaths: 'Disaster deaths, cumulative', infectious: 'Infectious people' };
export { n0, d1, q, usd, pct, S, join, the };
