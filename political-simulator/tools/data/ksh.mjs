/**
 * Vármegyei alapadatok a KSH STADAT tábláiból: egy főre jutó GDP, munkanélküliségi ráta, korösszetétel, településszerkezet.
 *   node tools/data/ksh.mjs
 */
import fs from 'node:fs';
const T = { gdp: 'gdp/hu/gdp0078', unemp: 'mun/hu/mun0083', age: 'nep/hu/nep0035', settle: 'fol/hu/fol0007' }, url = (t) => `https://www.ksh.hu/stadat_files/${t}.html`;
const ID = { Budapest: 'BU', Pest: 'PE', Fejér: 'FE', 'Komárom-Esztergom': 'KE', Veszprém: 'VE', 'Győr-Moson-Sopron': 'GS', Vas: 'VA', Zala: 'ZA', Baranya: 'BA', Somogy: 'SO', Tolna: 'TO', 'Borsod-Abaúj-Zemplén': 'BZ', Heves: 'HE', Nógrád: 'NO', 'Hajdú-Bihar': 'HB', 'Jász-Nagykun-Szolnok': 'JN', 'Szabolcs-Szatmár-Bereg': 'SZ', 'Bács-Kiskun': 'BK', Békés: 'BE', 'Csongrád-Csanád': 'CS' };
const clean = (s) => s.replace(/<sup>.*?<\/sup>/gs, '').replace(/<[^>]*>/g, '').replace(/&nbsp;|\u00a0/g, ' ').replace(/&ndash;/g, '–').replace(/\s+/g, ' ').trim();
const table = async (t) => { const r = await fetch(url(t)); if (!r.ok) throw new Error(`${t}: HTTP ${r.status}`); const s = new TextDecoder('iso-8859-2').decode(await r.arrayBuffer()); return { title: clean(/<title>(.*?)<\/title>/s.exec(s)[1]), rows: [...s.matchAll(/<tr[^>]*>(.*?)<\/tr>/gs)].map((m) => [...m[1].matchAll(/<t[hd][^>]*>(.*?)<\/t[hd]>/gs)].map((c) => clean(c[1]))) }; };
const num = (s) => { const v = Number(String(s).replace(/ /g, '').replace(',', '.')); if (!Number.isFinite(v)) throw new Error('nem szám: ' + s); return v; };
/** a táblázat szakaszai: egyetlen cellás sor nyit új szakaszt */
const sections = (rows) => { const o = {}; let k = ''; for (const r of rows) { if (r.length === 1) { k = r[0]; o[k] = {}; } else if (k && r.length > 3) o[k][r[0]] ??= r; } return o; };
const years = (rows) => rows[0].slice(1).filter((x) => /^\d{4}/.test(x)), out = {}; for (const [n, c] of Object.entries(ID)) out['HU-' + c] = { name: n };
const src = {}, tabs = {}; for (const [k, t] of Object.entries(T)) { tabs[k] = await table(t); src[k] = { title: tabs[k].title, url: url(t) }; await new Promise((q) => setTimeout(q, 250)); }
const each = (f) => { for (const [n, c] of Object.entries(ID)) f(out['HU-' + c], n); };
{ const s = Object.values(sections(tabs.gdp.rows))[0]; src.gdp.year = years(tabs.gdp.rows).at(-1); const all = num((s['Ország összesen'] ?? s['Ország mindösszesen']).at(-1)); each((o, n) => { o.gdpIdx = +(num(s[n].at(-1)) / all).toFixed(3); }); }
{ const S = sections(tabs.unemp.rows), s = Object.keys(S).length ? Object.values(S).at(-1) : Object.fromEntries(tabs.unemp.rows.filter((r) => r.length > 3).map((r) => [r[0], r])); src.unemp.year = years(tabs.unemp.rows).at(-1); src.unemp.section = Object.keys(S).at(-1) ?? ''; const all = num((s['Ország összesen'] ?? s['Ország mindösszesen']).at(-1)); each((o, n) => { o.unempRate = num(s[n].at(-1)); o.unemp = +(o.unempRate / all).toFixed(3); }); }
{ const S = sections(tabs.age.rows), old = Object.entries(S).find(([k]) => /^65/.test(k)), groups = Object.entries(S).filter(([k]) => /éves/.test(k)); if (!old || groups.length < 3) throw new Error('korcsoportok: ' + Object.keys(S)); src.age.year = years(tabs.age.rows).at(-1); each((o, n) => { const tot = groups.reduce((a, [, s]) => a + num(s[n].at(-1)), 0); o.pop = tot; o.old = +(num(old[1][n].at(-1)) / tot).toFixed(4); }); }
{ const s = Object.fromEntries(tabs.settle.rows.filter((r) => r.length > 8).map((r) => [r[0], r])); each((o, n) => { const r = s[n].map((x) => (x === '–' ? '0' : x)), v = r.slice(2).map(num); o.settle = v[4]; o.urban = +((v[5] + v[6]) / v[9]).toFixed(4); if (Math.abs(v[9] - o.pop) > 5) throw new Error(`${n}: eltérő népesség ${v[9]} / ${o.pop}`); }); }
if (Object.values(out).some((o) => !(o.gdpIdx > 0.2 && o.unemp > 0 && o.old > 0.1 && o.urban > 0.2 && o.settle > 0))) throw new Error('hiányos adat');
fs.writeFileSync('data/hu/counties.json', JSON.stringify({ source: 'Központi Statisztikai Hivatal, STADAT', retrieved: new Date().toISOString().slice(0, 10), tables: src, rows: out }, null, 1));
console.log(src); for (const [k, o] of Object.entries(out)) console.log(k, JSON.stringify(o));
