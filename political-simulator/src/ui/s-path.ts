/** Az országos pálya lapjai a helyi pályáról induló játékosnak: a pálya lépcsői, országgyűlési jelöltség, képviselői munka, kormányzati tisztség. Minden érték szimuláció. */
import type { App } from '../app/app.ts';
import { type Child, h, type V } from './vdom.ts';
import { btn, kv, meter, note, num, pct, row, sec, select, slider } from './kit.ts';
import { fmtDate } from '../core/calendar.ts';
import { actor, inGov, isPlayerPm, party } from '../game/context.ts';
import { POLICIES, POLICY, POSTS, type PostId } from '../gov/policies.ts';
import { ASK_DAYS, IND, NAT_ACTIONS, NAT_RULES, STATESEC_MIN, bestPost, canServe, collectsCons, holderValue, homeCons, incompatible, ladder, listRank, natDates, nextStep, nomination, personalVote, postScore, townShare } from '../career/national.ts';

const bar = (l: string, v: number, s: string): V => h('div', { class: 'stat' }, h('span', { class: 'l' }, l), h('span', { class: 'v' }, `${num(v * 100)}%`), h('div', { style: 'margin:5px 0 3px' }, meter(v)), h('span', { class: 's' }, s));
const src = (r: { src: string; url: string }): V => h('a', { href: r.url, target: '_blank', rel: 'noopener' }, r.src);

/** A pálya lépcsői és a következő lépés. */
export function ladderPanel(a: App): V {
  const w = a.w!, L = ladder(w);
  return sec('Az út a miniszterelnökségig', h('p', { class: 'note', style: 'margin:0 0 8px;color:var(--ink)' }, h('b', null, 'Következő lépés: '), nextStep(w)),
    h('ol', { class: 'ladder' }, L.map((s) => h('li', { key: s.id, class: s.state }, h('i', { 'aria-hidden': 'true' }, s.state === 'done' ? '✓' : s.state === 'now' ? '●' : '○'), h('span', null, h('b', null, s.name), s.state === 'now' ? h('em', null, 'itt tartasz') : s.state === 'done' ? h('em', null, 'megvolt') : null, s.state === 'done' ? null : h('small', null, s.text))))),
    note('A lépcsők nem kötelező sorrendet jelentenek: polgármesterség nélkül is lehetsz képviselő, és államtitkárság nélkül is pártelnök. Minden lépés a szimuláció állapotából következik.'));
}

/** Országgyűlési egyéni jelöltség a játékos körzetében. */
export function seatPanel(a: App): V | null {
  const w = a.w!, n = w.nation, p = w.player!, lc = p.local!; if (p.party || n.id !== 'HUN') return null; const nat = p.nat, c = n.cons[homeCons(lc)]; if (!c) return null;
  const D = natDates(w), left = D.election - w.day, P = party(n, lc.bloc), nm = nomination(w), run = nat?.run, got = collectsCons(w), pv = personalVote(w), sh = townShare(w, lc), closed = left <= NAT_RULES.deadline.v, cand = run?.state === 'nom' || run?.state === 'reg';
  const status = !run ? 'még nem jelentkeztél' : run.state === 'asp' ? (run.how === 'party' ? `a párt jelölését kérted; döntés: ${fmtDate(D.decide, 'hu', true)}` : `független jelöltnek készülsz; bejelentés: ${fmtDate(D.deadline, 'hu', true)}`) : run.state === 'nom' ? `a ${P?.short ?? 'párt'} egyéni jelöltje, a listán a(z) ${run.rank}. helyen` : run.state === 'reg' ? 'nyilvántartásba vett független jelölt' : run.state === 'list' ? `csak a listán szerepelsz, a(z) ${run.rank}. helyen` : 'a jelölés meghiúsult';
  const L = nat?.last;
  return sec('Országgyűlési jelöltség',
    kv('Egyéni választókerület', c.name, `${c.seat ? `székhelye ${c.seat}; ` : ''}a településed a körzet választóinak ${pct(sh, 0)}-a`), kv('Mostani képviselő', c.mp ? (c.mp.actor === p.actor ? 'te vagy' : party(n, c.mp.party)?.short ?? (c.mp.party === IND ? 'független' : c.mp.party)) : 'betöltetlen'),
    kv('Következő választás', D.text, `${num(left)} nap múlva`), kv('Jelöltséged', status, run?.note),
    P && nm ? [h('p', { class: 'note', style: 'margin:10px 0 2px' }, 'A párt jelölési döntése (modell): a súlyodat a párt másik lehetséges jelöltjéhez méri.'), row('A te súlyod', nm.me, pct(nm.me, 0)), row(nm.own ? 'Kihívó a párton belül' : nm.incumbent ? 'A körzet mostani képviselője' : 'A helyi szervezet jelöltje', nm.rival, pct(nm.rival, 0)), kv('Várható hely a párt listáján', `${listRank(w)}.`, 'a tekintélyeden, a vezetéssel való viszonyodon és az ismertségeden múlik')] : null,
    kv('Ajánlások függetlenként', `${num(Math.min(got, 9 * NAT_RULES.recs.v))} / ${NAT_RULES.recs.v}`, got >= NAT_RULES.recs.v ? 'összegyűlne' : 'még kevés'), kv('Személyes súlyod a körzetben', `${num(pv * 100)} pont`, 'ismertség, tisztség, a település hangulata, szervezet; modellmutató, nem szavazatarány'),
    L ? kv('Legutóbbi eredményed', L.won ? (L.via === 'smc' ? `megnyerted a körzetet (${pct(L.share, 0)})` : `listáról bejutottál (${L.rank}. hely)`) : L.place ? `${L.place}. hely a körzetben (${pct(L.share, 0)})` : `a lista ${L.rank}. helye nem ért mandátumot`, fmtDate(L.day, 'hu', true)) : null,
    h('div', { class: 'acts', style: 'margin-top:10px' }, P && !cand && run?.state !== 'list' && run?.how !== 'party' ? btn(`A ${P.short} jelölését kérem`, () => a.do({ k: 'nrun', how: 'party' }), { small: true, kind: 'pri', off: closed }) : null, !cand && run?.how !== 'ind' ? btn(P ? 'Kilépek, és függetlenként indulok' : 'Függetlenként indulok', () => a.do({ k: 'nrun', how: 'ind' }), { small: true, off: closed }) : null, run && run.state !== 'list' && run.state !== 'fail' ? btn('Visszalépek', () => a.do({ k: 'nrun', how: '' }), { small: true, kind: 'ghost' }) : null),
    closed && !run ? note('A jelöltek bejelentésének határideje erre a választásra már lejárt.') : null,
    note(`Szabályok: ${NAT_RULES.recs.text} ${NAT_RULES.sheets.text} ${NAT_RULES.deadline.text} Forrás: `, src(NAT_RULES.recs), '.'),
    note(incompatible(D.election) ? `${NAT_RULES.incompat.text} Ha mandátumot szerzel, a helyi megbízatásod megszűnik, és a tisztséget időközi választás tölti be. (${NAT_RULES.incompat.src}${NAT_RULES.incompat.checked ? '' : '; a törvény szövege a fejlesztéskor nem volt elérhető, a pontos szakasz ellenőrizetlen'}.)` : ''),
    note('Az, hogy a párt kit indít, mennyi ajánlás gyűlik össze, és mennyit ér a személyes szavazat, a játék modellje.'));
}

/** Képviselői munka: tekintély, körzet, frakció, heti teendők. */
export function mpPanel(a: App): V | null {
  const w = a.w!, n = w.nation, p = w.player!, nat = p.nat; if (!nat?.mp || p.party) return null; const c = nat.mp.cid ? n.cons.find((x) => x.id === nat.mp!.cid) : undefined, P = party(n, nat.mp.ticket), ask = a.v('np.rs', false);
  return sec('Országgyűlési munka', h('div', { class: 'stats', style: 'margin-bottom:10px' }, bar('Parlamenti tekintély', nat.standing, 'felszólalások, bizottsági munka'), bar('Körzeti beágyazottság', nat.home, 'fogadóórák, helyi ügyek'), bar('Viszony a vezetéssel', nat.loyal, P ? 'frakció és pártvezetés' : 'független képviselő')),
    kv('Mandátum', c ? `egyéni: ${c.name}` : 'országos lista', `${fmtDate(nat.mp.since, 'hu', true)} óta${(nat.terms ?? 0) > 1 ? `, ${nat.terms}. ciklus` : ''}`), kv('Frakció', P ? `${P.short} (${inGov(n, P.id) ? 'kormánypárt' : 'ellenzék'})` : 'független'),
    h('div', { class: 'list', style: 'margin-top:8px' }, NAT_ACTIONS.filter((d) => d.who === 'mp' || (d.who === 'party' && P) || (d.who === 'post' && nat.post)).map((d) => h('button', { key: d.id, type: 'button', class: 'li', disabled: p.actions < d.cost, onclick: () => a.do({ k: 'nact', id: d.id }) }, h('span', { class: 'm' }, h('b', null, d.name), h('small', null, d.hint)), h('span', { class: 'e' }, `${d.cost} idő`)))),
    h('div', { class: 'acts', style: 'margin-top:10px' }, ask ? [btn('Igen, lemondok a mandátumról', () => { a.do({ k: 'nresign', what: 'seat' }); a.set('np.rs', false); }, { small: true, kind: 'danger' }), btn('Mégsem', () => a.set('np.rs', false), { small: true, kind: 'ghost' })] : btn('Lemondás a mandátumról', () => a.set('np.rs', true), { small: true, kind: 'ghost' })),
    note('A szavazásokon a frakcióddal együtt szavazol. A tekintély, a beágyazottság és a viszony értéke a játék modellje.'));
}

/** A miniszterelnök függő felkérése: a lap tetején jelenik meg. */
export function offerCard(a: App): V | null {
  const w = a.w!, n = w.nation, o = w.player?.nat?.offer; if (!o) return null;
  return h('div', { class: 'card hot', key: 'of' }, h('h4', null, o.kind === 'minister' ? 'Miniszteri felkérés' : 'Államtitkári felkérés'), h('p', null, `${actor(n, n.government?.pm)?.q ? 'A miniszterelnök' : actor(n, n.government?.pm)?.name ?? 'A miniszterelnök'} felkért: ${POSTS[o.post as PostId]}. Válaszolhatsz ${fmtDate(o.due, 'hu', true).replace(/\.$/, '')}-ig.`), h('p', null, h('small', null, 'Szimulált esemény.')), h('div', { class: 'acts' }, btn('Elfogadom', () => a.do({ k: 'noffer', ok: true }), { small: true, kind: 'pri' }), btn('Elhárítom', () => a.do({ k: 'noffer', ok: false }), { small: true, kind: 'ghost' })));
}
/** Kormányzati tisztség: kérés, megbízatás, miniszteri javaslat. */
export function postPanel(a: App): V | null {
  const w = a.w!, n = w.nation, p = w.player!, lc = p.local!, nat = p.nat; if (!nat || p.party || isPlayerPm(w) || (!nat.mp && !nat.post)) return null; const g = n.government, P = party(n, lc.bloc), ok = canServe(w), o = nat.offer, bp = bestPost(w), cool = w.day - (nat.asked ?? -9999) < 180;
  const post = nat.post, pol = post?.kind === 'minister' ? POLICIES.filter((d) => d.post === post.post) : [], pid = a.v('np.pol', pol[0]?.id ?? ''), d = POLICY.get(pol.some((x) => x.id === pid) ? pid : pol[0]?.id ?? ''), to = d ? a.v<number>('np.to.' + d.id, n.policy[d.id]) : 0;
  return sec('Kormányzati tisztség',
    post ? [kv('Megbízatásod', post.kind === 'minister' ? 'miniszter' : 'államtitkár', `${POSTS[post.post as PostId]}, ${fmtDate(post.since, 'hu', true)} óta`), post.kind === 'statesec' ? [row('A te súlyod a tárcánál', postScore(w, post.post), pct(postScore(w, post.post), 0)), row('A miniszter súlya', holderValue(w, post.post), pct(holderValue(w, post.post), 0))] : null]
      : [kv('Megbízatásod', 'nincs', ok ? undefined : !P ? 'független képviselőként nem kaphatsz' : !inGov(n, lc.bloc) ? `a ${P.short} ellenzékben van` : g?.caretaker ? 'ügyvivő kormány idején nincs kinevezés' : 'képviselői mandátum kell hozzá'), ok ? row(`Súlyod (${POSTS[bp as PostId]})`, postScore(w, bp), `${pct(postScore(w, bp), 0)} / ${pct(STATESEC_MIN, 0)}`) : null],
    ok && !o ? h('div', { class: 'acts', style: 'margin-top:10px' }, !post ? btn('Államtitkári megbízatást kérek', () => a.do({ k: 'nask', kind: 'statesec', post: bp }), { small: true, off: cool || p.influence < 6 }) : null, post?.kind !== 'minister' ? btn('Miniszteri megbízatást kérek', () => a.do({ k: 'nask', kind: 'minister', post: post?.post ?? bp }), { small: true, off: cool || p.influence < 6 }) : null) : null,
    post ? h('div', { class: 'acts', style: 'margin-top:10px' }, post.kind === 'minister' ? btn('A tárca döntései', () => a.set('tab.office', 'dec'), { small: true, kind: 'pri' }) : null, btn('Lemondok a megbízatásról', () => a.do({ k: 'nresign', what: 'post' }), { small: true, kind: 'ghost' })) : null,
    post?.kind === 'minister' ? (d ? h('div', { class: 'card', style: 'margin-top:12px' }, h('h4', null, 'Törvényjavaslat a tárcád területén'), select(d.id, pol.map((x) => [x.id, x.name] as [string, string]), (v) => a.set('np.pol', v), 'Szabályozási terület'), slider(d.name, to, d.min, d.max, d.step, (v) => a.set('np.to.' + d.id, v), (v) => `${num(v, d.step < 1 ? 1 : 0)} ${d.unit}`, { sub: `most: ${num(n.policy[d.id], d.step < 1 ? 1 : 0)} ${d.unit}` }), h('div', { class: 'acts' }, btn('Benyújtom', () => { const r = a.do({ k: 'nbill', changes: [{ policy: d.id, to }] }); if (r.ok) a.set('np.to.' + d.id, undefined); }, { small: true, kind: 'pri', off: to === n.policy[d.id] })), note('A javaslatot a kormánypárt nevében nyújtod be; a parlament a szokásos rendben tárgyalja. Befolyásba kerül.')) : note('Ennek a tárcának a területén a játék nem tart nyilván módosítható szabályozást.')) : null,
    note(`A miniszterelnök havonta mérlegeli a felkérést; magad fél évente kérhetsz megbízatást (6 befolyás). Miniszteri megbízatást ${ASK_DAYS} nap államtitkári munka után kérhetsz. A súlyok a játék modelljének értékei.`));
}
export type { Child };
