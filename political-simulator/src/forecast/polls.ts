/**
 * Közvélemény-kutatások beolvasása és összesítése. A program nem tartalmaz valós kutatási adatot: a felhasználó viszi be
 * (CSV vagy JSON), a forrásért ő felel. Az összesítés képlete (modell): súly = √minta · 0,5^(kor / felezési idő),
 * az arány a súlyozott átlag, a tényleges mintanagyság (Σsúly)² / Σ(súly² / minta).
 */
export interface Poll { date: string; pollster: string; n: number; population: string; /** arányok 0–1 között, pártazonosító szerint */ shares: Record<string, number> }
export interface ParseResult { polls: Poll[]; errors: string[]; warnings: string[]; /** a felismert pártoszlopok azonosítója */ columns: string[] }
export interface Known { id: string; name: string }

/** Üres sablon: csak fejléc, adat nélkül. */
export const POLL_TEMPLATE = (ids: string[]): string => ['datum', 'intezet', 'minta', 'sokasag', ...ids].join(';') + '\n';
const fold = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9+]/g, '');
const FIELD: Record<string, 'date' | 'pollster' | 'n' | 'population'> = { datum: 'date', date: 'date', intezet: 'pollster', kutato: 'pollster', pollster: 'pollster', minta: 'n', mintanagysag: 'n', n: 'n', sample: 'n', sokasag: 'population', bazis: 'population', population: 'population' };
const LABEL = { date: 'datum', pollster: 'intezet', n: 'minta', population: 'sokasag' };
const hu = (x: number): string => x.toFixed(1).replace('.', ',');
/** Dátum ÉÉÉÉ-HH-NN alakra; elfogadja az ÉÉÉÉ.HH.NN. írásmódot is. Hibás dátumra null. */
export function isoDate(s: string): string | null { const m = /^(\d{4})[-.\/]\s?(\d{1,2})[-.\/]\s?(\d{1,2})\.?$/.exec(s.trim()); if (!m) return null; const y = +m[1], mo = +m[2], d = +m[3], t = new Date(Date.UTC(y, mo - 1, d)); return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d ? `${m[1]}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}` : null; }
/** Két dátum különbsége napban. */
export const daysBetween = (a: string, b: string): number => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
const number = (s: string, comma: boolean): number => { const t = s.trim().replace(/\s|%/g, ''); if (!/^-?\d+([.,]\d+)?$/.test(t) || (!comma && t.includes(','))) return NaN; return +t.replace(',', '.'); };
function splitLine(line: string, sep: string): string[] { const out: string[] = []; let cur = '', q = false; for (let i = 0; i < line.length; i++) { const ch = line[i]; if (q) { if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; } else if (ch === '"') q = true; else if (ch === sep) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out.map((x) => x.trim()); }

/**
 * Kutatások beolvasása CSV-ből (fejléc: datum;intezet;minta;sokasag;pártok…, az arányok százalékban) vagy JSON-ból
 * (tömb: { datum, intezet, minta, sokasag, partok: { azonosító: százalék } }). A hibák magyarul, sorszámmal; hibás sor nem kerül be.
 */
export function parsePolls(text: string, known: Known[] = []): ParseResult {
  const res: ParseResult = { polls: [], errors: [], warnings: [], columns: [] }, src = text.replace(/^\uFEFF/, '').trim();
  if (!src) { res.errors.push('Nincs beolvasható adat: illessz be CSV- vagy JSON-szöveget.'); return res; }
  const idOf = (h: string): string => { const f = fold(h), k = known.find((x) => fold(x.id) === f) ?? known.find((x) => fold(x.name) === f); return k ? k.id : h.trim(); };
  type Raw = { where: string; date: string; pollster: string; n: string; population: string; shares: [string, string][] }; const rows: Raw[] = []; let comma = true;
  if (src[0] === '[' || src[0] === '{') {
    let j: unknown; try { j = JSON.parse(src); } catch { res.errors.push('A JSON-szöveg hibás: nem értelmezhető.'); return res; }
    const arr = Array.isArray(j) ? j : (j as { polls?: unknown; kutatasok?: unknown }).kutatasok ?? (j as { polls?: unknown }).polls; if (!Array.isArray(arr)) { res.errors.push('A JSON-ban kutatások tömbjét várjuk (vagy egy objektumot „kutatasok” tömbbel).'); return res; }
    arr.forEach((o: Record<string, unknown>, i) => { const g = (...k: string[]): string => { for (const x of k) if (o?.[x] !== undefined && o[x] !== null) return String(o[x]); return ''; }, sh = (o?.partok ?? o?.shares ?? {}) as Record<string, unknown>; rows.push({ where: `${i + 1}. elem`, date: g('datum', 'date'), pollster: g('intezet', 'pollster'), n: g('minta', 'n'), population: g('sokasag', 'population'), shares: Object.entries(sh).map(([k, v]) => [k, v === null ? '' : String(v)]) }); });
  } else {
    const lines = src.split(/\r?\n/).filter((l) => l.trim() && !l.trim().startsWith('#')), sep = lines[0].includes(';') ? ';' : lines[0].includes('\t') ? '\t' : ','; comma = sep !== ',';
    const head = splitLine(lines[0], sep), kind = head.map((h) => FIELD[fold(h)]);
    for (const need of ['date', 'pollster', 'n', 'population'] as const) if (!kind.includes(need)) res.errors.push(`A fejlécből hiányzik a kötelező oszlop: ${LABEL[need]}.`);
    const dup = head.filter((h, i) => h && head.findIndex((x) => fold(x) === fold(h)) !== i); if (dup.length) res.errors.push(`A fejlécben kétszer szerepel: ${[...new Set(dup)].join(', ')}.`);
    if (!kind.some((k) => !k)) res.errors.push('A fejlécben nincs egyetlen pártoszlop sem.'); if (res.errors.length) return res;
    lines.slice(1).forEach((l, i) => { const c = splitLine(l, sep), where = `${i + 2}. sor`; if (c.length !== head.length) { res.errors.push(`${where}: ${c.length} mező van, a fejléc szerint ${head.length} kellene.`); return; } const g = (k: string): string => c[kind.indexOf(k as 'date')] ?? ''; rows.push({ where, date: g('date'), pollster: g('pollster'), n: g('n'), population: g('population'), shares: head.map((h, j) => [h, c[j]] as [string, string]).filter((_, j) => !kind[j]) }); });
    if (lines.length < 2) res.warnings.push('A táblázat csak fejlécet tartalmaz, kutatás nincs benne.');
  }
  const cols = new Set<string>(), unknown = new Set<string>();
  for (const r of rows) {
    const e: string[] = [], date = isoDate(r.date), n = number(r.n, true), shares: Record<string, number> = {}; let sum = 0;
    if (!date) e.push(`a dátum nem ÉÉÉÉ-HH-NN alakú vagy nem létező nap („${r.date}”)`); if (!r.pollster.trim()) e.push('az intézet neve hiányzik'); if (!(Number.isInteger(n) && n > 0)) e.push(`a mintanagyság pozitív egész szám legyen („${r.n}”)`); if (!r.population.trim()) e.push('a sokaság hiányzik (például: biztos szavazó pártválasztók)');
    for (const [h, v] of r.shares) { if (v === '') continue; const x = number(v, comma), id = idOf(h); if (Number.isNaN(x)) { e.push(`„${h}” értéke nem szám („${v}”)`); continue; } if (x < 0 || x > 100) { e.push(`„${h}” értéke 0 és 100 százalék között legyen (${hu(x)})`); continue; } if (id in shares) { e.push(`„${h}” kétszer szerepel`); continue; } shares[id] = x / 100; sum += x; cols.add(id); if (known.length && !known.some((k) => k.id === id)) unknown.add(id); }
    if (!Object.keys(shares).length) e.push('egyetlen párt aránya sincs megadva'); else if (sum > 100.5) e.push(`az arányok összege ${hu(sum)} százalék, ez meghaladja a 100-at`); else if (sum <= 1.5) e.push(`az arányok összege ${hu(sum)} százalék: az arányokat százalékban kell megadni (például 45,5)`);
    if (e.length) res.errors.push(`${r.where}: ${e.join('; ')}.`); else res.polls.push({ date: date!, pollster: r.pollster.trim(), n, population: r.population.trim(), shares });
  }
  res.columns = [...cols]; if (unknown.size) res.warnings.push(`Ismeretlen pártoszlop: ${[...unknown].join(', ')}. A forgatókönyvben nem szereplő párt aránya az „egyéb” része lesz.`);
  const pops = new Set(res.polls.map((p) => fold(p.population))); if (pops.size > 1) res.warnings.push('A kutatások nem azonos sokaságra vonatkoznak: az összesítés előtt szűrj egy sokaságra, különben az átlag nem értelmezhető.');
  return res;
}

export interface AggOptions { /** a súly felezési ideje napban: feltevés */ halfLife: number; /** csak ezt a sokaságot veszi figyelembe (üres: mindet) */ population?: string; /** a viszonyítási nap; alapból a legfrissebb kutatás napja */ ref?: string }
export interface Aggregate { ref: string; used: number; pollsters: number; shares: Record<string, number>; /** az arányok összege (a 100 százalékig hiányzó rész: egyéb pártok, bizonytalanok) */ sum: number; nEff: number; weights: { poll: Poll; age: number; w: number }[] }
/** A kutatások súlyozott átlaga. Null, ha a szűrés után nem marad kutatás. */
export function aggregate(polls: Poll[], o: AggOptions): Aggregate | null {
  const pick = polls.filter((p) => !o.population || fold(p.population) === fold(o.population)); if (!pick.length) return null;
  const ref = o.ref ?? pick.reduce((a, p) => (p.date > a ? p.date : a), pick[0].date), hl = Math.max(1, o.halfLife), ws = pick.map((p) => { const age = Math.max(0, daysBetween(p.date, ref)); return { poll: p, age, w: p.date > ref ? 0 : Math.sqrt(p.n) * Math.pow(0.5, age / hl) }; }).filter((x) => x.w > 0);
  if (!ws.length) return null; const shares: Record<string, number> = {}, ids = new Set(ws.flatMap((x) => Object.keys(x.poll.shares)));
  for (const id of ids) { let a = 0, b = 0; for (const x of ws) if (id in x.poll.shares) { a += x.w * x.poll.shares[id]; b += x.w; } shares[id] = a / b; }
  const sw = ws.reduce((a, x) => a + x.w, 0);
  return { ref, used: ws.length, pollsters: new Set(ws.map((x) => x.poll.pollster)).size, shares, sum: Object.values(shares).reduce((a, b) => a + b, 0), nEff: (sw * sw) / ws.reduce((a, x) => a + (x.w * x.w) / x.poll.n, 0), weights: ws };
}
