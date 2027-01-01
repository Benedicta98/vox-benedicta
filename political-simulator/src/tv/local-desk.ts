/**
 * Az önkormányzati választás éjszakája a Meridiánon. A műsorvezető minden mondata és a mellé kerülő grafika
 * ugyanabból a pillanatfelvételből készül (src/local/night.ts), ezért a kettő mindig ugyanazt az állást mutatja.
 * A műsor szimulált választásról szól: a megszólalók a csatorna kitalált munkatársai, politikus nem beszél benne.
 */
import { residualId } from '../world/residual.ts';
import type { ElectionRecord, World } from '../world/types.ts';
import { cap, num, pct, theW, TheW } from '../i18n/hungarian.ts';
import { ymd } from '../core/calendar.ts';
import { party } from '../game/context.ts';
import { COUNTIES, MAZ, ROWS } from '../local/data.ts';
import { capitalRule } from '../local/rules.ts';
import { LocalNight, type NightView, type Race } from '../local/night.ts';
import { baseDoc, blocColor, blocName, docTurnout } from '../local/sim.ts';
import { type Bar, type Cast, type Desk, type Gfx, hosts, type Line, penOf, type Program, tickerOf } from './rundown.ts';
import type { Pen } from './talk.ts';

export const LOCAL_SHOW = 'Az önkormányzati választás éjszakája';
const sorted = (o: Record<string, number>): [string, number][] => Object.entries(o).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));

export class LocalDesk implements Desk {
  readonly local = true; prog: Program; readonly N: LocalNight;
  private w: World; private e: ElectionRecord; private pen: Pen; private said = new Set<string>(); private turn = 0; private cities = 0; private watched = 0; private countySaid = 0;
  constructor(w: World, e: ElectionRecord, o: { /** hamis: valós személy neve nem hangzik el */ real?: boolean } = {}) {
    this.w = w; this.e = e; this.pen = penOf(w, 'local' + e.id); this.N = new LocalNight(w, e); this.N.real = o.real !== false; const H = hosts(w);
    this.prog = { id: 'el-' + e.id, kind: 'election', title: `${LOCAL_SHOW} ${ymd(e.day).y}`, day: e.day, set: 'news', cast: [H.anchor, H.analyst], lines: [], ticker: tickerOf(w, 9, e.day), election: e.id, dur: 330, refs: w.nation.news.filter((q) => q.data?.election === e.id).map((q) => q.id) };
  }
  state(t: number): NightView { return this.N.view(t); }
  /** politikus nem szólal meg a műsorban */
  winner(): Cast | null { return null; }

  private nm = (b: string): string => blocName(this.w.nation, b);
  private col = (b: string): string => blocColor(this.w.nation, b);
  /** felsorolásban: „független 2 415, Fidesz–KDNP 605” */
  private tl = (b: string): string => (b === 'FUGG' ? 'független' : b === 'CIV' ? 'helyi szervezet' : this.nm(b));
  /** jelöltre: „a Tisza jelöltje”, „független jelölt” */
  private cand = (b: string): string => (b === 'FUGG' ? 'független jelölt' : b === 'CIV' ? 'helyi szervezet jelöltje' : `${theW(this.nm(b))} jelöltje`);
  private tally = (o: Record<string, number> | [string, number][], k = 4): string => (Array.isArray(o) ? o : sorted(o)).slice(0, k).map(([b, v]) => `${this.tl(b)} ${num(v)}`).join(', ');
  private rows = (o: Record<string, number> | [string, number][], k = 6): Bar[] => (Array.isArray(o) ? o : sorted(o)).slice(0, k).map(([b, v]): Bar => [this.nm(b), this.col(b), v]);
  private stamp = (S: NightView): string => `feldolgozottság ${pct(S.counted, 1)} · szimuláció`;
  /** a vármegyék térképe: ahol a közgyűlés összetétele végleges, ott a legnagyobb frakció színe */
  private countyMap(S: NightView, title: string): { g: Gfx; lead: Record<string, number>; tied: number } {
    const n = this.w.nation, fill: Record<string, string> = {}, lead: Record<string, number> = {}, TIE = '#b9bcc4'; let tied = 0;
    // holtverseny: ha az első két frakció ugyanannyi helyet szerzett, a vármegye egyiké sem
    for (const c of S.counties) if (c.final && c.seats[0]) { const b = c.seats[0][0], tie = !!c.seats[1] && c.seats[1][1] === c.seats[0][1]; if (tie) tied++; else lead[b] = (lead[b] ?? 0) + 1; for (const q of n.cons) if (q.region === 'HU-' + MAZ[c.m]) fill[q.id] = tie ? TIE : this.col(b); }
    return { g: { k: 'map', title, fill, legend: [...sorted(lead).map(([b, k]): [string, string, number] => [`${this.nm(b)} · ${k}`, this.col(b), k]), ...(tied ? [[`Holtverseny az élen · ${tied}`, TIE, tied] as [string, string, number]] : [])], note: this.stamp(S) }, lead, tied };
  }
  /** a vármegyetérkép mondata: ugyanazokból a számokból, mint a jelmagyarázat */
  private leadText(M: { lead: Record<string, number>; tied: number }): string { const a = sorted(M.lead).map(([b, k]) => `${k} vármegyében ${theW(this.nm(b))}`).join(', '); return a ? `A legnagyobb frakció ${a}${M.tied ? `; ${M.tied} vármegyében holtverseny alakult ki az élen` : ''}.` : `${cap(num(M.tied))} vármegyében holtverseny alakult ki az élen.`; }
  /** egy nagyobb település eldőlt polgármester-választása: mondat és grafika ugyanabból az állásból */
  private cityLine(i: number, R: Race, who: number, S: NightView, lead: string): Line {
    const N = this.N, r = ROWS[i], b = R.c[0][0], x = R.c[0][1], fin = R.p >= 0.9995, name = N.name(i), kept = N.kept(i), flip = N.isFlip(i), prev = N.prev(i);
    const res = fin ? `a szavazatok ${num(x / 10, 1)} százalékával` : `${pct(R.p, 0)}-os helyi feldolgozottságnál ${num(x / 10, 1)} százalékon áll, az előnye behozhatatlan`;
    // a hivatalban maradt valós személyt a műsor csak akkor nevezi meg, ha adat igazolja, hogy a játék kezdőnapján is ő volt a polgármester
    const named = N.named(i), shown = named ? name : 'a hivatalban lévő polgármester';
    const what = kept ? `${named ? `${name} marad a polgármester` : 'marad a hivatalban lévő polgármester'}, ${this.cand(b)}, ${res}.` : `${prev ? 'az új polgármester' : 'a megválasztott polgármester'} ${name}, ${this.cand(b)}, ${res}.${flip ? ` Fordulat: eddig ${prev === 'FUGG' ? 'független polgármester' : prev === 'CIV' ? 'helyi szervezet polgármestere' : `${theW(this.nm(prev))} polgármestere`} vezette a települést${N.lost(i) ? ', aki most alulmaradt' : ''}.` : N.lost(i) ? ' A hivatalban lévő polgármester alulmaradt.' : ''}`;
    return { who, text: `${lead} ${r.n}: ${what}`, g: { k: 'cards', title: `${r.n} · polgármester-választás`, rows: [[fin ? 'Megválasztva' : 'Vezet, eldőlt', shown, `${this.nm(b)} · ${num(x / 10, 1)}%`], ...(R.c[1] ? [['Második', this.nm(R.c[1][0]), `${num(R.c[1][1] / 10, 1)}%`] as [string, string, string]] : []), [kept ? 'A polgármester marad' : flip ? `Fordulat · eddig: ${this.nm(prev)}` : prev ? 'Új polgármester' : 'Megválasztott polgármester', fin ? 'végeredmény' : `helyi feldolgozottság ${pct(R.p, 0)}`, 'szimuláció']] }, full: true };
  }

  /** a főpolgármester-választás eldőlt: mondat és grafika ugyanabból az állásból */
  private capLine(C: NonNullable<NightView['capital']>, bars: Gfx): Line {
    const N = this.N, st = N.st;
    return { who: 0, text: `Megvan Budapest! ${!N.capNamed ? 'Marad a hivatalban lévő főpolgármester' : N.capKept ? `${st.capital!.name} marad a főpolgármester` : `${N.capPrev ? 'Az új' : 'A megválasztott'} főpolgármester ${st.capital!.name}`}, ${this.cand(C.c[0][0])}. ${C.p >= 0.9995 ? `A szavazatok ${num(C.c[0][1] / 10, 1)} százalékát kapta.` : `${pct(C.p, 0)}-os budapesti feldolgozottságnál ${num(C.c[0][1] / 10, 1)} százalékon áll, az előnye behozhatatlan.`}${C.c[1] ? ` A második ${this.cand(C.c[1][0])} ${num(C.c[1][1] / 10, 1)} százalékkal.` : ''}${!N.capKept && N.capLost ? ' A hivatalban lévő főpolgármester alulmaradt.' : ''}`, g: bars, full: true };
  }

  /** a következő mondat a t ∈ [0,1] állapotban; null = az adás véget ért */
  next(t: number): Line | null {
    const { w, e, pen, N } = this, n = w.nation; if (!N.ok) return null;
    const S = N.view(t), c = S.counted, st = N.st, year = ymd(e.day).y, once = (k: string): boolean => (this.said.has(k) ? false : (this.said.add(k), true)), who = this.turn++ % 3 === 2 ? 1 : 0, rule = capitalRule(e.day), C = S.capital;
    const mjv = (i: number): boolean => ROWS[i].k === 2, countySeats = COUNTIES.filter((q) => q.m !== '01').reduce((a, q) => a + ((st.counties[q.m] ?? []).reduce((x, y) => x + y[1], 0) || q.s), 0);
    if (once('open')) return { who: 0, text: pen.pick(['Jó estét kívánok! Bezártak a szavazókörök. Az önkormányzati választás éjszakáját látják: polgármesterekről, képviselő-testületekről, a vármegyei közgyűlésekről és a főváros vezetéséről döntöttek ma a választók.', 'Este hét óra, lezárultak az urnák. Üdvözlöm nézőinket az önkormányzati választás éjszakáján! Ma este a települések, a vármegyék és a főváros vezetése a tét.']), g: { k: 'title', title: `Önkormányzati választás ${year}`, sub: 'szimulált választás' } };
    if (once('turnout')) { const old = st.log.length > 1 ? st.log[st.log.length - 2] : null, B = baseDoc(w), was = old ? old.turnout : B ? docTurnout(B.year) : null, wy = old ? ymd(old.day).y : B?.year ?? 0; return { who: 0, text: `A részvétel ${pct(e.turnout)}.${was !== null ? ` ${Math.abs(e.turnout - was) < 0.005 ? `Ez megegyezik a ${wy}-${wy % 10 === 4 || wy % 10 === 9 ? 'es' : 'as'} aránnyal.` : `Ez ${num(Math.abs(e.turnout - was) * 100, 1)} százalékponttal ${e.turnout > was ? 'több' : 'kevesebb'}, mint ${wy}-ben.`}` : ''}`, g: { k: 'cards', title: 'Részvétel', rows: [['Most', pct(e.turnout), 'a választásra jogosultak aránya · szimuláció'], ...(was !== null ? [[String(wy), pct(was), old ? 'szimuláció' : 'a hivatalos eredményből számítva (NVI)'] as [string, string, string]] : [])] } }; }
    if (c < 0.1 && once('stakes')) return { who: 0, text: `Miről szól ez az este? ${num(S.total)} településen és fővárosi kerületben választottak polgármestert és képviselő-testületet. Eldől a tizenkilenc vármegyei közgyűlés összetétele, Budapesten pedig a főpolgármester személye és a Fővárosi Közgyűlés.`, g: { k: 'cards', title: 'Miről döntöttek?', rows: [['Polgármester és testület', `${num(S.total)} település és kerület`, ''], ['Vármegyei közgyűlés', '19', `${num(countySeats)} hely`], ['Budapest', 'főpolgármester és közgyűlés', rule === 'list' ? '32 listás hely' : 'a kerületi polgármesterekkel']] } };
    if (c < 0.15 && once('early')) return { who: 1, to: 0, text: 'Az első eredmények a kis községekből érkeznek, ahol csak néhány száz szavazatot kell megszámolni. Ezeken a településeken többnyire független jelöltek indulnak, ezért az este elején a függetlenek aránya magas lesz. A városok és a főváros eredménye később jön.', g: { k: 'cards', title: 'A számlálás menete', rows: [['Először', 'kis települések', 'néhány száz szavazat'], ['Később', 'városok és vármegyék', ''], ['A végén', 'megyei jogú városok, Budapest', '']] } };

    // a végeredmény csak akkor hangzik el, amikor a számlálás is a végére ért
    if (S.done >= S.total && S.counted >= 0.9995 && (!C || C.p >= 0.9995) && S.counties.every((q) => q.final)) {
      const L = e.local, mayors = S.mayors, fugg = mayors.FUGG ?? 0;
      if (once('final')) return { who: 0, text: `Megvan a végeredmény. Az ország ${num(S.total)} polgármesteri székének megoszlása: ${this.tally(mayors, 4)}.${L?.flips ? ` ${cap(num(L.flips))} településen más szervezet jelöltje nyert, mint legutóbb.` : ''}`, g: { k: 'bars', title: 'Polgármesterek · végeredmény', rows: this.rows(mayors), unit: 'mandátum', note: `${num(S.done)} település és kerület · szimuláció` }, full: true };
      if (once('final2')) { const gov = new Set(n.government?.parties ?? []), g = Object.entries(S.towns).filter(([b]) => gov.has(b)).reduce((a, x) => a + x[1], 0); return { who: 1, to: 0, text: `A tízezer lakosnál nagyobb településeken és a fővárosi kerületekben, összesen ${S.townsTotal} helyen ez a megoszlás: ${this.tally(S.towns, 4)}. ${gov.size ? `A kormánypártok jelöltjei ${g} nagyobb települést vezetnek.` : ''}${S.flips.length ? ` ${S.flips.length} helyen nyert más szervezet jelöltje, mint legutóbb.` : ''}`, g: { k: 'bars', title: 'Nagyobb települések és kerületek · végeredmény', rows: this.rows(S.towns), unit: 'mandátum', note: `${S.townsTotal} település és kerület · szimuláció` }, full: true }; }
      // szoros versenynél a főpolgármester-választás csak a számlálás végén dől el: az eredménye ilyenkor a záró blokkban hangzik el
      if (C && st.capital && once('capcall')) return this.capLine(C, { k: 'bars', title: 'Főpolgármester-választás', rows: C.c.map(([b, x]): Bar => [this.nm(b), this.col(b), x / 1000]), unit: '%', note: `budapesti feldolgozottság ${pct(C.p, 0)} · szimuláció` });
      if (C && st.capital && once('final3')) { const seats = C.seats ?? [], sum = seats.reduce((a, x) => a + x[1], 0); return { who: 0, text: `Budapest: ${N.capNamed ? `${st.capital.name} ${N.capKept ? 'marad a főpolgármester' : N.capPrev ? 'az új főpolgármester' : 'a megválasztott főpolgármester'}` : 'marad a hivatalban lévő főpolgármester'}, ${this.cand(st.capital.bloc)}, a szavazatok ${num(C.c[0][1] / 10, 1)} százalékával. A Fővárosi Közgyűlés ${rule === 'list' ? '32 listás helye' : 'helyei'}: ${this.tally(seats, 5)}.`, g: { k: 'seats', title: 'Fővárosi Közgyűlés · végeredmény', rows: seats.map(([b, k]) => [this.nm(b), this.col(b), k]), total: sum, maj: Math.floor((sum + 1) / 2) + 1, note: 'a főpolgármester a közgyűlés tagja · szimuláció' }, full: true }; }
      if (once('final4')) { const M = this.countyMap(S, 'Vármegyei közgyűlések · a legnagyobb frakció'); return { who: 1, to: 0, text: `A tizenkilenc vármegyei közgyűlés összetétele végleges. ${this.leadText(M)} A közgyűlési helyek megoszlása országosan: ${this.tally(L?.county ?? {}, 4)}.`, g: M.g, full: true }; }
      if (S.total && once('final5')) return { who: 1, to: 0, text: `Egy tanulság minden önkormányzati választás után ugyanaz: a települések ${pct(fugg / S.total, 0)}-át független polgármester vezeti. A kis településeken a helyi politika személyekről szól, a pártok versenye a városokban és a vármegyékben dől el.`, g: { k: 'cards', title: 'Független polgármesterek', rows: [['Független', num(fugg), `${pct(fugg / S.total, 0)} · szimuláció`], ['Jelölő szervezettel', num(S.total - fugg), '']] } };
      if (once('bye')) return { who: 0, text: 'Köszönjük, hogy velünk tartottak. A települések, a vármegyék és a főváros eredményeit holnapi műsorainkban részletesen elemezzük. Jó éjszakát!', g: { k: 'title', title: `Önkormányzati választás ${year}`, sub: 'végeredmény · szimuláció' } }; return null;
    }

    const opts: { k: string; v: number; f: () => Line }[] = [];
    // polgármesterek: az eldőlt székek számának minden hatodánál
    const ds = S.total ? Math.floor((S.done / S.total) * 6) : 0; if (ds >= 1) opts.push({ k: 'cnt' + ds, v: 1.2 + ds * 0.02, f: () => ({ who, text: `${pen.pick(['Frissült az állás.', 'Új adatokat kaptunk.', 'Itt tartunk most.'])} A ${num(S.total)} polgármesteri székből ${num(S.done)} sorsa dőlt el: ${this.tally(S.mayors, 4)}. A szavazatok ${pct(c, 0)}-át számolták meg eddig.`, g: { k: 'bars', title: 'Megválasztott polgármesterek', rows: this.rows(S.mayors), unit: 'mandátum', note: `${num(S.done)} / ${num(S.total)} település · ${this.stamp(S)}` }, full: true }) });
    // megyei jogú városok: eldőlt versenyek
    const big = S.called.filter((i) => mjv(i) && !this.said.has('city' + i)); if (big.length) { const i = big.find((q) => N.isFlip(q)) ?? big[0], R = N.race(i, t); opts.push({ k: 'city' + i, v: (N.isFlip(i) ? 1.9 : 1.5) - 0.045 * this.cities, f: () => { this.cities++; return this.cityLine(i, R, who, S, pen.pick(['Megvan az eredmény egy megyei jogú városban.', 'Eldőlt egy nagyváros sorsa.', 'Újabb megyei jogú város.', 'Megyei jogú városból jött eredmény.'])); } }); }
    // nyitott verseny egy megyei jogú városban
    const open = N.mixed.filter((i) => mjv(i) && !S.called.includes(i)).map((i) => N.race(i, t)).filter((R) => R.p > 0.35 && R.c.length > 1 && !this.said.has('tight' + R.i)).sort((a, b) => (a.c[0][1] - a.c[1][1]) - (b.c[0][1] - b.c[1][1]))[0];
    if (open) opts.push({ k: 'tight' + open.i, v: 1.15 - 0.2 * this.watched, f: () => { this.watched++; return { who, text: `Nyitott a verseny itt: ${ROWS[open.i].n}. ${pct(open.p, 0)}-os helyi feldolgozottságnál ${this.cand(open.c[0][0])} ${num(open.c[0][1] / 10, 1)}, ${this.cand(open.c[1][0])} ${num(open.c[1][1] / 10, 1)} százalékon áll.`, g: { k: 'bars', title: `${ROWS[open.i].n} · részeredmény`, rows: open.c.map(([b, x]): Bar => [this.nm(b), this.col(b), x / 1000]), unit: '%', note: `helyi feldolgozottság ${pct(open.p, 0)} · szimuláció` }, full: true }; } });
    // Budapest
    if (C) {
      const ks = Math.floor(C.p * 3), bars: Gfx = { k: 'bars', title: C.called ? 'Főpolgármester-választás' : 'Főpolgármester-választás · részeredmény', rows: C.c.map(([b, x]): Bar => [this.nm(b), this.col(b), x / 1000]), unit: '%', note: `budapesti feldolgozottság ${pct(C.p, 0)} · szimuláció` };
      if (C.called) opts.push({ k: 'capcall', v: 5, f: () => this.capLine(C, bars) });
      else if (ks >= 1 && C.c.length > 1) opts.push({ k: 'cap' + ks, v: 1.6, f: () => ({ who, text: `Budapest, főpolgármester-választás: a fővárosi szavazatok ${pct(C.p, 0)}-ának megszámlálása után ${C.c.slice(0, 3).map(([b, x]) => `${this.cand(b)} ${num(x / 10, 1)}`).join(', ')} százalékon áll. ${C.c[0][1] - C.c[1][1] < 40 ? 'Ez még bármerre eldőlhet.' : 'A különbség egyelőre számottevő.'}`, g: bars, full: true }) });
      const ps = Math.floor(C.p * 2); if (C.seats && rule === 'list' && ps >= 1 && C.p < 0.9995) opts.push({ k: 'capseat' + ps, v: 1.1, f: () => { const sum = C.seats!.reduce((a, x) => a + x[1], 0); return { who: 1, to: 0, text: `A Fővárosi Közgyűlés 32 listás helyéből a jelenlegi állás szerint ennyi jutna a listáknak: ${this.tally(C.seats!, 5)}. A budapesti szavazatok ${pct(C.p, 0)}-ánál tartunk, ez még változhat.`, g: { k: 'seats', title: 'Fővárosi Közgyűlés · jelenlegi állás', rows: C.seats!.map(([b, k]) => [this.nm(b), this.col(b), k]), total: sum, maj: Math.floor((sum + 1) / 2) + 1, note: `budapesti feldolgozottság ${pct(C.p, 0)} · szimuláció` }, full: true }; } });
      const dk = S.districtsDone >= S.districtsTotal ? 3 : S.districtsDone >= 16 ? 2 : S.districtsDone >= 8 ? 1 : 0; if (dk) opts.push({ k: 'dist' + dk, v: 1.4, f: () => ({ who, text: `A ${S.districtsTotal} fővárosi kerületből ${S.districtsDone === S.districtsTotal ? 'mindegyikben' : `${S.districtsDone} kerületben`} eldőlt a polgármesteri szék sorsa: ${this.tally(S.districts, 4)}.`, g: { k: 'bars', title: 'Kerületi polgármesterek · Budapest', rows: this.rows(S.districts), unit: 'mandátum', note: `${S.districtsDone} / ${S.districtsTotal} kerület · ${this.stamp(S)}` }, full: true }) });
    }
    // vármegyei közgyűlések: az első néhány külön, utána térképen
    const fin = S.counties.filter((q) => q.final), fresh = fin.find((q) => !this.said.has('cty' + q.m));
    if (fresh && this.countySaid < 3) opts.push({ k: 'cty' + fresh.m, v: 1.45 - 0.12 * this.countySaid, f: () => { const first = this.countySaid++ === 0, top = fresh.seats[0], maj = Math.floor(fresh.size / 2) + 1; return { who, text: `${first ? 'Megvan az első vármegyei közgyűlés.' : pen.pick(['Újabb vármegye végzett.', 'Végleges egy újabb közgyűlés összetétele.', 'Megérkezett egy újabb vármegye eredménye.'])} ${fresh.name}: ${this.tally(fresh.seats, 5)} hely a ${fresh.size}-ből. ${top && top[1] >= maj ? `${TheW(this.nm(top[0]))} egyedül is többségben van.` : 'Egyik lista sem szerzett többséget.'}`, g: { k: 'seats', title: `${fresh.name} közgyűlése`, rows: fresh.seats.map(([b, k]) => [this.nm(b), this.col(b), k]), total: fresh.size, maj, note: 'végeredmény · szimuláció' }, full: true }; } });
    const cs = fin.length >= 19 ? 3 : fin.length >= 12 ? 2 : fin.length >= 6 ? 1 : 0; if (cs) opts.push({ k: 'ctymap' + cs, v: 1.55, f: () => { const M = this.countyMap(S, 'Vármegyei közgyűlések · a legnagyobb frakció'); return { who, text: `A tizenkilenc vármegyei közgyűlésből ${fin.length === 19 ? 'mindegyik' : fin.length} összetétele végleges. ${this.leadText(M)}`, g: M.g, full: true }; } });
    const cp = S.counties.filter((q) => q.p > 0), avg = cp.reduce((a, q) => a + q.p, 0) / 19; if (avg > 0.5 && fin.length < 19) opts.push({ k: 'ctyproj', v: 1.0, f: () => { const sum: Record<string, number> = {}; for (const q of cp) for (const [b, k] of q.seats) sum[b] = (sum[b] ?? 0) + k; return { who: 1, to: 0, text: `A vármegyei listák jelenlegi állása szerint a ${num(countySeats)} közgyűlési helyből ennyi jutna: ${this.tally(sum, 4)}. ${19 - fin.length} vármegyében még számolnak, ez változhat.`, g: { k: 'bars', title: 'Vármegyei közgyűlési helyek · jelenlegi állás', rows: this.rows(sum), unit: 'mandátum', note: `${fin.length} / 19 vármegye végleges · ${this.stamp(S)}` }, full: true }; } });
    // gazdát cserélt székek a nagyobb településeken
    const fs = Math.floor(S.flips.length / 8); if (fs >= 1) opts.push({ k: 'flip' + fs, v: 1.3, f: () => { const l = S.flips.slice(-3).reverse(); return { who, text: `Eddig ${S.flips.length} nagyobb településen nyert más szervezet jelöltje, mint legutóbb. A legfrissebbek: ${l.map((i) => ROWS[i].n).join(', ')}.`, g: { k: 'cards', title: 'Gazdát cserélt polgármesteri székek', rows: l.map((i): [string, string, string] => [ROWS[i].n, this.nm(st.mayor[i]), `eddig: ${this.nm(N.prev(i))}`]) }, full: true }; } });
    const o = opts.filter((x) => !this.said.has(x.k)).sort((a, b) => b.v - a.v)[0]; if (o) { this.said.add(o.k); return o.f(); }
    return this.filler(S);
  }

  /** Kitöltő, de valós tartalom, amíg nincs új részeredmény: szabályok, előzmények, országos helyzet. */
  private filler(S: NightView): Line {
    const { w, e, pen, N } = this, n = w.nation, who = this.turn % 3 === 2 ? 1 : 0, rule = capitalRule(e.day), L: { k: string; f: () => Line }[] = [], cards = (title: string, rows: [string, string, string][]): Gfx => ({ k: 'cards', title, rows });
    L.push({ k: 'r1', f: () => ({ who: 1, to: 0, text: 'Röviden a szabályokról. A tízezer lakosnál kisebb településeken egyéni listáról választanak: a legtöbb szavazatot kapott jelöltek kerülnek a testületbe. A nagyobb településeken egyéni választókerületek vannak, a vesztes jelöltekre adott szavazatok pedig kompenzációs listán hasznosulnak.', g: cards('Képviselő-testületek', [['Tízezer lakosig', 'egyéni lista', 'a legtöbb szavazat nyer'], ['Tízezer lakos fölött', 'kerületek és kompenzációs lista', 'vegyes rendszer']]) }) });
    L.push({ k: 'r2', f: () => ({ who: 1, to: 0, text: `A vármegyei közgyűlésekbe listára lehet szavazni, öt százalék a bejutási küszöb. A megyei jogú városok lakói nem szavaznak a vármegyei listára. ${rule === 'list' ? 'A Fővárosi Közgyűlés 32 tagját listán választják, a főpolgármester a harmincharmadik tag.' : 'A Fővárosi Közgyűlés tagjai a főpolgármester, a huszonhárom kerületi polgármester és kilenc kompenzációs listás képviselő.'}`, g: cards('Vármegye és főváros', [['Vármegyei közgyűlés', 'lista, 5 százalékos küszöb', ''], ['Fővárosi Közgyűlés', rule === 'list' ? '32 listás hely és a főpolgármester' : 'kerületi polgármesterek és 9 listás hely', '']]) }) });
    const old = N.st.log.length > 1 ? N.st.log[N.st.log.length - 2] : null; if (old) L.push({ k: 'last', f: () => ({ who, text: `Idézzük fel az előzményt. ${ymd(old.day).y}-ben a polgármesteri székek megoszlása ez volt: ${this.tally(old.mayors, 4)}.`, g: { k: 'bars', title: `Polgármesterek, ${ymd(old.day).y}`, rows: this.rows(old.mayors), unit: 'mandátum', note: 'szimuláció' } }) });
    const poll = [...n.polls].reverse().find((q) => q.day < e.day); if (poll) L.push({ k: 'poll', f: () => { const o = Object.entries(poll.shares).filter(([p]) => !residualId(n.parties, p)).sort((a, b) => b[1] - a[1]); return { who, text: `Az országos erőviszonyokról a legutóbbi felmérés, a ${poll.house} kutatása ezt mutatta: ${o.slice(0, 3).map(([p, v]) => `${party(n, p)?.short ?? p} ${pct(v, 0)}`).join(', ')}. Az önkormányzati választáson a helyi beágyazottság ettől jelentősen eltérítheti az eredményt.`, g: { k: 'bars', title: 'Országos felmérés a választás előtt', rows: o.slice(0, 5).map(([p, v]): Bar => [party(n, p)?.short ?? p, party(n, p)?.color ?? '#8d8f96', v]), unit: '%', note: `${poll.house} · szimuláció` } }; } });
    const G = (n.govs ?? []).filter((g) => g.since < e.day).pop(); if (G) L.push({ k: 'gov', f: () => ({ who: 1, to: 0, text: `Az önkormányzati választás a kormánynak is jelzés. ${G.pm} kabinetje ${num(Math.max(1, (e.day - G.since) / 365), 1)} éve van hivatalban; a ma esti eredményből az is kiderül, hogyan teljesítenek a kormánypártok jelöltjei a városokban.`, g: cards('Félidős jelzés', [['Kormányfő', G.pm, `${num(Math.max(1, (e.day - G.since) / 365), 1)} éve`], ['Kormánypártok', G.parties.map((p) => party(n, p)?.short ?? p).join(', '), '']]) }) });
    const free = L.filter((x) => !this.said.has(x.k)); if (free.length) { const x = free[pen.r.int(0, Math.min(2, free.length - 1))]; this.said.add(x.k); return x.f(); }
    return { who, text: pen.pick([`A ${num(S.total)} polgármesteri székből ${num(S.done)} sorsa dőlt el, a szavazatok ${pct(S.counted, 0)}-át számolták meg. Maradjanak velünk!`, `Eddig ${num(S.done)} településen van meg a polgármester, a feldolgozottság ${pct(S.counted, 0)}.`, `${pct(S.counted, 0)}-on jár a számlálás, ${num(S.done)} polgármesteri szék sorsa dőlt el. Folyamatosan frissítünk.`]), g: { k: 'bars', title: 'Megválasztott polgármesterek', rows: this.rows(S.mayors), unit: 'mandátum', note: `${num(S.done)} / ${num(S.total)} település · ${this.stamp(S)}` } };
  }
}
