// Hungarian realiser: fact records → natural broadcast Hungarian.
//
// Proper nouns are never inflected: they stand in the nominative and are followed by a
// postposition or a possessed noun ("Manila közelében", "Japán területén", "a Haiyan ciklon").
// Variety comes from c.v(slot, [...]) — a pick by the hash of the story key.

import { quantity, money, fmtNum, fmtDec, pctInt, fmtDate, fmtTime, fmtDuration, weekdayName, sentence as S, joinList, capFirst, roman } from './format.js';
import { huThe, huNumAdj, huCountryName } from './grammar-hu.js';
import { CHANNEL } from './channel.js';

const q = (n, o) => quantity(n, 'hu', o);
const n0 = (n) => fmtNum(n, 'hu', 0);
const d1 = (n) => fmtDec(n, 'hu', 1);
const usd = (n, o) => money(n, 'hu', o);
const hour = (ms) => String(Number(fmtTime(ms).slice(0, 2)));
const pct = (x) => `${pctInt(x)} százalék`;
const join = (list) => joinList(list, 'hu');
/** "45 százaléka", after a possessor: "a kapacitás 45 százaléka" */
const pctOf = (x) => `${pctInt(x)} százaléka`;
const pctAdj = (x) => `${pctInt(x)} százalékos`;

export const lang = 'hu';

// ---- names and places --------------------------------------------------------------------

export function city(c, id) {
  const x = c.world.cities[id];
  return x ? (x.nameHu || x.name).replace(/\s+/g, ' ') : '';
}
/** Bare country name, for headlines and labels. */
export function country(c, id) {
  const x = c.world.countries[id];
  return x ? x.nameHu || x.name : '';
}
/** Country name as it stands in a sentence (with an article where usage requires one). */
export const countryIn = (c, id) => huCountryName(country(c, id));

const nameOf = (f) => {
  const n = f.name;
  return (n && typeof n === 'object' ? n.hu : n) || '';
};

const GLOBAL_PLACE = { solar_storm: 'a Napon', geomagnetic_storm: 'a Föld mágneses terében', cosmic_event: 'a Föld térségében' };

/** Where: "Manila közelében", "Japán partjainál", "a Csendes-óceán térségében". */
export function place(c, f) {
  if (f.global) return GLOBAL_PLACE[f.type] || 'világszerte';
  if (f.countryLevel) return `${countryIn(c, f.country)} területén`;
  if (f.offshore) {
    if (f.city >= 0 && f.cityDistKm <= 150) return `a tengeren, ${city(c, f.city)} közelében`;
    if (f.country >= 0) return `${countryIn(c, f.country)} partjainál`;
    return `${huThe(c.world.oceanAt(f.lat, f.lon).hu)} térségében`;
  }
  if (f.city >= 0 && f.cityDistKm <= 150) return f.cityDistKm <= 15 ? `${city(c, f.city)} térségében` : `${city(c, f.city)} közelében`;
  if (f.country >= 0) return `${countryIn(c, f.country)} területén`;
  if (f.city >= 0) return `${city(c, f.city)} tágabb térségében`;
  return 'lakatlan területen';
}

const WIND = ['északra', 'északkeletre', 'keletre', 'délkeletre', 'délre', 'délnyugatra', 'nyugatra', 'északnyugatra'];

/** Precise position sentence, when it says more than the headline. */
function position(c, f) {
  if (f.global || f.countryLevel || f.city < 0 || f.cityDistKm < 15 || f.bearing < 0) return '';
  const cn = f.country >= 0 ? ` (${country(c, f.country)})` : '';
  return S(`a helyszín ${city(c, f.city)} városától${cn} mintegy ${n0(f.cityDistKm)} kilométerre ${WIND[f.bearing]} van`);
}

// ---- event nouns -------------------------------------------------------------------------

const NOUN = {
  earthquake: 'földrengés', volcanic_eruption: 'vulkánkitörés', tsunami: 'szökőár', landslide: 'földcsuszamlás', subsidence: 'talajsüllyedés',
  tropical_cyclone: 'trópusi ciklon', tornado_outbreak: 'tornádó', thunderstorm: 'heves zivatarrendszer', lightning_strike: 'villámcsapás',
  heatwave: 'hőhullám', cold_wave: 'rendkívüli hideg', blizzard: 'hóvihar', drought: 'aszály', wildfire: 'erdőtűz', flood: 'árvíz',
  climate_shift: 'tartós éghajlati változás', meteor_impact: 'meteoritbecsapódás', solar_storm: 'napvihar', geomagnetic_storm: 'geomágneses vihar',
  cosmic_event: 'kozmikus esemény', blackout: 'áramszünet', comms_outage: 'hírközlési kiesés', transport_disruption: 'közlekedési fennakadás',
  water_crisis: 'vízellátási válság', industrial_accident: 'ipari baleset', supply_chain_disruption: 'ellátási zavar', epidemic: 'járvány',
  health_system_overload: 'kórházi túlterheltség', food_crisis: 'élelmezési válság', economic_crisis: 'gazdasági válság', humanitarian_crisis: 'humanitárius válság',
};
const FLOOD = { river: 'árvíz', flash: 'villámárvíz', coastal: 'part menti elöntés', dam: 'gátszakadás okozta áradás' };
const INDUSTRY = { chemical: 'vegyi baleset', nuclear: 'nukleáris baleset', dam_failure: 'gátkatasztrófa', oil_spill: 'olajszennyezés', explosion: 'ipari robbanás' };
const COSMIC = { gamma_ray_burst: 'gammakitörés', nearby_supernova: 'közeli szupernóva-robbanás', comet_shower: 'üstököszápor' };
const TRANSPORT = { air: 'légiközlekedési fennakadás', sea: 'hajózási fennakadás', rail: 'vasúti fennakadás', road: 'közúti fennakadás' };
const SECTOR = { food: 'élelmiszer-ellátási zavar', energy: 'energiaellátási zavar', manufacturing: 'ipari ellátási zavar', medical: 'gyógyszerellátási zavar', shipping: 'tengeri szállítási zavar' };

/** Common noun for the event, no article. */
export function noun(f) {
  const p = f.p || {};
  switch (f.type) {
    case 'flood': return FLOOD[p.kind] || NOUN.flood;
    case 'industrial_accident': return INDUSTRY[p.kind] || NOUN.industrial_accident;
    case 'cosmic_event': return COSMIC[p.kind] || NOUN.cosmic_event;
    case 'transport_disruption': return TRANSPORT[p.mode] || NOUN.transport_disruption;
    case 'supply_chain_disruption': return SECTOR[p.sector] || NOUN.supply_chain_disruption;
    case 'meteor_impact': return p.airburst ? 'légköri meteorrobbanás' : NOUN.meteor_impact;
    case 'tornado_outbreak': return p.count > 1 ? 'tornádósorozat' : 'tornádó';
    case 'tropical_cyclone': return p.category !== undefined && p.category < 0.5 ? 'trópusi vihar' : NOUN.tropical_cyclone;
    case 'epidemic': return p.scope === 'pandemic' ? 'világjárvány' : 'járvány';
    default: return NOUN[f.type] || 'esemény';
  }
}

/** Noun phrase with the main physical parameter: "7,2-es erősségű földrengés". */
export function np(f) {
  const p = f.p || {}, nm = nameOf(f), w = noun(f);
  switch (f.type) {
    case 'earthquake': return p.magnitude ? `${huNumAdj(fmtNum(p.magnitude, 'hu', 1))} erősségű ${w}` : w;
    case 'volcanic_eruption': return p.vei ? `${huNumAdj(n0(p.vei))} erősségű (VEI) ${w}` : w;
    case 'tropical_cyclone': {
      const who = nm ? `${nm} ciklon` : w;
      return p.category >= 0.5 ? `${huNumAdj(n0(p.category))} kategóriájú ${who}` : who;
    }
    case 'epidemic': return nm ? `${bareName(nm)} ${w}` : w;
    default: return w;
  }
}
const bareName = (nm) => nm.replace(/^(a|az)\s+/i, '');

/** Definite reference: "a földrengés", "a Haiyan ciklon", "a Pinatubo vulkán kitörése". */
export function subj(f) {
  const nm = nameOf(f);
  if (nm && f.type === 'tropical_cyclone') return `${huThe(nm)} ciklon`;
  if (nm && f.type === 'volcanic_eruption') return `${huThe(nm)} vulkán kitörése`;
  if (nm && f.type === 'epidemic') return `${huThe(bareName(nm))} ${noun(f)}`;
  return huThe(noun(f));
}
/** Title-like label of an event: "Földrengés – Manila közelében". */
export const label = (c, f) => {
  const nm = nameOf(f);
  const own = nm && (f.type === 'tropical_cyclone' || f.type === 'volcanic_eruption' || f.type === 'epidemic');
  return `${own ? capFirst(subj(f)).replace(/^Az? /, '') : capFirst(np(f))} – ${place(c, f)}`;
};

/** Events that happen at a moment (told in the past tense, with the time in the lead). */
const MOMENT = {
  earthquake: ['történt', 'rázta meg a térséget'], landslide: ['történt'], lightning_strike: ['okozott kárt'], meteor_impact: ['történt'], solar_storm: ['tört ki'],
  industrial_accident: ['történt'], volcanic_eruption: ['kezdődött'], tsunami: ['indult el'],
};
/** Lasting events (present tense; the start is told separately). */
const LASTING = {
  tropical_cyclone: ['örvénylik', 'tombol'], tornado_outbreak: ['pusztít'], thunderstorm: ['tombol'], heatwave: ['tart', 'uralkodik'], cold_wave: ['tart', 'uralkodik'], blizzard: ['tombol'],
  wildfire: ['pusztít', 'tombol'], epidemic: ['terjed'], blackout: ['nehezíti a mindennapokat', 'bénítja az életet'], comms_outage: ['nehezíti a kapcsolattartást'],
};

// ---- physical details --------------------------------------------------------------------

const TRIGGER = { rain: 'esőzés', earthquake: 'földrengés', volcano: 'vulkáni tevékenység', thaw: 'olvadás', landslide: 'földcsuszamlás', impact: 'becsapódás', groundwater: 'talajvízkivétel', mining: 'bányászat', karst: 'karsztos beszakadás' };
const CAUSE = {
  technical: 'műszaki hiba', storm: 'vihar', earthquake: 'földrengés', geomagnetic: 'geomágneses vihar', cascade: 'továbbgyűrűző hálózati zavar', heat: 'hőség', cold: 'hideg', flood: 'árvíz',
  power: 'áramkimaradás', cable: 'kábelsérülés', ash: 'vulkáni hamu', snow: 'havazás', epidemic: 'járvány', strike: 'munkabeszüntetés', drought: 'aszály', contamination: 'szennyeződés',
  trauma: 'a sérültek nagy száma', mixed: 'több tényező együttes hatása', capacity_loss: 'a kórházi kapacitás kiesése',
};
const IGNITION = { lightning: 'villámcsapás', human: 'emberi tevékenység', volcanic: 'vulkáni tevékenység', impact: 'becsapódás', infrastructure: 'meghibásodott vezeték' };
const kmh = (ms) => n0(Math.round(ms * 3.6));

/** Sentences on what physically happens, from the catalogue parameters. */
export function details(f) {
  const p = f.p || {}, out = [];
  const add = (cond, text) => { if (cond) out.push(S(text)); };
  switch (f.type) {
    case 'earthquake':
      add(p.depthKm > 0, `a rengés fészke ${d1(p.depthKm)} kilométeres mélységben volt`);
      add(p.maxMmi >= 5, `a legnagyobb becsült intenzitás a Mercalli-skálán: ${roman(p.maxMmi || 1)}`);
      add(p.submarine === true, 'a rengés a tengerfenék alatt pattant ki');
      break;
    case 'volcanic_eruption':
      add(p.plumeKm > 0, `a kitörési felhő magassága ${d1(p.plumeKm)} kilométer`);
      add(p.durationDays > 0 && f.phase !== 'ended', `a szimuláció várhatóan ${n0(p.durationDays)} napig tartó tevékenységgel számol`);
      break;
    case 'tsunami':
      add(TRIGGER[p.source], `a hullámokat kiváltó ok: ${TRIGGER[p.source]}`);
      add(p.maxRunupM >= 0.1, `a legnagyobb partra futási magasság ${d1(p.maxRunupM)} méter`);
      break;
    case 'landslide':
      add(p.volumeMm3 > 0, `a megmozdult anyag térfogata ${d1(p.volumeMm3)} millió köbméter`);
      add(TRIGGER[p.trigger], `a kiváltó ok: ${TRIGGER[p.trigger]}`);
      break;
    case 'subsidence':
      add(p.dropM > 0, `a felszín ${d1(p.dropM)} métert süllyedt${p.areaKm2 > 0 ? `, az érintett terület ${d1(p.areaKm2)} négyzetkilométer` : ''}`);
      add(TRIGGER[p.trigger], `a kiváltó ok: ${TRIGGER[p.trigger]}`);
      break;
    case 'tropical_cyclone':
      add(p.maxWindMs > 0, `a legerősebb tartós szél óránként ${kmh(p.maxWindMs)} kilométeres${p.pressureHpa > 0 ? `, a középpontban ${n0(p.pressureHpa)} hektopascal a légnyomás` : ''}`);
      add(f.radiusKm > 0, `a viharos szél a középponttól ${n0(f.radiusKm)} kilométeres távolságig terjed`);
      break;
    case 'tornado_outbreak':
      add(p.count > 1, `eddig ${n0(p.count)} tornádóról érkezett jelentés`);
      add(p.maxEf !== undefined, `a legerősebb fokozata a Fujita-skálán: EF${n0(p.maxEf)}`);
      break;
    case 'thunderstorm':
      add(p.gustMs > 0, `a széllökések sebessége eléri az óránkénti ${kmh(p.gustMs)} kilométert`);
      add(p.hailCm >= 1, `a jégszemek átmérője akár ${d1(p.hailCm)} centiméter`);
      add(p.rainMmH > 0, `óránként ${n0(p.rainMmH)} milliméter csapadék hullhat`);
      break;
    case 'heatwave':
      add(p.peakTempC !== undefined, `a legmagasabb napi középhőmérséklet ${d1(p.peakTempC)} Celsius-fok`);
      add(p.peakAnomC > 0, `ez az idő a csúcson ${d1(p.peakAnomC)} fokkal melegebb a szokásosnál`);
      break;
    case 'cold_wave':
      add(p.minTempC !== undefined, `a legalacsonyabb napi középhőmérséklet ${d1(p.minTempC)} Celsius-fok`);
      add(p.peakAnomC < 0, `a mélyponton ${d1(Math.abs(p.peakAnomC))} fokkal van hidegebb a szokásosnál`);
      break;
    case 'blizzard':
      add(p.snowCm > 0, `helyenként ${n0(p.snowCm)} centiméter hó hullhat`);
      add(p.windMs > 0, `a szél óránként ${kmh(p.windMs)} kilométeres`);
      break;
    case 'drought':
      add(p.intensity > 0, `a szokásos csapadékból ${pct(p.intensity)} hiányzik`);
      add(p.areaKm2 > 0, `az érintett terület ${q(p.areaKm2)} négyzetkilométer`);
      break;
    case 'wildfire':
      add(p.areaKm2 > 0, `a leégett terület ${q(p.areaKm2)} négyzetkilométer`);
      add(IGNITION[p.ignition], `a tűz oka: ${IGNITION[p.ignition]}`);
      break;
    case 'flood':
      add(p.depthM > 0, `a legnagyobb vízmélység ${d1(p.depthM)} méter`);
      add(p.areaKm2 > 0, `az elöntött terület ${q(p.areaKm2)} négyzetkilométer`);
      break;
    case 'climate_shift':
      add(p.deltaC !== undefined, `a modell ${n0(p.years || 0)} év alatt ${d1(Math.abs(p.deltaC || 0))} fokos ${p.deltaC < 0 ? 'lehűléssel' : 'melegedéssel'} számol`);
      break;
    case 'meteor_impact':
      add(p.diameterM > 0, `a test átmérője ${n0(p.diameterM)} méter${p.velocityKms > 0 ? `, sebessége másodpercenként ${d1(p.velocityKms)} kilométer` : ''}`);
      add(p.energyMt > 0, `a felszabaduló energia ${d1(p.energyMt)} megatonna TNT robbanásával egyenértékű`);
      add(p.craterKm > 0, `a kráter átmérője ${d1(p.craterKm)} kilométer`);
      break;
    case 'solar_storm':
      add(p.flareClass > 0, `a fler erőssége X${d1(p.flareClass)}`);
      add(p.earthDirected === true && p.arrivalHours > 0, `a kidobott anyag várhatóan ${n0(p.arrivalHours)} órával a kitörés után éri el a Földet`);
      break;
    case 'geomagnetic_storm':
      add(p.kp > 0, `a Kp-index értéke ${d1(p.kp)}`);
      add(p.auroraLat > 0, `sarki fény ${huThe(`${n0(p.auroraLat)}. szélességi fokig`)} látható`);
      break;
    case 'cosmic_event':
      add(p.intensity > 0, `az esemény erőssége a szimuláció százas skáláján ${pctInt(p.intensity)}`);
      break;
    case 'blackout': case 'comms_outage': case 'water_crisis':
      add(p.peopleAffected >= 1, `a kiesés ${q(p.peopleAffected)} embert érint`);
      add(CAUSE[p.cause], `a kiesés oka: ${CAUSE[p.cause]}`);
      add(p.durationHours > 0 && f.phase !== 'ended', `a várható időtartam ${fmtDuration(p.durationHours, 'hu')}`);
      break;
    case 'transport_disruption':
      add(p.severity > 0, `a kapacitás ${pctOf(p.severity)} esett ki`);
      add(CAUSE[p.cause], `a fennakadás oka: ${CAUSE[p.cause]}`);
      break;
    case 'supply_chain_disruption':
      add(p.severity > 0, `a kapacitás ${pctOf(p.severity)} esett ki`);
      add(p.durationDays > 0 && f.phase !== 'ended', `a zavar várhatóan ${n0(p.durationDays)} napig tart`);
      break;
    case 'industrial_accident':
      add(p.facility, `az érintett létesítmény: ${p.facility}`);
      add(p.radiusKm > 0, `a veszélyeztetett körzet sugara ${d1(p.radiusKm)} kilométer`);
      break;
    case 'epidemic':
      add(p.totalCases >= 1, `az eddig nyilvántartott fertőzések száma ${q(p.totalCases)}${p.activeCases >= 1 ? `, ebből jelenleg ${q(p.activeCases)} aktív` : ''}`);
      add(p.countriesAffected >= 2, `a járvány ${n0(p.countriesAffected)} országot érint`);
      add(p.rEff > 0, `egy fertőzött átlagosan ${fmtDec(p.rEff, 'hu', 2)} embernek adja tovább a betegséget`);
      break;
    case 'health_system_overload':
      add(p.loadRatio > 0, `a kórházak terheltsége a kapacitás ${pctOf(p.loadRatio)}`);
      add(CAUSE[p.cause], `a túlterheltség oka: ${CAUSE[p.cause]}`);
      break;
    case 'food_crisis': add(p.foodSecurity !== undefined, `az élelmiszer-ellátottság szintje ${pct(p.foodSecurity || 0)}`); break;
    case 'economic_crisis': add(p.gdpDropPct > 0, `a gazdasági teljesítmény ${d1(p.gdpDropPct)} százalékkal esett vissza`); break;
    case 'humanitarian_crisis': add(p.displaced >= 1, `${q(p.displaced)} ember kényszerült elhagyni az otthonát`); break;
    default:
  }
  return out;
}

// ---- consequences ------------------------------------------------------------------------

export function impact(c, f, early, told = '') {
  const out = [];
  if (told === 'toll') { /* the lead has just said it */ } else if (f.deaths >= 1) {
    out.push(S(c.v('dead', early ? [
      `az első becslések szerint ${q(f.deaths, { atLeast: true })} ember vesztette életét`,
      `a korai adatok ${q(f.deaths, { atLeast: true })} halálos áldozatot jeleznek`,
    ] : [
      `a halálos áldozatok száma ${q(f.deaths, { atLeast: true })}`,
      `az esemény eddig ${q(f.deaths, { atLeast: true })} ember életét követelte`,
      `eddig ${q(f.deaths, { atLeast: true })} halálos áldozatról tudni`,
    ])));
  } else if (early) out.push(S(c.v('dead0', ['halálos áldozatról egyelőre nincs adat', 'eddig nem jeleztek halálos áldozatot'])));
  const more = [];
  if (f.injured >= 1) more.push(`a sérültek száma ${q(f.injured)}`);
  if (f.displaced >= 1 && told !== 'displaced') more.push(`${q(f.displaced)} ember veszítette el az otthonát vagy kényszerült távozni`);
  if (more.length) out.push(S(more.join('; ')));
  if (f.lossUsd >= 1e6 && told !== 'loss') out.push(S(c.v('loss', [`a közvetlen anyagi kár ${usd(f.lossUsd)}`, `a károkat jelenleg ${usd(f.lossUsd, { unitCase: 'ra' })} becsülik`])));
  if (f.citiesHit >= 2) out.push(S(`a hatásokat ${n0(f.citiesHit)} nagyvárosban érezni`));
  if (early && f.deaths >= 1) out.push(S(c.v('unc', ['a számok még változhatnak, a felmérés tart', 'ezek első becslések, a következő órákban módosulhatnak'])));
  return out;
}

/** How the figures changed since the previous report. */
export function revision(c, f) {
  const p = f.prev;
  if (!p) return '';
  if (f.deaths > p.deaths && p.deaths >= 1) {
    return S(c.v('rev', [
      `előző jelentésünkben még ${q(p.deaths, { exact: true })} áldozat szerepelt, most ${q(f.deaths, { exact: true })}`,
      `a korábbi becslést felfelé kellett módosítani: ${q(p.deaths, { exact: true })} helyett most ${q(f.deaths, { exact: true })} áldozattal számolnak`,
    ]));
  }
  if (f.deaths >= 1 && p.deaths < 1) return S('korábbi jelentésünk idején még nem volt adat halálos áldozatról');
  if (f.displaced > p.displaced && p.displaced >= 1) return S(`korábban ${q(p.displaced)} otthontalanról szóltak az adatok`);
  return '';
}

export function worstPlaces(c, f) {
  const t = (f.top || []).filter((x) => x.deaths >= 1);
  if (t.length) return S(`a legtöbb áldozat: ${join(t.map((x) => `${city(c, x.city)} (${n0(x.deaths)})`))}`);
  const h = (f.top || []).slice(0, 3);
  return h.length ? S(`a leginkább érintett: ${join(h.map((x) => city(c, x.city)))}`) : '';
}

export function causeLine(c, f) {
  if (!f.cause) return '';
  return S(c.v('cause', [
    `az eseményt ${huThe(np(f.cause))} váltotta ki, amely ${fmtDate(c.at(f.cause.start), 'hu', 'on')} kezdődött`,
    `mindez egy korábbi esemény következménye: ${np(f.cause)}, ${place(c, f.cause)}`,
  ]));
}
export function chainLine(c, f) {
  return f.chainN >= 3 ? S(`a láncolathoz a szimulációban eddig ${n0(f.chainN)} esemény tartozik${f.chainN > f.chainTypes.length ? ', köztük' : ':'} ${join(f.chainTypes.map((t) => noun({ type: t, p: {} })))}`) : '';
}

export function threats(c, f, max = 3) {
  // places reached at about the same time share a sentence
  const groups = [];
  for (const t of (f.threats || []).slice(0, max)) {
    const when = t.etaH <= 1 ? '' : fmtDuration(t.etaH, 'hu', 'within'), g = groups.find((x) => x.when === when);
    if (g) g.list.push(city(c, t.city)); else groups.push({ when, list: [city(c, t.city)] });
  }
  return groups.map((g) => S(g.when ? `${join(g.list)} térségét várhatóan ${g.when} érheti el` : `a veszély egy órán belül elérheti ${join(g.list)} térségét`));
}

// ---- event stories -----------------------------------------------------------------------

function breaking(s, f, c) {
  const P = place(c, f), forecast = f.phase === 'forecast', N = capFirst(np(f));
  let headline;
  if (forecast) headline = c.v('h', [`Figyelmeztetés: ${np(f)} ${P}`, `${N} várható ${P}`]);
  else if (f.deaths >= 10) headline = c.v('h', [`${N} ${P}: ${q(f.deaths, { atLeast: true })} halott`, `${capFirst(q(f.deaths, { atLeast: true }))} halálos áldozat: ${np(f)} ${P}`]);
  else headline = c.v('h', [`${N} ${P}`, `${capFirst(noun(f))} ${P}`]);
  if (nameOf(f) && !forecast && f.deaths < 10) {
    if (f.type === 'tropical_cyclone') headline = `${N} ${P}`;
    else if (f.type === 'volcanic_eruption') headline = `Kitört ${huThe(nameOf(f))} vulkán`;
  }
  const t = `${fmtDate(c.at(f.start), 'hu', 'on')}, világidő szerint ${hour(c.at(f.start))} órakor`.replace('szerint 0 órakor', 'szerint éjfélkor');
  const moment = MOMENT[f.type], N1 = np(f);
  let lead;
  if (forecast) lead = S(`a szimuláció előrejelzése szerint ${N1} várható ${P}`);
  else if (moment) { const verb = c.v('verb', moment); lead = S(c.v('l', [`${N1} ${verb} ${P} ${t}`, `${t} ${N1} ${verb} ${P}`])); }
  else lead = S(`${N1} ${c.v('verb', LASTING[f.type] || ['tart', 'alakult ki'])} ${P}`);
  const body = [
    forecast || moment ? '' : S(`az esemény ${t} kezdődött`),
    position(c, f), ...details(f), ...impact(c, f, true), worstPlaces(c, f), ...threats(c, f), causeLine(c, f), chainLine(c, f),
  ];
  return { headline, lead, body };
}

const PHASE_H = {
  onset: ['Bekövetkezett', 'Elkezdődött'], peak: ['Tetőzik', 'Elérte a csúcspontját'], decay: ['Enyhül', 'Gyengül'], recovery: ['Megkezdődött a helyreállítás'],
};
const PHASE_L = {
  onset: 'a korábban előre jelzett esemény bekövetkezett', peak: 'az esemény elérte a csúcspontját', decay: 'az esemény ereje csökken', recovery: 'a közvetlen veszély elmúlt, megkezdődött a helyreállítás',
};
const LOG = {
  landfall: ['Partot ért', 'a vihar középpontja partot ért'], arrival: ['Megérkezett', ''], wave_arrival: ['Partot értek a hullámok', 'a szökőár hullámai elérték a partot'],
  crest: ['Tetőzött az ár', 'a vízszint elérte a legmagasabb pontját'], breach: ['Átszakadt a védvonal', 'a védművek átszakadtak'],
  contained: ['Megfékezték', 'az eseményt sikerült megfékezni'], containment: ['Megfékezték', 'az eseményt sikerült körülhatárolni'], evacuation: ['Kitelepítés', 'megkezdődött a kitelepítés'],
  paroxysm: ['Kitörési csúcs', 'a kitörés a leghevesebb szakaszába lépett'], collapse: ['Összeomlás', 'szerkezeti összeomlás történt'], airburst: ['Légköri robbanás', 'a test a légkörben felrobbant'],
  impact: ['Becsapódott', 'a test becsapódott'], cme_arrival: ['Elérte a Földet a napkitörés anyaga', 'a koronakidobódás elérte a Föld mágneses terét'], meltdown: ['Zónaolvadás', 'a reaktorban zónaolvadás következett be'],
  release: ['Szennyező anyag szabadult ki', 'szennyező anyag jutott a környezetbe'],
};

/** Where people were hit: for an event out at sea the worst-hit city, not the source. */
function hitPlace(c, f) {
  const w = (f.top || [])[0];
  return f.offshore && w ? `${city(c, w.city)} térségében` : place(c, f);
}

function update(s, f, c) {
  if (f.sub === 'country' || f.sub === 'restored') return countryStory(s, f, c);
  if (f.sub === 'indicator') return indicatorStory(s, f, c);
  const P = ['toll', 'displaced', 'loss'].includes(f.sub) ? hitPlace(c, f) : place(c, f), n = noun(f), sb = subj(f), p = f.p || {};
  let headline, lead;
  const toll = q(f.deaths, { atLeast: true });
  switch (f.sub) {
    case 'toll':
      headline = c.v('h', [`Már ${toll} halott: ${n} ${P}`, `Nő az áldozatok száma: ${toll} halott ${P}`, `${capFirst(toll)} halálos áldozat – ${n} ${P}`]);
      lead = S(c.v('l', [`${(f.prev || {}).deaths >= 1 ? 'tovább nőtt' : 'nő'} az áldozatok száma ${P}: ${toll} ember vesztette életét`, `${toll} ember életét követelte eddig ${subj(f)} ${P}`]));
      break;
    case 'displaced':
      headline = c.v('h', [`${capFirst(q(f.displaced))} ember maradt otthon nélkül: ${n} ${P}`, `Tömegek kényszerülnek elhagyni otthonukat ${P}`]);
      lead = S(`${q(f.displaced)} ember veszítette el az otthonát vagy kényszerült távozni ${P}; az ok: ${np(f)}`);
      break;
    case 'loss':
      headline = `${capFirst(usd(f.lossUsd))} kár: ${n} ${P}`;
      lead = S(`a közvetlen anyagi kár ${P} már ${usd(f.lossUsd)}`);
      break;
    case 'severity':
      headline = c.v('h', [`Súlyosbodik a helyzet: ${n} ${P}`, `Egyre súlyosabb: ${n} ${P}`]);
      lead = S(`${sb} a korábban jelzettnél súlyosabb következményekkel jár ${P}`);
      break;
    case 'phase':
      headline = `${c.v('h', PHASE_H[f.phase] || ['Új szakasz'])}: ${n} ${P}`;
      lead = S(`${np(f)} ${P}: ${PHASE_L[f.phase] || 'az esemény új szakaszba lépett'}`);
      break;
    case 'category':
      headline = `${capFirst(huNumAdj(n0(p.category)))} kategóriájúra erősödött ${sb}`;
      lead = S(`${sb} tovább erősödött ${P}, és már ${huNumAdj(n0(p.category))} kategóriájú`);
      break;
    case 'weakened':
      headline = p.category >= 0.5 ? `Gyengül ${sb}, már ${huNumAdj(n0(p.category))} kategóriájú` : `Trópusi viharrá gyengült ${sb}`;
      lead = S(`${sb} veszített az erejéből ${P}`);
      break;
    case 'scope':
      headline = p.scope === 'pandemic' ? `Világjárvánnyá vált ${huThe(bareName(nameOf(f)) ? `${bareName(nameOf(f))} járvány` : 'járvány')}` : `Több országra kiterjed ${sb}`;
      lead = S(p.scope === 'pandemic' ? `${subj({ ...f, p: {} })} elérte a világjárvány szintjét` : `${sb} átlépte a határokat, és regionális járvánnyá vált`);
      break;
    case 'wave':
      headline = `Új járványhullám: ${n0(p.wave)}. hullám`;
      lead = S(`a fertőzések száma ismét emelkedik: ${sb} már ${huThe(`${n0(p.wave)}. hullámnál`)} tart`);
      break;
    case 'spread':
      headline = `Már ${n0(p.countriesAffected)} országban jelen van ${sb}`;
      lead = S(`${sb} újabb országokat ért el, összesen ${n0(p.countriesAffected)} országban mutatták ki`);
      break;
    case 'cases':
      headline = `${capFirst(q(p.totalCases))} fertőzött: terjed ${sb}`;
      lead = S(`az összes fertőzések száma ${q(p.totalCases)} a szimuláció járványügyi modellje szerint`);
      break;
    case 'log': {
      const L = LOG[f.log.k] || ['Fordulat', 'fontos fejlemény történt'];
      const at = f.log.city !== undefined ? `${city(c, f.log.city)} térségében` : P;
      headline = f.global ? `${L[0]}: ${n}` : `${L[0]}: ${n} ${at}`;
      if (f.log.k === 'arrival' && f.log.city !== undefined) lead = S(`${sb} elérte ${city(c, f.log.city)} térségét`);
      else lead = S(`${L[1] || 'a veszély megérkezett'}${f.global ? '' : ` ${at}`}${np(f) !== n && f.type !== 'tropical_cyclone' ? `. Az esemény: ${np(f)}` : ''}`);
      break;
    }
    case 'threat': {
      const t = f.threats.find((x) => x.city === f.threatCity) || { etaH: 0 };
      headline = c.v('h', [`Veszélyben ${city(c, f.threatCity)}: közeledik ${sb}`, `${city(c, f.threatCity)} felé tart ${sb}`]);
      lead = S(t.etaH > 1 ? `${sb} várhatóan ${fmtDuration(t.etaH, 'hu', 'within')} eléri ${city(c, f.threatCity)} térségét` : `${sb} egy órán belül elérheti ${city(c, f.threatCity)} térségét`);
      break;
    }
    case 'ended':
      headline = c.v('h', [`Lezárult: ${n} ${P}`, `Véget ért: ${n} ${P}`]);
      lead = S(`${np(f)} ${P}: az esemény ${fmtDuration(f.end - f.start, 'hu', 'alatt')} zajlott le, a krónika lezárult`);
      break;
    case 'aftershock':
      headline = `Utórengés ${P}: ${huNumAdj(fmtNum(p.magnitude || 0, 'hu', 1))} erősség`;
      lead = S(`újabb, ${huNumAdj(fmtNum(p.magnitude || 0, 'hu', 1))} erősségű utórengés rázta meg a térséget ${P}`);
      break;
    default:
      headline = `Továbbra is tart: ${n} ${P}`;
      lead = S(`${np(f)} ${P}: az esemény ${fmtDuration(s.tick - f.start, 'hu', 'ago')} tart`);
  }
  const final = f.sub === 'ended';
  const body = [
    revision(c, f), ...(final ? finalImpact(c, f) : impact(c, f, false, f.sub)), worstPlaces(c, f), ...(final ? [] : details(f)),
    ...(final || f.sub === 'threat' ? [] : threats(c, f, 2)), f.sub === 'log' ? '' : causeLine(c, f), chainLine(c, f),
  ];
  return { headline, lead, body };
}

function finalImpact(c, f) {
  const out = [S(f.deaths >= 1 ? `a végleges mérleg: ${q(f.deaths, { exact: true })} halálos áldozat` : 'az esemény a szimuláció adatai szerint nem követelt halálos áldozatot')];
  if (f.displaced >= 1) out.push(S(`összesen ${q(f.displaced)} ember veszítette el az otthonát vagy kényszerült távozni`));
  if (f.lossUsd >= 1e6) out.push(S(`a közvetlen anyagi kár ${usd(f.lossUsd)}`));
  return out;
}

const ASPECT = {
  hosp: { bad: ['Túlterhelt kórházak', 'Telt házzal működnek a kórházak'], ok: 'Normalizálódott a kórházak terheltsége', line: (f) => `a kórházak terheltsége a kapacitás ${pctOf(f.hospRatio)}` },
  power: { bad: ['Akadozik az áramellátás'], ok: 'Helyreállt az áramellátás', line: (f) => `az áramellátás szintje ${pct(f.power)}` },
  water: { bad: ['Akadozik a vízellátás'], ok: 'Helyreállt a vízellátás', line: (f) => `a vízellátás szintje ${pct(f.water)}` },
  comms: { bad: ['Akadozik a hírközlés'], ok: 'Helyreállt a hírközlés', line: (f) => `a hírközlési hálózat ${pctAdj(f.comms)} kapacitással működik` },
  food: { bad: ['Romlik az élelmiszer-ellátás'], ok: 'Javult az élelmiszer-ellátás', line: (f) => `az élelmiszer-ellátottság szintje ${pct(f.food)}` },
  gdp: { bad: ['Visszaesett a gazdaság'], ok: 'Magára talált a gazdaság', line: (f) => `a gazdaság a lehetséges teljesítmény ${pctOf(f.gdpRatio)} körül működik` },
  unrest: { bad: ['Meggyengült a társadalmi stabilitás'], ok: 'Erősödött a társadalmi stabilitás', line: (f) => `a stabilitási mutató ${pct(f.stability)}` },
};

function countryStory(s, f, c) {
  const A = ASPECT[f.aspect], K = country(c, f.country);
  const good = f.sub === 'restored';
  const body = [];
  if (f.deaths + f.deathsEpi >= 1) body.push(S(`az országban a szimuláció kezdete óta ${q(f.deaths + f.deathsEpi)} ember halt meg katasztrófák és járványok miatt`));
  if (f.aspect !== 'hosp' && f.hospRatio > 1) body.push(S(ASPECT.hosp.line(f)));
  if (f.aspect !== 'power' && f.power < 0.9) body.push(S(ASPECT.power.line(f)));
  if (f.displaced >= 1000) body.push(S(`${q(f.displaced)} ember él az otthonán kívül`));
  if (f.aspect !== 'gdp' && f.gdpRatio < 0.97) body.push(S(ASPECT.gdp.line(f)));
  return { headline: `${K}: ${(good ? A.ok : c.v('h', A.bad)).replace(/^./, (x) => x.toLowerCase())}`, lead: S(`${countryIn(c, f.country)} területén ${A.line(f)}`), body };
}

const IND = {
  air: (f) => ['világ légiforgalma', `a normális ${pctOf(f.value)}`], trade: (f) => ['világkereskedelem', `a normális ${pctOf(f.value)}`],
  foodPrice: (f) => ['élelmiszerek világpiaci ára', `a szokásos ${pctOf(f.value)}`], temp: (f) => ['globális középhőmérséklet eltérése', `${f.value > 0 ? '+' : ''}${d1(f.value)} Celsius-fok`],
  sunlight: (f) => ['felszínt érő napsugárzás', `a normális ${pctOf(f.value)}`], ozone: (f) => ['ózonréteg vesztesége', pct(f.value)],
};
function indicatorStory(s, f, c) {
  const [name, val] = IND[f.ind](f);
  const worse = f.band > f.prevBand;
  const tail = f.band === 0 ? 'visszatért a szokásos sávba' : worse ? (f.prevBand ? 'tovább távolodott a szokásos értéktől' : 'eltávolodott a szokásos értéktől') : 'közeledik a szokásos értékhez';
  return {
    headline: `${capFirst(name)}: ${val}`,
    lead: S(`${huThe(name)} jelenleg ${val}, a mutató ${tail}`),
    body: [S(`az aktív események száma világszerte ${n0(f.g.activeEvents)}`), f.g.deaths + f.g.deathsEpi >= 1 ? S(`a halálos áldozatok száma a szimuláció kezdete óta ${q(f.g.deaths + f.g.deathsEpi)}`) : ''],
  };
}

// ---- programmes --------------------------------------------------------------------------

function liveMap(s, f, c) {
  const P = place(c, f);
  const script = [
    { who: 'anchor', text: S(`nézzük a térképet: ${np(f)} ${P}`) },
    { who: 'weather', text: [position(c, f) || S(`az érintett terület ${P} van`), f.radiusKm >= 1 && f.type !== 'tropical_cyclone' ? S(`a hatókörzet sugara ${n0(f.radiusKm)} kilométer`) : '', ...details(f).slice(0, 2)].filter(Boolean).join(' ') },
  ];
  const th = threats(c, f, 4);
  if (th.length) script.push({ who: 'weather', text: th.join(' ') });
  const w = worstPlaces(c, f);
  if (w) script.push({ who: 'anchor', text: w });
  return { headline: c.v('h', [`Élő térkép: ${noun(f)} ${P}`, `Térképen: ${noun(f)} ${P}`]), lead: script[0].text, body: script.slice(1).map((x) => x.text), script };
}

const ALERT = ['', 'figyelmeztetés', 'riasztás', 'kitelepítési utasítás'];
function fieldReport(s, f, c) {
  const x = f.cityState, C = city(c, x.city), r = c.staff.reporter.name;
  const dmg = x.damage >= 0.4 ? 'az épületek nagy része megsérült' : x.damage >= 0.15 ? 'sok épület súlyosan megsérült' : x.damage >= 0.03 ? 'több épület megsérült' : 'az épületek többsége áll';
  const script = [
    { who: 'anchor', text: S(c.v('hand', [`kapcsoljuk tudósítónkat: ${r} ${C} térségéből jelentkezik`, `${C} térségében van stábunk, ${r} jelentkezik`])) },
    { who: 'reporter', text: [S(`${C} térségében ${dmg}${x.damage >= 0.005 ? `, az épületállomány károsodása ${pct(x.damage)}` : ''}`), x.cityDeaths >= 1 ? S(`a városban ${q(x.cityDeaths, { atLeast: true })} ember halt meg`) : S('a városban eddig nem tudni halálos áldozatról')].join(' ') },
  ];
  const sv = [];
  if (x.power < 0.95) sv.push(`az áramellátás ${pctAdj(x.power)}`);
  if (x.water < 0.95) sv.push(`a vízellátás ${pctAdj(x.water)}`);
  if (x.comms < 0.95) sv.push(`a hírközlés ${pctAdj(x.comms)}`);
  if (x.health < 0.95) sv.push(`a kórházak ${pctAdj(x.health)} kapacitással működnek`);
  script.push({ who: 'reporter', text: sv.length ? S(join(sv)) : S('a közművek működnek') });
  const pl = [];
  if (x.displaced >= 1) pl.push(S(`${q(x.displaced)} ember nem térhet haza`));
  if (x.injured >= 1) pl.push(S(`${q(x.injured)} sérült vár ellátásra`));
  if (x.evacuated >= 1) pl.push(S(`${q(x.evacuated)} embert előzetesen kitelepítettek`));
  if (x.alert > 0) pl.push(S(`a városban ${ALERT[x.alert]} van érvényben`));
  if (pl.length) script.push({ who: 'reporter', text: pl.join(' ') });
  return { headline: c.v('h', [`Helyszíni jelentés: ${C}`, `Tudósítónk jelenti: ${C}`]), lead: S(`${np(f)} után: ${C} térségéből ${r} jelentkezik`), body: script.slice(1).map((x2) => x2.text), script };
}

function press(s, f, c) {
  const x = f.state, K = country(c, x.country), cmd = f.cmd || {}, L = [];
  L.push({ who: 'anchor', text: S(`élőben kapcsoljuk a kormányzati sajtótájékoztatót. Az ország: ${K}. A téma: ${np(f)}`) });
  L.push({ who: 'spokes', text: [S(x.eventDeaths >= 1 ? `a rendelkezésünkre álló adatok szerint az országban ${q(x.eventDeaths, { exact: true })} ember vesztette életét` : 'az országban ehhez az eseményhez köthető halálesetről nincs adatunk'), x.injured >= 1 ? S(`jelenleg ${q(x.injured)} sérült szorul ellátásra`) : '', x.displaced >= 1 ? S(`${q(x.displaced)} embernek kell szállást biztosítanunk`) : ''].filter(Boolean).join(' ') });
  const m = [];
  if (x.alert3) m.push(S(`${n0(x.alert3)} városban kitelepítési utasítás van érvényben`));
  if (x.alert2) m.push(S(`${n0(x.alert2)} városban riasztást tartunk fenn`));
  if (x.evacuated >= 1) m.push(S(`${q(x.evacuated)} embert helyeztünk biztonságba`));
  if (x.npi >= 0.15) m.push(S(`a járványügyi korlátozások szigorúsága ${pct(x.npi)}`));
  if (x.travel <= 0.85) m.push(S(`a nemzetközi utazást a szokásos forgalom ${pctInt(x.travel)} százalékára korlátoztuk`));
  if (cmd.surge) m.push(S(`${cmd.surgeBeds >= 1 ? `${q(cmd.surgeBeds)} ágyas` : 'pótlólagos'} kórházi többletkapacitást rendeltünk el`));
  if (x.aid >= 1e6) m.push(S(`eddig ${usd(x.aid)} nemzetközi segély érkezett`));
  L.push({ who: 'spokes', text: m.length ? m.join(' ') : S('rendkívüli intézkedés eddig nem lépett életbe, a helyzetet folyamatosan értékeljük') });
  const svc = Math.min(x.power, x.water);
  if (x.hospRatio >= 0.005) {
    L.push({ who: 'reporter', text: S('bírják a kórházak a terhelést?') });
    L.push({ who: 'spokes', text: S(`a kórházak terheltsége a kapacitás ${pctOf(x.hospRatio)}. ${x.hospRatio > 1 ? 'Ez meghaladja a rendelkezésre álló ágyak számát' : 'Ez a rendelkezésre álló kereteken belül van'}`) });
  }
  if (svc < 0.95) {
    L.push({ who: 'reporter', text: S('mikor áll helyre a közműszolgáltatás?') });
    L.push({ who: 'spokes', text: S(`időpontot felelősen nem mondhatok. Az áramellátás most ${pctAdj(x.power)}, a vízellátás ${pctAdj(x.water)}`) });
  }
  if (x.budget >= 1e6) L.push({ who: 'spokes', text: S(`a válságkeretben jelenleg ${usd(x.budget)} áll rendelkezésre`) });
  return {
    headline: c.v('h', [`Sajtótájékoztató: ${countryIn(c, x.country)} kormánya a helyzetről`, `${capFirst(countryIn(c, x.country))} kormánya tájékoztatót tartott`]),
    lead: S(`${countryIn(c, x.country)} kormánya tájékoztatót tartott. A téma: ${np(f)}`), body: L.slice(1).map((y) => y.text), script: L,
  };
}

function studio(s, f, c) {
  const h = f.chain, r = f.rank, g = f.g, A = c.staff.analystA.name, B = c.staff.analystB.name, L = [];
  L.push({ who: 'anchor', text: S(`ez a Súlypont. Vendégeink: ${A} katasztrófaelemző és ${B} gazdasági elemző. A téma: ${np(f)} ${place(c, f)}`) });
  L.push({ who: 'analystA', text: [S(h.n > 1 ? `nem egyetlen eseményről beszélünk, hanem ${n0(h.n)} egymásból következő eseményről` : 'egyetlen eseményről beszélünk, továbbgyűrűző eseményt eddig nem rögzített a szimuláció'), h.n > 1 ? S(`a sor így fest: ${join(uniq(h.events.map((e) => noun(e))))}`) : '', S(h.deaths >= 1 ? `az áldozatok száma összesen ${q(h.deaths)}` : 'halálos áldozat eddig nincs')].filter(Boolean).join(' ') });
  L.push({ who: 'analystB', text: S(h.lossUsd >= 1e6 ? `én a gazdasági oldalt emelném ki: a közvetlen kár ${usd(h.lossUsd)}, és ez csak a fizikai pusztítás, a kieső termelés nélkül` : 'a közvetlen anyagi kár egyelőre csekély, de a kieső termelés később jelentkezhet') });
  L.push({ who: 'anchor', text: S('mennyire rendkívüli ez a szimuláció eddigi történetében?') });
  L.push({ who: 'analystA', text: S(r.sameType > 1 ? `az azonos típusú események között, az áldozatok számát nézve, ez ${huThe(`${n0(r.rank)}. helyen`)} áll, összesen ${n0(r.sameType)} ilyen eseményt jegyzünk` : 'ez az első ilyen típusú esemény a futás során, ezért nincs mihez mérnünk') });
  const eco = [];
  if (g.trade < 0.98) eco.push(`a világkereskedelem a normális ${pctOf(g.trade)}`);
  if (g.air < 0.98) eco.push(`a légiforgalom a normális ${pctOf(g.air)}`);
  if (g.foodPrice > 1.02) eco.push(`az élelmiszerárak a szokásos ${pctOf(g.foodPrice)}`);
  L.push({ who: 'analystB', text: S(eco.length ? `a világgazdaságban már látszik a hatás: ${join(eco)}` : 'a világgazdasági mutatókban ez egyelőre nem látszik: a kereskedelem és a légiforgalom a szokásos szinten van') });
  L.push({ who: 'analystA', text: S(h.displaced >= 1 ? `ezzel szemben a helyi teher nagyon is valós: ${q(h.displaced)} ember él az otthonán kívül` : 'a helyi teher most kezelhetőnek látszik, de az adatok még változhatnak') });
  L.push({ who: 'anchor', text: S('köszönöm. A számok a szimulációból származnak, a mérlegelés vendégeinké') });
  return { headline: `Súlypont: ${noun(f)} ${place(c, f)}`, lead: L[0].text, body: L.slice(1).map((x) => `${who(c, x.who)}: ${x.text}`), script: L };
}
const who = (c, id) => c.staff[id].name;
const uniq = (a) => a.filter((x, i) => a.indexOf(x) === i);

function epiBriefing(s, f, c) {
  const e = f.epi, sb = subj(f), L = [], P = f.prevEpi;
  L.push({ who: 'medical', text: [S(`${sb}: az összes fertőzések száma ${q(e.totalCases)}, jelenleg ${q(e.activeCases)} aktív eset van`), S(`a halálos áldozatok száma ${q(e.totalDeaths)}`)].join(' ') });
  if (P) {
    const dc = Math.max(0, e.totalCases - P.totalCases), dd = Math.max(0, e.totalDeaths - P.totalDeaths);
    L.push({ who: 'medical', text: S(dc + dd < 1 ? 'előző tájékoztatónk óta nem rögzítettek új fertőzést vagy halálesetet' : `előző tájékoztatónk óta ${q(dc)} új fertőzést és ${q(dd)} új halálesetet rögzítettek`) });
  }
  if (e.rEff > 0) L.push({ who: 'medical', text: S(`az effektív reprodukciós szám ${fmtDec(e.rEff, 'hu', 2)}, vagyis a járvány ${e.rEff > 1.02 ? 'terjed' : e.rEff < 0.98 ? 'visszaszorulóban van' : 'stagnál'}`) });
  if (e.topCountries.length) L.push({ who: 'medical', text: S(`a legtöbb aktív fertőzött: ${join(e.topCountries.map((x) => `${country(c, x.country)} (${q(x.infectious)})`))}`) });
  if (e.hospRatio >= 0.005) L.push({ who: 'medical', text: S(`a kórházak terheltsége világátlagban a kapacitás ${pctOf(e.hospRatio)}${e.overloaded ? `, ${n0(e.overloaded)} országban a kapacitás fölött van` : ''}`) });
  L.push({ who: 'medical', text: S(e.anyNpi ? `járványügyi korlátozás ${n0(e.anyNpi)} országban van érvényben${e.strictNpi ? `, szigorú intézkedés ${n0(e.strictNpi)} országban` : ''}` : 'érdemi járványügyi korlátozás egyelőre egyetlen országban sincs') });
  L.push({ who: 'medical', text: S(e.vaccinated >= 0.001 ? `a világ népességének ${fmtDec(e.vaccinated * 100, 'hu', 1)} százaléka kapott védőoltást` : 'védőoltásban eddig gyakorlatilag senki nem részesült') });
  return { headline: c.v('h', [`Járványhelyzet: ${q(e.activeCases)} aktív fertőzött`, `Járványügyi tájékoztató: ${q(e.totalCases)} fertőzés, ${q(e.totalDeaths)} haláleset`]), lead: L[0].text, body: L.slice(1).map((x) => x.text), script: L };
}

function weather(s, f, c) {
  const L = [{ who: 'weather', text: S(f.events.length ? `időjárási figyelmeztetéseink élén: ${np(f.events[0])} ${place(c, f.events[0])}` : 'nagy kiterjedésű veszélyes időjárási rendszer jelenleg nincs a térképen') }];
  f.events.forEach((e, i) => {
    const t = [i ? S(`${np(e)} ${place(c, e)}`) : '', ...details(e).slice(0, 2), ...threats(c, e, 2)].filter(Boolean).join(' ');
    if (t) L.push({ who: 'weather', text: t });
  });
  if (f.more) L.push({ who: 'weather', text: S(`további ${n0(f.more)} időjárási esemény van folyamatban`) });
  const temp = (t) => `${city(c, t.city)} térségében a napi középhőmérséklet ${d1(t.temp)} fok, ez ${d1(Math.abs(t.anom))} fokkal ${t.anom > 0 ? 'magasabb' : 'alacsonyabb'} a szokásosnál`;
  if (f.hot.length) L.push({ who: 'weather', text: f.hot.map((t) => S(temp(t))).join(' ') });
  if (f.cold.length) L.push({ who: 'weather', text: f.cold.map((t) => S(temp(t))).join(' ') });
  const H = f.events[0] ? `Időjárás: ${np(f.events[0])} ${place(c, f.events[0])}` : f.hot[0] ? `Időjárás: szokatlan meleg ${city(c, f.hot[0].city)} térségében` : `Időjárás: szokatlan hideg ${city(c, f.cold[0].city)} térségében`;
  return { headline: H, lead: L[0].text, body: L.slice(1).map((x) => x.text), script: L };
}

function summary(s, f, c) {
  const m = f.m, week = f.period === 'week', dead = m.deaths + m.deathsEpi, L = [];
  const span = week ? 'az elmúlt héten' : 'az elmúlt napon';
  const from = fmtDate(c.at(f.from), 'hu', 'full');
  L.push({ who: 'anchor', text: S(week ? `${huThe(`${n0(f.index + 1)}. hét`)} mérlege. A hét kezdőnapja: ${from}` : `a nap mérlege: ${from}, ${weekdayName(c.at(f.from), 'hu')}`) });
  L.push({ who: 'anchor', text: S(dead >= 1 ? `${span} ${q(dead)} ember halt meg a szimulációban${m.deathsEpi >= 1 ? `, ebből ${q(m.deathsEpi)} járvány miatt` : ''}` : `${span} nem volt halálos áldozat`) });
  L.push({ who: 'second', text: S(f.startedN ? `${n0(f.startedN)} új esemény kezdődött: ${join(f.byType.map((t) => `${noun({ type: t.type, p: {} })} (${n0(t.n)})`))}` : 'új esemény nem kezdődött') });
  f.top.forEach((e) => L.push({ who: 'second', text: S(`${np(e)} ${place(c, e)}${e.deaths >= 1 ? `, ${q(e.deaths)} halálos áldozattal` : ''}`) }));
  if (week && f.countries && f.countries.length) L.push({ who: 'anchor', text: S(`a legtöbb áldozat országok szerint: ${join(f.countries.map((x) => `${country(c, x.country)} (${n0(x.deaths)})`))}`) });
  const more = [];
  if (m.lossUsd >= 1e6) more.push(S(`${span} ${usd(m.lossUsd)} közvetlen kár keletkezett`));
  if (m.displacedNow >= 1) more.push(S(`jelenleg ${q(m.displacedNow)} ember él az otthonán kívül`));
  if (m.infectious >= 1) more.push(S(`a fertőzőképes betegek száma ${q(m.infectious)}${m.infectiousPrev >= 1 && q(m.infectiousPrev) !== q(m.infectious) ? `, az időszak elején ${q(m.infectiousPrev)} volt` : ''}`));
  if (m.trade < 0.98) more.push(S(`a világkereskedelem a normális ${pctOf(m.trade)}`));
  if (more.length) L.push({ who: 'anchor', text: more.join(' ') });
  const tag = week ? 'A hét' : 'A nap';
  return { headline: dead >= 1 ? `${tag} mérlege: ${q(dead)} halálos áldozat` : f.startedN ? `${tag} mérlege: ${n0(f.startedN)} új esemény` : `${tag} mérlege: nem kezdődött új esemény`, lead: L[1].text, body: [L[0], ...L.slice(2)].map((x) => x.text), script: L };
}

export const kinds = {
  breaking, update, live_map: liveMap, field_report: fieldReport, press_conference: press, studio, epi_briefing: epiBriefing, weather, daily_summary: summary, weekly_summary: summary,
};

// ---- labels, ticker, live programme ------------------------------------------------------

export const CARD = {
  deaths: 'Halálos áldozat', injured: 'Sérült', displaced: 'Otthonát elhagyta', loss: 'Közvetlen kár', cities: 'Érintett nagyváros', magnitude: 'Magnitúdó', depth: 'Fészekmélység', category: 'Kategória', wind: 'Tartós szél',
  vei: 'Kitörési index', runup: 'Partra futási magasság', area: 'Terület', depthM: 'Vízmélység', cases: 'Összes fertőzés', active: 'Aktív eset', rEff: 'Reprodukciós szám', countries: 'Érintett ország',
  hosp: 'Kórházi terheltség', vacc: 'Átoltottság', npi: 'Korlátozó országok', power: 'Áramellátás', water: 'Vízellátás', comms: 'Hírközlés', damage: 'Épületkár', budget: 'Válságkeret', evacuated: 'Kitelepítve', stability: 'Stabilitás', gdp: 'Gazdasági teljesítmény',
  events: 'Új esemény', activeEvents: 'Aktív esemény', air: 'Légiforgalom', trade: 'Világkereskedelem', foodPrice: 'Élelmiszerárak', temp: 'Hőmérsékleti eltérés', people: 'Érintett lakos', chain: 'Esemény a láncolatban', perPerson: 'fő', ofCap: 'a kapacitás arányában', ofNormal: 'a normális arányában', infectious: 'Fertőzőképes beteg', food: 'Élelmiszer-ellátottság',
};

export const spokes = (c, id) => ({ name: 'Kormányszóvivő', role: `${country(c, id)} – kitalált megszólaló` });

export function indicators(g) {
  const out = [`Aktív események: ${n0(g.activeEvents)}`, `Halálos áldozatok a kezdet óta: ${n0(g.deaths + g.deathsEpi)}${g.deathsDay ? ` (az utolsó napon ${n0(g.deathsDay)})` : ''}`];
  if (g.displaced >= 1) out.push(`Otthonukon kívül élők: ${q(g.displaced)}`);
  if (g.infectious >= 1) out.push(`Fertőzőképes betegek: ${q(g.infectious)}`);
  out.push(`Légiforgalom: ${pctInt(g.air)}% · világkereskedelem: ${pctInt(g.trade)}% · élelmiszerárak: ${pctInt(g.foodPrice)}%`);
  return out;
}

export const opening = (c, tick, a, n) => S(c.v2(`open${tick}`, [
  `jó napot kívánok, ${a} vagyok, ez a ${CHANNEL} Híradó`, `üdvözlöm nézőinket, ez a ${CHANNEL} Híradó, a műsorvezető ${a}`,
])) + ' ' + S(`${fmtDate(c.at(tick), 'hu', 'full')}, ${weekdayName(c.at(tick), 'hu')}, világidő szerint ${hour(c.at(tick))} óra van`) + ' ' + S(n ? 'a legfontosabb fejlemények következnek' : 'a szimulált bolygón jelenleg nincs jelentős esemény');
export const board = (g) => [S(`a világ helyzete számokban: az aktív események száma ${n0(g.activeEvents)}, a kezdet óta ${q(g.deaths + g.deathsEpi)} ember halt meg katasztrófákban és járványokban`), g.displaced >= 1 ? S(`${q(g.displaced)} ember él az otthonán kívül`) : ''].filter(Boolean).join(' ');
export const closing = (c, tick) => S(c.v2(`close${tick}`, ['folyamatosan követjük az eseményeket, maradjanak velünk', 'rövidesen újabb hírekkel jelentkezünk']));
export const boardTitle = 'A világ helyzete számokban';
export const seriesTitle = { deaths: 'Katasztrófák halálos áldozatai, összesen', infectious: 'Fertőzőképes betegek' };
export { n0, d1, q, usd, pct, S, join, huThe as the };
