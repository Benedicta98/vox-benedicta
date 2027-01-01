/**
 * Az IPU Parline hivatalos választási nyilvántartása → data/world/parline.json.
 * Használat: node tools/data/parline.mjs <letöltési mappa>
 * A mappa tartalma (a letöltött fájlok nem kerülnek a tárolóba): elections.json (a „Parliamentary elections” jelentés sorai), elections/<választáskód>.json (a választások nyers rekordjai), parties.json (pártkód → hivatalos név).
 * Országonként az alsóház vagy az egyetlen kamara legutóbbi választása kerül be: a kamara, a napok, a mandátumok száma, a pártonkénti mandátumlista és a forrásként megnevezett szervek.
 * A szabad szöveges leírás (about_the_election), a házelnökök és minden más személyi adat kimarad. Hiányzó számot a program nem pótol: a mandátumlista üres, ha a nyilvántartás nem közöl listát.
 */
import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2]; if (!dir) { console.error('Használat: node tools/data/parline.mjs <letöltési mappa>'); process.exit(1); }
const read = (f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')), T = read('elections.json'), PARTY = read('parties.json');
const ROWS = JSON.parse(fs.readFileSync(new URL('../../data/world/countries.json', import.meta.url), 'utf8')).rows, BY = new Map(ROWS.filter((r) => r.sov && r.iso2).map((r) => [r.iso2, r.id]));
const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim(), day = (s) => (s ? String(s).slice(0, 10) : ''), dash = (s) => (!s || s === '-' ? '' : s);
const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v));
/** a nyilvántartásban forrásként megnevezett szervek: parlament, választási hatóság, bíróság, statisztikai hivatal, hivatalos lap; a hírportálok, a dokumentumcímek és a webcímek (nem olvastuk őket) kimaradnak */
const BODY = /Assembl|Parliament|Parlement|Council|Conseil|Chamber|House of|Congress|\bDiet\b|Sejm|Seimas|Knesset|Majlis|Hural|Bundestag|Legislature|Commission|Authority|Electoral|Tribunal|Cour supr|Statisti|Service public|Permanent (Mission|Representation)|IPU Group|Gazette|^INE\//;
const PAPER = /^(BBC|Reuters|Publicación|Preliminary Report|Proclamación|Press |OSCE|Supreme Court judgement|Elections to|Fiche|DECISION|Edition|International Foundation|La Cour)|Monitoring/;
const sources = (s) => [...new Set(String(s ?? '').split(/\r?\n/).map((x) => clean(x.replace(/\(?\bh?t?tps?:\/\/\S+/g, '').replace(/^[-–•\s]+/, '').replace(/[:;,\s]+$/, ''))).filter((x) => BODY.test(x) && !PAPER.test(x) && !/www\.|\.pdf/i.test(x)))];
const out = {}, left = [];
for (const r of T.rows) {
  if (!/-LC\d+$/.test(r['Chamber code'])) continue;
  const id = BY.get(r['ISO Code']); if (!id) { left.push(r['ISO Code']); continue; }
  const code = r['Election code'], a = read(`elections/${code}.json`).data.attributes, v = (k) => a[k]?.value, el = v('scope_of_elections')?.term;
  const list = (v('seats_per_parties') ?? []).map((x) => { const p = PARTY[x.party]; if (!p?.en) throw new Error(`ismeretlen pártkód: ${x.party}`); const n = num(x.total_number_of_seats); if (!Number.isInteger(n)) throw new Error(`hibás mandátumszám: ${code} ${x.party}`); return [x.party, clean(p.en), n]; }).filter((x) => x[2] > 0).sort((p, q) => q[2] - p[2] || (p[0] < q[0] ? -1 : 1));
  if (out[id]) throw new Error(`két alsóház: ${id}`);
  const men = num(v('number_men_elected')), women = num(v('num_women_elected')), m2 = num(v('num_men_after_election')), w2 = num(v('num_women_after_election'));
  out[id] = {
    code, chamber: clean(r.Chamber), structure: r['Structure of parliament'] === 'Bicameral' ? 2 : 1, from: r['Last election start date'], to: dash(r['Last election end date']) || r['Last election start date'],
    first: dash(r['First session']), next: dash(r['Expected date of next elections']), ...(dash(r.Status) ? { status: r.Status } : {}), ...(el === 'partial_renewal' ? { partial: 1 } : {}),
    atStake: num(v('number_of_seats_at_stake')), ...(men !== null && women !== null && men + women > 0 ? { elected: men + women } : {}), ...(m2 !== null && w2 !== null && m2 + w2 > 0 ? { members: m2 + w2 } : {}), seats: list, sources: sources(v('sources')?.en),
  };
  if (day(v('election_date')?.from) !== out[id].from) throw new Error(`eltérő választási nap: ${code}`);
}
const M = T.meta, sorted = Object.fromEntries(Object.keys(out).sort().map((k) => [k, out[k]]));
const meta = {
  title: 'IPU Parline: Parliamentary elections', publisher: M.Publisher, attribution: M['Copyright and attribution'], terms: 'https://www.ipu.org/terms-use', licence: 'CC BY-NC-SA 4.0', licenceUrl: 'https://creativecommons.org/licenses/by-nc-sa/4.0/',
  notice: 'Ez a fájl az Inter-Parliamentary Union Parline adatbázisából származik, kivonatolva. Nem kereskedelmi célra, a forrás megnevezésével és azonos feltételekkel használható; a feltétel minden innen átvett sorra érvényes.',
  url: 'https://api.data.ipu.org/v1/reports/elections?year=2027&month=01', record: 'https://api.data.ipu.org/v1/elections/<code>', period: M['Reference period'], retrieved: M['Date accessed'].slice(0, 10),
  fields: 'code: választáskód; structure: kamarák száma; from–to: a választás első és utolsó napja; first: az első ülés; next: a következő választás várható napja (hónap végi nap = csak a hónap ismert); atStake: a választáson betöltendő mandátumok; partial: részleges megújítás; elected: a megválasztottak száma; members: a ház létszáma a választás után; seats: [pártkód, hivatalos angol név, mandátum]; sources: a nyilvántartásban megnevezett szervek',
};
const F = new URL('../../data/world/parline.json', import.meta.url);
fs.writeFileSync(F, `{"meta":${JSON.stringify(meta)},\n"rows":{\n${Object.entries(sorted).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(',\n')}\n}}\n`);
const ids = new Set(Object.keys(sorted)); console.log('országok', ids.size, '| mandátumlistával', Object.values(sorted).filter((x) => x.seats.length).length, '| KB', Math.round(fs.statSync(F).size / 1024));
console.log('a nyilvántartásban nem szereplő szuverén országok:', ROWS.filter((r) => r.sov && !ids.has(r.id)).map((r) => r.id).join(' ') || '–', '| nem illeszthető országkódok:', left.join(' ') || '–');
