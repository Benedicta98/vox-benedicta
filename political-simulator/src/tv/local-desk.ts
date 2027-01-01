/**
 * Az önkormányzati választás éjszakája a Meridiánon. A műsorvezető minden mondata és a mellé kerülő grafika
 * ugyanabból az állásból készül (src/local/night.ts), ezért a kettő mindig ugyanazt mutatja.
 * Az adás a végeredményt nyitja meg településről településre: nem számlálás, nincs benne részeredmény.
 * A műsor szimulált választásról szól: a megszólalók a csatorna kitalált munkatársai, politikus nem beszél benne.
 */
import { residualId } from '../world/residual.ts';
import type { ElectionRecord, World } from '../world/types.ts';
import { cap, inYear, num, ofYear, pct, theW, TheW } from '../i18n/hungarian.ts';
import { ymd } from '../core/calendar.ts';
import { party } from '../game/context.ts';
import { COUNTIES, MAZ, ROWS } from '../local/data.ts';
import { capitalRule } from '../local/rules.ts';
import { LocalNight, type NightView } from '../local/night.ts';
import { baseDoc, blocColor, blocName, docTurnout } from '../local/sim.ts';
import { type Bar, type Cast, type Desk, type Gfx, hosts, type Line, penOf, type Program, tickerOf } from './rundown.ts';
import type { Pen } from './talk.ts';
import { govAt, pmSpoken, spanOf } from './then.ts';

export const LOCAL_SHOW = 'Az önkormányzati választás éjszakája';
const sorted = (o: Record<string, number>): [string, number][] => Object.entries(o).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));

export class LocalDesk implements Desk {
  readonly local = true; prog: Program; readonly N: LocalNight;
  private w: World; private e: ElectionRecord; private pen: Pen; private said = new Set<string>(); private turn = 0; private cities = 0; private countySaid = 0; private S: NightView | null = null; /** a műsoridő, amikor a bevezető után megkezdődik a megnyitás */ private t0 = -1;
  constructor(w: World, e: ElectionRecord, o: { /** hamis: valós személy neve nem hangzik el */ real?: boolean } = {}) {
    this.w = w; this.e = e; this.pen = penOf(w, 'local' + e.id); this.N = new LocalNight(w, e); this.N.real = o.real !== false; const H = hosts(w);
    this.prog = { id: 'el-' + e.id, kind: 'election', title: `${LOCAL_SHOW} ${ymd(e.day).y}`, day: e.day, set: 'news', cast: [H.anchor, H.analyst], lines: [], ticker: tickerOf(w, 9, e.day), election: e.id, dur: 330, refs: w.nation.news.filter((q) => q.data?.election === e.id).map((q) => q.id) };
  }
  /** a legutóbbi mondathoz tartozó állás */
  state(): NightView { return this.S ?? this.N.at(0); }
  /** a műsoridőhöz tartozó lépésszám: a bevezető alatt nulla, utána a bemutató saját üteme */
  stepAt(t: number): number { return this.t0 < 0 || t < this.t0 ? 0 : this.N.stepAt((t - this.t0) / (1 - this.t0)); }
  status(): string { const S = this.state(); return S.complete ? 'minden eredmény megnyílt' : S.capital ? 'megnyitva: a főpolgármester' : S.countiesDone ? `megnyitva: ${S.countiesDone} / 19 vármegye` : `megnyitva: ${num(S.done)} / ${num(S.total)} település`; }
  order(): string { return 'kis, majd nagyobb települések (szorosak a végén), vármegyék, főváros'; }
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
  private stamp = (S: NightView): string => `megnyitva: ${num(S.done)} / ${num(S.total)} település · szimuláció`;
  /** a vármegyék térképe: ahol a közgyűlést már megnyitottuk, ott a legnagyobb frakció színe */
  private countyMap(S: NightView, title: string): { g: Gfx; lead: Record<string, number>; tied: number } {
    const n = this.w.nation, fill: Record<string, string> = {}, lead: Record<string, number> = {}, TIE = '#b9bcc4'; let tied = 0;
    // holtverseny: ha az első két frakció ugyanannyi helyet szerzett, a vármegye egyiké sem
    for (const c of S.counties) if (c.open && c.seats[0]) { const b = c.seats[0][0], tie = !!c.seats[1] && c.seats[1][1] === c.seats[0][1]; if (tie) tied++; else lead[b] = (lead[b] ?? 0) + 1; for (const q of n.cons) if (q.region === 'HU-' + MAZ[c.m]) fill[q.id] = tie ? TIE : this.col(b); }
    return { g: { k: 'map', title, fill, legend: [...sorted(lead).map(([b, k]): [string, string, number] => [`${this.nm(b)} · ${k}`, this.col(b), k]), ...(tied ? [[`Holtverseny az élen · ${tied}`, TIE, tied] as [string, string, number]] : [])], note: `megnyitva: ${S.countiesDone} / 19 vármegye · szimuláció` }, lead, tied };
  }
  /** a vármegyetérkép mondata: ugyanazokból a számokból, mint a jelmagyarázat */
  private leadText(M: { lead: Record<string, number>; tied: number }): string { const a = sorted(M.lead).map(([b, k]) => `${k} vármegyében ${theW(this.nm(b))}`).join(', '); return a ? `A legnagyobb frakció ${a}${M.tied ? `; ${M.tied} vármegyében holtverseny alakult ki az élen` : ''}.` : `${cap(num(M.tied))} vármegyében holtverseny alakult ki az élen.`; }
  /** egy nagyobb település polgármester-választásának végeredménye: mondat és grafika ugyanazokból a számokból */
  private cityLine(i: number, who: number, lead: string): Line {
    const N = this.N, R = N.race(i), r = ROWS[i], b = R.c[0][0], x = R.c[0][1], name = N.name(i), kept = N.kept(i), flip = N.isFlip(i), prev = N.prev(i);
    const res = `a szavazatok ${num(x / 10, 1)} százalékával`;
    // a hivatalban maradt valós személyt a műsor csak akkor nevezi meg, ha adat igazolja, hogy a játék kezdőnapján is ő volt a polgármester
    const named = N.named(i), shown = named ? name : 'a hivatalban lévő polgármester';
    const what = kept ? `${named ? `${name} marad a polgármester` : 'marad a hivatalban lévő polgármester'}, ${this.cand(b)}, ${res}.` : `${prev ? 'az új polgármester' : 'a megválasztott polgármester'} ${name}, ${this.cand(b)}, ${res}.${flip ? ` Fordulat: eddig ${prev === 'FUGG' ? 'független polgármester' : prev === 'CIV' ? 'helyi szervezet polgármestere' : `${theW(this.nm(prev))} polgármestere`} vezette a települést${N.lost(i) ? ', aki most alulmaradt' : ''}.` : N.lost(i) ? ' A hivatalban lévő polgármester alulmaradt.' : ''}`;
    return { who, text: `${lead} ${r.n}: ${what}`, g: { k: 'cards', title: `${r.n} · polgármester-választás`, rows: [['Megválasztva', shown, `${this.nm(b)} · ${num(x / 10, 1)}%`], ...(R.c[1] ? [['Második', this.nm(R.c[1][0]), `${num(R.c[1][1] / 10, 1)}%`] as [string, string, string]] : []), [kept ? 'A polgármester marad' : flip ? `Fordulat · eddig: ${this.nm(prev)}` : prev ? 'Új polgármester' : 'Megválasztott polgármester', 'végeredmény', 'szimuláció']] }, full: true };
  }

  /** a főpolgármester-választás végeredménye */
  private capLine(C: NonNullable<NightView['capital']>): Line {
    const N = this.N, st = N.st, c = C.race, bars: Gfx = { k: 'bars', title: 'Főpolgármester-választás', rows: c.map(([b, x]): Bar => [this.nm(b), this.col(b), x / 1000]), unit: '%', note: 'végeredmény · szimuláció' };
    return { who: 0, text: `Megvan Budapest! ${!N.capNamed ? 'Marad a hivatalban lévő főpolgármester' : N.capKept ? `${st.capital!.name} marad a főpolgármester` : `${N.capPrev ? 'Az új' : 'A megválasztott'} főpolgármester ${st.capital!.name}`}, ${this.cand(c[0][0])}. A szavazatok ${num(c[0][1] / 10, 1)} százalékát kapta.${c[1] ? ` A második ${this.cand(c[1][0])} ${num(c[1][1] / 10, 1)} százalékkal.` : ''}${!N.capKept && N.capLost ? ' A hivatalban lévő főpolgármester alulmaradt.' : ''}`, g: bars, full: true };
  }

  /** a következő mondat a t ∈ [0,1] állapotban; null = az adás véget ért */
  next(t: number): Line | null {
    const { w, e, pen, N } = this; if (!N.ok) return null;
    if (this.t0 < 0 && this.said.has('how')) this.t0 = Math.min(0.8, t - 0.01);
    const S = (this.S = N.at(this.stepAt(t))), st = N.st, year = ymd(e.day).y, once = (k: string): boolean => (this.said.has(k) ? false : (this.said.add(k), true)), who = this.turn++ % 3 === 2 ? 1 : 0, rule = capitalRule(e.day), C = S.capital;
    const mjv = (i: number): boolean => ROWS[i].k === 2, countySeats = COUNTIES.filter((q) => q.m !== '01').reduce((a, q) => a + ((st.counties[q.m] ?? []).reduce((x, y) => x + y[1], 0) || q.s), 0);
    if (once('open')) return { who: 0, text: pen.pick(['Jó estét kívánok! Az önkormányzati választás éjszakáját látják. A végeredmény megvan, most megnyitjuk: polgármesterekről, képviselő-testületekről, a vármegyei közgyűlésekről és a főváros vezetéséről döntöttek ma a választók.', 'Üdvözlöm nézőinket az önkormányzati választás éjszakáján! A végeredmény ismert: ma este a települések, a vármegyék és a főváros eredményét mutatjuk be.']), g: { k: 'title', title: `Önkormányzati választás ${year}`, sub: 'szimulált választás' } };
    if (once('turnout')) { const old = st.log.length > 1 ? st.log[st.log.length - 2] : null, B = baseDoc(w), was = old ? old.turnout : B ? docTurnout(B.year) : null, wy = old ? ymd(old.day).y : B?.year ?? 0; return { who: 0, text: `A részvétel ${pct(e.turnout)}.${was !== null ? ` ${Math.abs(e.turnout - was) < 0.005 ? `Ez megegyezik a ${ofYear(wy)} aránnyal.` : `Ez ${num(Math.abs(e.turnout - was) * 100, 1)} százalékponttal ${e.turnout > was ? 'több' : 'kevesebb'}, mint ${inYear(wy)}.`}` : ''}`, g: { k: 'cards', title: 'Részvétel', rows: [['Most', pct(e.turnout), 'a választásra jogosultak aránya · szimuláció'], ...(was !== null ? [[String(wy), pct(was), old ? 'szimuláció' : 'a hivatalos eredményből számítva (NVI)'] as [string, string, string]] : [])] } }; }
    if (once('stakes')) return { who: 0, text: `Miről szól ez az este? ${num(S.total)} településen és fővárosi kerületben választottak polgármestert és képviselő-testületet. Eldől a tizenkilenc vármegyei közgyűlés összetétele, Budapesten pedig a főpolgármester személye és a Fővárosi Közgyűlés.`, g: { k: 'cards', title: 'Miről döntöttek?', rows: [['Polgármester és testület', `${num(S.total)} település és kerület`, ''], ['Vármegyei közgyűlés', '19', `${num(countySeats)} hely`], ['Budapest', 'főpolgármester és közgyűlés', rule === 'list' ? '32 listás hely' : 'a kerületi polgármesterekkel']] } };
    if (once('how')) return { who: 1, to: 0, text: `Amit látnak, a végeredmény bemutatása, nem szavazatszámlálás. Először vármegyénként a kis települések győzteseit nyitjuk meg, utána egyenként a ${num(S.townsTotal)} nagyobb települést és kerületet: a legszorosabb versenyek maradnak a végére. Ezután a vármegyei közgyűlések, végül a főváros következik.`, g: { k: 'cards', title: 'Így mutatjuk be az eredményt', rows: [['Először', 'kis települések', 'vármegyénként, ábécérendben'], ['Utána', `${num(S.townsTotal)} nagyobb település és kerület`, 'a legszorosabbak a végén'], ['A végén', 'vármegyék, majd Budapest', 'szimuláció']] } };

    // az összesítés csak akkor hangzik el, amikor minden megnyílt
    if (S.complete) {
      const L = e.local, mayors = S.mayors, fugg = mayors.FUGG ?? 0;
      if (once('final')) return { who: 0, text: `Megvan a végeredmény. Az ország ${num(S.total)} polgármesteri székének megoszlása: ${this.tally(mayors, 4)}.${L?.flips ? ` ${cap(num(L.flips))} településen más szervezet jelöltje nyert, mint legutóbb.` : ''}`, g: { k: 'bars', title: 'Polgármesterek · végeredmény', rows: this.rows(mayors), unit: 'mandátum', note: `${num(S.done)} település és kerület · szimuláció` }, full: true };
      if (once('final2')) { const gov = new Set(govAt(w, e.day)?.ids ?? []), g = Object.entries(S.towns).filter(([b]) => gov.has(b)).reduce((a, x) => a + x[1], 0); return { who: 1, to: 0, text: `A tízezer lakosnál nagyobb településeken és a fővárosi kerületekben, összesen ${S.townsTotal} helyen ez a megoszlás: ${this.tally(S.towns, 4)}. ${gov.size ? `A kormánypártok jelöltjei ${g} nagyobb települést vezetnek.` : ''}${S.flips.length ? ` ${S.flips.length} helyen nyert más szervezet jelöltje, mint legutóbb.` : ''}`, g: { k: 'bars', title: 'Nagyobb települések és kerületek · végeredmény', rows: this.rows(S.towns), unit: 'mandátum', note: `${S.townsTotal} település és kerület · szimuláció` }, full: true }; }
      if (C && st.capital && once('capcall')) return this.capLine(C);
      if (C && st.capital && once('final3')) { const seats = C.seats ?? [], sum = seats.reduce((a, x) => a + x[1], 0); return { who: 0, text: `Budapest: ${N.capNamed ? `${st.capital.name} ${N.capKept ? 'marad a főpolgármester' : N.capPrev ? 'az új főpolgármester' : 'a megválasztott főpolgármester'}` : 'marad a hivatalban lévő főpolgármester'}, ${this.cand(st.capital.bloc)}, a szavazatok ${num(C.race[0][1] / 10, 1)} százalékával. A Fővárosi Közgyűlés ${rule === 'list' ? '32 listás helye' : 'helyei'}: ${this.tally(seats, 5)}.`, g: { k: 'seats', title: 'Fővárosi Közgyűlés · végeredmény', rows: seats.map(([b, k]) => [this.nm(b), this.col(b), k]), total: sum, maj: Math.floor((sum + 1) / 2) + 1, note: 'a főpolgármester a közgyűlés tagja · szimuláció' }, full: true }; }
      if (once('final4')) { const M = this.countyMap(S, 'Vármegyei közgyűlések · a legnagyobb frakció'); return { who: 1, to: 0, text: `A tizenkilenc vármegyei közgyűlés összetétele megnyílt. ${this.leadText(M)} A közgyűlési helyek megoszlása országosan: ${this.tally(L?.county ?? {}, 4)}.`, g: M.g, full: true }; }
      if (S.total && once('final5')) return { who: 1, to: 0, text: `Egy tanulság minden önkormányzati választás után ugyanaz: a települések ${pct(fugg / S.total, 0)}-át független polgármester vezeti. A kis településeken a helyi politika személyekről szól, a pártok versenye a városokban és a vármegyékben dől el.`, g: { k: 'cards', title: 'Független polgármesterek', rows: [['Független', num(fugg), `${pct(fugg / S.total, 0)} · szimuláció`], ['Jelölő szervezettel', num(S.total - fugg), '']] } };
      if (once('bye')) return { who: 0, text: 'Köszönjük, hogy velünk tartottak. A települések, a vármegyék és a főváros eredményeit holnapi műsorainkban részletesen elemezzük. Jó éjszakát!', g: { k: 'title', title: `Önkormányzati választás ${year}`, sub: 'végeredmény · szimuláció' } }; return null;
    }

    const opts: { k: string; v: number; f: () => Line }[] = [];
    // polgármesterek: a megnyitott székek számának minden hatodánál
    const ds = S.total ? Math.floor((S.done / S.total) * 6) : 0; if (ds >= 1 && !S.countiesDone) opts.push({ k: 'cnt' + ds, v: 1.2 + ds * 0.02, f: () => ({ who, text: `${pen.pick(['Itt tartunk most.', 'Lássuk az összesítést.', 'Nézzük, mi nyílt meg eddig.'])} A ${num(S.total)} polgármesteri székből ${num(S.done)} eredménye nyílt meg: ${this.tally(S.mayors, 4)}.`, g: { k: 'bars', title: 'Megválasztott polgármesterek', rows: this.rows(S.mayors), unit: 'mandátum', note: this.stamp(S) }, full: true }) });
    // egy vármegye kis települései: csak a győztesek jelölője
    const sm = S.last?.k === 'small' ? S.last : null; if (sm) opts.push({ k: 'small' + sm.m, v: 1.3, f: () => { const o: Record<string, number> = {}; for (const i of sm.ids) if (st.mayor[i]) o[st.mayor[i]] = (o[st.mayor[i]] ?? 0) + 1; const name = COUNTIES.find((q) => q.m === sm.m)!.n, sum = sorted(o).reduce((a, x) => a + x[1], 0); return { who, text: `${name} kisebb települései, összesen ${num(sum)} polgármester: ${this.tally(o, 3)}.`, g: { k: 'bars', title: `${name} · tízezer lakosnál kisebb települések`, rows: this.rows(o), unit: 'mandátum', note: `polgármesterek jelölő szervezet szerint · ${this.stamp(S)}` }, full: true }; } });
    // megyei jogú városok: a megnyitott eredmények
    const big = S.countiesDone ? [] : S.called.filter((i) => mjv(i) && !this.said.has('city' + i)); if (big.length) { const i = [...big].reverse().find((q) => N.isFlip(q)) ?? big[big.length - 1]; opts.push({ k: 'city' + i, v: (N.isFlip(i) ? 1.9 : 1.5) - 0.045 * this.cities, f: () => { this.cities++; return this.cityLine(i, who, pen.pick(['Egy megyei jogú város eredménye következik.', 'Lássunk egy nagyvárost.', 'Újabb megyei jogú város.', 'Megyei jogú város nyílt meg.'])); } }); }
    // a legszorosabb nagyobb települések: a sorrend végén állnak
    const tight = S.countiesDone ? [] : S.called.slice(-6).filter((i) => N.race(i).margin < 30 && N.race(i).c.length > 1 && !this.said.has('city' + i)); if (tight.length) { const i = tight[tight.length - 1], R = N.race(i); opts.push({ k: 'city' + i, v: 1.35, f: () => this.cityLine(i, who, `Itt ${num(R.margin / 10, 1)} százalékpont döntött.`) }); }
    // Budapest kerületei
    const dk = S.districtsDone >= S.districtsTotal ? 3 : S.districtsDone >= 16 ? 2 : S.districtsDone >= 8 ? 1 : 0; if (dk) opts.push({ k: 'dist' + dk, v: 1.4, f: () => ({ who, text: `A ${S.districtsTotal} fővárosi kerületből ${S.districtsDone === S.districtsTotal ? 'mindegyik' : S.districtsDone} polgármester-választása megnyílt: ${this.tally(S.districts, 4)}.`, g: { k: 'bars', title: 'Kerületi polgármesterek · Budapest', rows: this.rows(S.districts), unit: 'mandátum', note: `megnyitva: ${S.districtsDone} / ${S.districtsTotal} kerület · szimuláció` }, full: true }) });
    if (C) opts.push({ k: 'capcall', v: 5, f: () => this.capLine(C) });
    // vármegyei közgyűlések: a legutóbb megnyitott külön, közben térképen
    const fin = S.counties.filter((q) => q.open), lastC = S.last?.k === 'county' ? S.last.m : '', fresh = fin.find((q) => q.m === lastC && !this.said.has('cty' + q.m));
    if (fresh) opts.push({ k: 'cty' + fresh.m, v: 1.5 - 0.02 * this.countySaid, f: () => { const first = this.countySaid++ === 0, top = fresh.seats[0], maj = Math.floor(fresh.size / 2) + 1; return { who, text: `${first ? 'Következnek a vármegyei közgyűlések.' : pen.pick(['Újabb vármegyei közgyűlés.', 'A következő közgyűlés.', 'Lássuk a következő vármegyét.'])} ${fresh.name}, ${fresh.size} hely: ${this.tally(fresh.seats, 5)}. ${top && top[1] >= maj ? `${TheW(this.nm(top[0]))} egyedül is többségben van.` : 'Egyik lista sem szerzett többséget.'}`, g: { k: 'seats', title: `${fresh.name} közgyűlése`, rows: fresh.seats.map(([b, k]) => [this.nm(b), this.col(b), k]), total: fresh.size, maj, note: 'végeredmény · szimuláció' }, full: true }; } });
    const cs = fin.length >= 19 ? 3 : fin.length >= 12 ? 2 : fin.length >= 6 ? 1 : 0; if (cs) opts.push({ k: 'ctymap' + cs, v: 1.55, f: () => { const M = this.countyMap(S, 'Vármegyei közgyűlések · a legnagyobb frakció'); return { who, text: `A tizenkilenc vármegyei közgyűlésből ${fin.length === 19 ? 'mindegyik' : fin.length} megnyílt. ${this.leadText(M)}`, g: M.g, full: true }; } });
    // gazdát cserélt székek a nagyobb településeken
    const fs = Math.floor(S.flips.length / 8); if (fs >= 1 && !S.countiesDone) opts.push({ k: 'flip' + fs, v: 1.3, f: () => { const l = S.flips.slice(-3).reverse(); return { who, text: `Az eddig megnyitott nagyobb települések közül ${S.flips.length} helyen nyert más szervezet jelöltje, mint legutóbb. A legutóbb megnyitottak: ${l.map((i) => ROWS[i].n).join(', ')}.`, g: { k: 'cards', title: 'Gazdát cserélt polgármesteri székek', rows: l.map((i): [string, string, string] => [ROWS[i].n, this.nm(st.mayor[i]), `eddig: ${this.nm(N.prev(i))}`]) }, full: true }; } });
    const o = opts.filter((x) => !this.said.has(x.k)).sort((a, b) => b.v - a.v)[0]; if (o) { this.said.add(o.k); return o.f(); }
    return this.filler(S);
  }

  /** Kitöltő, de valós tartalom, két megnyitás között: szabályok, előzmények, országos helyzet. */
  private filler(S: NightView): Line {
    const { w, e, pen, N } = this, n = w.nation, who = this.turn % 3 === 2 ? 1 : 0, rule = capitalRule(e.day), L: { k: string; f: () => Line }[] = [], cards = (title: string, rows: [string, string, string][]): Gfx => ({ k: 'cards', title, rows });
    L.push({ k: 'r1', f: () => ({ who: 1, to: 0, text: 'Röviden a szabályokról. A tízezer lakosnál kisebb településeken egyéni listáról választanak: a legtöbb szavazatot kapott jelöltek kerülnek a testületbe. A nagyobb településeken egyéni választókerületek vannak, a vesztes jelöltekre adott szavazatok pedig kompenzációs listán hasznosulnak.', g: cards('Képviselő-testületek', [['Tízezer lakosig', 'egyéni lista', 'a legtöbb szavazat nyer'], ['Tízezer lakos fölött', 'kerületek és kompenzációs lista', 'vegyes rendszer']]) }) });
    L.push({ k: 'r2', f: () => ({ who: 1, to: 0, text: `A vármegyei közgyűlésekbe listára lehet szavazni, öt százalék a bejutási küszöb. A megyei jogú városok lakói nem szavaznak a vármegyei listára. ${rule === 'list' ? 'A Fővárosi Közgyűlés 32 tagját listán választják, a főpolgármester a harmincharmadik tag.' : 'A Fővárosi Közgyűlés tagjai a főpolgármester, a huszonhárom kerületi polgármester és kilenc kompenzációs listás képviselő.'}`, g: cards('Vármegye és főváros', [['Vármegyei közgyűlés', 'lista, 5 százalékos küszöb', ''], ['Fővárosi Közgyűlés', rule === 'list' ? '32 listás hely és a főpolgármester' : 'kerületi polgármesterek és 9 listás hely', '']]) }) });
    const old = N.st.log.length > 1 ? N.st.log[N.st.log.length - 2] : null; if (old) L.push({ k: 'last', f: () => ({ who, text: `Idézzük fel az előzményt. ${inYear(ymd(old.day).y)} a polgármesteri székek megoszlása ez volt: ${this.tally(old.mayors, 4)}.`, g: { k: 'bars', title: `Polgármesterek, ${ymd(old.day).y}`, rows: this.rows(old.mayors), unit: 'mandátum', note: 'szimuláció' } }) });
    const poll = [...n.polls].reverse().find((q) => q.day < e.day); if (poll) L.push({ k: 'poll', f: () => { const o = Object.entries(poll.shares).filter(([p]) => !residualId(n.parties, p)).sort((a, b) => b[1] - a[1]); return { who, text: `Az országos erőviszonyokról a legutóbbi felmérés, a ${poll.house} kutatása ezt mutatta: ${o.slice(0, 3).map(([p, v]) => `${party(n, p)?.short ?? p} ${pct(v, 0)}`).join(', ')}. Az önkormányzati választáson a helyi beágyazottság ettől jelentősen eltérítheti az eredményt.`, g: { k: 'bars', title: 'Országos felmérés a választás előtt', rows: o.slice(0, 5).map(([p, v]): Bar => [party(n, p)?.short ?? p, party(n, p)?.color ?? '#8d8f96', v]), unit: '%', note: `${poll.house} · szimuláció` } }; } });
    const G = govAt(w, e.day); if (G) { const ago = spanOf(G.days, G.seed).ago, pm = N.real ? `${pmSpoken(G.pms)} kabinetje` : 'a kormány' /* a nevek nélküli kiadásban a kormányfő neve sem hangzik el */; L.push({ k: 'gov', f: () => ({ who: 1, to: 0, text: `Az országos háttér: ${pm} a választás napján ${ago} volt hivatalban.`, g: cards('A kormány a választás napján', [...(N.real ? [['Kormányfő', G.pms.at(-1)!, G.pms.length > 1 ? `elődje: ${G.pms.at(-2)}` : ''] as [string, string, string]] : []), ['Hivatalban', ago, 'a választás napján'], ...(G.parties.length ? [['Kormánypártok', G.parties.join(', '), ''] as [string, string, string]] : [])]) }) }); }
    const free = L.filter((x) => !this.said.has(x.k)); if (free.length) { const x = free[pen.r.int(0, Math.min(2, free.length - 1))]; this.said.add(x.k); return x.f(); }
    // a megnyitott nagyobb települések közül a legutóbbi, amelyről még nem volt szó
    const i = [...S.called].reverse().find((q) => !this.said.has('city' + q)); if (i !== undefined) { this.said.add('city' + i); return this.cityLine(i, who, pen.pick(['A megnyitott települések közül:', 'Nézzünk egy nagyobb települést.', 'Egy újabb település eredménye.'])); }
    return { who, text: `A ${num(S.total)} polgármesteri székből ${num(S.done)} eredménye nyílt meg. Maradjanak velünk.`, g: { k: 'bars', title: 'Megválasztott polgármesterek', rows: this.rows(S.mayors), unit: 'mandátum', note: this.stamp(S) } };
  }
}
