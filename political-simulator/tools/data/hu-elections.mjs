/**
 * Az országgyűlési választások hivatalos eredménye az elemző üzemmódhoz: 2014, 2018, 2022, 2026.
 * Forrás: Nemzeti Választási Iroda (NVI).
 *  - 2014, 2018: a „Korábbi választások feldolgozható adatai” csomag jegyzőkönyvi CSV-fájljai
 *    (static.valasztas.hu/dyn/letoltesek/valasztasi_eredmenyek_1990-2024.zip; a 300 MB-os csomagból csak a két év
 *    fájljait tölti le, tartománykéréssel). 2014-hez a mandátumok és a határszámok a static.valasztas.hu/dyn/pv14 oldalairól.
 *  - 2022, 2026: a vtr.valasztas.hu eredményoldalának adatszolgáltatása (JSON).
 *   NODE_USE_ENV_PROXY=1 node tools/data/hu-elections.mjs [gyorsítótár mappa] [évek vesszővel, például 2014,2018]
 * Személynevet nem ment: körzetenként a jelölő szervezetek szavazatszáma készül (a független jelöltek sorszámot kapnak).
 * Kimenet: data/hu/ogy-ÉÉÉÉ.json. A program megáll, ha a letöltött adat nem egyezik a közzétett összesítéssel.
 */
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib';
const UA = 'GPS-data-builder/2.0 (open-source political simulation; data tool)';
const cache = process.argv[2] ?? path.join(process.env.TMPDIR ?? '/tmp', 'nvi-ogy'), years = (process.argv[3] ?? '2014,2018,2022,2026').split(',').map(Number); fs.mkdirSync(cache, { recursive: true });
const ZIP = 'https://static.valasztas.hu/dyn/letoltesek/valasztasi_eredmenyek_1990-2024.zip', ZIP_PAGE = 'https://www.valasztas.hu/korabbi-valasztasok-feldolgozhato-adatai';
let newest = 0;
/** Letöltés lemezre gyorsítótárazva; a lekérdezés napja a fájl keletkezésének napja. */
async function get(url, key, range) {
  const f = path.join(cache, key); if (!fs.existsSync(f)) { const r = await fetch(url, { headers: { 'user-agent': UA, ...(range ? { range: `bytes=${range}` } : {}) } }); if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`); const b = Buffer.from(await r.arrayBuffer()); if (range && r.status === 206) fs.writeFileSync(f + '.len', r.headers.get('content-range')?.split('/')[1] ?? ''); fs.writeFileSync(f, b); await new Promise((q) => setTimeout(q, 300)); }
  newest = Math.max(newest, fs.statSync(f).mtimeMs); return fs.readFileSync(f);
}
// ---- ZIP: központi könyvtár és egy tag kibontása (zlib), külső csomag nélkül ----
const u16 = (b, o) => b.readUInt16LE(o), u32 = (b, o) => b.readUInt32LE(o);
function dirOf(tail) { const e = tail.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6])); if (e < 0) throw new Error('A ZIP könyvtára nem található.'); return { n: u16(tail, e + 10), size: u32(tail, e + 12), off: u32(tail, e + 16) }; }
function entries(cd, n) { const out = []; for (let i = 0, p = 0; i < n; i++) { if (u32(cd, p) !== 0x02014b50) throw new Error('Hibás ZIP-könyvtár.'); const nl = u16(cd, p + 28), raw = cd.subarray(p + 46, p + 46 + nl); out.push({ name: u16(cd, p + 8) & 0x800 ? raw.toString('utf8') : raw.toString('latin1'), method: u16(cd, p + 10), csize: u32(cd, p + 20), off: u32(cd, p + 42) }); p += 46 + nl + u16(cd, p + 30) + u16(cd, p + 32); } return out; }
const inflate = (e, d) => (e.method === 8 ? zlib.inflateRawSync(d) : d);
function openZip(buf) { const d = dirOf(buf.subarray(Math.max(0, buf.length - 65557))); return entries(buf.subarray(d.off, d.off + d.size), d.n).map((e) => ({ name: e.name, read: () => { const a = e.off + 30 + u16(buf, e.off + 26) + u16(buf, e.off + 28); return inflate(e, buf.subarray(a, a + e.csize)); } })); }
/** A távoli csomag egy belső ZIP-je: csak a könyvtárat és a kért tagot tölti le. */
async function nested(name) {
  const tail = await get(ZIP, 'zip-tail.bin', '-65557'), size = +fs.readFileSync(path.join(cache, 'zip-tail.bin.len'), 'utf8'), d = dirOf(tail), cd = d.off >= size - tail.length ? tail.subarray(d.off - (size - tail.length), d.off - (size - tail.length) + d.size) : await get(ZIP, 'zip-cd.bin', `${d.off}-${d.off + d.size - 1}`);
  const e = entries(cd, d.n).find((x) => x.name.endsWith('/' + name)); if (!e) throw new Error(`Nincs ilyen tag a csomagban: ${name}`);
  const lh = await get(ZIP, `zip-lh-${name}.bin`, `${e.off}-${e.off + 29}`), a = e.off + 30 + u16(lh, 26) + u16(lh, 28); return openZip(inflate(e, await get(ZIP, `zip-${name}.bin`, `${a}-${a + e.csize - 1}`)));
}
// ---- szöveg, CSV, HTML-táblázat ----
const text = (b) => { try { return new TextDecoder('utf-8', { fatal: true }).decode(b).replace(/^\uFEFF/, ''); } catch { return new TextDecoder('iso-8859-2').decode(b); } };
function csv(t) { const sep = (t.slice(0, t.indexOf('\n')).match(/;/g) ?? []).length > 3 ? ';' : ',', rows = []; let row = [], cur = '', q = false; for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; } else if (c === '"') q = true; else if (c === sep) { row.push(cur); cur = ''; } else if (c === '\n') { row.push(cur.replace(/\r$/, '')); rows.push(row); row = []; cur = ''; } else cur += c; } if (cur || row.length) { row.push(cur); rows.push(row); }
  const head = rows[0].map((x) => x.trim().replace(/^'|'$/g, '')); return rows.slice(1).map((r) => Object.fromEntries(head.map((k, i) => [k, (r[i] ?? '').trim()]))); }
const cells = (html) => html.split(/<tr[^>]*>/i).slice(1).map((r) => r.split(/<\/table/i)[0].split(/<t[dh][^>]*>/i).slice(1).map((c) => c.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&ndash;/g, '–').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()));
const int = (s) => { const x = String(s ?? '').replace(/\s/g, ''); return /^-?\d+$/.test(x) ? +x : NaN; }, add = (o, k, v) => { o[k] = (o[k] ?? 0) + v; };
// ---- nevek és azonosítók ----
const CODE = { BUDAPEST: 'BU', BARANYA: 'BA', 'BÁCS-KISKUN': 'BK', BÉKÉS: 'BE', 'BORSOD-ABAÚJ-ZEMPLÉN': 'BZ', CSONGRÁD: 'CS', 'CSONGRÁD-CSANÁD': 'CS', FEJÉR: 'FE', 'GYŐR-MOSON-SOPRON': 'GS', 'HAJDÚ-BIHAR': 'HB', HEVES: 'HE', 'JÁSZ-NAGYKUN-SZOLNOK': 'JN', 'KOMÁROM-ESZTERGOM': 'KE', NÓGRÁD: 'NO', PEST: 'PE', SOMOGY: 'SO', 'SZABOLCS-SZATMÁR-BEREG': 'SZ', TOLNA: 'TO', VAS: 'VA', VESZPRÉM: 'VE', ZALA: 'ZA' };
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX', 'XXI', 'XXII', 'XXIII'];
const county = (s) => s.replace(/ (főváros|vármegye|megye)$/i, '').toLocaleUpperCase('hu'), proper = (s) => county(s).toLocaleLowerCase('hu').replace(/(^|[-\s])(\p{L})/gu, (_, a, b) => a + b.toLocaleUpperCase('hu'));
const seatName = (town, ker) => { const m = /^Budapest\s+0*(\d+)\.\s*ker/i.exec(town); return m ? `Budapest ${ROMAN[+m[1]]}. kerület` : /^budapest$/i.test(town) && +ker ? `Budapest ${ROMAN[+ker]}. kerület` : town; };
/** A fontosabb jelölő szervezetek állandó azonosítója; a többi a hivatalos névből képzett rövid kód. */
const KNOWN = [[/^FIDESZ/i, 'FIDESZ'], [/^MSZP-EGYÜTT-DK-PM-MLP$/i, 'KOZOS14'], [/^DK-JOBBIK-MOMENTUM-MSZP-LMP-PÁRBESZÉD$/i, 'EGYSEG'], [/^JOBBIK( MAGYARORSZÁGÉRT MOZGALOM)?$/i, 'JOBBIK'], [/^(LMP|LEHET MÁS A POLITIKA)$/i, 'LMP'], [/^(MSZP-PÁRBESZÉD|MAGYAR SZOCIALISTA PÁRT-PÁRBESZÉD MAGYARORSZÁGÉRT PÁRT)$/i, 'MSZP'], [/^(DK|DEMOKRATIKUS KOALÍCIÓ)$/i, 'DK'], [/^MOMENTUM( MOZGALOM)?$/i, 'MOMENTUM'], [/^EGYÜTT - A KORSZAKVÁLTÓK PÁRTJA$/i, 'EGYUTT'], [/^(MKKP|MAGYAR KÉTFARKÚ KUTYA PÁRT)$/i, 'MKKP'], [/^MI HAZÁNK( MOZGALOM)?$/i, 'MH'], [/^TISZA/i, 'TISZA'], [/^Független( jelölt)?$/i, 'FGTLN']];
const STOP = new Set(['A', 'AZ', 'ES', 'ORSZAGOS', 'ORSZ', 'ONKORMANYZAT', 'ONKORMANYZATA', 'ONK', 'MAGYARORSZAGI']);
const slug = (s) => { const all = s.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim().split(' '), w = all.filter((x) => !STOP.has(x)), u = w.length ? w : all, n = Math.max(3, Math.ceil(14 / u.length)); return u.join('').length <= 14 ? u.join('') : u.map((x) => x.slice(0, n)).join('').slice(0, 16); };
function ids() { const seen = new Map(); return (name, pre = '') => { const k = KNOWN.find(([re]) => re.test(name))?.[1] ?? pre + slug(name), old = seen.get(k); if (old !== undefined && old !== name) throw new Error(`Két szervezet kapná ugyanazt az azonosítót: ${old} / ${name}`); seen.set(k, name); return k; }; }
/** Egy körzet jelöltjei → szervezetenkénti szavazat; a függetlenek sorszámot kapnak, más szervezetből körzetenként egy jelölt lehet. */
function smcOf(list, where) { const o = {}; let k = 0; for (const [id, v] of [...list].sort((a, b) => b[1] - a[1])) { const key = id === 'FGTLN' ? (k++ ? `FGTLN#${k}` : 'FGTLN') : id; if (o[key] !== undefined) throw new Error(`${where}: ugyanattól a szervezettől két jelölt (${id})`); o[key] = v; } return o; }
const wins = (cons) => { const w = {}; for (const c of cons) add(w, Object.entries(c.smc).sort((a, b) => b[1] - a[1])[0][0].replace(/#\d+$/, ''), 1); return w; };
const same = (a, b) => JSON.stringify(Object.entries(a).filter((x) => x[1]).sort()) === JSON.stringify(Object.entries(b).filter((x) => x[1]).sort());
const must = (ok, msg) => { if (!ok) throw new Error('Ellenőrzés: ' + msg); };

// ---- 2014: szavazóköri jegyzőkönyvek (CSV) + mandátumok és határszámok az eredményoldalakról ----
async function y2014() {
  const z = await nested('2014_parlamenti.zip'), file = (re) => csv(text(z.find((e) => re.test(e.name)).read())), id = ids(), P14 = 'https://static.valasztas.hu/dyn/pv14/szavossz/hu/', page = async (n) => cells(text(await get(P14 + n, `pv14-${n}`)));
  const con = new Map(); let cur = null; for (const r of file(/Egy.{1,2}ni.szavaz.{1,2}s.jkv\.csv$/i)) { if (r['SZAVAZÓKÖR_AZON'].endsWith('F')) { const k = r['MEGYEKÓD'] + r.OEVK; cur = con.get(k) ?? { maz: r['MEGYEKÓD'], megye: r.MEGYE, evk: r.OEVK, seat: seatName(r['SZÉKHELY'], r.SZH_KER), electors: 0, voted: 0, valid: 0, cand: new Map() }; con.set(k, cur); cur.electors += +r['VÁLASZTÓPOLGÁR']; cur.voted += +r.MEGJELENTEK; cur.valid += +r['ÉRVÉNYES']; } else { const k = r.SZERVEZET + '\u0001' + r['JELÖLT']; cur.cand.set(k, (cur.cand.get(k) ?? 0) + +r.SZAVAZAT); } }
  const home = {}; let homeValid = 0; for (const r of file(/List.{1,2}s.szavaz.{1,2}s.jkv\.csv$/i)) { if (r['SZAVAZÓKÖR_AZON'].endsWith('F')) homeValid += +r['ÉRVÉNYES']; else add(home, r.LISTA, +r.SZAVAZAT); }
  const mail = {}; let mailValid = 0, mailEl = 0; for (const r of file(/Lev.{1,2}lben.szavaz.{1,2}s.jkv\.csv$/i)) { if (r.LISTA) mail[r.LISTA] = +r.SZAVAZAT; else { mailValid = +r['ÉRVÉNYES']; mailEl = +r['VÁLASZTÓPOLGÁR']; } }
  // hivatalos oldalak: határszámok és listatípus, mandátumok, a pártok egyéni és listás szavazata
  const hat = await page('hatar.html'), num = (re) => int(hat.find((r) => r.some((c) => re.test(c)))?.find((c) => !Number.isNaN(int(c)) && c !== '')), kind = new Map(hat.filter((r) => r[1] === 'Párt' || r[1] === 'Nemzetiségi').map((r) => [r[0], [r[1] === 'Nemzetiségi', int(r[2])]]));
  // a listás CSV csak a pártlistákat tartalmazza: a nemzetiségi listák szavazata a határszámítás oldaláról való (levélben nem lehet rájuk szavazni)
  for (const [n, [min, v]] of kind) if (min) home[n] = v; const names = Object.keys(home); must(names.length === kind.size && names.every((n) => kind.has(n)) && Object.keys(mail).every((n) => kind.get(n)?.[0] === false), '2014: a listák köre eltér a határszámítás oldalától');
  const PARTIES = { 'FIDESZ-KDNP': 2, 'MSZP-EGYÜTT-DK-PM-MLP': 5 }, lists = names.map((n) => ({ id: id(n, kind.get(n)[0] ? 'N:' : ''), name: n, ...(kind.get(n)[0] ? { minority: true } : { parties: PARTIES[n] ?? 1 }), home: home[n] ?? 0, mail: mail[n] ?? 0, votes: (home[n] ?? 0) + (mail[n] ?? 0) })).sort((a, b) => b.votes - a.votes);
  for (const l of lists) must(l.votes === kind.get(l.name)[1], `2014: ${l.name} listás szavazata ${l.votes}, a hivatalos oldalon ${kind.get(l.name)[1]}`);
  // a kis pártok egyéni rövid neve eltér a lista nevétől: a pártonkénti összesítő (l22) köti össze őket
  const l22 = (await page('l22.html')).filter((r) => r.length >= 7 && !Number.isNaN(int(r[5]))), alias = new Map(); for (const r of l22) { const l = lists.find((x) => !x.minority && x.votes === int(r[5]) && int(r[5]) > 0); if (l && r[0] !== l.name) alias.set(r[0], l.name); }
  const orgs = {}, cons = [...con.values()].sort((a, b) => a.maz.localeCompare(b.maz) || a.evk.localeCompare(b.evk)).map((c) => { const smc = smcOf([...c.cand].map(([k, v]) => { const n = k.split('\u0001')[0], i = id(alias.get(n) ?? n); if (i !== 'FGTLN') orgs[i] = alias.get(n) ?? n; return [i, v]; }), c.maz + c.evk); must(Object.values(smc).reduce((a, b) => a + b, 0) === c.valid, `2014 ${c.maz}${c.evk}: a jelöltek szavazata nem adja ki az érvényes szavazatot`); return { id: CODE[county(c.megye)] + c.evk, name: `${proper(c.megye)} ${+c.evk}.`, seat: c.seat, electors: c.electors, voted: c.voted, valid: c.valid, smc }; });
  const l50 = (await page('l50.html')).filter((r) => r.length >= 5 && /%/.test(r[4])), tot = l50.find((r) => r[0] === 'Összesen'), off = { smc: {}, list: {}, total: {} }; for (const r of l50) { if (r[0] === 'Összesen' || !int(r[3])) continue; const i = id(r[0]); if (int(r[1])) off.smc[i] = int(r[1]); if (int(r[2])) off.list[i] = int(r[2]); off.total[i] = int(r[3]); }
  must(int(tot[1]) === 106 && int(tot[2]) === 93 && int(tot[3]) === 199 && same(wins(cons), off.smc), '2014: az egyéni győzelmek száma nem egyezik a hivatalos összetétellel');
  const validList = lists.reduce((a, l) => a + l.votes, 0); must(validList === num(/összes érvényes szavazat/) && homeValid + mailValid === validList, `2014: az érvényes listás szavazatok összege eltér (${homeValid} + ${mailValid} / ${validList})`);
  return { id: 'ogy-2014', year: 2014, date: '2014-04-06', map: 'oevk-2011', electorate: { home: cons.reduce((a, c) => a + c.electors, 0), mail: mailEl }, validList, homeValid: validList - mailValid, mailValid, lists,
    official: { ...off, listSeats: num(/kiosztható mandátumok száma/), prefQuota: num(/kedvezményes mandátumának határa/), thr5: num(/Az 5 %-os határ/), thr10: num(/A 10 %-os határ/), thr15: num(/A 15 %-os határ/), pref: [] },
    orgs, cons, urls: [ZIP_PAGE, ZIP + ' → 2014_parlamenti.zip (Egyéni-szavazás-jkv.csv, Listás-szavazás-jkv.csv, Levélben-szavazás-jkv.csv)', P14 + 'l50.html', P14 + 'hatar.html', P14 + 'l22.html'],
    notes: ['A körzeti adat a szavazóköri jegyzőkönyvek összege (a kijelölt szavazókör tartalmazza az átjelentkezéssel és a külképviseleten leadott szavazatokat).', 'A közös listát állító pártok száma (5, 10, 15 százalékos küszöb) a lista hivatalos nevében felsorolt pártok száma.', 'A töredékszavazatok hivatalos összegét a forrás nem közli; a körzeti eredményből számolhatók.'] };
}
// ---- 2018: egyéni és országos listás eredményjegyzőkönyv (CSV) ----
async function y2018() {
  const z = await nested('2018_parlamenti.zip'), file = (re) => csv(text(z.find((e) => re.test(e.name)).read())), id = ids(), orgs = {}, off = { smc: {}, list: {}, total: {}, fragments: {}, pref: [] };
  const raw = []; for (const r of file(/Egy.{1,2}ni_szavaz.{1,2}s_erjkv\.csv$/i)) { if (r.TIPUS === 'F') raw.push({ maz: r['MEGYEKÓD'], megye: r.MEGYE, evk: r.OEVK, seat: seatName(r['TELEPÜLÉS'], r.SZH_KER), electors: +r['VÁLASZTÓPOLGÁR'], voted: +r.MEGJELENTEK, valid: +r['ÉRVÉNYES'], cand: [] }); else { const i = id(r.SZERVEZET); if (i !== 'FGTLN') orgs[i] = r.SZERVEZET; raw.at(-1).cand.push([i, +r.SZAVAZAT]); if (/nyertes/i.test(r.NYERTES)) { add(off.smc, i, 1); add(off.total, i, 1); } } }
  const cons = raw.sort((a, b) => a.maz.localeCompare(b.maz) || a.evk.localeCompare(b.evk)).map((c) => { const smc = smcOf(c.cand, c.maz + c.evk); must(Object.values(smc).reduce((a, b) => a + b, 0) === c.valid, `2018 ${c.maz}${c.evk}: a jelöltek szavazata nem adja ki az érvényes szavazatot`); return { id: CODE[county(c.megye)] + c.evk, name: `${proper(c.megye)} ${+c.evk}.`, seat: c.seat, electors: c.electors, voted: c.voted, valid: c.valid, smc }; });
  const mail = {}; let mailValid = 0, mailEl = 0; for (const r of file(/Lev.{1,2}lben_szavaz.{1,2}s_jkv\.csv$/i)) { if (r.LISTA) mail[r.LISTA] = +r.SZAVAZAT; else { mailValid = +r['ÉRVÉNYES']; mailEl = +r['VÁLASZTÓPOLGÁR']; } }
  const PARTIES = { 'FIDESZ - MAGYAR POLGÁRI SZÖVETSÉG-KERESZTÉNYDEMOKRATA NÉPPÁRT': 2, 'MAGYAR SZOCIALISTA PÁRT-PÁRBESZÉD MAGYARORSZÁGÉRT PÁRT': 2 }, L = file(/Orsz_list.{1,2}s_erjkv1\.csv$/i), head = L[0], lists = [];
  for (const r of L.slice(1)) { if (r['PÁRT_LISTA']) { const n = r['PÁRT_LISTA'], i = id(n), v = +r['PÁRT_LISTA_SZAVAZAT']; lists.push({ id: i, name: n, parties: PARTIES[n] ?? 1, home: v - (mail[n] ?? 0), mail: mail[n] ?? 0, votes: v }); if (+r['NYERT_MANDÁTUM']) { off.list[i] = +r['NYERT_MANDÁTUM']; add(off.total, i, +r['NYERT_MANDÁTUM']); } if (+r['TÖREDÉK']) off.fragments[i] = +r['TÖREDÉK']; } else if (r.NEMZ_LISTA) { const n = r.NEMZ_LISTA, i = id(n, 'N:'), v = +r.NEMZ_LISTA_SZAVAZAT; lists.push({ id: i, name: n, minority: true, home: v, mail: 0, votes: v }); if (+r['KEDV_MANDÁTUM']) { off.list[i] = +r['KEDV_MANDÁTUM']; add(off.total, i, +r['KEDV_MANDÁTUM']); off.pref.push(i); } } }
  lists.sort((a, b) => b.votes - a.votes); const validList = lists.reduce((a, l) => a + l.votes, 0); must(validList === +head['ÉRVÉNYES'] && Object.keys(mail).every((n) => lists.some((l) => l.name === n)) && Object.values(mail).reduce((a, b) => a + b, 0) === mailValid, '2018: a listás szavazatok összege eltér az eredményjegyzőkönyvtől');
  must(same(wins(cons), off.smc) && Object.values(off.total).reduce((a, b) => a + b, 0) === 199, '2018: a mandátumok száma nem 199, vagy az egyéni győztes nem a legtöbb szavazatot kapta');
  return { id: 'ogy-2018', year: 2018, date: '2018-04-08', map: 'oevk-2011', electorate: { home: cons.reduce((a, c) => a + c.electors, 0), mail: mailEl }, validList, homeValid: validList - mailValid, mailValid, lists,
    official: { ...off, listSeats: +head['KIOSZTANDÓ_LISTÁS_MANDÁTUM'], prefQuota: +head['Nemzetiségi_kedv_kvóta'], thr5: +head['5%-os_határ'], thr10: +head['10%-os_határ'], thr15: +head['15%-os_határ'] },
    orgs, cons, urls: [ZIP_PAGE, ZIP + ' → 2018_parlamenti.zip (Egyéni_szavazás_erjkv.csv, Orsz_listás_erjkv1.csv, Levélben_szavazás_jkv.csv)'],
    notes: ['A közös listát állító pártok száma (5, 10, 15 százalékos küszöb) a lista hivatalos nevében felsorolt pártok száma.'] };
}
// ---- 2022, 2026: a választási eredményoldal adatszolgáltatása (JSON) ----
async function vtr(year, date, map) {
  const B = `https://vtr.valasztas.hu/ogy${year}/data`, j = async (p) => JSON.parse((await get(`${B}/${p}`, `vtr${year}-${p.replace(/\//g, '_')}`)).toString('utf8')), v = await j('config.json'), ver = (n) => j(`${v.ver}/ver/${n}.json`), res = (n) => j(`${v.szavossz}/szavossz/${n}.json`);
  const [adat, jel, listak, evk, lj, hat, patko, szerv] = [await ver('OevkAdatok'), await ver('EgyeniJeloltek'), await ver('ListakEsJeloltek'), await res('OevkJkv'), await res('ListasJkv'), await res('HatarszamEredmenye'), await res('Patko'), await res('SzervezetekEredmenye')];
  const id = ids(), nat = lj.list.find((x) => x.oszint === '5'), meta = new Map(listak.list.map((l) => [l.tl_id, l])), byGroup = new Map(), byOrg = new Map(), off = { smc: {}, list: {}, total: {}, fragments: {}, pref: [] };
  const lists = nat.tetelek.map((t) => { const m = meta.get(t.tl_id), min = m.lista_tip === 'N', i = id(m.jlcs_nev, min ? 'N:' : ''); byGroup.set(m.jlcs_kod, i); if (!min) for (const s of m.jelolo_szervezetek) byOrg.set(s, i); if (t.mandatum) { off.list[i] = t.mandatum; if (min) off.pref.push(i); } return { id: i, name: m.jlcs_nev, ...(min ? { minority: true } : { parties: m.jelolo_szervezetek.length, thr: +m.hatar / 100 }), home: t.hazai_szavazat, mail: t.level_szavazat ?? 0, votes: t.osszes_szavazat }; }).sort((a, b) => b.votes - a.votes);
  must(lists.reduce((a, l) => a + l.votes, 0) === nat.szl_ervenyes && nat.szl_ervenyes === hat.data.ossz_listas_szavazat, `${year}: a listás szavazatok összege eltér`);
  for (const l of lists) if (!l.minority) must(l.thr === (l.parties >= 3 ? 0.15 : l.parties === 2 ? 0.1 : 0.05), `${year}: ${l.name} küszöbe nem a listaállítók számát követi`);
  // a jelölt töredékszavazata ahhoz a listához tartozik, amelyet a jelölő szervezetei állítottak
  const cand = new Map(jel.list.map((c) => { const l = [...new Set(c.jelolo_szervezetek.map((s) => byOrg.get(s)).filter(Boolean))]; must(l.length < 2, `${year}: egy jelölt két listához is tartozna`); return [c.ej_id, [c.jlcs_kod === 0 ? 'FGTLN' : l[0] ?? id(c.jlcs_nev), c.jlcs_nev]]; })), orgs = {};
  const info = new Map(adat.list.map((a) => [a.maz + a.evk, a])), cons = evk.list.sort((a, b) => a.maz.localeCompare(b.maz) || a.evk.localeCompare(b.evk)).map((o) => { const k = o.egyeni_jkv, a = info.get(o.maz + o.evk), smc = smcOf(k.tetelek.map((t) => { const [i, n] = cand.get(t.ej_id); if (i !== 'FGTLN') orgs[i] ??= lists.find((l) => l.id === i)?.name ?? n; return [i, t.szavazat]; }), o.maz + o.evk); must(Object.values(smc).reduce((x, y) => x + y, 0) === k.szl_ervenyes, `${year} ${o.maz}${o.evk}: a jelöltek szavazata nem adja ki az érvényes szavazatot`); return { id: CODE[county(a.maz_nev)] + o.evk, name: `${proper(a.maz_nev)} ${+o.evk}.`, seat: seatName(a.szekhely, 0), electors: k.vp_osszes, voted: k.szavazott_osszesen, valid: k.szl_ervenyes, smc }; });
  for (const e of patko.data.eredmenyek) { const i = byGroup.get(e.jlcs_kod) ?? id(listak.list.find((l) => l.jlcs_kod === e.jlcs_kod)?.jlcs_nev ?? String(e.jlcs_kod)); if (e.mand_egyeni) off.smc[i] = e.mand_egyeni; must((off.list[i] ?? 0) === e.mand_listas, `${year}: ${i} listás mandátuma kétféle a forrásban`); off.total[i] = e.mand_ossz; }
  for (const s of szerv.list) { const i = s.tl_id ? byGroup.get(meta.get(s.tl_id)?.jlcs_kod) : undefined; if (i && s.mandszam_toredek_szavazat) off.fragments[i] = s.mandszam_toredek_szavazat; }
  must(cons.length === 106 && same(wins(cons), off.smc) && Object.values(off.total).reduce((a, b) => a + b, 0) === 199, `${year}: az egyéni győzelmek vagy a 199 mandátum nem egyezik`);
  const mailValid = lists.reduce((a, l) => a + l.mail, 0);
  return { id: `ogy-${year}`, year, date, map, generated: (lj.header ?? lj.PvOnHeader).generated.slice(0, 10), electorate: { home: nat.vp_osszes - nat.vp_level, mail: nat.vp_level }, validList: nat.szl_ervenyes, homeValid: nat.szl_ervenyes - mailValid, mailValid, lists,
    official: { ...off, listSeats: hat.data.kedv_csokk_kio_mad, prefQuota: hat.data.nemz_kedv_hatar, thr5: hat.data.hatar_5, thr10: hat.data.hatar_10, thr15: hat.data.hatar_15 },
    orgs, cons, urls: [`https://vtr.valasztas.hu/ogy${year}`, ...['ver/OevkAdatok', 'ver/EgyeniJeloltek', 'ver/ListakEsJeloltek'].map((n) => `${B}/${v.ver}/${n}.json`), ...['OevkJkv', 'ListasJkv', 'HatarszamEredmenye', 'Patko', 'SzervezetekEredmenye'].map((n) => `${B}/${v.szavossz}/szavossz/${n}.json`)], notes: [] };
}
const BUILD = { 2014: y2014, 2018: y2018, 2022: () => vtr(2022, '2022-04-03', 'oevk-2011'), 2026: () => vtr(2026, '2026-04-12', 'oevk-2024') };
const line = (o) => JSON.stringify(o);
for (const y of years) {
  newest = 0; const e = await BUILD[y](), retrieved = new Date(newest).toISOString().slice(0, 10), { lists, cons, orgs, official, urls, notes, ...head } = e;
  const out = `{\n"status":"official","source":"Nemzeti Választási Iroda, ${y}. évi országgyűlési választás","retrieved":"${retrieved}",\n` + Object.entries(head).map(([k, v]) => `${line(k)}:${line(v)}`).join(',\n') + `,\n"urls":${line(urls)},\n"notes":${line(notes)},\n"official":${line(official)},\n"orgs":${line(orgs)},\n"lists":[\n${lists.map(line).join(',\n')}\n],\n"cons":[\n${cons.map(line).join(',\n')}\n]\n}\n`;
  JSON.parse(out); fs.writeFileSync(`data/hu/ogy-${y}.json`, out);
  console.log(`${y}: ${cons.length} körzet | egyéni: ${line(official.smc)} | listás: ${line(official.list)} | érvényes listás szavazat: ${e.validList} (levél: ${e.mailValid}) | ${lists.length} lista, ${Object.keys(orgs).length} jelölő szervezet | ${Math.round(out.length / 1024)} KB | lekérdezve: ${retrieved}`);
}
