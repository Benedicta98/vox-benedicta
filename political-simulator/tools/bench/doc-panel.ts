/**
 * Dokumentált éves panel 1990–2025 a V-Dem v16 idősorából (data/world/vdem.json), a játék besorolásával és tehetetlenségével (a tools/bench/regime-fates-documented.ts szabálya).
 *   node tools/bench/doc-panel.ts [ki.json] [--balanced] [--unelected] [--backfill] [--raw]      (fájlnév nélkül: a szabványos kimenetre)
 * Alap: minden ország attól az évtől, amikortól mind a tíz mutatónak van értéke (előtte null); a későbbi hiány az utolsó ismert értékkel pótolva.
 * --balanced  csak az 1990-től teljes sorok (a regime-fates-documented.ts országköre)   --unelected  a motor „nem választott végrehajtó” korlátja, ahol a V-Dem szerint zárt autokrácia (v2x_regime = 0)
 * --backfill  a kezdeti hiány az első ismert értékkel pótolva (ha a tíz mutatóból legalább egynek van értéke)   --raw  tehetetlenség nélküli besorolás
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { I, INDS, classify, scores } from '../../src/polity/dims.ts';
import type { Panel } from './panel-stats.ts';

export interface DocOpt { balanced?: boolean; unelected?: boolean; backfill?: boolean; raw?: boolean }
const clamp = (x: number, a: number, b: number): number => Math.max(a, Math.min(b, x));
type Row = Record<string, (number | null)[]>;
export const VD = JSON.parse(readFileSync(new URL('../../data/world/vdem.json', import.meta.url), 'utf8')) as { y0: number; y1: number; rows: Record<string, Row> };
/** ország → évenként a tíz mutató (0…1), hiány esetén az utolsó ismert érték */
export function indicators(id: string, backfill = false): (number[] | null)[] {
  const r = VD.rows[id], n = VD.y1 - VD.y0 + 1, last: (number | null)[] = INDS.map(() => null), out: (number[] | null)[] = [];
  const first = INDS.map((k) => { const v = r[k]?.find((x) => x != null); return v == null ? null : v / 100; });
  for (let y = 0; y < n; y++) { let any = false; INDS.forEach((k, j) => { const v = r[k]?.[y]; if (v != null) { last[j] = v / 100; any = true; } });
    const v = backfill && (any || out.at(-1)) ? last.map((x, j) => x ?? first[j]) : last; out.push(v.every((x) => x !== null) ? (v as number[]).slice() : null); }
  return out;
}
export function docPanel(o: DocOpt = {}): Panel {
  const n = VD.y1 - VD.y0, countries: Panel['countries'] = {};
  for (const id of Object.keys(VD.rows).sort()) {
    const s = indicators(id, o.backfill), cls: (number | null)[] = [], idx: (number | null)[] = []; if (o.balanced && !s[0]) continue; if (s.every((v) => !v)) continue;
    let reg = -1, since = -99, hist = false;
    for (let y = 0; y <= n; y++) { const v = s[y]; if (!v) { cls.push(null); idx.push(null); continue; }
      const un = !!o.unelected && VD.rows[id].row?.[y] === 0, fresh = hist ? clamp(1 - (y - since) / 5, 0, 1) : 0, mg = 0.025 + 0.025 * fresh, sh = (m: number): number[] => v.map((x, k) => clamp(k === I.corr ? x : x + m, 0, 1));
      if (reg < 0 || o.raw) reg = classify(v, un); else { const strict = classify(sh(-mg), un), loose = classify(sh(mg), un), now = strict < reg ? strict : loose > reg ? loose : reg; if (now !== reg) { reg = now; since = y; hist = true; } }
      cls.push(reg); idx.push(Math.round(scores(v).dem * 1e4) / 1e4); }
    countries[id] = { cls, idx };
  }
  const tag = Object.entries(o).filter(([, v]) => v).map(([k]) => k).join('+');
  return { src: 'doc', label: `V-Dem v16 ${VD.y0}–${VD.y1}${tag ? ' (' + tag + ')' : ''}`, y0: VD.y0, n, countries };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2), has = (k: string): boolean => a.includes('--' + k), out = a.find((x) => !x.startsWith('--')), bad = a.find((x) => x.startsWith('--') && !['balanced', 'unelected', 'backfill', 'raw'].includes(x.slice(2))); if (bad) { console.error('ismeretlen kapcsoló: ' + bad); process.exit(2); }
  const P = docPanel({ balanced: has('balanced'), unelected: has('unelected'), backfill: has('backfill'), raw: has('raw') }), s = JSON.stringify(P) + '\n';
  if (out) { writeFileSync(out, s); console.error(`${P.label}: ${Object.keys(P.countries).length} ország, ${P.n + 1} év → ${out}`); } else process.stdout.write(s);
}
