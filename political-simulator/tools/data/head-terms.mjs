/**
 * Az államfői megbízatás hossza és az egymást követő megbízatások megengedett száma országonként: data/world/head-terms.json.
 * Forrás: az angol Wikipédia „List of political term limits” szócikke (másodlagos forrás; a szócikk az egyes alkotmányokra hivatkozik). A szócikk wikiszövegét a szerkesztő tölti le, ez a program csak feldolgozza:
 *   node tools/data/head-terms.mjs <a letöltött API-válasz (action=query&prop=revisions&rvprop=content|ids|timestamp&rvslots=main&formatversion=2) JSON-fájlja>
 * A kimenetben országonként: `max` (1, 2, 3 …; 0 = nincs korlát vagy nincs megbízatási idő), `years` (a megbízatás hossza években, ha a szöveg megadja; hónapokban megadott megbízatásnál tört), `text` (a szócikk eredeti szövege, ellenőrzéshez).
 * „Non-consecutive” megfogalmazásnál (a hivatalban lévő nem követheti közvetlenül önmagát) a `max` 1: a játék szabálya az egymást követő megbízatásokra vonatkozik.
 */
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..'), src = process.argv[2];
if (!src) { console.error('használat: node tools/data/head-terms.mjs <letöltött API-válasz.json>'); process.exit(2); }
const page = JSON.parse(fs.readFileSync(src, 'utf8')).query.pages[0], rev = page.revisions[0], text = rev.slots.main.content;
const clean = (s) => s.replace(/<br\s*\/?>/gi, ' ').replace(/<ref[^>]*\/>/g, '').replace(/<ref[^>]*>[\s\S]*?<\/ref>/g, '').replace(/\{\{efn[^{}]*(\{\{[^{}]*\}\}[^{}]*)*\}\}/g, '').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/'{2,}/g, '').replace(/\{\{[^{}]*\}\}/g, '').replace(/\s+/g, ' ').trim();
const rows = new Map();
for (const table of text.match(/\{\|[\s\S]*?\n\|\}/g) ?? []) for (const row of table.split(/\n\|-[^\n]*/)) {
  const cells = [];
  for (const line of row.split('\n')) {
    if (!line.startsWith('|') || line.startsWith('|+') || line.startsWith('|}')) { if (cells.length && line && !line.startsWith('!')) cells[cells.length - 1] += ' ' + line; continue; }
    for (const c of line.slice(1).split('||')) cells.push(c.replace(/^\s*(?:(?:rowspan|colspan|style|width|align|class)\s*=\s*"[^"]*"\s*)+\|/, '').trim());
  }
  if (cells.length < 3) continue; const m = cells[0].match(/\{\{flag(?:country|icon)?\|([^}|]+)/i); if (!m) continue; const name = m[1].trim(); if (!rows.has(name)) rows.set(name, { title: clean(cells[1]), text: clean(cells[2]) });
}
const WORD = { one: 1, two: 2, three: 3, four: 4, five: 5, 'a single': 1, single: 1 };
function classify(x) {
  const s = x.toLowerCase(), y = s.match(/(\d+)[- ]year/), mo = s.match(/(\d+)[- ]month/), years = y ? +y[1] : mo ? +mo[1] / 12 : null, non = s.includes('non-consecutive') || s.includes('nonconsecutive');
  if (/^(no (set|fixed|directly set|term)|none|life|hereditary|not applicable|n\/a)/.test(s) || s.includes('life tenure') || s.includes('hereditary')) return { max: 0, years };
  if (s.startsWith('unlimited') || s.startsWith('no limit') || s.startsWith('no term limit')) return { max: non ? 1 : 0, years };
  const m = s.match(/^(one|two|three|four|five|a single|single|\d+)\b/); if (!m) return null;
  return { max: non ? 1 : WORD[m[1]] ?? +m[1], years };
}
/** a szócikk országnevei → a játék országkódjai: a játék angol nevei, kiegészítve a szócikk eltérő írásmódjaival */
const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^the /, '').replace(/[^a-z]+/g, ' ').trim();
const ALIAS = { 'democratic republic of the congo': 'COD', 'republic of the congo': 'COG', 'ivory coast': 'CIV', 'cape verde': 'CPV', 'east timor': 'TLS', 'timor leste': 'TLS', gambia: 'GMB', bahamas: 'BHS', 'czech republic': 'CZE', czechia: 'CZE', 'north korea': 'PRK', 'south korea': 'KOR', russia: 'RUS', syria: 'SYR', iran: 'IRN', laos: 'LAO', vietnam: 'VNM', moldova: 'MDA', tanzania: 'TZA', bolivia: 'BOL', venezuela: 'VEN', brunei: 'BRN', micronesia: 'FSM', 'federated states of micronesia': 'FSM', 'sao tome and principe': 'STP', eswatini: 'SWZ', 'north macedonia': 'MKD', myanmar: 'MMR', palestine: 'PSX', 'state of palestine': 'PSX', taiwan: 'TWN', 'republic of china': 'TWN', china: 'CHN', 'people s republic of china': 'CHN', 'united states': 'USA', 'united kingdom': 'GBR', 'vatican city': 'VAT', kosovo: 'KOS', turkey: 'TUR', turkiye: 'TUR', 'cabo verde': 'CPV', 'cote d ivoire': 'CIV', ireland: 'IRL', georgia: 'GEO', 'south sudan': 'SDS' };
const C = JSON.parse(fs.readFileSync(path.join(root, 'data/world/countries.json'), 'utf8')).rows.filter((r) => r.sov), byName = new Map(C.map((r) => [norm(r.en), r.id])), ids = new Set(C.map((r) => r.id));
const out = {}, skipped = [], unread = [];
for (const [name, v] of rows) { const k = norm(name), id = byName.get(k) ?? ALIAS[k]; if (!id || !ids.has(id)) { skipped.push(name); continue; } const c = classify(v.text); if (!c) { unread.push(name); continue; } if (!out[id]) out[id] = { max: c.max, ...(c.years ? { years: c.years } : {}), title: v.title, text: v.text }; }
const sorted = Object.fromEntries(Object.keys(out).sort().map((k) => [k, out[k]]));
const doc = { meta: { source: 'Wikipedia (English): List of political term limits', url: `https://en.wikipedia.org/w/index.php?title=List_of_political_term_limits&oldid=${rev.revid}`, revid: rev.revid, revised: rev.timestamp, licence: 'CC BY-SA 4.0', note: 'Másodlagos forrás. A `max` az egymást követő megbízatások megengedett száma (0: nincs korlát vagy nincs megbízatási idő); a `text` a szócikk eredeti szövege.' }, rows: sorted };
fs.writeFileSync(path.join(root, 'data/world/head-terms.json'), JSON.stringify(doc, null, 1) + '\n');
console.log(`data/world/head-terms.json: ${Object.keys(sorted).length} ország (változat: ${rev.revid}); a játékban nem szereplő: ${skipped.join(', ') || '–'}; nem értelmezhető: ${unread.join(', ') || '–'}`);
