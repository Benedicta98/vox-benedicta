/**
 * Hírszöveg az adásba. A szimuláció hírei tényezőket és mutatókat sorolnak fel („elkötelezettsége 78/100”); élőszóban ez olvashatatlan.
 * Innen rövid, kimondható mondatok jönnek ki, amelyek csak azt állítják, ami a hírben is áll; a kihagyott számok az ábrára kerülnek.
 */
import { cap } from '../i18n/hungarian.ts';
import type { News } from '../world/types.ts';
import type { Gfx } from './rundown.ts';

/** idézőjel és a hírlista jelölése nélkül */
export const plain = (t: string): string => t.replace(/[„”]/g, '').replace(/\s*\(Szimulált esemény\.\)\s*/g, ' ').trim();
/** zárójelen kívüli elválasztó mentén darabol */
export function pieces(s: string, sep: ';' | ','): string[] { const o: string[] = []; let d = 0, c = ''; for (let i = 0; i < s.length; i++) { const ch = s[i]; if (ch === '(') d++; if (ch === ')') d = Math.max(0, d - 1); if (ch === sep && !d && !(sep === ',' && /\d/.test(s[i - 1] ?? '') && /\d/.test(s[i + 1] ?? ''))) { o.push(c.trim()); c = ''; } else c += ch; } if (c.trim()) o.push(c.trim()); return o; }
const SCORE = /\d+(?:,\d+)?\/100/, IDX = /\b\d,\d\d\b/;
/** „megnevezés (pártok): terület −35, másik terület +4 pont” → megnevezés és a változások */
function delta(s: string): [string, [string, number][]] | null {
  const m = /^(.*?)(?:\s*\([^()]*\))?:\s*(\p{L}.*?[+−-]\d+)(?: pont)?$/u.exec(s); if (!m) return null;
  const l = [...m[2].matchAll(/(?:^|, )(\p{L}[\p{L} ,]*?) ([+−-])(\d+)(?=, |$)/gu)]; return l.length && l.reduce((a, q) => a + q[0].length, 0) >= m[2].length - 1 ? [m[1].trim(), l.map((q) => [cap(q[1]), (q[2] === '+' ? 1 : -1) * +q[3]])] : null;
}
/** birtokos szerkezet vagy visszautalás, amely a birtokosa nélkül nem mond semmit („súlya 20%”: mié?) */
const ORPHAN = /^(súlya|(a )?mandátumaránya|együttes (súlyuk|mandátumarányuk)|irányvonala|hűsége|támogatottsága|egysége|ami |amely )/;
/** puszta megnevezés az érték nélkül: nem ok, mert nem derül ki belőle, hogy alacsony vagy magas volt-e („elégedettség”, „a kormány megítélése”, „Belügyminisztérium”) */
const BARE = /^(?:az? )?(?:elégedettség|stabilitás|válságmutató|intézményi bizalom|intézményi ellenállás|tiltakozó mozgósítás mértéke|kormány megítélése|ország elégedettsége|.*minisztérium|.* (?:szárny|áramlat))$/i;
/** a megnevezést közvetlenül a mérőszáma követi („az irányvonal elmozdulása: 50/100 → 41/100”): a szám nélkül csak a címke maradna */
const TAGGED = /^[^:]+:\s*[+−-]?(?:\d+(?:,\d+)?\/100|\d,\d\d\b)/;
/** egy tényező kimondható alakja; üres, ha csak számot közöl, vagy a szám nélkül nem maradna önmagában érthető állítás */
export function sayClause(s: string): string {
  const d = delta(s); if (d) return /^eddig/.test(d[0]) ? `${d[0]}: ${d[1].map((x) => x[0].toLowerCase()).join('; ')}` : d[0]; if (ORPHAN.test(s) || /ütemének|^\d+ éves$|[+−]0 ponttal változott/.test(s)) return '';
  let t = s.replace(/ → /g, ' után '); for (let i = 0; i < 3; i++) t = t.replace(/\s*\([^()]*\)/g, ''); t = t.trim();
  const numeric = (x: string): boolean => SCORE.test(x) || IDX.test(x); if (!numeric(t)) return t !== s.trim() && BARE.test(t) ? '' : t;
  if (TAGGED.test(t)) return '';
  const keep: string[] = [];
  for (const q of t.split(/:\s+/)) {
    const p = pieces(q, ','); if (!p.length || numeric(p[0])) continue; // az első tag a szakasz alanya: ha a mérőszámával együtt kimarad, a folytatása („súlya 23%”, „irányvonala középutas”) gazdátlan
    keep.push(p.filter((x, i) => !i || !numeric(x)).join(', '));
  }
  const o = keep.join(': ').trim(); return ORPHAN.test(o) || BARE.test(o) || / közül a leg\S+$/.test(o) ? '' : o;
}
const LABEL: [RegExp, string][] = [[/elkötelezett/, 'Elkötelezettség a hatalmi korlátok iránt'], [/korlátok átlagos szintje|intézmények átlagos szintje/, 'A korlátok átlagos szintje'], [/is beéri/, 'Ennyivel is beéri'], [/terület mostani szintje/, 'A terület mostani szintje'], [/ellenállás|megakasztotta/, 'Az intézmények ellenállása'], [/szorítása/, 'A vezetés szorítása'], [/mozgósítás/, 'Tiltakozó mozgósítás'], [/választások tisztasága/, 'A választások tisztasága'], [/ellenzéki/, 'Az ellenzék jogai'], [/személyhez köt/, 'Személyhez kötött hatalom'], [/elégedett?/, 'Elégedettség'], [/stabilitás/, 'Stabilitás'], [/bizalom/, 'Intézményi bizalom'], [/ellensúly/, 'Fékek és ellensúlyok'], [/hűsége/, 'A hatalmi tömbök hűsége'], [/válság/, 'Válságmutató'], [/sajtó/, 'Sajtószabadság'], [/egység/, 'A párt egysége']];
/** a hírben közölt 0–100-as mutatók, névvel */
export function scores(body: string): [string, number][] {
  const o: [string, number][] = [], had = new Set<string>(); for (const c of body.split(/; |\. |: /)) for (const m of c.matchAll(/(\d+)\/100/g)) { const q = c.slice(0, m.index + m[0].length + 12).split(/, (?=\D)/).find((x) => x.includes(m[0])) ?? c, hit = LABEL.find(([re]) => re.test(q)) ?? LABEL.find(([re]) => re.test(c)); if (!hit || had.has(hit[1])) continue; had.add(hit[1]); o.push([hit[1], +m[1]]); } return o;
}
/** a hírben felsorolt változások pontban: [az ok, [terület, változás][]] */
export function changes(body: string): [string, [string, number][]] | null { for (const c of body.replace(/^Okok: /, '').split(/\.? Következmények: /).flatMap((p) => pieces(p.replace(/\.$/, ''), ';'))) { const d = delta(c); if (d && d[1].length > 1) return d; } return null; }

/** Rövid hírszöveg és a hozzá tartozó ábra. `k`: legfeljebb ennyi mondat a nem tényezőkre bontott hírből. */
export function brief(x: Pick<News, 'title' | 'body'>, k = 2): { text: string; g?: Gfx } {
  const title = plain(x.title), body = plain(x.body), m = /^Okok: (.+?)\.?(?: Következmények: (.+?)\.?)?$/s.exec(body), ch = changes(body), sc = scores(body);
  const eu = /(\d+) tagállam igennel, (\d+) nemmel szavazott, (\d+) tartózkodott/.exec(body);
  const g: Gfx | undefined = eu ? { k: 'bars', title, rows: [['Igen', '#00a888', +eu[1]], ['Nem', '#e76624', +eu[2]], ['Tartózkodott', '#8b867d', +eu[3]]], unit: 'pont', note: 'tagállamok szavazata a Tanácsban' } : ch ? { k: 'bars', title, rows: ch[1].map(([a, v]) => [a, v < 0 ? '#e76624' : '#338ced', v]), unit: 'pont', note: `${cap(ch[0])}: a mutatók változása pontban` } : sc.length > 1 ? { k: 'bars', title, rows: sc.slice(0, 5).map(([a, v]) => [a, '#8fa3bd', v]), unit: 'pont', max: 100, note: 'a modell mutatói, 0 és 100 között' } : undefined;
  if (!m) return { text: `${title}. ${body.split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÖŐÚÜŰ])/).slice(0, k).map((s) => s.replace(/\s*\([^()]*\/100[^()]*\)/g, '')).filter((s) => !SCORE.test(s)).join(' ')}`.trim(), g };
  const said = (l: string[]): string[] => l.map(sayClause).filter((q) => q.length > 3), raw = pieces(m[1], ';'), then = said(pieces(m[2] ?? '', ';')), two = then[1] && then[0].length + then[1].length < 110 ? `; ${then[1]}` : '';
  /* „Elakadt …”: a felsorolás eleje azt mondja meg, miért próbálkoztak, és csak az utolsó tétel azt, hogy mi akasztotta meg (polity/contest.ts: why: [...why, cause]) */
  /* népszavazásnál a tárolt lista ugyanaz, akár átment a kérdés, akár nem (polity/constitution.ts): tényezők, nem a döntés oka */
  const stuck = /^Elakadt /.test(title), lead = /népszavazáson/.test(title) ? 'A szavazásra hatott' : 'Az ok', why = said(stuck ? raw.slice(-1) : raw), goal = stuck ? said(raw.slice(0, -1))[0] : undefined;
  return { text: [`${title}.`, why[0] ? `${lead}: ${why[0]}.` : '', why[1] && why[1].length < 110 ? `Közrejátszott: ${why[1]}.` : '', goal ? `A kezdeményezés háttere: ${goal}.` : '', then[0] ? `A következmény: ${then[0]}${two}.` : ''].filter(Boolean).join(' '), g };
}
/** krónikai ok kimondható alakja: zárójelek, mértékek és mutatószámok nélkül; üres, ha csak mutatót közölt */
export function sayWhy(s: string): string { return pieces(s, ';').map(sayClause).filter(Boolean)[0]?.replace(/: a sajtóban felmerült gyanú.*$/, '').trim() ?? ''; }
