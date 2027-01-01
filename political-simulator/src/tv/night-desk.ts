/**
 * A választás éjszakája a Meridiánon: a műsor a végeredményt nyitja meg, körzetről körzetre (src/politics/reveal.ts).
 * Nem számlálást mutat: nincs feldolgozottság, nincs részleges országos arány, nincs becslés. Minden mondat és ábra a megnyitott
 * egységek végleges adatait vagy a választás előtti tényeket közli. Valós személyről a műsor nem állít semmit.
 */
import { residualId } from '../world/residual.ts';
import { fmtDate, ymd } from '../core/calendar.ts';
import { party } from '../game/context.ts';
import { ISSUES } from '../gov/policies.ts';
import { cap, inYear, num, pct, theW, TheW } from '../i18n/hungarian.ts';
import { topIssues } from '../politics/campaign.ts';
import { counted, together } from '../politics/merge.ts';
import { buildReveal, firstPreference, firstRound, previousOf, type Reveal, revealAt, type RevState, type RevUnit } from '../politics/reveal.ts';
import type { Actor, ElectionRecord, World } from '../world/types.ts';
import { noUnitsText, openedText, orderText } from './reveal-text.ts';
import { type Bar, type Cast, castOf, consName, type Desk, type Gfx, hosts, isStandIn, type Line, penOf, type Program, quoted, roleText, SHOW, speaker, tickerOf } from './rundown.ts';
import type { Pen } from './talk.ts';
import { at } from '../world/series.ts';
import { electionDay } from '../world/chronicle.ts';
import { basisOf, turnoutKnown } from '../world/election-src.ts';
import { govAt, leaderAt, pmSpoken, spanOf, STALE } from './then.ts';

const sorted = (o: Record<string, number>): [string, number][] => Object.entries(o).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
const SIMU = 'szimulált eredmény';

export class NightDesk implements Desk {
  prog: Program; readonly R: Reveal;
  private w: World; private e: ElectionRecord; private pen: Pen; private said = new Set<string>(); private turn = 0; private from = 0; private step = 0; /** a műsoridő, amikor a bevezető után megkezdődik a megnyitás */ private t0 = -1;
  /** régi választás ismétlése: a mai gazdaság, a mai fő ügyek és a mai népesség nem az akkori állapot, ezért nem hangzik el */ private old: boolean;
  constructor(w: World, e: ElectionRecord) {
    this.old = w.day - e.day > STALE; this.w = w; this.e = e; this.pen = penOf(w, 'night' + e.id); this.R = buildReveal(w.nation, e); const H = hosts(w);
    this.prog = { id: 'el-' + e.id, kind: 'election', title: `${SHOW.election} ${ymd(e.day).y}`, day: e.day, set: 'news', cast: [H.anchor, H.analyst], lines: [], ticker: tickerOf(w, 9, e.day), election: e.id, dur: 170, refs: w.nation.news.filter((q) => q.data?.election === e.id).map((q) => q.id) };
  }
  /** a legutóbbi mondathoz tartozó állás: az ábrák az előző lépéstől eddig nyitják meg az egységeket */
  live(): { R: Reveal; e: ElectionRecord; from: number; step: number } { return { R: this.R, e: this.e, from: this.from, step: this.step }; }
  state(): RevState { return revealAt(this.R, this.step); }
  status(): string { const R = this.R; return R.units.length ? openedText(Math.min(this.step, R.units.length), R.units.length, R.family === 'regional') : 'országos eredmény'; }
  order(): string { return this.R.units.length ? orderText(this.R.order, this.R) : ''; }

  private nm = (p: string): string => this.e.names[p]?.[0] ?? party(this.w.nation, p)?.short ?? p;
  /** gyűjtősor-e („Egyéb”): a mandátuma és a szavazata számít, de nem párt, nem lehet győztes, és nincs fő témája */
  private rest = (p: string): boolean => residualId(this.w.nation.parties, p);
  /** csökkenő sorrend; a gyűjtősor a nagyságától függetlenül a végére kerül */
  private ranked = (o: Record<string, number>): [string, number][] => { const l = sorted(o); return [...l.filter((x) => !this.rest(x[0])), ...l.filter((x) => this.rest(x[0]))]; };
  private tally = (o: Record<string, number>, k = 4): string => this.ranked(o).slice(0, k).map(([p, v]) => `${this.nm(p)} ${num(v)}`).join(', ');
  private shares = (l: [string, number][], k = 3): string => l.slice(0, k).map(([p, v]) => `${this.nm(p)} ${num(v * 100, 1)}`).join(', ');
  private unitName(u: RevUnit): string { return this.R.family === 'regional' ? u.regionName : `${consName(u)}${u.seat && !u.name.includes(u.seat) && u.seat !== u.regionName ? `, székhelye ${u.seat}` : ''}`; }
  /** ha a párt korábbi értéke nem csak a saját eredménye: kiké számít még bele */
  private merged(B: ElectionRecord, was: Record<string, number>, p: string): string { const l = counted(this.w.nation, this.e, B, p).filter((q) => q !== p && was[q] !== undefined); return l.length ? ` Ebbe beleszámít az azóta beolvadt pártok akkori eredménye is: ${l.map((q) => B.names[q]?.[0] ?? this.nm(q)).join(', ')}.` : ''; }
  /** mit jelentenek a körzeti arányok */
  private shareWord(): string { const n = this.w.nation; return firstRound(n, this.e) ? 'első forduló' : firstPreference(n, this.e) ? 'első helyek' : 'végeredmény'; }
  private unitGfx(u: RevUnit): Gfx {
    return { k: 'bars', title: this.R.family === 'regional' ? u.regionName : consName(u), rows: (u.shares ?? []).slice(0, 5).map(([p, v]): Bar => [this.nm(p), this.e.names[p]?.[1] ?? '#8d8f96', v]), unit: '%', note: `${this.shareWord()} · ${u.winner && u.winner !== u.top ? `a mandátumot elnyerte: ${this.nm(u.winner)} · ` : ''}${SIMU}` };
  }
  /** egy megnyitott egység végleges eredménye egy mondatban; a kétfordulós rendszerben az első forduló és a győztes két külön tény */
  private unitText(u: RevUnit): string {
    const s = u.shares; if (!s) return `${this.unitName(u)}: a mandátum nyertese ${this.nm(u.winner!)}.`;
    if (this.R.family === 'regional') return `${this.unitName(u)}: ${this.shares(s)} százalék.`;
    const two = firstRound(this.w.nation, this.e), irv = firstPreference(this.w.nation, this.e), head = `${this.unitName(u)}: ${two ? 'az első fordulóban ' : irv ? 'az első helyeken ' : ''}${this.shares(s)} százalék.`;
    if (!u.winner) return `${head} A legtöbb szavazatot ${theW(this.nm(u.top!))} jelöltje kapta, de a listás arány miatt nem jár érte mandátum.`;
    return `${head} ${u.winner !== u.top ? `A mandátumot végül ${theW(this.nm(u.winner))} jelöltje szerezte meg.` : `A mandátum ${theW(this.nm(u.winner))} jelöltjéé.`}`;
  }

  /** a következő mondat a t ∈ [0,1] műsoridőnél; null = az adás véget ért */
  next(t: number): Line | null {
    const { w, e, pen, R } = this, n = w.nation, N = R.units.length, reg = R.family === 'regional', once = (k: string): boolean => (this.said.has(k) ? false : (this.said.add(k), true)), who = this.turn++ % 3 === 2 ? 1 : 0, old = previousOf(n, e), known = !!old && turnoutKnown(old);
    if (once('open')) return { who: 0, text: pen.pick(['Jó estét kívánok! A választás éjszakáját látják a Meridiánon. A szavazás lezárult, a végeredmény megvan: most megnyitjuk.', 'Üdvözlöm nézőinket a választási stúdióban! A végeredmény ismert, ma este lépésről lépésre mutatjuk meg.']), g: { k: 'title', title: this.prog.title, sub: 'szimulált választás · a végeredmény bemutatása' }, lower: [this.prog.cast[0].name, 'műsorvezető'] };
    if (once('how')) {
      const unit = reg ? 'térség' : 'körzet', text = N ? `Amit látnak, a végeredmény bemutatása, nem szavazatszámlálás. ${TheW(num(N))} ${unit} eredményét egymás után nyitjuk meg, mindegyiket a végleges adataival. A sorrend: ${orderText(R.order, R)}.${firstRound(n, e) ? ' A körzeteknél az első forduló arányait és a mandátum végső nyertesét közöljük.' : firstPreference(n, e) ? ' A körzeteknél az első helyeken kapott szavazatokat és a mandátum végső nyertesét közöljük.' : ''}` : `Amit látnak, a végeredmény bemutatása, nem szavazatszámlálás. ${noUnitsText(R.reason)}`;
      return { who: 1, to: 0, text, lower: [this.prog.cast[1].name, 'politikai elemző'], g: { k: 'cards', title: 'Így mutatjuk be az eredményt', rows: N ? [[reg ? 'Térségek' : 'Körzetek', num(N), 'végleges eredménnyel'], ['Sorrend', orderText(R.order, R), ''], ['Utána', R.tail.includes('national') ? 'az országos eredmény' : 'a végleges mandátumok', 'szimuláció']] : [['Országos eredmény', `${num(R.total)} mandátum`, 'szimuláció']] } };
    }
    if (once('turnout')) return { who: 0, text: `A részvétel ${pct(e.turnout)}.${known ? ` ${Math.abs(e.turnout - old.turnout) < 0.005 ? 'Ez megegyezik a legutóbbi arányával.' : `Ez ${num(Math.abs(e.turnout - old.turnout) * 100, 1)} százalékponttal ${e.turnout > old.turnout ? 'több' : 'kevesebb'}, mint a legutóbbi választáson.`}` : ''}`, g: { k: 'cards', title: 'Részvétel', rows: [['Most', pct(e.turnout), 'a választásra jogosultak aránya · szimuláció'], ...(known ? [['Legutóbb', pct(old.turnout), `${fmtDate(old.day)} · ${old.simulated ? 'szimuláció' : 'dokumentált'}`] as [string, string, string]] : [])] } };
    // a műsoridő első kilenctizedében nyílnak meg az egységek
    if (this.t0 < 0) this.t0 = Math.min(0.8, t - 0.02); this.from = this.step; if (this.step < N) this.step = Math.max(this.step, t >= 0.9 ? N : Math.floor(((t - this.t0) / (0.9 - this.t0)) * N));
    const S = this.state();
    if (S.majority && !this.rest(S.majority) && once('maj')) return { who: 0, text: `Megvan a parlamenti többség. ${TheW(this.nm(S.majority))} a megnyitott ${S.list ? 'mandátumokkal' : 'körzetek végleges mandátumaival'} elérte a szükséges ${num(R.maj)} helyet, ${num(S.seats[S.majority])} mandátumnál tart.`, g: { k: 'live', mode: 'seats' }, full: true };
    if (this.step >= N) return this.closing(who);

    const opts: { k: string; v: number; f: () => Line }[] = [], n0 = (k: string): number => [...this.said].filter((q) => q.startsWith(k)).length, open = R.units.slice(0, S.opened), fresh = R.units.slice(this.from, S.opened);
    const tenth = Math.floor((S.opened / N) * 10); if (tenth >= 1) opts.push({ k: 'cnt' + tenth, v: 1 + tenth * 0.02, f: () => (reg
      ? { who, text: `${num(S.opened)} térség eredménye nyílt meg ${theW(num(N))} közül. A legtöbb szavazatot kapott párt: ${this.ranked(S.lead).map(([p, v]) => `${num(v)} térségben ${this.nm(p)}`).join(', ')}.`, g: { k: 'live', mode: 'map' }, full: true }
      : { who, text: `${pen.pick(['Itt tartunk most.', 'Lássuk az összesítést.', tenth % 3 === 0 ? 'Nézzük a mandátumokat.' : 'Nézzük a térképet.'])} ${num(S.opened)} körzet nyílt meg ${theW(num(N))} közül, az itt megszerzett mandátumok: ${this.tally(S.seats)}.`, g: { k: 'live', mode: tenth % 3 === 0 ? 'seats' : 'map' }, full: true }) });
    if (reg) { const u = fresh.at(-1) ?? open.filter((q) => !this.said.has('unit' + q.id)).at(-1); if (u) opts.push({ k: 'unit' + u.id, v: 1.5, f: () => ({ who, text: this.unitText(u), g: this.unitGfx(u), full: true }) }); }
    else {
      const first = R.units[0]; if (S.opened && R.order === 'margin' && first.margin !== null) opts.push({ k: 'first', v: 1.6, f: () => ({ who, text: `A legnagyobb különbség ${firstRound(n, e) ? 'az első fordulóban ' : ''}${num(first.margin! * 100, 1)} százalékpont volt, ezzel kezdjük. ${this.unitText(first)}`, g: this.unitGfx(first), full: true }) });
      const flip = open.filter((u) => u.flip && !this.said.has('flip' + u.id)).at(-1); if (flip) opts.push({ k: 'flip' + flip.id, v: 1.45 - 0.1 * n0('flip'), f: () => ({ who, text: `${pen.pick(['Gazdát cserélt egy körzet.', 'Itt változás történt.', 'Más párté lett ez a körzet.'])} ${this.unitName(flip)}: legutóbb ${theW(this.nm(flip.prev!))} jelöltje nyert, most ${theW(this.nm(flip.winner!))} jelöltje${flip.margin !== null && flip.winner === flip.top ? `. A különbség ${firstRound(n, e) ? 'az első fordulóban ' : ''}${num(flip.margin * 100, 1)} százalékpont` : ''}.`, g: pen.r.bool(0.5) && flip.shares ? this.unitGfx(flip) : { k: 'live', mode: 'map' }, full: true }) });
      const turn = open.filter((u) => u.shares && u.winner !== u.top && !this.said.has('turn' + u.id)).at(-1); if (turn) opts.push({ k: 'turn' + turn.id, v: 1.4 - 0.12 * n0('turn'), f: () => ({ who, text: this.unitText(turn), g: this.unitGfx(turn), full: true }) });
      const tight = fresh.filter((u) => u.shares && u.margin! < 0.04 && !this.said.has('tight' + u.id)).at(-1); if (tight) opts.push({ k: 'tight' + tight.id, v: 1.35 - 0.1 * n0('tight'), f: () => ({ who, text: `${pen.pick(['Szoros körzet következik.', 'Kis különbség döntött.', 'Itt kevés szavazat választotta el az első kettőt.'])} ${this.unitText(tight)}`, g: this.unitGfx(tight), full: true }) });
      const full = n.regions.find((r) => !this.said.has('reg' + r.id) && R.units.filter((u) => u.region === r.id).length > 1 && R.units.every((u, i) => u.region !== r.id || i < S.opened)); if (full) opts.push({ k: 'reg' + full.id, v: 0.95, f: () => { const m: Record<string, number> = {}; for (const u of R.units) if (u.region === full.id && u.winner) m[u.winner] = (m[u.winner] ?? 0) + 1; return { who, text: `${full.name}: minden körzet megnyílt. ${this.tally(m)}.`, g: { k: 'live', mode: 'map' }, full: true }; } });
    }
    const o = opts.filter((x) => !this.said.has(x.k)).sort((a, b) => b.v - a.v)[0]; if (!o) return this.filler(); this.said.add(o.k); return o.f();
  }

  /** Az egységek után: országos arányok, listás helyek, végeredmény. Minden lépés egy tényt nyit meg. */
  private closing(who: number): Line | null {
    const { w, e, pen, R } = this, n = w.nation, N = R.units.length, once = (k: string): boolean => (this.said.has(k) ? false : (this.said.add(k), true)), lists = R.family === 'mixed' || R.family === 'regional', V = this.ranked(R.list), W = this.ranked(R.seats), B = previousOf(n, e), bars: Gfx = { k: 'live', mode: 'bars' }, seats: Gfx = { k: 'live', mode: 'seats' };
    if (N && once('units')) return { who: 0, text: R.family === 'regional' ? `Mind ${theW(num(N))} térség eredménye megnyílt. A mandátumokat az országos eredmény alapján mutatjuk meg.` : `Mind ${theW(num(N))} körzet megnyílt. Egyéni mandátumok: ${this.tally(R.unitSeats, 5)}.`, g: { k: 'live', mode: 'map' }, full: true };
    if (R.tail.includes('national')) {
      if (once('national')) { this.from = this.step; this.step = N + 1; return { who: 0, text: `${lists ? 'Az országos listás eredmény' : 'Az országos szavazatarány'}: ${V.slice(0, 4).map(([p, v]) => `${this.nm(p)} ${num(v * 100, 1)}`).join(', ')} százalék.`, g: bars, full: true }; }
      const thr = n.electoral.threshold, near = lists && thr > 0.001 ? V.find(([p, v]) => Math.abs(v - thr) < 0.012 && !residualId(n.parties, p)) : undefined; if (near && once('thr')) return { who: 1, to: 0, text: `A bejutási küszöb ${pct(thr, thr < 0.01 ? 2 : 0)}. ${TheW(this.nm(near[0]))} ${pct(near[1], 1)} szavazatot kapott${R.seats[near[0]] ? ', és bejutott a parlamentbe' : ', és nem jutott mandátumhoz'}.`, g: bars };
      const d = B && V.filter(([p]) => !this.rest(p)).map(([p, v]) => [p, together(B.list, counted(n, e, B, p)), v] as const).filter((x) => x[1]).map(([p, was, v]) => [p, v - was!] as const).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0]; if (d && once('swing')) return { who: 1, to: 0, text: `A legnagyobb változás a legutóbbi választáshoz képest: ${this.nm(d[0])}, ${num(Math.abs(d[1]) * 100, 1)} százalékponttal ${d[1] > 0 ? 'több' : 'kevesebb'}.${this.merged(B, B.list, d[0])}`, g: bars };
    }
    if (R.tail.includes('list') && once('list')) { this.from = this.step; this.step = R.steps; return { who: 0, text: R.family === 'mixed' ? `Megnyílnak a listás helyek is: ${this.tally(R.rest, 5)}. Ezzel mind ${theW(num(R.total))} mandátum látható.` : `A mandátumok megoszlása: ${this.tally(R.rest, 5)}.`, g: seats, full: true }; }
    const S = this.state(); if (S.majority && !this.rest(S.majority) && once('maj')) return { who: 0, text: `Megvan a parlamenti többség. ${TheW(this.nm(S.majority))} ${num(S.seats[S.majority])} mandátumot szerzett, a többséghez ${num(R.maj)} kell.`, g: seats, full: true };
    if (!W.length) return null; const win = this.victor(), ld = win?.a, top = W[0], sh = R.list[top[0]], tie = W[1]?.[1] === top[1] && !this.rest(W[1][0]);
    if (once('final')) return { who: 0, text: `Megvan a végeredmény! ${this.nm(top[0])}: ${num(top[1])} mandátum.${W.length > 1 ? ` ${W.slice(1, 4).map((x) => `${this.nm(x[0])} ${num(x[1])}`).join(', ')}.` : ''} ${top[1] * 3 >= R.total * 2 ? 'Ez kétharmados többség.' : top[1] >= R.maj ? 'Az első helyezettnek egyedül is többsége van.' : tie ? 'Az élen holtverseny van, önálló többséget senki sem szerzett.' : 'Egyetlen párt sem szerzett önálló többséget.'}`, g: seats, full: true };
    if (V.length && sh && !tie && !this.rest(V[0][0]) && !this.rest(top[0]) && once('final2')) return { who: 1, to: 0, text: V[0][0] !== top[0] ? `Figyelemre méltó, hogy a szavazatarányban ${theW(this.nm(V[0][0]))} végzett az élen, a legtöbb mandátumot mégis ${theW(this.nm(top[0]))} szerezte.` : `${TheW(this.nm(top[0]))} a szavazatok ${pct(sh)}-ával a mandátumok ${pct(top[1] / R.total, 0)}-át szerezte meg. ${top[1] / R.total - sh > 0.08 ? 'A választási rendszer erősen felnagyítja az első hely előnyét.' : 'A mandátumarány közel áll a szavazatarányhoz.'}`, g: bars, full: true };
    if (ld && once('winner')) return { who: 2, set: 'hq', text: pen.pick(top[1] >= R.maj ? ['Barátaim! Ma este az ország döntött. Köszönöm mindenkinek, aki mellénk állt, és tisztelem azt is, aki másra szavazott. Holnap reggel munkához látunk.', 'Köszönöm! Ez a győzelem nem az enyém, hanem mindazoké, akik hónapokon át dolgoztak érte. Nem bosszút hozunk, hanem munkát.'] : ['Barátaim! Mi lettünk a legerősebbek, de egyedül nem dönthetünk. Holnap leülünk mindenkivel, aki felelősen akar kormányozni.']), lower: [ld.name, isStandIn(ld) ? roleText(w, ld, win!.of) : `${ld.role} · ${this.nm(top[0])}`], cheer: true, g: { k: 'title', title: this.nm(top[0]), sub: 'köszönjük!' } };
    if (W[1] && !tie && !this.rest(W[1][0]) && once('second')) { const was = B && together(B.seats, counted(n, e, B, W[1][0])); return { who, text: `A második helyen ${theW(this.nm(W[1][0]))} végzett ${num(W[1][1])} mandátummal${was ? `; a legutóbbi választáson ${num(was)} helyet szerzett` : ''}.${was ? this.merged(B, B.seats, W[1][0]) : ''}`, g: seats }; }
    if (once('bye')) return { who: 0, text: 'Köszönjük, hogy velünk tartottak. A részletes eredmények, a térkép és a többségi kombinációk a választási központban böngészhetők. Jó éjszakát!', g: seats };
    return null;
  }

  /** Kitöltő, de tényszerű tartalom két megnyitás között: felmérés, szabályok, előzmények, gazdaság, pártok, térségek. */
  private filler(): Line {
    const { w, e, pen, R } = this, n = w.nation, who = this.turn % 3 === 2 ? 1 : 0, nm = this.nm, inst = w.countries[n.id].inst, eco = this.ecoThen(), tot = R.total, B = previousOf(n, e), G = govAt(w, e.day), el = n.electoral, L: { k: string; f: () => Line }[] = [], S = this.state();
    const poll = [...n.polls].reverse().find((q) => q.day < e.day), cards = (title: string, rows: [string, string, string][]): Gfx => ({ k: 'cards', title, rows });
    if (poll) L.push({ k: 'poll', f: () => { const o = Object.entries(poll.shares).filter(([p]) => !residualId(n.parties, p)).sort((a, b) => b[1] - a[1]); return { who, text: `Az utolsó felmérés, a ${poll.house} kutatása ezt mérte: ${o.slice(0, 3).map(([p, v]) => `${nm(p)} ${pct(v, 0)}`).join(', ')}. ${pct(poll.undecided, 0)} volt a bizonytalan.`, g: { k: 'bars', title: 'Az utolsó felmérés a választás előtt', rows: o.slice(0, 5).map(([p, v]): Bar => [nm(p), e.names[p]?.[1] ?? '#8d8f96', v]), unit: '%', note: 'közvélemény-kutatás, nem választási eredmény · szimuláció' } }; } });
    L.push({ k: 'rules', f: () => ({ who: 1, to: 0, text: `Röviden a szabályokról. ${num(tot)} mandátum sorsa dőlt el${el.smcSeats && el.listSeats ? `: ${el.smcSeats} egyéni körzetben, ${el.listSeats} listán` : el.smcSeats ? ', mind egyéni körzetben' : ', mind pártlistán'}.${el.threshold > 0.001 && el.listSeats ? ` A listán ${pct(el.threshold, el.threshold < 0.01 ? 2 : 0)} a bejutási küszöb.` : ''}`, g: cards('A választási rendszer', [['Mandátum', num(tot), inst.lower.name], ['Többség', num(R.maj), 'a helyek több mint a fele']]) }) });
    if (B) L.push({ k: 'last', f: () => { const o = this.ranked(B.seats), bd = electionDay(w, B); return { who, text: `Idézzük fel az előzményt. ${bd === null ? 'A legutóbbi választáson' : inYear(ymd(bd).y)} ${o.slice(0, 3).map(([p, v]) => `${B.names[p]?.[0] ?? nm(p)} ${num(v)}`).join(', ')} mandátumot szerzett.`, g: { k: 'seats', title: bd === null ? 'Mandátumok a legutóbbi választáson' : `Mandátumok, ${ymd(bd).y}`, rows: o.map(([p, v]) => [B.names[p]?.[0] ?? nm(p), B.names[p]?.[1] ?? '#888888', v]), total: o.reduce((a, x) => a + x[1], 0), maj: Math.floor(o.reduce((a, x) => a + x[1], 0) / 2) + 1, note: `a korábbi választás eredménye · ${{ sim: 'szimuláció', est: 'becsült kiinduló adat', doc: 'dokumentált' }[basisOf(B)]}` } }; } });
    if (eco) L.push({ k: 'eco', f: () => ({ who: 1, to: 0, text: `Az ország gazdasági adatai${this.old ? ' a választás idején' : ''}: a növekedés ${pct(eco.growth)}, az infláció ${pct(eco.infl)}, a munkanélküliség ${pct(eco.unemp)}.`, g: cards(this.old ? `Gazdasági adatok, ${fmtDate(e.day)}` : 'Gazdasági adatok', [['Növekedés', pct(eco.growth), 'éves'], ['Infláció', pct(eco.infl), 'éves'], ['Munkanélküliség', pct(eco.unemp), 'szimuláció']]) }) });
    if (G) L.push({ k: 'gov', f: () => ({ who, text: `A választásig hivatalban lévő kormány: ${pmSpoken(G.pms)} kabinetje ${spanOf(G.days, G.seed).took} töltött hivatalban${G.parties.length ? `, pártjai: ${G.parties.join(', ')}` : ''}.`, g: { k: 'live', mode: 'map' } }) });
    // a választók fő ügyeit és a pártok fő témáját az állapot csak a mai napra tárolja: régi választásnál kimaradnak
    const top = topIssues(n).slice(0, 3); if (!this.old) L.push({ k: 'issues', f: () => ({ who: 1, to: 0, text: `A választókat leginkább foglalkoztató három ügy: ${top.map((i) => ISSUES[i]).join(', ')}.`, g: cards('A választók fő ügyei', top.map((i, k) => [String(k + 1) + '.', cap(ISSUES[i]), '']) as [string, string, string][]) }) });
    for (const [id] of this.ranked(e.list).filter(([p, x]) => x > 0.02 && !this.rest(p)).slice(0, 5)) {
      /* a mondat a pártról szól, és csak az állapotból vett tényt közöl (legutóbbi eredmény, fő téma): a pártelnök gyakran valós személy, róla a műsor semmit nem állít */
      const p = party(n, id), past = this.pastOf(id), theme = this.old || !p ? null : ISSUES[p.focusIssue]; if (!past.text && !theme) continue;
      L.push({ k: 'who' + id, f: () => ({ who, text: `${pen.pick([`Nézzük ezt a pártot: ${nm(id)}.`, `A következő párt: ${nm(id)}.`, `Egy pillantás erre a pártra: ${nm(id)}.`])} ${past.text || 'A legutóbbi választási eredményéről nincs adat.'}${theme ? ` A kampányban a fő témája ez volt: ${theme}.` : ''}`, g: cards(nm(id), [...(theme ? [['Fő téma', cap(theme), 'a kampányban'] as [string, string, string]] : []), ['Legutóbb', past.share, past.note]]) }) });
    }
    const cam = n.news.filter((x) => x.day < e.day && e.day - x.day < 60 && ['campaign', 'election', 'party'].includes(x.topic)).sort((a, b) => b.w - a.w).slice(0, 4); for (const x of cam) L.push({ k: 'cam' + x.id, f: () => ({ who, text: `${pen.pick(['A kampány híreiből:', 'Ez is a kampány része volt:', 'Még egy hír a választás előtti hetekből:'])} ${quoted(x.title)}.`, g: { k: 'title', title: x.title, sub: fmtDate(x.day) } }) });
    const Q = [...n.regions].sort((a, b) => b.pop - a.pop);
    for (const x of new Set([Q[0], Q[1], Q[Math.floor(Q.length / 2)], Q[Q.length - 1]])) if (x) {
      const k = R.units.filter((q) => q.region === x.id), m: Record<string, number> = {}; for (const q of k) if (q.prev) m[q.prev] = (m[q.prev] ?? 0) + 1;
      const say = [[k.length > 1 ? `${k.length} körzet` : '', this.old ? '' : `${num(x.pop / 1000)} ezer lakos`].filter(Boolean).join(', '), Object.keys(m).length ? `A körzetek legutóbbi győztesei: ${this.tally(m)}` : ''].filter(Boolean);
      if (say.length) L.push({ k: 'rg' + x.id, f: () => ({ who, text: `Figyeljük ezt a térséget: ${x.name}. ${say.join('. ')}.`, g: { k: 'live', mode: 'map' } }) });
    }
    const free = L.filter((x) => !this.said.has(x.k)), left = R.units.slice(0, S.opened).filter((u) => !this.said.has('unit' + u.id));
    // a megnyitott körzetek és a háttéranyag váltakozik
    if (left.length && (this.turn % 2 || !free.length)) { const u = left[left.length - 1]; this.said.add('unit' + u.id); return { who, text: this.unitText(u), g: u.shares ? this.unitGfx(u) : { k: 'live', mode: 'map' } }; }
    if (free.length) { const x = free[pen.r.int(0, Math.min(3, free.length - 1))]; this.said.add(x.k); return x.f(); }
    return { who, text: `Eddig ${num(S.opened)} egység eredménye nyílt meg ${theW(num(R.units.length))} közül. Maradjanak velünk.`, g: { k: 'live', mode: 'map' } };
  }
  /** a gazdaság állása a választás napján: friss választásnál a mai érték, réginél a havi idősorból; `null`, ha arra a napra nincs adat */
  private ecoThen(): { growth: number; infl: number; unemp: number } | null {
    const n = this.w.nation; if (!this.old) return this.w.countries[n.id].eco;
    const [growth, infl, unemp] = ['growth', 'infl', 'unemp'].map((k) => at(n, k, this.e.day)); return growth === undefined || infl === undefined || unemp === undefined ? null : { growth, infl, unemp };
  }
  /**
   * Egy párt előző eredménye mondatban és táblán. A külföldi kezdőállapot csak mandátumokat tárol, szavazatarányt nem: ott az arányról nincs adat.
   * „Korábbi eredmény nélkül” csak az a párt indult, amely egy szavazatarányokkal együtt tárolt jegyzőkönyvből hiányzik.
   */
  private pastOf(id: string): { text: string; share: string; note: string } {
    const n = this.w.nation, B = previousOf(n, this.e), all = B ? counted(n, this.e, B, id) : [], was = B && together(B.list, all), seats = B && together(B.seats, all), lists = this.R.family === 'mixed' || this.R.family === 'regional', none = { text: '', share: 'nincs adat', note: '' };
    /* a homokozóban összevont párt előzménye a tagpártok közös eredménye, ugyanúgy, mint a változás és a második hely mondatában */
    const merged = !!B && all.filter((q) => B.list[q] || B.seats[q]).length > 1, sum = 'az egyesült pártok együtt';
    if (merged && was) return { text: `A benne egyesült pártok a legutóbbi választáson együtt a ${lists ? 'listás ' : ''}szavazatok ${pct(was, 1)}-át szerezték meg.`, share: pct(was, 1), note: sum };
    if (merged && seats) return { text: `A benne egyesült pártok a legutóbbi választáson együtt ${num(seats)} mandátumot szereztek; az akkori szavazatarányukról nincs adat.`, share: `${num(seats)} mandátum`, note: `${sum} · szavazatarány: nincs adat` };
    if (was) return { text: `A párt a legutóbbi ${pct(was, 1)} után vágott neki a választásnak.`, share: pct(was, 1), note: lists ? 'listás eredmény' : 'országos szavazatarány' };
    if (seats) return { text: `A párt a legutóbb szerzett ${num(seats)} mandátum után vágott neki a választásnak; az akkori szavazatarányáról nincs adat.`, share: `${num(seats)} mandátum`, note: 'szavazatarány: nincs adat' };
    if (!B || !Object.keys(B.list).length || all.length > 1) return none;
    return { text: `A párt korábbi ${lists ? 'listás' : 'országos'} eredmény nélkül vágott neki a választásnak.`, share: 'nincs korábbi eredmény', note: fmtDate(B.day) };
  }
  /** A legtöbb mandátumot szerzett párt akkori elnöke, pártelnökként megnevezve; valós személy helyett kitalált szóvivő. `null`, ha az állapot már nem őrzi, ki vezette a pártot. */
  private victor(): { a: Actor; of: Actor } | null {
    const l = this.ranked(this.e.seats), top = l[1]?.[1] === l[0]?.[1] && !this.rest(l[1][0]) ? undefined : l[0]?.[0] /* holtversenyben nincs győztes */, P = top && !this.rest(top) ? party(this.w.nation, top) : undefined, ld = P && leaderAt(this.w, P, this.e.day); if (!P || !ld) return null;
    const of = { ...ld, party: P.id, role: 'pártelnök' }; return { a: speaker(this.w, of, 'party'), of };
  }
  /** a győztes párt nevében megszólaló az élő kapcsoláshoz; az életkora a választás napjára vonatkozik */
  winner(): Cast | null { const v = this.victor(); return v ? { ...castOf(this.w, v.a), ...(isStandIn(v.a) ? {} : { age: ymd(this.e.day).y - v.a.born }) } : null; }
}
