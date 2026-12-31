/**
 * A Riverdale-modul szereposztásának építője: `node tools/fiction/cast-riverdale.mjs <kimenet.json>`.
 * Bemenet: tools/fiction/canon/riverdale-canon.json (a szereplőlap adata; leírás és kizárási lista: canon/README.md). A lapon kívül semmit nem olvas.
 * A fájl oszlopai: src/usa/fiction-data.ts (`CastFile`). A `prov` sorai: [oszlop, kulcs, s = sorozat | a = feltevés, indokkód].
 * A program személyt, családot, céget név vagy azonosító szerint sehol nem különböztet meg: minden sor a lap mezőiből és az alábbi közös táblákból készül.
 *
 * FELTEVÉSEK (egyik sem a sorozatból való):
 *  - vonások: a lap leíró szavai a DESC közös táblán át (0,5 + az eltérések összege, 0,10–0,90 közé vágva); a lap kézzel írt számait nem használjuk. Leírás nélküli szereplő jelsora üres.
 *  - végzettség és munkahely: a nyitó szerep szövegéből a ROLES táblával (az első illeszkedő sor); 18 év alatt a végzettség 0.
 *  - lakóhely: a lap szerinti nagyváros; ha a lap csak annyit tud, hogy máshol él: `*` = a befogadó tagállam megyéhez legközelebbi, legalább 100 000 lakosú városa (a felépítés oldja fel).
 *  - negyed: Southside, akinek a szerepe vagy a családja a lapon oda kötődik; különben Northside.
 *  - létszám: a lap létszámai hatványfüggvénnyel összenyomva úgy, hogy a sorrend megmarad, a legnagyobb cég STAFF_MAX, a legkisebb STAFF_MIN fős (a másik település nyitó gazdaságának tartománya, amelyre a cégmodell állandói készültek).
 *  - tulajdon: több tulajdonosnál egyenlő rész; ismeretlen tulajdonos = külső (`x`).
 *  - névtelen felmenő (`anc`): testvéreknek a lapon nem szereplő közös szülő; nagyszülő–unoka párnál a kettő közötti szülő.
 *  - lakosság, negyedek és iskolák aránya, jövedelmi szorzók, szomszédok mérete és távolsága: TOWN.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const A64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const TR = ['amb', 'loy', 'cha', 'com', 'int', 'neg', 'lea', 'soc', 'risk', 'dil', 'fam', 'civ', 'biz', 'cre'];
const LO = 0.1, HI = 0.9, MAX_D = 0.3;
const STAFF_MAX = 62, STAFF_MIN = 4;
const TOWN = { schoolShare: { main: 0.74, other: 0.26 }, quarters: { Northside: [1.12, 0.7], Southside: [0.72, 0.45] }, near: { Greendale: [9000, 14], Midvale: [6000, 22] } };
const SECTOR = { 'food processing and forestry': 'export', construction: 'building', newspaper: 'media', catering: 'shops', 'property and holding company': 'property', 'residential building': 'property', 'car trade': 'shops', entertainment: 'services', cinema: 'services', 'rental housing': 'property', 'shopping centre': 'shops' };
/** A lapon javasolt kihagyás: valódi márkanévre utaló cégnév. */
const SKIP_FIRM = /play on a real brand/;

/** Leíró szó → eltérés a vonásokon (feltevés). Ugyanaz a szó mindenkinél ugyanazt jelenti. */
export const DESC = {
  'adaptable': { neg: 0.1, risk: 0.1 }, 'ambitious': { amb: 0.25 }, 'ambitious for her daughter': { fam: 0.15, amb: 0.1 }, 'ambivalent about family loyalties': { fam: -0.2 },
  'athletic': { risk: 0.1, dil: 0.05 }, 'attached to her community': { civ: 0.25 }, 'attached to tradition': { cre: -0.15, risk: -0.15 }, 'boastful': { int: -0.1, neg: -0.1 },
  'bold': { risk: 0.25, lea: 0.05 }, 'calculating': { neg: 0.2, int: -0.15 }, 'capable of friendship despite rivalry': { loy: 0.1, neg: 0.1 }, 'caring': { fam: 0.15, soc: 0.05 }, 'caring father': { fam: 0.25 },
  'charming': { cha: 0.3 }, 'cold': { soc: -0.2, cha: -0.15 }, 'commanding': { lea: 0.25, neg: -0.1 }, 'competitive': { amb: 0.2, loy: -0.05 }, 'composed': { neg: 0.1, risk: -0.1 },
  'concerned with appearances': { amb: 0.1, int: -0.1 }, 'conscientious': { dil: 0.2, int: 0.1 }, 'considerate': { neg: 0.1, soc: 0.1 }, 'controlling': { lea: 0.1, neg: -0.15 }, 'conventional': { cre: -0.2, risk: -0.15 },
  'demanding': { lea: 0.1, dil: 0.1, neg: -0.1 }, 'demanding father': { lea: 0.1, neg: -0.05 }, 'determined': { amb: 0.1, dil: 0.2 }, 'devoted father': { fam: 0.25 }, 'devoted to music': { cre: 0.3 }, 'devoted to the school': { civ: 0.25 },
  'direct': { int: 0.1, neg: -0.1 }, 'disciplined': { dil: 0.25, risk: -0.1 }, 'domineering': { lea: 0.15, neg: -0.15 }, 'dutiful': { dil: 0.15, civ: 0.15 }, 'earnest': { int: 0.15 }, 'eccentric': { cre: 0.2, dil: -0.05 },
  'encouraging': { cha: 0.1, lea: 0.1 }, 'entrepreneurial': { biz: 0.3, risk: 0.15 }, 'fair': { int: 0.2, neg: 0.1 }, 'fond of theatre': { cre: 0.2 }, 'forgiving': { neg: 0.1, loy: 0.1 }, 'formal': { soc: -0.1, cre: -0.1 },
  'frank': { int: 0.15, neg: -0.1 }, 'generous': { civ: 0.15, biz: -0.1 }, 'gentle': { neg: 0.1, lea: -0.15, amb: -0.1 }, 'good listener': { neg: 0.2 }, 'guarded': { soc: -0.15, risk: -0.05 }, 'hard': { neg: -0.1, loy: -0.1 },
  'hard to please': { neg: -0.15, soc: -0.1 }, 'hard-working': { dil: 0.25 }, 'haughty': { soc: -0.1, cha: -0.1 }, 'idealistic': { civ: 0.2, int: 0.1, biz: -0.15 }, 'image-aware': { amb: 0.1, int: -0.1 }, 'image-conscious': { amb: 0.1, int: -0.1 },
  'imperious': { lea: 0.15, neg: -0.15 }, 'impulsive': { risk: 0.25, dil: -0.1 }, 'independent': { loy: -0.1, risk: 0.1 }, 'inquisitive': { com: 0.1, cre: 0.1 }, 'kind': { soc: 0.1, int: 0.1 }, 'kindly': { soc: 0.1, int: 0.1 },
  'level-headed': { com: 0.1, risk: -0.15 }, 'literary': { cre: 0.25 }, 'loner': { soc: -0.3 }, 'loyal friend': { loy: 0.2 }, 'loyal to a few': { loy: 0.15, soc: -0.1 }, 'loyal to friends': { loy: 0.2 }, 'loyal to his circle': { loy: 0.2 },
  'modest': { amb: -0.25 }, 'musical': { cre: 0.25 }, 'observant': { com: 0.15 }, 'open': { soc: 0.1, int: 0.1 }, 'organised': { dil: 0.2, com: 0.1 }, 'outspoken': { cha: 0.1, neg: -0.15 },
  'patient': { neg: 0.1, risk: -0.15 }, 'patient planner': { dil: 0.15, risk: -0.1 }, 'patriarchal': { fam: 0.1, lea: 0.1, cre: -0.1 }, 'perceptive': { com: 0.15 }, 'perfectionist': { dil: 0.15, com: 0.1, neg: -0.1 }, 'persistent': { dil: 0.2 },
  'physically active': { risk: 0.1, dil: 0.05 }, 'plain-spoken': { int: 0.1, cha: -0.1 }, 'poised': { cha: 0.15, risk: -0.05 }, 'politically astute': { neg: 0.15, lea: 0.1, com: 0.1 }, 'possessive about family': { fam: 0.15, neg: -0.05 },
  'practical': { com: 0.1, biz: 0.1, cre: -0.1 }, 'pragmatic': { biz: 0.1, neg: 0.1 }, 'prankster': { cre: 0.1, dil: -0.15 }, 'principled': { int: 0.25, neg: -0.1 }, 'professional': { com: 0.2, dil: 0.1 }, 'protective': { loy: 0.1, fam: 0.15 },
  'proud': { amb: 0.1, neg: -0.1 }, 'proud of lineage': { fam: 0.15, amb: 0.05 }, 'quick-witted': { com: 0.1, cha: 0.1 }, 'reflective': { cre: 0.1, risk: -0.1 }, 'remorseful father': { fam: 0.1, int: 0.1 }, 'resentful': { loy: -0.15, neg: -0.1 },
  'reserved': { soc: -0.2, cha: -0.1 }, 'resilient': { dil: 0.1, risk: 0.1 }, 'restless': { dil: -0.15, risk: 0.15, loy: -0.1 }, 'rooted in the town': { civ: 0.2, amb: -0.1 }, 'rose from the Southside': { amb: 0.15 }, 'rough-edged': { cha: -0.1, neg: -0.15 },
  'ruthless in business': { biz: 0.25, int: -0.2, civ: -0.1 }, 'sales-minded': { biz: 0.25, cha: 0.05 }, 'sardonic': { soc: -0.1, neg: -0.1 }, 'sceptical of authority': { civ: -0.1, loy: -0.1 }, 'secretive': { int: -0.2, soc: -0.1 }, 'self-assured': { cha: 0.15, lea: 0.15 },
  'self-critical': { lea: -0.1, cha: -0.05 }, 'self-reliant': { dil: 0.1, soc: -0.1 }, 'severe': { cha: -0.15, neg: -0.1 }, 'sharp-tongued': { neg: -0.15, soc: -0.05 }, 'shrewd': { neg: 0.15, biz: 0.15 }, 'sociable': { soc: 0.25, cha: 0.05 },
  'socially skilled': { soc: 0.2, neg: 0.15 }, 'sometimes reckless': { risk: 0.2, dil: -0.1 }, 'stage-confident': { cha: 0.2 }, 'status-conscious': { amb: 0.15, civ: -0.1 }, 'steadfast': { loy: 0.2, dil: 0.1 }, 'steady': { dil: 0.1, risk: -0.15 },
  'stern': { lea: 0.1, soc: -0.15 }, 'strategic': { com: 0.1, neg: 0.1, biz: 0.1 }, 'streetwise': { biz: 0.1, risk: 0.1 }, 'strict': { dil: 0.15, neg: -0.1 }, 'strong-willed': { lea: 0.1, amb: 0.1, neg: -0.05 }, 'studious': { com: 0.2, dil: 0.2 },
  'style-conscious': { cre: 0.1, cha: 0.05 }, 'supportive': { loy: 0.1, neg: 0.1 }, 'supportive mother': { fam: 0.25 }, 'team-minded': { loy: 0.15, soc: 0.1 }, 'tenacious': { dil: 0.2, amb: 0.1 }, 'theatrical': { cre: 0.2, cha: 0.15 },
  'torn between competing interests': { dil: -0.15, lea: -0.1 }, 'tough': { risk: 0.15, soc: -0.1 }, 'trusting': { loy: 0.1, neg: -0.15 }, 'unsteady': { dil: -0.25, com: -0.1 }, 'vulnerable beneath the surface': { lea: -0.1, risk: -0.1 },
  'wants to become a better person': { int: 0.1, civ: 0.1 }, 'warm': { cha: 0.15, soc: 0.15 }, 'wilful': { loy: -0.1, risk: 0.1, neg: -0.1 }, 'witty': { cha: 0.15, cre: 0.1 },
};

/**
 * Nyitó szerep → [munkahely, végzettség, következtetett-e a munkahely]. Munkahely: `own` a saját cége, `@<ágazat>` a lap ilyen ágazatú cége, `x<ágazatsorszám>` más munkaadó, `p` közszolgálat, `r` nyugdíjas, '' nincs.
 * Végzettség: 1 középiskola, 2 két éves főiskola, 3 alapdiploma, 4 mesterdiploma. Az első illeszkedő sor számít.
 */
const ROLES = [
  [/lawyer/, 'x3', 4], [/principal|teacher/, 'p', 4], [/mayor/, 'p', 4], [/sheriff/, 'p', 2],
  [/newspaper|journalist/, 'own', 3], [/head of/, 'own', 3], [/car dealer/, 'own', 2], [/syrup company/, 'own', 3], [/owner/, 'own', 1],
  [/waits tables/, '@catering', 2], [/irregular work/, 'x1', 1], [/musician/, 'x3', 2], [/matriarch|estranged/, 'r', 1], [/lady of the/, '', 3], [/^lives in/, '', 1], [/unknown/, '', 1],
];

const C = JSON.parse(readFileSync(new URL('./canon/riverdale-canon.json', import.meta.url), 'utf8'));
const fail = (m) => { throw new Error(m); };
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const surname = (n) => n.split(' ').at(-1);
const people = C.characters.filter((c) => c.agent && c.presence !== 'dead');
const pk = new Map(people.map((c, i) => [c.id, 'p' + (i + 1)]));                    // a fájl kulcsai semlegesek
const anchor = C.chronology.anchor.v, anchorY = +anchor.slice(0, 4);
const minor = (c) => anchorY - c.birth.v < 18;

// ---- vonások
const prof = (c) => {
  if (!c.descriptors.v.length) return null; const v = TR.map(() => 0.5);
  for (const d of c.descriptors.v) { const e = DESC[d] ?? fail('ismeretlen leíró szó: ' + d); for (const k in e) v[TR.indexOf(k)] += e[k]; }
  return v.map((x) => Math.min(HI, Math.max(LO, x)));
};
for (const d in DESC) { const e = Object.entries(DESC[d]); if (!e.length || e.length > 3 || e.some(([k, x]) => !TR.includes(k) || !x || Math.abs(x) > MAX_D)) fail('hibás táblasor: ' + d); }
const P = people.map(prof), have = P.filter(Boolean), mean = (a) => a.reduce((x, y) => x + y, 0) / a.length, bad = [];
P.forEach((v, i) => {
  if (!v) return; const hi = v.filter((x) => x > 0.55 + 1e-9).length, lo = v.filter((x) => x < 0.45 - 1e-9).length, m = mean(v);
  if (hi > 9 || lo > 9 || m < 0.4 || m > 0.62) bad.push(`${people[i].id}: ${hi} magas, ${lo} alacsony, átlag ${m.toFixed(3)}`);
});
const tm = TR.map((_, k) => mean(have.map((v) => v[k]))); tm.forEach((m, k) => { if (m < 0.42 || m > 0.6) bad.push(`${TR[k]}: a szereposztás átlaga ${m.toFixed(3)}`); });
/** Határsértésnél nem egy szereplőt igazítunk, hanem megállunk: a tábla közös eltéréséről dönteni kell. */
if (bad.length) fail('a profilok nem felelnek meg a közös határoknak:\n' + bad.join('\n'));
const sign = (v) => (v ? v.map((x) => A64[Math.round(x * 63)]).join('') : '');

// ---- családok, felmenők, párok, kapcsolatok
const famName = new Map(C.families.map((f) => [f.id, f.name.v])), low = new Map(C.families.map((f) => [f.id, /Southside/.test(f.standing.v)]));
const fam = [], fkey = (c) => { const n = famName.get(c.family) ?? surname(c.name.v); let r = fam.find((f) => f[1] === n); if (!r) fam.push((r = ['f' + (fam.length + 1), n])); return r[0]; };
for (const [, n] of famName) fam.push(['f' + (fam.length + 1), n]);
const byId = new Map(people.map((c) => [c.id, c])), pa = new Map(people.map((c) => [c.id, []])), anc = [], pair = [], tie = [];
const rel = C.relations.filter((r) => pk.has(r.a) && pk.has(r.b));
for (const r of rel) if (r.type === 'parent') pa.get(r.b).push(pk.get(r.a));
for (const r of rel) {
  const a = byId.get(r.a), b = byId.get(r.b), s = Math.round(r.strength.v * 100);
  // szülő és testvér: két nagykorú között a szereplőlap erőssége nyitó kapcsolat (L2 3. pont); ha egyikük kiskorú, a közös családi alapérték marad
  if ((r.type === 'parent' || r.type === 'sibling') && !minor(a) && !minor(b)) tie.push([pk.get(r.a), pk.get(r.b), s]);
  if (r.type === 'sibling' && !pa.get(r.a).some((x) => pa.get(r.b).includes(x))) { const k = 'a' + (anc.length + 1); anc.push([k, fkey(a)]); pa.get(r.a).push(k); pa.get(r.b).push(k); }
  else if (r.type === 'grandparent') { const k = 'a' + (anc.length + 1); anc.push([k, fkey(b), [pk.get(r.a)]]); pa.get(r.b).push(k); }
  else if (r.type === 'spouse') { pair.push([pk.get(r.a), pk.get(r.b), 2]); tie.push([pk.get(r.a), pk.get(r.b), s]); }
  else if ((r.type === 'friend' || r.type === 'rival') && (s >= 0 || !(minor(a) || minor(b)))) tie.push([pk.get(r.a), pk.get(r.b), s]);
}

// ---- cégek
const FM = C.firms.filter((f) => !SKIP_FIRM.test(f.note)), e = FM.map((f) => f.employees.v), top = Math.max(...e), bot = Math.min(...e);
const G = Math.log(STAFF_MAX / STAFF_MIN) / Math.log(top / bot), staff = (n) => Math.round(STAFF_MIN * (n / bot) ** G);
const wk = new Map(FM.map((f, i) => [f.id, 'w' + (i + 1)]));
const firm = FM.map((f) => {
  const o = f.owners.v.filter((x) => pk.has(x)), r = [wk.get(f.id), f.name.v, SECTOR[f.sector] ?? fail('ismeretlen ágazat: ' + f.sector), o.length ? o.map((x) => [pk.get(x), 100 / o.length]) : [['x', 100]], staff(f.employees.v)];
  const at = /seat in (New York)/.exec(f.note)?.[1]; if (at) r.push(at); return r;
});

// ---- személyek és kivételek
const prov = [], role = (c) => c.role.v.replace(/, Riverdale High School.*/, ', Riverdale High School');
const res = people.map((c, i) => {
  const k = pk.get(c.id), away = c.presence === 'away', text = role(c), place = !away ? '' : (/\bin (New York|Chicago|Toledo)\b/.exec(text)?.[1] ?? '*');
  let job, edu = 0, inf = /first seen|first appears|introduced in/.test(c.note);
  if (minor(c)) { job = away ? 's' : /Southside High/.test(text) ? 's1' : 's0'; if (/unknown/.test(text)) inf = true; }
  else {
    const R = ROLES.find((r) => r[0].test(text)) ?? fail('ismeretlen nyitó szerep: ' + text); edu = R[2]; job = R[1];
    if (job === 'own') job = wk.get(FM.find((f) => f.owners.v.includes(c.id))?.id) ?? fail('nincs saját cég: ' + c.id);
    else if (job[0] === '@') job = wk.get(FM.find((f) => f.sector === job.slice(1)).id); else if (job === '' || job === 'r' || /irregular/.test(text)) inf = true;
  }
  if (inf) prov.push(['res.job', k, 'a', 'i']); if (place === '*') prov.push(['res.place', k, 'a', 'w']);
  if (P[i] && c.descriptorCheck === 'unverified') prov.push(['res.g', k, 'a', 'u']); if (!P[i]) prov.push(['res.g', k, 'a', 'd']);
  const q = /Southside/.test(text) || low.get(c.family) ? 1 : 0;
  return [k, c.name.v, c.sex === 'F' ? 1 : 0, c.birth.v, fkey(c), sign(P[i]), c.wealthBand.v, edu, q, place, job, pa.get(c.id)];
});
for (const f of FM) { const k = wk.get(f.id); if (f.owners.kind === 'assumption') prov.push(['firm.own', k, 'a', 'o']); if (/comics only/.test(f.note)) prov.push(['firm.n', k, 's', 'c']); if (/status at the opening unknown/.test(f.note)) prov.push(['firm.n', k, 's', 'n']); }

// ---- intézmények, település
const inst = (t) => C.institutions.find((x) => x.type === t), OF = { mayor: 'FM', police: 'FP', council: 'FC', 'school board': 'FS', court: 'FJ' }, office = {};
for (const [t, k] of Object.entries(OF)) { const x = inst(t); if (x.holder) office[k] = pk.get(x.holder); if (x.name.kind === 'assumption') prov.push(['office', k, 'a', 'i']); else if (/comics only/.test(x.note)) prov.push(['office', k, 's', 'c']); else if (/later season/.test(x.note)) prov.push(['office', k, 's', 'l']); }
const schools = C.institutions.filter((x) => x.type === 'high school'); for (const x of schools) if (x.holder) office.FH = pk.get(x.holder);
const place = (t) => C.places.filter((p) => p.type === t), town = place('town')[0];
const quarters = place('neighbourhood').sort((a, b) => b.share.v - a.share.v).map((p) => { if (/later season/.test(p.note)) prov.push(['quarter.n', p.name.v, 's', 'l']); return [p.name.v, p.share.v, ...TOWN.quarters[p.name.v]]; });
const near = place('neighbouring town').map((p) => { if (/comics only/.test(p.note)) prov.push(['near.n', p.name.v, 's', 'c']); return [p.name.v, ...TOWN.near[p.name.v]]; });

const out = {
  v: 1, id: 'riverdale', lang: 'hu',
  town: { n: cap(town.name.v), anchor, pop: town.population.v, off: 0, hosts: [C.host.default.v, ...C.host.alternatives.map((x) => x.geoid)], quarters },
  fam, anc, res, pair, tie, firm, office,
  school: schools.map((x) => [x.name.v, x.holder ? TOWN.schoolShare.main : TOWN.schoolShare.other]), near,
  src: C.sources.filter((s) => s.revid).map((s) => [s.id, s.title, s.revid]), prov,
};

/** A fájl szövege (a teszt ezt bájtra egyezteti a tárolt fájllal). */
export const TEXT = JSON.stringify(out);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log('bájt', Buffer.byteLength(TEXT), 'személy', res.length, '18 év alatti', people.filter(minor).length, 'létszám', firm.map((f) => f[4]).join(' '), 'kitevő', G.toFixed(3));
  people.forEach((c, i) => P[i] && console.log(pk.get(c.id).padEnd(4), P[i].map((x) => String(Math.round(x * 100)).padStart(3)).join(' '), ' átlag', mean(P[i]).toFixed(3), 'magas', P[i].filter((x) => x > 0.55 + 1e-9).length, 'alacsony', P[i].filter((x) => x < 0.45 - 1e-9).length));
  console.log('vonásátlagok', TR.map((t, k) => `${t} ${tm[k].toFixed(3)}`).join(' '));
  if (process.argv[2]) writeFileSync(process.argv[2], TEXT);
}
