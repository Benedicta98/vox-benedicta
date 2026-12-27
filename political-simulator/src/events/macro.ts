/** Gazdasági és társadalmi folyamatokból kiolvasott hírek: csak akkor születnek, ha a mutató valóban fordul vagy küszöböt lép át. */
import type { IssueId, World } from '../world/types.ts';
import { news, party, rngOf } from '../game/context.ts';
import { say } from './text.ts';
import { num, pct, rag } from '../i18n/hungarian.ts';
import { fmtDate, HU_MONTHS, ymd } from '../core/calendar.ts';

export function macroNews(w: World): void {
  const n = w.nation, v = n.series.v, k = v.infl.length - 1; if (k < 1) return; const e = w.countries[w.focus].eco, r = rngOf(w, 'macro'), t = ymd(w.day), mon = HU_MONTHS[(t.m + 10) % 12];
  const at = (key: string, back = 0) => v[key][Math.max(0, k - back)], ago = (key: string) => w.day - (n.effect['mn:' + key] ?? -9999), mark = (key: string) => { n.effect['mn:' + key] = w.day; };
  const put = (key: string, gap: number, ttl: string[], body: string, wt: number, tone: number, issue: IssueId) => { if (ago(key) < gap) return; mark(key); news(w, { topic: 'economy', w: wt, title: say(n, r, ttl), body, tone, data: { issue, series: key } }); };
  const maxOf = (key: string) => Math.max(...v[key].slice(-60, -1), -9), minOf = (key: string) => Math.min(...v[key].slice(-60, -1), 9e9);
  // infláció
  if (Math.abs(e.infl - at('infl', 6)) > 0.012 || (e.infl > 0.05 && ago('infl') > 150)) put('infl', 100, e.infl > at('infl', 6) ? [`Gyorsul az infláció: ${pct(e.infl)}`, `${pct(e.infl)}: rég drágultak ilyen gyorsan az árak`, `Tovább nőtt az áremelkedés üteme ${mon} végére`] : [`Lassul az infláció: ${pct(e.infl)}`, `Enyhül az áremelkedés, ${pct(e.infl)} az éves ütem`], `Fél éve még ${pct(at('infl', 6))} volt az éves ütem. A jegybanki alapkamat ${pct(e.rate, 2)}, a cél ${pct(e.target)}.`, 0.42 + Math.min(0.3, 3 * Math.abs(e.infl - e.target)), e.infl > at('infl', 6) ? -0.5 : 0.4, 'living');
  // recesszió és fellendülés
  const g3 = (at('real') / at('real', 3) - 1) * 4, g6 = (at('real', 3) / at('real', 6) - 1) * 4;
  if (k > 6 && g3 < -0.002 && g6 < -0.002) put('rec', 420, ['Recesszióban a gazdaság', `Két negyedéve zsugorodik a gazdaság`], `Az előző negyedévben évesítve ${pct(g3)}-kal változott a GDP. A bizalmi mutató ${num(e.confidence * 100)} pont.`, 0.68, -0.7, 'jobs');
  else if (k > 6 && g3 > 0.035 && ago('rec') < 900) put('boom', 420, ['Magára talált a gazdaság', `Erős növekedés: évesítve ${pct(g3)}`], `A fellendülést főleg ${e.confidence > 0.55 ? 'a belső kereslet' : 'az export'} hajtja.`, 0.5, 0.6, 'jobs');
  // munkanélküliség csúcs/mélypont
  if (k > 14 && e.unemp > maxOf('unemp') + 0.0015) put('unemp', 260, [`Ötéves csúcson a munkanélküliség: ${pct(e.unemp)}`, `Nő az állástalanok száma, ${pct(e.unemp)} a ráta`], 'A legnagyobb emelkedés a kisebb városokban mérhető.', 0.52, -0.6, 'jobs');
  if (k > 14 && e.unemp < minOf('unemp') - 0.0008) put('unempLow', 420, [`Ötéves mélyponton a munkanélküliség: ${pct(e.unemp)}`], 'A vállalatok egyre nehezebben találnak munkaerőt.', 0.4, 0.5, 'jobs');
  // adósság
  const d = Math.floor(e.debt * 20) / 20; if (k > 3 && Math.floor(at('debt', 1) * 20) / 20 !== d) put('debt', 300, e.debt > at('debt', 1) ? [`Átlépte a GDP ${num(d * 100)}%-át az államadósság`] : [`${num((d + 0.05) * 100)}% alá csökkent az adósságráta`], `A hiány ${pct(e.deficit)}, a kamatkiadás a GDP ${pct(e.interest)}-a.`, 0.42, e.debt > at('debt', 1) ? -0.4 : 0.4, 'taxes');
  // reálbér
  if (k > 13) { const x = at('wage') / at('wage', 12) - 1; if (x < -0.01) put('wage', 330, [`Csökkennek a reálbérek: ${pct(x)} egy év alatt`], 'A bérek nem tartottak lépést az árakkal.', 0.5, -0.6, 'living'); else if (x > 0.045) put('wageUp', 420, [`Jelentősen nőttek a reálbérek: ${pct(x)}`], 'A legnagyobb emelkedést a szolgáltatásokban mérték.', 0.4, 0.6, 'living'); }
  // politikai erőviszonyok
  const ps = n.parties.filter((p) => p.active).sort((a, b) => (n.support[b.id] ?? 0) - (n.support[a.id] ?? 0)), top = ps[0]; if (top) { const h = n.effect.topParty as unknown as string; const id = top.id; if (h && h !== id && ago('lead') > 60) { mark('lead'); news(w, { topic: 'politics', w: 0.58, title: say(n, r, [`Átvette a vezetést a ${top.short}`, `Fordult az állás: élen a ${top.short}`]), body: `Az átlagolt felmérések szerint ${pct(n.support[id])} a ${top.short} támogatottsága, a ${party(n, h)?.short ?? 'korábbi éllovas'} ${pct(n.support[h] ?? 0)}-on áll.`, tone: 0 }); (n.effect as Record<string, unknown>).topParty = id; } else if (!h) (n.effect as Record<string, unknown>).topParty = id; }
  // éves összegzés
  if (t.m === 1 && k > 11) news(w, { topic: 'economy', w: 0.5, title: say(n, r, [`Mérleg: ilyen volt ${t.y - 1} számokban`, `${t.y - 1} a statisztikák tükrében`]), body: `A gazdaság ${pct(at('real') / at('real', 12) - 1)}-kal, a reálbér ${pct(at('wage') / at('wage', 12) - 1)}-kal változott. Az éves infláció ${pct(e.infl)}, a munkanélküliség ${pct(e.unemp)}, az adósság a GDP ${pct(e.debt, 0)}-a. A népesség ${num(w.countries[w.focus].demo.pop * 1000)} ezer fő.`, tone: 0, data: { issue: 'living' as IssueId, year: t.y - 1 } });
  void rag; void fmtDate;
}
