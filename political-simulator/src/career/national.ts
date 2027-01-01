/**
 * Országos pálya helyi indulásból (Magyarország): országgyűlési egyéni jelöltség pártjelöltként vagy függetlenként, mandátum és
 * összeférhetetlenség, képviselői munka, államtitkári és miniszteri megbízatás, majd a pártelnökségen át a miniszterelnökség.
 * A jogi szabályok a forrásukkal együtt a NAT_RULES-ban állnak; minden más érték modellfeltevés. A játékos kitalált szereplő.
 */
import type { Actor, ElectionRecord, LocalCareer, Mp, NatCareer, Player, World } from '../world/types.ts';
import type { Count } from '../politics/election.ts';
import type { Outcome } from '../local/gov.ts';
import { countPlurality } from '../institutions/electoral.ts';
import { clamp, clamp01, dexp } from '../core/dmath.ts';
import { fmtDate, ymd } from '../core/calendar.ts';
import { actor, because, inGov, isPlayerPm, news, party, politicians, rngOf } from '../game/context.ts';
import { makeName, poolOf } from '../actors/names.ts';
import { ROWS, fullName } from '../local/data.ts';
import { govOf, keyOf, townPop } from '../local/gov.ts';
import { POLICY, POSTS, type PostId } from '../gov/policies.ts';
import { POST_SKILL, appointAll } from '../world/nation.ts';
import { createBill, snap } from '../gov/parliament.ts';
import { norm } from '../gov/effects.ts';
import { leaveOffice } from '../local/career.ts';
import { vacate } from '../politics/life.ts';

/** A független képviselő jelölése a mandátumoknál: nincs mögötte párt. */
export const IND = 'FUGG';
const NVI = 'Nemzeti Választási Iroda: Jelölt, lista állítása – országgyűlési választások', NVI_URL = 'https://www.valasztas.hu/orszaggyulesi-valasztasok3';
/** Jogi szabályok, forrással. Az összeférhetetlenség forrása a törvény szövege (lásd docs/HELYI_ES_ORSZAGOS_PALYA.md). */
export const NAT_RULES = {
  recs: { v: 500, text: 'Egyéni választókerületben a jelöléshez legalább 500 választópolgár érvényes ajánlása kell; a jelölt párt jelöltjeként vagy függetlenként indulhat.', src: NVI, url: NVI_URL },
  sheets: { v: 69, text: 'Ajánlóív a szavazás napját megelőző 69. napot követően igényelhető.', src: NVI, url: NVI_URL },
  deadline: { v: 37, text: 'A jelöltet legkésőbb a szavazást megelőző 37. napon 16 óráig kell bejelenteni.', src: NVI, url: NVI_URL },
  withdraw: { v: 3, text: 'A jelölésről a szavazást megelőző harmadik nap 16 óráig lehet lemondani.', src: NVI, url: NVI_URL },
  incompat: { v: 2014, text: 'Az országgyűlési képviselő nem lehet polgármester és helyi önkormányzati képviselő: a 2014-ben megalakult Országgyűléstől a két megbízatás összeférhetetlen.', src: 'Az Országgyűlésről szóló 2012. évi XXXVI. törvény, összeférhetetlenségi szabályok', url: 'https://njt.hu/jogszabaly/2012-36-00-00', checked: false },
};
/** Érvényes-e a választás napján a képviselői és a helyi megbízatás összeférhetetlensége. */
export const incompatible = (day: number): boolean => ymd(day).y >= NAT_RULES.incompat.v;

const yes = (text: string): Outcome => ({ ok: true, text }), no = (text: string): Outcome => ({ ok: false, text });
const log = (w: World, text: string, inbox = false): Outcome => { const p = w.player!; p.log.push({ day: w.day, text }); if (inbox) p.inbox++; return yes(text); };
export const natOf = (p: Player): NatCareer => (p.nat ??= { standing: 0, home: 0, loyal: 0.5 });
/** A játékos települése szerinti országgyűlési egyéni választókerület sorszáma. */
export const homeCons = (lc: LocalCareer): number => ROWS[lc.town].o;
/** A település súlya a körzetben: a választópolgárok aránya (a főpolgármesternél a teljes körzet). */
export const townShare = (w: World, lc: LocalCareer): number => (lc.office === 'capital' ? 1 : clamp(ROWS[lc.town].v / Math.max(1, w.nation.cons[homeCons(lc)]?.electors ?? 1), 0.03, 1));
const use = (w: World, k: string): number => { const n = w.nation, kk = 'nuse:' + k, x = n.effect[kk] ?? 0, last = n.effect[kk + ':d'] ?? w.day, v = x * dexp(-(w.day - last) / 60); n.effect[kk] = v + 1; n.effect[kk + ':d'] = w.day; return 1 / (1 + 0.45 * v); };
const mpIndex = (w: World): number => w.nation.mps.findIndex((m) => m.actor === w.player?.actor);

/** Személyes szavazat a körzetben (0–1, modell): helyi ismertség a település súlyával, tisztség, a település hangulata, szervezet, körzeti beágyazottság. */
export function personalVote(w: World): number {
  const p = w.player, lc = p?.local; if (!p || !lc) return 0; const nat = p.nat, sh = townShare(w, lc), k = 0.4 + 0.6 * sh, led = lc.office === 'mayor' || lc.office === 'capital', g = led ? govOf(w.local, lc.office === 'capital' ? -1 : lc.town) : undefined, me = actor(w.nation, p.actor), cid = w.nation.cons[homeCons(lc)]?.id;
  return clamp01(lc.known * (0.3 + 0.7 * sh) + (lc.office === 'capital' ? 0.25 : lc.office === 'mayor' ? 0.18 * k : lc.office === 'councillor' ? 0.04 : 0) + (g ? clamp((g.sat - 50) / 100, -0.15, 0.2) * k : 0) + 0.12 * lc.chapter + (nat?.mp && nat.mp.cid === cid ? 0.1 + 0.3 * nat.home : 0.15 * (nat?.home ?? 0)) + 0.1 * (me?.fame ?? 0));
}
export interface Nomination { me: number; rival: number; incumbent: boolean; own: boolean }
/** A párt jelölési döntésének alapja (modell): a játékos súlya a körzetben a párt másik lehetséges jelöltjéhez mérve. A párt a hivatalban lévő képviselőjét előnyben részesíti. */
export function nomination(w: World): Nomination | null {
  const p = w.player, lc = p?.local, n = w.nation; if (!p || !lc) return null; const P = party(n, lc.bloc), c = n.cons[homeCons(lc)]; if (!P?.active || !c) return null;
  const nat = p.nat, inc = c.mp?.party === P.id ? n.mps.find((m) => m.cid === c.id) : undefined, own = !!inc && inc.actor === p.actor;
  const me = clamp01(0.75 * personalVote(w) + 0.25 * (nat?.standing ?? 0) + 0.2 * ((nat?.loyal ?? 0.5) - 0.5));
  return { me, rival: own ? 0.15 : inc ? clamp(0.42 + 0.25 * inc.loyalty, 0.42, 0.68) : clamp(0.16 + 0.3 * P.org, 0.16, 0.46), incumbent: !!inc && !own, own };
}
/** Várható hely a párt országos listáján (modell): a parlamenti tekintélyen, a vezetéssel való viszonyon, az ismertségen és a tisztségen múlik. */
export function listRank(w: World): number {
  const p = w.player, lc = p?.local, me = actor(w.nation, p?.actor); if (!p || !lc || !me) return 99; const nat = p.nat;
  const off = lc.office === 'capital' ? 0.3 : lc.office === 'mayor' ? 0.1 + 0.1 * clamp(Math.log10(Math.max(10000, townPop(keyOf(lc.town))) / 10000), 0, 1.3) : 0;
  const s = clamp01(0.45 * (nat?.standing ?? 0) + 0.25 * (nat?.loyal ?? 0.5) + 0.35 * me.fame + off + (nat?.post?.kind === 'minister' ? 0.3 : nat?.post ? 0.12 : 0));
  return Math.max(2, Math.round(3 + 150 * (1 - s) ** 1.6));
}
/** Mennyi ajánlást tudna összegyűjteni a játékos a körzetben (modell). */
export function collectsCons(w: World): number {
  const lc = w.player?.local; if (!lc) return 0; const c = w.nation.cons[homeCons(lc)], sh = townShare(w, lc);
  return Math.round((c?.electors ?? 0) * 0.03 * (0.1 + lc.known * (0.3 + 0.7 * sh) + 0.2 * (w.player?.nat?.home ?? 0)) * (0.4 + lc.chapter));
}

/** Jelentkezés országgyűlési egyéni jelöltnek a település körzetében (how: party = a párt jelölését kéri, ind = független, '' = visszalépés). */
export function seekSeat(w: World, how: string): Outcome {
  const p = w.player, lc = p?.local, n = w.nation; if (!p || !lc || n.id !== 'HUN') return no('Országgyűlési jelöltséget helyi pályáról indíthatsz.');
  if (p.party) return no('Pártelnökként a pártod országos listáját vezeted; a körzetekben a párt jelöltjei indulnak.');
  const nat = natOf(p), left = w.countries[n.id].nextElection - w.day, ci = homeCons(lc), c = n.cons[ci]; if (!c) return no('A településhez a modellben nem tartozik egyéni választókerület.');
  if (how === '') { if (!nat.run) return no('Nem jelentkeztél jelöltnek.'); if (left <= NAT_RULES.withdraw.v && (nat.run.state === 'nom' || nat.run.state === 'reg')) return no('A jelölésről a szavazást megelőző harmadik napig lehet lemondani.'); delete nat.run; return log(w, 'Visszaléptél az országgyűlési jelöltségtől.'); }
  if (left <= NAT_RULES.deadline.v) return no(`A jelöltek bejelentésének határideje (a szavazást megelőző ${NAT_RULES.deadline.v}. nap) már lejárt.`);
  if (nat.run && (nat.run.state === 'nom' || nat.run.state === 'reg')) return no('Már jelölt vagy ebben a körzetben.');
  if (how === 'party') {
    const P = party(n, lc.bloc); if (!P?.active) return no('Pártjelölt csak országos párt tagjaként lehetsz. Függetlenként 500 ajánlással indulhatsz.');
    if (nat.run?.how === 'party' && nat.run.state === 'list') return no('A párt ebben a ciklusban már döntött: listás helyet kaptál.');
    if (!lc.office && !lc.county && lc.terms < 1 && !nat.mp) return no('A párt jelöléséhez előbb helyi tisztséget kell szerezned (önkormányzati képviselő vagy polgármester). Függetlenként 500 ajánlással enélkül is indulhatsz.');
    nat.run = { cons: ci, how: 'party', day: w.day, state: 'asp' }; const out = log(w, `Jelentkeztél a ${P.short} jelöltjének: ${c.name}. A párt a szavazás előtti ${NAT_RULES.sheets.v}. napon dönt a jelöltjéről.`); if (left <= NAT_RULES.sheets.v) decideNomination(w); return out;
  }
  if (how === 'ind') {
    const was = party(n, lc.bloc)?.active ? lc.bloc : '';
    if (was) { // függetlenként csak a pártból kilépve lehet indulni
      lc.bloc = IND; nat.loyal = 0; const st = w.local; if (st && lc.office === 'mayor') st.mayor[lc.town] = IND; if (st?.capital && lc.office === 'capital') st.capital.bloc = IND;
      if (nat.post) endPost(w, 'Kiléptél a pártból, ezért a kormányzati megbízatásod megszűnt.'); const i = mpIndex(w); if (i >= 0) { n.mps[i].party = IND; if (nat.mp) nat.mp.ticket = IND; const cc = n.cons.find((x) => x.id === n.mps[i].cid); if (cc?.mp) cc.mp.party = IND; }
    }
    nat.run = { cons: ci, how: 'ind', day: w.day, state: 'asp' };
    return log(w, `${was ? `Kiléptél a pártodból (${party(n, was)?.short}), és független` : 'Független'} jelöltként készülsz az országgyűlési választásra: ${c.name}. A nyilvántartásba vételhez ${NAT_RULES.recs.v} ajánlás kell a szavazás előtti ${NAT_RULES.deadline.v}. napig.`);
  }
  return no('Ismeretlen jelölési mód.');
}
/** A párt döntése a körzet jelöltjéről és a listás helyről. */
function decideNomination(w: World): void {
  const p = w.player!, lc = p.local!, nat = natOf(p), run = nat.run!, nm = nomination(w), c = w.nation.cons[run.cons], P = party(w.nation, lc.bloc);
  if (!nm || !P) { run.state = 'fail'; run.note = 'A párt megszűnt, a jelölés meghiúsult.'; log(w, run.note, true); return; }
  run.rank = listRank(w);
  if (nm.me >= nm.rival) { run.state = 'nom'; log(w, `A ${P.short} téged indít egyéni jelöltként: ${c.name}. Az országos listán a(z) ${run.rank}. helyet kaptad. Az ajánlásokat a párt helyi szervezete gyűjti össze.`, true); }
  else { run.state = 'list'; run.note = nm.incumbent ? 'A párt a körzet hivatalban lévő képviselőjét indítja újra.' : 'A párt a helyi szervezet másik jelöltjét választotta.'; log(w, `${run.note} Az országos listán a(z) ${run.rank}. helyet kaptad.`, true); }
}
/** A független jelölt nyilvántartásba vétele: megvan-e az 500 ajánlás. */
function registerIndependent(w: World): void {
  const p = w.player!, nat = natOf(p), run = nat.run!, got = collectsCons(w), c = w.nation.cons[run.cons];
  if (got >= NAT_RULES.recs.v) { run.state = 'reg'; log(w, `A választási bizottság nyilvántartásba vett független jelöltként (${c.name}): ${Math.min(got, 9 * NAT_RULES.recs.v)} ajánlást adtál le.`, true); }
  else { run.state = 'fail'; run.note = `Nem gyűlt össze az ${NAT_RULES.recs.v} ajánlás (nagyjából ${got} lett meg).`; log(w, `${run.note} Nem indulhatsz a választáson.`, true); }
}

/** A választási motor kapcsolója: a játékos egyéni jelöltsége módosítja a körzet szavazatait. Igaz, ha a mandátumokat újra ki kell osztani. */
export function candidacyVotes(w: World, ct: Count): boolean {
  const p = w.player, lc = p?.local, run = p?.nat?.run, n = w.nation; if (!p || !lc || !run || n.id !== 'HUN' || p.party || (run.state !== 'nom' && run.state !== 'reg')) return false; const x = ct.cons[run.cons]; if (!x) return false;
  const v = { ...x.votes }, pv = personalVote(w);
  if (run.state === 'nom') { if (!(lc.bloc in v)) return false; v[lc.bloc] = Math.round(v[lc.bloc] * clamp(0.92 + 0.4 * pv, 0.92, 1.25)); }
  else { const s = clamp(0.015 + 0.55 * pv ** 1.2, 0.015, 0.5); for (const k of Object.keys(v)) v[k] = Math.round(v[k] * (1 - s)); v[IND] = Math.round(x.valid * s); }
  ct.cons[run.cons] = countPlurality(x.id, x.region, v); return true;
}
const taken = (w: World): Set<string> => new Set(w.nation.mps.map((m) => m.name));
/** A játékos a képviselői helyre ül (a hely korábbi, a motor által kiosztott neve helyett). */
function take(w: World, m: Mp): void { const p = w.player!, me = actor(w.nation, p.actor)!, nat = natOf(p); m.name = me.name; m.actor = me.id; delete m.q; delete m.approx; delete m.unknown; m.loyalty = clamp(0.45 + 0.5 * nat.loyal, 0.2, 1); const c = m.cid ? w.nation.cons.find((x) => x.id === m.cid) : undefined; if (c) c.mp = { party: m.party, name: me.name, actor: me.id }; }
/** A hely új, kitalált képviselőt kap (a játékos nem ül tovább rajta). */
function refill(w: World, m: Mp): void { const r = rngOf(w, 'career'); m.name = makeName(r, poolOf(w.nation.id), r.bool(0.34) ? 1 : 0, taken(w)); delete m.actor; delete m.q; const c = m.cid ? w.nation.cons.find((x) => x.id === m.cid) : undefined; if (c) c.mp = { party: m.party, name: m.name }; }

/** A választási motor kapcsolója a mandátumok kiosztása után: a játékos helye, az eredmény rögzítése és az összeférhetetlenség. */
export function afterParliamentElection(w: World, rec: ElectionRecord): void {
  const n = w.nation, p = w.player, lc = p?.local;
  if (rec.seats[IND]) { rec.names[IND] = ['független', '#8d8f96']; for (const x of n.news.slice(-4)) if (x.data?.election === rec.id) x.body = x.body.replace(/undefined (\d+)/g, 'független $1'); }
  if (!p || !lc || n.id !== 'HUN') return; const me = actor(n, p.actor); if (!me) return; const nat = natOf(p), run = nat.run, was = nat.mp;
  if (!p.party) {
    // a mandátum nem öröklődik: a motor a győztes párt körzeti képviselőjét a helyén hagyhatja, ezért a játékos csak a saját eredménye alapján kap helyet
    for (const m of n.mps) if (m.actor === me.id) refill(w, m);
    const ticket = run?.how === 'ind' ? IND : lc.bloc, c = run ? n.cons[run.cons] : undefined; let via: 'smc' | 'list' | undefined, last: NonNullable<NatCareer['last']> | undefined;
    if (run && c && (run.state === 'nom' || run.state === 'reg')) {
      const sh = rec.shares?.[c.id] ?? {}, o = Object.entries(sh).sort((a, b) => b[1] - a[1]), won = rec.winners?.[c.id] === ticket, m = won ? n.mps.find((x) => x.cid === c.id) : undefined; if (m) { take(w, m); via = 'smc'; }
      last = { day: w.day, cons: run.cons, ticket, share: sh[ticket] ?? 0, place: o.findIndex(([k]) => k === ticket) + 1, won: !!m };
    }
    if (!via && run && run.how === 'party' && run.rank && (run.state === 'nom' || run.state === 'list')) {
      // a lista mélysége (modell): az előrébb álló jelöltek egy része egyéni körzetben nyer, ezért a lista a megszerzett listás helyeknél tovább ér
      const ls = rec.listSeats?.[lc.bloc] ?? 0, reach = ls + Math.round(0.6 * Math.min(rec.smc?.[lc.bloc] ?? 0, ls)), l = n.mps.filter((m) => m.party === lc.bloc && m.cid === null && !m.actor), m = ls > 0 && run.rank <= reach ? [...l].reverse().find((x) => !x.q) ?? l.at(-1) : undefined; if (m) { take(w, m); via = 'list'; }
      last = { ...(last ?? { day: w.day, cons: run.cons, ticket, share: 0, place: 0, won: false }), rank: run.rank, reach, won: !!m };
    }
    if (last) { if (via) last.via = via; nat.last = last; }
  }
  delete nat.run; const m = n.mps.find((x) => x.actor === me.id), L = nat.last?.day === w.day ? nat.last : undefined, cn = L ? n.cons[L.cons]?.name : '';
  if (m) {
    nat.mp = { since: was?.since ?? w.day, cid: m.cid, ticket: m.party }; nat.terms = (nat.terms ?? 0) + 1; nat.standing = Math.max(nat.standing, 0.08); if (!was) lc.run = ''; if (m.cid) nat.home = Math.max(nat.home, 0.25);
    log(w, `${L?.via === 'smc' ? `Megnyerted a körzetet (${cn}, ${Math.round(L.share * 100)}%)` : L?.via === 'list' ? `${L.place ? `A körzetben a(z) ${L.place}. helyen végeztél (${Math.round(L.share * 100)}%), de a` : 'A'} párt listájának ${L.rank}. helyéről bejutottál` : 'Mandátumot szereztél'}: országgyűlési képviselő ${was ? 'maradtál' : 'lettél'}.`, true);
    if (!was && !p.party) news(w, { topic: 'election', w: 0.4, title: `${fullName(ROWS[lc.town])} politikusa az Országgyűlésben: ${me.name}`, body: `${L?.via === 'smc' ? `${cn} egyéni mandátumát a szavazatok ${Math.round(L.share * 100)} százalékával szerezte meg` : 'Pártja országos listájáról jutott mandátumhoz'}${m.party === IND ? ', független jelöltként' : ''}.`, actors: [me.id], tone: 0.2, data: { election: rec.id } });
    if (incompatible(w.day)) endLocalOffices(w);
  } else {
    delete nat.mp;
    if (L) log(w, `${L.place ? `A körzetben (${cn}) a(z) ${L.place}. helyen végeztél (${Math.round(L.share * 100)}%)` : 'Egyéni körzetben nem indultál'}${L.rank ? `; a listán a(z) ${L.rank}. helyed nem ért mandátumot (a lista nagyjából a(z) ${L.reach}. helyig jutott)` : ''}. ${was ? 'A mandátumod megszűnt.' : 'Nem szereztél mandátumot.'}`, true);
    else if (was) log(w, 'Nem indultál a választáson: a képviselői mandátumod a ciklussal megszűnt.', true);
  }
  setNatRole(w);
}
/** Összeférhetetlenség: a megválasztott képviselő helyi megbízatásai megszűnnek; a megüresedett tisztséget időközi választás tölti be. */
export function endLocalOffices(w: World): void {
  const lc = w.player?.local; if (!lc) return; const had = lc.office, cty = !!lc.county; if (!had && !cty) return;
  const t = `Országgyűlési képviselőként nem lehetsz ${had === 'councillor' ? 'önkormányzati képviselő' : had ? 'polgármester' : 'vármegyei közgyűlési tag'} (összeférhetetlenség): a helyi megbízatásod megszűnt${had === 'mayor' || had === 'capital' ? ', a tisztséget időközi választás tölti be' : ''}.`;
  delete lc.county; lc.run = ''; if (had) leaveOffice(w, t, 'incompat'); else w.player!.log.push({ day: w.day, text: t });
}
/**
 * Országgyűlési mandátum megüresedése: a politikai eseménymotor (src/politics/life.ts) kezeli. Egyéni körzeti mandátumnál a hely
 * betöltetlen marad, és időközi választás dönt róla (ha az általános választás közelsége miatt nem tartható, a párt a listájáról tölti be);
 * listás mandátumnál a párt azonnal új, kitalált képviselőt nevez meg. Visszaadja, hogy lesz-e időközi választás.
 */
export function vacateParliamentSeat(w: World, index: number, why: string): boolean {
  const n = w.nation, m = n.mps[index]; if (!m) return false; const mine = !!m.actor && m.actor === w.player?.actor;
  vacate(w, m, why); if (mine && w.player?.nat) delete w.player.nat.mp;
  return !!n.mps[index]?.vacant;
}

export interface NatActionDef { id: string; name: string; hint: string; cost: number; who: 'mp' | 'party' | 'post' }
export const NAT_ACTIONS: NatActionDef[] = [
  { id: 'speech', name: 'Felszólalás az ülésen', hint: 'Parlamenti tekintélyt és némi országos ismertséget hoz.', cost: 1, who: 'mp' },
  { id: 'committee', name: 'Bizottsági munka', hint: 'Lassan, de tartósan építi a tekintélyedet és a szakpolitikai tudásodat.', cost: 2, who: 'mp' },
  { id: 'question', name: 'Kérdés a kormányhoz', hint: 'Ellenzékből ismertséget hoz; kormánypárti képviselőként a körzeted ügyeit viszed a miniszter elé.', cost: 1, who: 'mp' },
  { id: 'district', name: 'Fogadóóra a körzetben', hint: 'A körzeti beágyazottság a következő jelölésnél és a szavazatoknál számít.', cost: 1, who: 'mp' },
  { id: 'caucus', name: 'Frakciómunka', hint: 'Javítja a viszonyodat a frakció és a párt vezetésével: ezen múlik a listás hely és a kormányzati megbízatás.', cost: 1, who: 'party' },
  { id: 'ministry', name: 'Minisztériumi munka', hint: 'Államtitkárként és miniszterként a tárca teljesítményét és a saját szakmai súlyodat növeli.', cost: 2, who: 'post' },
];
/** Heti képviselői és kormányzati munka. */
export function mpAct(w: World, id: string): Outcome {
  const p = w.player, lc = p?.local, n = w.nation, d = NAT_ACTIONS.find((x) => x.id === id); if (!p || !lc || !d) return no('Nincs ilyen teendő.'); const nat = natOf(p), me = actor(n, p.actor)!;
  if (d.who === 'post' ? !nat.post : !nat.mp) return no(d.who === 'post' ? 'Ehhez kormányzati megbízatás kell.' : 'Ehhez országgyűlési képviselőnek kell lenned.'); if (d.who === 'party' && !party(n, nat.mp!.ticket)) return no('Független képviselőként nincs frakciód.');
  if (p.actions < d.cost) return no('Ezen a héten már nincs rá időd. Hétfőn új hét kezdődik.'); p.actions -= d.cost;
  const r = rngOf(w, 'player'), k = use(w, id), up = (x: 'standing' | 'home' | 'loyal', v: number): void => { nat[x] = clamp01(nat[x] + v * (1 - nat[x])); }, pc = (v: number): number => Math.round(v * 100);
  switch (id) {
    case 'speech': { const s = (0.5 + 0.7 * me.skills.rhetoric + r.n(0, 0.1)) * k; up('standing', 0.008 * s); me.fame = clamp01(me.fame + 0.002 * s); return log(w, `Felszólaltál az ülésen: ${s > 0.8 ? 'a beszédedet többen idézték' : 'a felszólalás rendben lezajlott'}. Parlamenti tekintélyed ${pc(nat.standing)}%.`); }
    case 'committee': { const s = (0.5 + 0.7 * me.skills.policy) * k; up('standing', 0.014 * s); me.skills.policy = Math.min(0.9, me.skills.policy + 0.004); return log(w, `Bizottsági munka. Parlamenti tekintélyed ${pc(nat.standing)}%.`); }
    case 'question': { const s = (0.45 + 0.6 * me.skills.media + r.n(0, 0.1)) * k, opp = !inGov(n, nat.mp!.ticket), realMin = !!n.government?.ministers.some((m) => actor(n, m.actor)?.q); if (opp) { me.fame = clamp01(me.fame + 0.004 * s); up('standing', 0.006 * s); } else { up('home', 0.012 * s); up('standing', 0.004 * s); } return log(w, opp ? `Kérdést tettél fel a kormánynak: ${s > 0.75 ? 'a válasz a híradókba is bekerült' : realMin ? 'a tárca írásban válaszolt' : 'a miniszter kitérő választ adott'}.` : realMin ? 'A körzeted ügyében kérdezted a minisztert: a tárca vizsgálatot indít.' : 'A körzeted ügyében kérdezted a minisztert: ígéretet kaptál a vizsgálatra.'); }
    case 'district': { const s = (0.6 + 0.4 * me.traits.openness + r.n(0, 0.1)) * k; up('home', 0.03 * s); lc.known = clamp01(lc.known + 0.012 * s * (1 - lc.known)); return log(w, `Fogadóóra a körzetben. Körzeti beágyazottságod ${pc(nat.home)}%.`); }
    case 'caucus': { const s = (0.5 + 0.6 * me.skills.diplomacy) * k; up('loyal', 0.02 * s); return log(w, `Frakciómunka. Viszonyod a vezetéssel ${pc(nat.loyal)}%.`); }
    case 'ministry': { const need = POST_SKILL[nat.post!.post as PostId] ?? 'policy', s = (0.5 + 0.8 * me.skills[need]) * k, m = n.government?.ministers.find((x) => x.actor === me.id); up('standing', 0.008 * s); me.skills[need] = Math.min(0.92, me.skills[need] + 0.003); if (m) m.output = clamp(m.output + 0.015 * s, 0, 1); return log(w, `Minisztériumi munka (${POSTS[nat.post!.post as PostId]}). Szakértelmed ${pc(me.skills[need])}%.`); }
  }
  return no('Ismeretlen teendő.');
}

/** A játékos súlya egy tárcánál (modell): tekintély, viszony a vezetéssel, szakértelem, ismertség. */
export const postScore = (w: World, post: string): number => { const p = w.player, me = actor(w.nation, p?.actor), nat = p?.nat; return me && nat ? 0.4 * nat.standing + 0.2 * nat.loyal + 0.3 * me.skills[POST_SKILL[post as PostId] ?? 'policy'] + 0.1 * me.fame : 0; };
/** A legjobban illő tárca a szakértelem alapján. */
export const bestPost = (w: World): string => { const me = actor(w.nation, w.player?.actor), l = (Object.keys(POSTS) as PostId[]).filter((x) => x !== 'pm'); return me ? [...l].sort((a, b) => me.skills[POST_SKILL[b]] - me.skills[POST_SKILL[a]] || (a < b ? -1 : 1))[0] : 'social'; };
/** A tárca jelenlegi vezetőjének mért súlya (modell): szakértelem és teljesítmény. */
export const holderValue = (w: World, post: string): number => { const m = w.nation.government?.ministers.find((x) => x.post === post), a = actor(w.nation, m?.actor); return m && a ? 0.55 * a.skills[POST_SKILL[post as PostId] ?? 'policy'] + 0.45 * m.output : 0; };
export const STATESEC_MIN = 0.5, STATESEC_DAYS = 365, ASK_DAYS = 180;
/** Lehet-e kormányzati megbízatása: a pártja kormányon van, ő maga képviselő, és nem pártelnök. */
export const canServe = (w: World): boolean => { const p = w.player, lc = p?.local, g = w.nation.government; return !!p && !!lc && !!p.nat?.mp && !p.party && !!g && !g.caretaker && inGov(w.nation, lc.bloc) && !isPlayerPm(w); };
function appoint(w: World, kind: 'statesec' | 'minister', post: string): void {
  const p = w.player!, lc = p.local!, n = w.nation, g = n.government!, me = actor(n, p.actor)!, nat = natOf(p); nat.post = { kind, post, since: w.day }; delete nat.offer;
  if (kind === 'minister') { because(w, 'minister:' + post, ['a kormányfő a játékos szereplőjét kérte fel a tárca élére', 'a játékos döntése: elfogadta a felkérést'], 2);
    const old = g.ministers.find((m) => m.post === post), o = actor(n, old?.actor); if (o) o.role = 'volt miniszter'; g.ministers = g.ministers.filter((m) => m !== old); g.ministers.push({ post, actor: me.id, since: w.day, delegated: true, output: 0.5, party: lc.bloc }); me.since = w.day; }
  setNatRole(w); news(w, { topic: 'politics', w: kind === 'minister' ? 0.5 : 0.3, title: kind === 'minister' ? `Új miniszter: ${me.name}` : `Új államtitkár: ${me.name}`, body: `${POSTS[post as PostId]}: ${kind === 'minister' ? 'a tárca élén' : 'államtitkárként'} ${me.name} folytatja a munkát.`, actors: [me.id, g.pm] });
  log(w, kind === 'minister' ? `Kineveztek miniszternek: ${POSTS[post as PostId]}. A tárca döntései mostantól hozzád kerülnek.` : `Államtitkár lettél: ${POSTS[post as PostId]}.`, true);
}
/** A megbízatás vége; miniszternél a tárcát a kormány újra betölti. */
function endPost(w: World, text: string): void {
  const p = w.player!, n = w.nation, g = n.government, nat = natOf(p), post = nat.post; if (!post) return; delete nat.post;
  if (g && g.ministers.some((m) => m.actor === p.actor)) { because(w, 'minister:' + post.post, [/^Lemondtál/.test(text) ? 'a játékos döntése: a játékos szereplője lemondott a miniszteri megbízatásáról' : /kikerült a kormányból/.test(text) ? 'a játékos szereplőjének pártja kikerült a kormányból, miniszteri megbízatása megszűnt' : 'a játékos szereplőjének miniszteri megbízatása megszűnt', 'a tárcát a kormányfő újra betöltötte'], 2);
    g.ministers = g.ministers.filter((m) => m.actor !== p.actor); appointAll(n, rngOf(w, 'career'), poolOf(n.id), ymd(w.day).y, w.day, [{ post: post.post as PostId, party: g.parties[0] }]); }
  log(w, text, true); setNatRole(w);
}
/** A miniszterelnök havi mérlegelése: felkéri-e a játékost államtitkárnak vagy miniszternek. */
function considerOffer(w: World): void {
  const p = w.player!, nat = natOf(p); if (!canServe(w) || nat.offer || w.day - (nat.asked ?? -9999) < 180) return;
  if (!nat.post) { const post = bestPost(w); if (postScore(w, post) >= STATESEC_MIN) { nat.offer = { kind: 'statesec', post, day: w.day, due: w.day + 21 }; p.inbox++; p.log.push({ day: w.day, text: `A miniszterelnök államtitkárnak kért fel: ${POSTS[post as PostId]}. Három heted van válaszolni.` }); } }
  else if (nat.post.kind === 'statesec' && w.day - nat.post.since >= STATESEC_DAYS && ministerOk(w, nat.post.post, 0.1)) { nat.offer = { kind: 'minister', post: nat.post.post, day: w.day, due: w.day + 21 }; p.inbox++; p.log.push({ day: w.day, text: `A miniszterelnök miniszternek kért fel: ${POSTS[nat.post.post as PostId]}. Három heted van válaszolni.` }); }
}
/** Átveheti-e a tárcát: a mostani miniszter a saját pártjáé (vagy párton kívüli szakember), és a játékos súlya meghaladja az övét. */
const ministerOk = (w: World, post: string, margin: number): boolean => { const g = w.nation.government, m = g?.ministers.find((x) => x.post === post), lc = w.player?.local; return !!g && !!lc && (!m || ((m.party === lc.bloc || m.party === null) && m.actor !== g.pm)) && postScore(w, post) > holderValue(w, post) + margin; };
/** Válasz a felkérésre. */
export function answerPostOffer(w: World, ok: boolean): Outcome {
  const p = w.player, nat = p?.nat; if (!p || !nat?.offer) return no('Nincs függő felkérésed.'); const o = nat.offer;
  if (!ok) { delete nat.offer; nat.asked = w.day; nat.loyal = clamp01(nat.loyal - 0.04); return log(w, 'Udvariasan elhárítottad a felkérést.'); }
  if (!canServe(w)) { delete nat.offer; return no('A felkérés már nem érvényes.'); } appoint(w, o.kind, o.post); return yes('Elfogadtad a felkérést.');
}
/** A játékos maga kér kormányzati megbízatást. */
export function askPost(w: World, kind: string, post = ''): Outcome {
  const p = w.player, lc = p?.local; if (!p || !lc) return no('Nincs helyi pályád.'); const nat = natOf(p);
  if (!canServe(w)) return no('Kormányzati megbízatást akkor kérhetsz, ha képviselő vagy, és a pártod kormányon van.'); if (w.day - (nat.asked ?? -9999) < 180) return no('Fél éven belül nem kérhetsz újra.'); if (p.influence < 6) return no('Ehhez 6 befolyás kell.');
  if (kind === 'statesec') { if (nat.post) return no('Már van kormányzati megbízatásod.'); const t = post in POSTS && post !== 'pm' ? post : bestPost(w); p.influence -= 6; nat.asked = w.day; if (postScore(w, t) < STATESEC_MIN - 0.06) { nat.loyal = clamp01(nat.loyal - 0.03); return log(w, actor(w.nation, w.nation.government?.pm)?.q ? 'A kinevezésre most nem került sor: a frakcióban és a bizottságokban végzett munkád növeli az esélyedet.' : 'A miniszterelnök szerint még korai: előbb a frakcióban és a bizottságokban kell bizonyítanod.'); } appoint(w, 'statesec', t); return yes('Államtitkár lettél.'); }
  if (kind === 'minister') { if (nat.post?.kind === 'minister') return no('Már miniszter vagy.'); const t = nat.post?.post ?? (post in POSTS && post !== 'pm' ? post : bestPost(w)); if (!(nat.post && w.day - nat.post.since >= ASK_DAYS) && nat.standing < 0.7) return no(`Miniszteri megbízatást legalább ${ASK_DAYS} nap államtitkári munka után vagy 70%-os parlamenti tekintéllyel kérhetsz.`); p.influence -= 6; nat.asked = w.day; if (!ministerOk(w, t, 0.05)) { nat.loyal = clamp01(nat.loyal - 0.05); return log(w, 'A miniszterelnök nem cseréli le a tárca vezetőjét: a súlyod még nem haladja meg az övét.'); } appoint(w, 'minister', t); return yes('Miniszter lettél.'); }
  return no('Ismeretlen kérés.');
}
/** Lemondás a kormányzati megbízatásról (what: post) vagy a képviselői mandátumról (what: seat). */
export function resign(w: World, what: string): Outcome {
  const p = w.player, nat = p?.nat; if (!p || !nat) return no('Nincs miről lemondani.');
  if (what === 'post') { if (!nat.post) return no('Nincs kormányzati megbízatásod.'); endPost(w, 'Lemondtál a kormányzati megbízatásodról.'); return yes('Lemondtál.'); }
  if (what === 'seat') { const i = mpIndex(w); if (i < 0 || !nat.mp) return no('Nincs képviselői mandátumod.'); if (p.party) return no('Pártelnökként a mandátumodról a párt ügyeinek rendezése után mondhatsz le.'); const by = vacateParliamentSeat(w, i, 'lemondott a mandátumáról'); delete nat.mp; log(w, `Lemondtál a képviselői mandátumodról.${by ? ' A körzetben időközi választást tartanak.' : ' A helyedet a párt listájáról töltik be.'}`); setNatRole(w); return yes('Lemondtál a mandátumodról.'); }
  return no('Ismeretlen lépés.');
}
/** Miniszterként törvényjavaslat a saját tárca területén; a kormánypárt nevében kerül a parlament elé. */
export function ministerBill(w: World, changes: { policy: string; to: number }[]): Outcome {
  const p = w.player, lc = p?.local, n = w.nation, nat = p?.nat, me = actor(n, p?.actor); if (!p || !lc || !me || nat?.post?.kind !== 'minister' || !n.government?.ministers.some((m) => m.actor === me.id)) return no('Törvényjavaslatot miniszterként, a saját tárcád területén nyújthatsz be.');
  const ch = (changes ?? []).filter((x) => POLICY.get(x.policy)?.post === nat.post!.post).map((x) => { const d = POLICY.get(x.policy)!; return { policy: d.id, from: n.policy[d.id], to: snap(d, x.to) }; }).filter((x) => x.to !== x.from).slice(0, 3); if (!ch.length) return no('A javaslat nem tartalmaz változást a tárcád területén.');
  if (n.bills.some((b) => !['law', 'rejected', 'withdrawn'].includes(b.stage) && b.changes.some((x) => ch.some((y) => y.policy === x.policy)))) return no('Erről már tárgyal a parlament.');
  const size = ch.reduce((s, x) => s + Math.abs(norm(x.policy, x.to) - norm(x.policy, x.from)), 0), k = Math.round(4 + 26 * size); if (p.influence < k) return no(`Ehhez ${k} befolyás kell.`); p.influence -= k;
  let sup = 0; for (const x of ch) { const d = POLICY.get(x.policy)!; for (const g of n.groups) sup += g.size * (d.groups[g.id] ?? 0) * (norm(d.id, x.to) - norm(d.id, x.from)) * 3; }
  const b = createBill(w, { by: lc.bloc, actor: me.id, changes: ch, support: sup }); natOf(p).standing = clamp01(nat.standing + 0.01); return log(w, `Miniszterként benyújtottad: ${b.title}.`);
}

/** A szereplő megnevezése az országos tisztsége szerint; null, ha nincs ilyen. */
export const natRole = (p: Player): string | null => (p.nat?.post?.kind === 'minister' ? 'miniszter' : p.nat?.post ? 'államtitkár' : p.nat?.mp ? 'országgyűlési képviselő' : null);
function setNatRole(w: World): void { const p = w.player, me = actor(w.nation, p?.actor); if (!p || !me || p.party || isPlayerPm(w)) return; const r = natRole(p); if (r) me.role = r; else if (['miniszter', 'államtitkár', 'országgyűlési képviselő'].includes(me.role)) me.role = p.local?.office === 'capital' ? 'főpolgármester' : p.local?.office === 'mayor' ? 'polgármester' : p.local?.office === 'councillor' ? 'önkormányzati képviselő' : 'helyi politikus'; }

/** A pártelnöki tisztújítás esélye (modell). Nyitott tisztújításon (az elnök lemondott) a mezőny legerősebb jelöltjéhez, egyébként a hivatalban lévő elnökhöz mérjük a játékost. */
export function leadChance(w: World): { ch: number; open: boolean; pm: boolean } | null {
  const p = w.player, lc = p?.local, n = w.nation; if (!p || !lc) return null; const P = party(n, lc.bloc), me = actor(n, p.actor); if (!P?.active || !me) return null; const L = actor(n, P.leader), nat = p.nat;
  const s = (z: Actor): number => 0.9 * z.fame + 0.5 * z.skills.rhetoric + 0.012 * (z.approval - 45) + 0.4 * z.traits.charisma, led = lc.office === 'mayor' || lc.office === 'capital';
  const mine = s(me) + 0.55 * (nat?.standing ?? 0) - 0.3 + 0.1 * lc.chapter + (nat?.post?.kind === 'minister' ? 0.12 : nat?.post ? 0.05 : 0) + (lc.office === 'capital' ? 0.18 : led ? 0.08 : 0) + (nat?.mp ? 0.05 : 0);
  const open = !L?.active || n.threads.some((x) => !x.over && x.kind === 'leadership' && x.data.party === P.id && !!x.data.forced), decline = clamp(1 - (n.support[P.id] ?? 0) / Math.max(0.01, n.effect['sup0:' + P.id] ?? 0.1), -0.3, 0.6);
  if (open || !L) { const f = politicians(n, P.id).filter((z) => z.id !== me.id && z.id !== L?.id && z.fame > 0.35).sort((a, b) => s(b) - s(a))[0]; return { ch: clamp(0.5 + 0.9 * (mine - (f ? s(f) : 0.8)), 0.05, 0.9), open: true, pm: false }; }
  const pm = n.government?.pm === L.id && !n.government.caretaker;
  return { ch: clamp(0.5 + 0.9 * (mine - s(L) - 0.18 - (pm ? 0.45 : 0)) + 0.5 * decline, 0.02, 0.85), open: false, pm };
}

/** Sikertelen pártelnöki kihívás következménye: romlik a viszony a vezetéssel; gyenge támogatottságú kihívás után a miniszterelnök a kormányzati megbízatást is visszavonja. */
export function afterFailedBid(w: World, ch: number, open: boolean): void { const p = w.player, nat = p?.nat; if (!p || !nat) return; if (open) return; nat.loyal = clamp01(nat.loyal - 0.25); if (nat.post && ch < 0.3) endPost(w, 'A sikertelen kihívás után a miniszterelnök visszavonta a kormányzati megbízatásodat.'); }

/** A pálya lépcsői a felülethez: hol tart a játékos, és mi a következő lépés. */
export interface Step { id: string; name: string; state: 'done' | 'now' | 'open'; text: string }
export function ladder(w: World): Step[] {
  const p = w.player, lc = p?.local, n = w.nation; if (!p || !lc) return []; const nat = p.nat, held = new Set(nat?.held ?? []), pm = isPlayerPm(w), chair = !!p.party, min = nat?.post?.kind === 'minister', sec = nat?.post?.kind === 'statesec', mp = !!nat?.mp, led = lc.office === 'mayor' || lc.office === 'capital', P = party(n, lc.bloc), gov = inGov(n, lc.bloc);
  const st = (now: boolean, id: string): Step['state'] => (now ? 'now' : held.has(id) ? 'done' : 'open');
  return [
    { id: 'local', name: 'Helyi politikus', state: lc.office || mp || chair || pm ? 'done' : 'now', text: 'Ismertség és helyi szervezet építése, majd jelöltség az önkormányzati választáson.' },
    { id: 'councillor', name: 'Önkormányzati képviselő', state: st(lc.office === 'councillor', 'councillor'), text: 'Egyéni választókerületben vagy kompenzációs listán szerzett mandátum; innen polgármesterjelöltként vagy országgyűlési jelöltként léphetsz tovább.' },
    { id: 'mayor', name: lc.office === 'capital' ? 'Főpolgármester' : 'Polgármester', state: st(led, 'mayor'), text: 'A település vezetése: az elégedettség és az ismertség a legerősebb érv az országgyűlési jelöltséghez.' },
    { id: 'mp', name: 'Országgyűlési képviselő', state: st(mp && !min && !sec && !chair && !pm, 'mp'), text: mp ? 'A parlamenti tekintély, a körzeti beágyazottság és a vezetéssel való viszony dönt a listás helyről és a kormányzati megbízatásról.' : `Kérd a pártod jelölését a körzetedben, vagy indulj függetlenként ${NAT_RULES.recs.v} ajánlással. A megválasztott képviselő helyi megbízatása megszűnik.` },
    { id: 'statesec', name: 'Államtitkár', state: st(sec, 'statesec'), text: !mp ? 'Képviselőként, kormánypárt tagjaként kaphatsz felkérést.' : gov ? 'A miniszterelnök felkér, ha a súlyod eléri a szükséges szintet; magad is kérheted.' : `${P ? `A ${P.short} most ellenzékben van` : 'Független képviselőként nincs kormánypártod'}: kormányzati megbízatáshoz kormánypárt tagjának kell lenned.` },
    { id: 'minister', name: 'Miniszter', state: st(min, 'minister'), text: min ? 'A tárca döntései hozzád kerülnek, és törvényjavaslatot nyújthatsz be a területeden.' : `Legalább ${STATESEC_DAYS} nap államtitkári munka után, ha a súlyod meghaladja a tárca vezetőjéét.` },
    { id: 'chair', name: 'Pártelnök', state: st(chair && !pm, 'chair'), text: chair ? 'Te vezeted a pártot: a választási győzelem vagy egy koalíciós megállapodás miniszterelnökké tesz.' : 'A párt tisztújításán szerezhető meg; hivatalban lévő miniszterelnökkel szemben csak akkor van esély, ha a párt gyengül. Saját pártot is alapíthatsz.' },
    { id: 'pm', name: 'Miniszterelnök', state: pm ? 'now' : 'open', text: 'A legtöbb mandátumot szerző párt elnöke alakít kormányt, egyedül vagy koalícióban.' },
  ];
}

/** A pálya következő lépése egy mondatban, a mostani állapotból. */
export function nextStep(w: World): string {
  const p = w.player, lc = p?.local, n = w.nation; if (!p || !lc) return ''; const nat = p.nat, D = natDates(w), left = D.election - w.day, P = party(n, lc.bloc), pc = (v: number): string => `${Math.round(v * 100)}%`;
  if (isPlayerPm(w)) return 'Miniszterelnök vagy: a pálya csúcsán állsz. A kormány ügyeit a Döntések és a Kormány lapon intézed.';
  if (p.party) return `Pártelnökként a következő országgyűlési választás (${D.text}) megnyerése vagy egy koalíciós megállapodás tesz miniszterelnökké.`;
  if (nat?.offer) return `Felkérést kaptál (${nat.offer.kind === 'minister' ? 'miniszter' : 'államtitkár'}, ${POSTS[nat.offer.post as PostId]}): válaszolj rá ${fmtDate(nat.offer.due, 'hu', true).replace(/\.$/, '')}-ig.`;
  if (nat?.run?.state === 'asp') return nat.run.how === 'party' ? `Jelentkeztél a párt jelöltjének: a döntés ${fmtDate(D.decide, 'hu', true).replace(/\.$/, '')}-án lesz. Addig növeld a súlyodat a körzetben.` : `Független jelöltként ${fmtDate(D.deadline, 'hu', true).replace(/\.$/, '')}-ig kell leadnod az ${NAT_RULES.recs.v} ajánlást: építs ismertséget és szervezetet.`;
  if (nat?.run?.state === 'nom' || nat?.run?.state === 'reg') return `Jelölt vagy az országgyűlési választáson (${D.text}): a szavazatod a helyi ismertségeden, a tisztségeden és a település hangulatán múlik.`;
  if (nat?.run?.state === 'list') return `A párt listáján a(z) ${nat.run.rank}. helyen szerepelsz: a választás (${D.text}) dönti el, mandátumot ér-e.`;
  if (nat?.mp && !nat.run && left < 300 && left > NAT_RULES.deadline.v) return `A mandátumod a választásig (${D.text}) szól: ha folytatnád, ${P ? 'kérd újra a párt jelölését' : 'jelentkezz újra független jelöltnek'} ${fmtDate(D.deadline, 'hu', true).replace(/\.$/, '')}-ig, különben nem leszel jelölt.`;
  if (nat?.post?.kind === 'minister') { const x = leadChance(w); return `Miniszterként a tárcád ügyeiben döntesz. A miniszterelnökséghez a pártelnökséget kell megszerezned a tisztújításon${x ? ` (az esélyed most ${pc(x.ch)})` : ''}.`; }
  if (nat?.post) return `Államtitkárként dolgozz a tárcán és a frakcióban: miniszteri megbízatást ${ASK_DAYS} nap után kérhetsz, ha a súlyod (${pc(postScore(w, nat.post.post))}) meghaladja a miniszterét (${pc(holderValue(w, nat.post.post))}).`;
  if (nat?.mp) { if (!P) return 'Független képviselőként kormányzati megbízatást nem kaphatsz; saját pártot alapíthatsz, vagy a körzeted képviseletére építhetsz.'; if (canServe(w)) return `Építsd a parlamenti tekintélyedet és a viszonyodat a vezetéssel: az államtitkári felkéréshez ${pc(STATESEC_MIN)} súly kell, most ${pc(postScore(w, bestPost(w)))}.`; const x = leadChance(w); return `A ${P.short} ellenzékben van: építsd a tekintélyedet, és készülj a következő választásra (${D.text}). A pártelnöki tisztújításon az esélyed most ${pc(x?.ch ?? 0)}.`; }
  if (left <= NAT_RULES.deadline.v) return `Az országgyűlési jelöltek bejelentésének határideje lejárt; a következő választás után újra jelentkezhetsz. Addig a helyi pályádat építsd.`;
  if (lc.office || lc.terms > 0) return `Kérd a pártod jelölését a körzetedben, vagy indulj függetlenként ${NAT_RULES.recs.v} ajánlással: a következő országgyűlési választás ${D.text}, jelentkezni ${fmtDate(D.deadline, 'hu', true).replace(/\.$/, '')}-ig lehet.`;
  return 'Szerezz helyi ismertséget, építs szervezetet, és jelentkezz képviselő- vagy polgármesterjelöltnek a következő önkormányzati választásra.';
}

/** Napi léptetés: a jelöltség határidői, a mandátum és a megbízatás ellenőrzése, heti és havi folyamatok. wd: a hét napja (1 = hétfő). */
export function stepNational(w: World, wd: number): void {
  const p = w.player, lc = p?.local, n = w.nation; if (!p || !lc || n.id !== 'HUN') return; const nat = natOf(p), me = actor(n, p.actor); if (!me) return; const left = w.countries[n.id].nextElection - w.day;
  if (nat.run?.state === 'asp') { if (p.party) delete nat.run; else if (nat.run.how === 'party' && left <= NAT_RULES.sheets.v) decideNomination(w); else if (nat.run.how === 'ind' && left <= NAT_RULES.deadline.v) registerIndependent(w); }
  if (nat.mp && !nat.run && !p.party && left === 120) log(w, 'A következő országgyűlési választás 120 nap múlva lesz. A mandátumod csak akkor folytatódhat, ha újra jelölt leszel: kérd a jelölést a Politikai karrier lapon.', true);
  // a mandátum és a megbízatás követése: a világ más folyamatai (kormányváltás, átalakítás) is megszüntethetik
  const m = n.mps.find((x) => x.actor === me.id); if (nat.mp && !m) { delete nat.mp; log(w, 'A képviselői mandátumod megszűnt.', true); } else if (m && !nat.mp) nat.mp = { since: w.day, cid: m.cid, ticket: m.party }; else if (m && nat.mp) { nat.mp.cid = m.cid; nat.mp.ticket = m.party; }
  if (nat.post) { const g = n.government; if (isPlayerPm(w) || p.party) { const was = nat.post; delete nat.post; if (g && isPlayerPm(w) && g.ministers.some((x) => x.actor === me.id)) { because(w, 'minister:' + was.post, ['a tárca korábbi vezetője (a játékos szereplője) kormányfő lett; a tárca élére új miniszter került'], 2); g.ministers = g.ministers.filter((x) => x.actor !== me.id); appointAll(n, rngOf(w, 'career'), poolOf(n.id), ymd(w.day).y, w.day, [{ post: was.post as PostId, party: g.parties[0] }]); } }
    else if (!g || !inGov(n, lc.bloc)) endPost(w, 'A pártod kikerült a kormányból: a megbízatásod megszűnt.'); else if (nat.post.kind === 'minister' && !g.ministers.some((x) => x.actor === me.id)) endPost(w, 'A kormány átalakításakor a tárcát más kapta: a miniszteri megbízatásod megszűnt.'); else if (nat.post.kind === 'statesec' && g.since > nat.post.since && !nat.mp) endPost(w, 'Az új kormány más államtitkárt nevezett ki.'); }
  if (nat.offer && (w.day > nat.offer.due || !canServe(w))) { delete nat.offer; log(w, 'A felkérés lejárt; a miniszterelnök mást kért fel.'); }
  const h = (nat.held ??= []), mark = (id: string, on: boolean): void => { if (on && !h.includes(id)) h.push(id); }; mark('councillor', lc.office === 'councillor'); mark('mayor', lc.office === 'mayor' || lc.office === 'capital'); mark('mp', !!nat.mp); mark('statesec', nat.post?.kind === 'statesec'); mark('minister', nat.post?.kind === 'minister'); mark('chair', !!p.party); mark('pm', isPlayerPm(w));
  if (wd === 1) {
    nat.loyal = clamp01(nat.loyal + 0.004 * (0.5 - nat.loyal)); nat.standing = clamp01(nat.standing * 0.999 + (nat.post ? 0.002 * Math.max(0, 0.6 - nat.standing) : nat.mp ? 0.002 * Math.max(0, 0.25 - nat.standing) : 0)); nat.home = clamp01(nat.home * 0.997 + (nat.mp?.cid ? 0.003 * Math.max(0, 0.4 - nat.home) : 0));
    const top = nat.post?.kind === 'statesec' ? 0.28 : nat.mp ? (nat.mp.cid ? 0.15 : 0.12) : 0; if (me.fame < top) me.fame = clamp01(me.fame + 0.02 * (top - me.fame));
  }
  if (ymd(w.day).d === 5) considerOffer(w);
  setNatRole(w);
}
/** A következő országgyűlési választás napja és a jelöltség fontos határnapjai a felülethez. */
export const natDates = (w: World): { election: number; decide: number; deadline: number; text: string } => { const e = w.countries[w.nation.id].nextElection; return { election: e, decide: e - NAT_RULES.sheets.v, deadline: e - NAT_RULES.deadline.v, text: fmtDate(e, 'hu', true) }; };
