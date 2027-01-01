/**
 * Az amerikai képernyő „Saját pálya” füle: amíg nincs futó pálya, a kitalált szereplő létrehozása; utána a szereplő helyzete, a döntésre váró kérdések, a most megtehető lépések, a heti munkamegosztás, a futó verseny és a pálya naplója.
 * A játékos mindig kitalált személy, és így is van megjelölve; valós személy egyik vezérlőnek sem lehet a célja. A parancsok kizárólag az `App.us` útján futnak; hogy egy lépés most lehetséges-e, azt a motor próbája mondja meg
 * (s-usa-cmd.ts: `dry`), elküldött parancs nélkül. Amíg az óra jár, a lépések listája zárva van: a válasz naponta változhatna.
 */
import type { App } from '../app/app.ts';
import type { World } from '../world/types.ts';
import type { UsCommand } from '../usa/types.ts';
import { ymd } from '../core/calendar.ts';
import * as US from '../usa/view.ts';
import { btn, empty, field, kv, note, num, sec, seg, select, slider, stat } from './kit.ts';
import { dayL, pageOf } from './s-usa-bits.ts';
import { AGE, blank, capital, dry, EFFORT_HU, type Form, formGaps, isOpen, leanOf, optionsIn, partiesIn, partyNameGap, percents, probe, rebalance, runRows, say, seatFits, startCmd, unitOfOffice } from './s-usa-cmd.ts';
import { AXIS_ENDS, badge, day, fold, goPerson, goState, goUs, n2, p0, p1, ptagOf, ptg, titled, topOf, vbadge, vt, whys, windowed } from './s-usa-kit.ts';
import { nomCard, raceCard } from './s-usa-elect.ts';
import { usMapShow } from './usmap-hud.ts';
import { type Child, h, type V } from './vdom.ts';

/** A parancs elküldése; az elutasítás oka a `key` helyén is megjelenik. Siker esetén igaz. */
export function send(a: App, key: string, c: UsCommand): boolean { const e = a.us(c); a.ui['usa.err'] = e === null ? null : { key, t: e }; a.redraw(); return e === null; }
/** A `key` helyén legutóbb kapott elutasítás. */
export function refusal(a: App, key: string): Child { const e = a.v<{ key: string; t: string } | null>('usa.err', null); return e && e.key === key ? h('p', { class: 'uerr', role: 'alert', key: 'err' }, say(a.w!, e.t)) : null; }
/** Fut-e pálya: van játékos, él, és nem vonult vissza. */
const card0 = (w: World): US.PersonCard | null => US.playerView(w)?.card ?? null;
const running = (a: App): boolean => a.speed > 0;
const warn = (t: string): V => h('p', { class: 'uerr', key: 'w' }, t);

export function tabCareer(a: App): V {
  const w = a.w!, P = US.playerView(w), end = w.player?.us?.end; if (!P) return h('div', { key: 'me-start', ref: topOf('me|start') }, entry(a));
  if (a.paused?.why === 'decision') a.ui['me.jump'] = a.paused.day; const c = P.card, dead = !!end || c.dead !== undefined, out = c.out !== undefined; return h('div', { key: 'me-run', ref: topOf('me|run') }, head(a, P), dead || out ? null : questions(a, P.pend), dead ? null : actions(a, c, out), dead ? null : effort(a), race(a, P), log(a, P),
    dead || out ? sec('Új pálya', note(dead ? 'A szereplő elhunyt, a pálya lezárult. Új, kitalált szereplővel ugyanebben a világban lehet folytatni.' : 'A szereplő visszavonult. Újabb indulással visszatérhet, vagy új, kitalált szereplővel kezdhetsz ugyanebben a világban.'), fold(a, 'me.new', h('b', null, 'Új szereplő létrehozása'), () => entry(a))) : null);
}

// ================================================================ a pálya kezdete
function entry(a: App): Child {
  const w = a.w!, f = a.v<Form | null>('me.f', null) ?? blank(); a.ui['me.f'] = f; const up = (x: Partial<Form>): void => { Object.assign(f, x); a.ui['usa.err'] = null; a.redraw(); }, gaps = formGaps(w, f), gap = (k: string): string | undefined => gaps.find((g) => g.k === k)?.t, year = ymd(w.day).y;
  /* a kiválasztott hely próbája: a törvényes feltételeket és a pártonkívüli testületek tömbjét csak a motor tudja eldönteni; a név itt még lehet hiányos */ const no = f.of && f.as && f.party && !running(a) && !gap('age') ? dry(w, startCmd(w, gap('name') ? { ...f, name: 'Minta Anna Júlia' } : f, year)) : null;
  const states = US.stateList(w).filter((s) => s.k === 'state').sort((x, y) => x.hu.localeCompare(y.hu, 'hu')), q = f.q.trim().toLowerCase(), hit = states.filter((s) => !q || s.hu.toLowerCase().includes(q) || s.id.toLowerCase() === q), st = states.find((s) => s.st === f.st);
  const pickSt = (i: number): void => { const same = f.party !== '' && f.party !== '-' && partiesIn(w, i).some((p) => p.p.id === f.party); up({ st: i, q: '', of: '', as: '', ...(same || f.party === '-' ? {} : { party: '', cu: '' }) }); };
  return [
    h('p', { class: 'lead2', key: 'ld' }, 'A szereplőd kitalált személy: a neve nem lehet valós közszereplőé, és senkit nem szorít ki valós hivatalából a választási úton kívül.'),
    sec('1. A szereplő', field('Teljes név', f.name, (v) => up({ name: v }), { max: 60, ph: 'például Kovács Anna Júlia' }), f.name.trim() && gap('name') ? warn(gap('name')!) : null,
      h('div', { class: 'fr ufr' }, seg([['1', 'Nő'], ['0', 'Férfi']], String(f.sx), (v) => up({ sx: +v as 0 | 1 }), 'Nem')), slider('Életkor', f.age, AGE[0], AGE[1], 1, (v) => up({ age: v }), (v) => `${v} év`, { sub: 'Az elnöki tisztséghez legalább 35 év kell, a többinél a tagállam szabályai döntenek.' })),
    sec('2. Tagállam', st ? h('div', { class: 'li on', key: 'sel' }, h('span', { class: 'm' }, h('b', null, st.hu), h('small', null, `${num(st.pop.v ?? 0)} lakos `, vbadge(st.pop))), h('span', { class: 'e' }, btn('Másik tagállam', () => up({ st: -1, of: '', as: '' }), { small: true })))
      : [field('Keresés', f.q, (v) => up({ q: v }), { ph: 'például Ohio', enter: () => hit[0] && pickSt(hit[0].st) }), h('div', { class: 'list uscr', key: 'l' }, hit.map((s) => h('button', { key: s.id, type: 'button', class: 'li', onclick: () => pickSt(s.st) }, h('span', { class: 'm' }, h('b', null, s.hu)), h('span', { class: 'e' }, `${num((s.pop.v ?? 0) / 1e6, 1)} millió lakos`)))), hit.length ? null : empty('Nincs ilyen nevű tagállam.')]),
    st ? [partyPick(a, f, up), f.party ? placePick(a, f, up) : null] : null,
    sec('', f.party && st ? gaps.filter((g) => g.k !== 'party').map((g) => h('p', { class: 'note', key: g.k }, g.t)) : note('A tagállam kiválasztása után választhatsz pártot és kezdőhelyet.'), no !== null ? warn(say(w, no)) : refusal(a, 'start'),
      h('div', { class: 'acts' }, btn('A pálya kezdése', () => { if (send(a, 'start', startCmd(w, f, year))) { a.ui['me.f'] = null; a.ui['o.me.new'] = false; a.toast('A pálya elkezdődött.'); } }, { kind: 'pri', off: gaps.length > 0 || no !== null }))),
  ];
}
function partyPick(a: App, f: Form, up: (x: Partial<Form>) => void): Child {
  const w = a.w!, L = partiesIn(w, f.st), S = f.party && f.party !== '-' ? US.partySheet(w, f.party) : null, cu = S?.currents.filter((c) => c.end === undefined) ?? [];
  return [sec('3. Párt', h('div', { class: 'list' }, L.map((p) => h('button', { key: p.p.id, type: 'button', class: `li${f.party === p.p.id ? ' on' : ''}`, 'aria-pressed': f.party === p.p.id ? 'true' : 'false', onclick: () => up({ party: p.p.id, cu: '', of: '', as: '' }) }, h('span', { class: 'm' }, h('b', null, ptg(a, p.p)), h('small', null, p.exp.v === null ? 'nincs országos becslés' : [`várható országos arány: ${p1(p.exp.v)} `, badge(p.exp.b)])), p.only ? h('span', { class: 'e' }, `csak itt: ${p.only}`) : null)),
      h('button', { key: '-', type: 'button', class: `li${f.party === '-' ? ' on' : ''}`, 'aria-pressed': f.party === '-' ? 'true' : 'false', onclick: () => up({ party: '-', cu: '', of: '', as: '' }) }, h('span', { class: 'm' }, h('b', null, 'Független'), h('small', null, 'párttagság és áramlat nélkül; elnökjelöltséget csak párt adhat'))))),
    cu.length > 1 ? sec(titled('Áramlat a párton belül', badge(cu[0].w.b)), h('div', { class: 'list' }, h('button', { key: '', type: 'button', class: `li${f.cu === '' ? ' on' : ''}`, onclick: () => up({ cu: '' }) }, h('span', { class: 'm' }, h('b', null, 'A legközelebbi'), h('small', null, 'a szereplő sorsolt irányához legközelebb álló áramlat'))),
      cu.map((c) => h('button', { key: c.id, type: 'button', class: `li${f.cu === c.id ? ' on' : ''}`, onclick: () => up({ cu: c.id }) }, h('span', { class: 'm' }, h('b', null, c.n), h('small', null, leanOf(c.pos, S!.pos, AXIS_ENDS))), h('span', { class: 'e' }, h('b', null, vt(c.w, p0)), 'befolyás')))), note('Az áramlatok neve általános modellnév.')) : null];
}
function placePick(a: App, f: Form, up: (x: Partial<Form>) => void): Child {
  const w = a.w!, L = optionsIn(w, f.st, running(a)), seats = L.filter((o) => o.k === 'seat'), fit = seats.filter((o) => seatFits(w, o, f.party === '-' ? '' : f.party)), runs = L.filter((o) => o.k === 'run' && !(f.party === '-' && o.of === 'P')), open = runs.filter(isOpen), shut = runs.filter((o) => !isOpen(o));
  const row = (o: (typeof L)[number], off = false): V => h('button', { key: o.k + o.of, type: 'button', disabled: off, class: `li${f.of === o.of && f.as === o.k ? ' on' : ''}`, 'aria-pressed': f.of === o.of && f.as === o.k ? 'true' : 'false', onclick: () => up({ of: o.of, as: o.k }) }, h('span', { class: 'm' }, h('b', null, capital(o.t)), h('small', null, o.day ? `választás: ${day(o.day)} · ${o.note}` : o.note)), h('span', { class: 'e' }, US.LEVEL_HU[US.officeBrief(w.us!, o.of)?.lv ?? 'L']));
  return [sec(`4. Hol kezdődjön?`, h('h4', { class: 'uh4' }, 'Betöltetlen vagy név nélküli hely átvétele'), note('Olyan testületi helyek, amelyeknek nincs név szerint nyilvántartott betöltőjük. A testület pártösszetétele nem változik.'), fit.length ? h('div', { class: 'list' }, windowed(a, 'me.seat', fit, 8, (o) => row(o))) : empty('Ebben a tagállamban most nincs ezzel a pártállással betölthető hely.'),
      seats.length > fit.length ? note(`További ${num(seats.length - fit.length)} hely más párthoz kötött, ezért ezzel a pártállással nem vehető át.`) : null,
      h('h4', { class: 'uh4' }, 'Indulás a következő választáson'), open.length ? h('div', { class: 'list' }, windowed(a, 'me.runo', open, 10, (o) => row(o))) : empty('Ebben a tagállamban most egyetlen tisztségre sem nyitott a nevezés.'),
      shut.length ? fold(a, 'me.shut', h('b', null, `Most nem nyitott nevezések (${num(shut.length)})`), () => [note('A nevezés legfeljebb 14 hónappal a választás előtt nyílik, és az előválasztás előtt zárul. A pálya megkezdése után ezekért is indulhatsz, amikor megnyílnak.'), h('div', { class: 'list' }, windowed(a, 'me.runs', shut, 12, (o) => row(o, true)))]) : null)];
}

// ================================================================ ki és hol
function head(a: App, P: NonNullable<ReturnType<typeof US.playerView>>): V {
  const w = a.w!, c = P.card, row = c.of ? US.officeRow(w, c.of) : null, u = c.of ? unitOfOffice(c.of) : '', cand = P.race ? `jelölt: ${P.race.title}` : P.nom ? `elnökjelöltségre pályázik (${P.nom.y})` : '', next = c.next;
  const sheet = (): void => { if (/^(pl|sd|cty):/.test(u)) goUs(a, 'local', { 'usa.loc': u }); else if (u.startsWith('st:')) { a.ui['usa.st.sec'] = /^S[UL]:/.test(c.of) ? 'leg' : 'over'; goState(a, +u.slice(3)); } else if (u.startsWith('cd:')) usMapShow(a, u); else goUs(a, 'fed', { 'usa.fed': 'pres' }); };
  return h('section', { class: 'sec', key: 'who' }, h('div', { class: 'uhead' }, h('div', null, h('h3', null, c.n), h('div', { class: 'pr' }, ptagOf({ tag: c.tag, ...(c.fic ? { fic: c.fic } : {}), me: 1 }), ptg(a, c.bg ?? c.p), c.cu ? h('span', { class: 'dimt' }, c.cu) : null), h('small', null, `${c.age} éves${c.homeHu ? `, lakóhelye: ${c.homeHu}, ${c.stHu}` : `, ${c.stHu}`}`))),
    c.dead !== undefined ? kv('Elhunyt', day(c.dead)) : c.out !== undefined ? kv('Visszavonult', day(c.out)) : kv('Tisztség', c.of ? capital(c.title) : cand ? capital(cand) : 'tisztség nélkül', c.of && cand ? cand : c.bg && c.of ? 'jogilag pártonkívüli tisztség' : undefined),
    c.of && c.until ? kv('A megbízatás vége', day(c.until)) : null, row?.nextEl ? kv('A hely következő választása', day(row.nextEl), row.nextEl > w.day ? `${num(row.nextEl - w.day)} nap múlva` : undefined) : null, next ? kv('Új megbízatása kezdődik', day(next.d)) : null,
    h('div', { class: 'stats duo', style: 'margin-top:12px' }, c.fame !== undefined ? stat('Ismertség', p0(c.fame)) : null, c.ap !== undefined ? stat('Megítélés', `${num(c.ap, 0)}/100`) : null, c.q !== undefined ? stat('Jelölti erő', n2(c.q), '0: átlagos') : null, stat('Kampánykassza', n2(c.wc ?? 0), 'viszonyszám')), h('p', { class: 'uza', style: 'margin-top:8px' }, 'A szereplő minden adata: ', badge('sim')),
    h('div', { class: 'acts' }, c.of ? btn(/^H:/.test(c.of) ? 'A körzet lapja' : 'A tisztség lapja', sheet, { ico: 'right' }) : null, c.of && u !== 'us' ? btn('A térképen', () => usMapShow(a, /^S[UL]:/.test(c.of) ? 'st:' + c.st : u), { ico: 'globe', kind: 'ghost' }) : c.home ? btn('A lakóhely a térképen', () => usMapShow(a, c.home!), { ico: 'globe', kind: 'ghost' }) : null, btn('Személyes lap', () => goPerson(a, c.id), { kind: 'ghost' })));
}

// ================================================================ döntésre váró kérdések
/** Megállás után a lap az új kérdéshez görget (megállásonként egyszer). */
const toAsk = (d: number) => (e: HTMLElement): void => { if (!d || e.dataset.j === String(d)) return; e.dataset.j = String(d); requestAnimationFrame(() => requestAnimationFrame(() => e.scrollIntoView({ block: 'start' }))); };
function questions(a: App, L: readonly US.ChoiceView[]): V {
  return h('section', { class: 'sec', key: 'ask', ref: L.length ? toAsk(a.v('me.jump', 0)) : undefined }, h('h3', null, L.length ? `Döntésre váró kérdések (${L.length})` : 'Döntésre váró kérdések'), L.length ? L.map((x) => question(a, x)) : empty('Most nincs megválaszolatlan kérdés.'));
}
function question(a: App, x: US.ChoiceView): V {
  const w = a.w!, left = x.due - w.day, D = scaleOf(a, x), moot = running(a) ? null : dry(w, { c: 'choose', opt: x.def, ref: x.ref }); /* a kérdés napján megszűnt tisztségnél a motor már nem fogad választ; a következő nap leveszi a listáról */
  return h('div', { class: 'card hot', key: x.ref }, h('h4', null, say(w, x.t)), whys(x.why.map((y) => say(w, y)), 'Háttér'), D,
    h('p', { class: 'uza', style: 'margin-top:8px' }, `Határidő: ${dayL(x.due)}${left > 0 ? ` (${num(left)} nap)` : ' (ma)'}. Válasz nélkül a kiemelt lehetőség érvényesül.`),
    moot !== null ? warn(say(w, moot)) : h('div', { class: 'uopt' }, x.opts.map((o) => h('button', { key: o.k, type: 'button', class: `btn${o.k === x.def ? ' def' : ''}`, onclick: () => { if (send(a, x.ref, { c: 'choose', opt: o.k, ref: x.ref })) { if (a.paused?.why === 'decision' && !US.playerView(w)?.pend.length) a.paused = null; a.toast('A döntés életbe lépett.'); } } }, h('span', null, h('b', null, o.h ? `${o.h.n} (${o.h.tag})` : capital(say(w, o.hu))), o.h ? h('small', null, say(w, o.hu)) : null, o.k === x.def ? h('small', null, 'válasz nélkül ez érvényesül') : null)))), refusal(a, x.ref));
}
/** Szakpolitikai javaslatnál a skála két vége; a terület és az állás a kérdés adata. */
function scaleOf(a: App, x: US.ChoiceView): Child { const c = a.w!.player?.us, q = c && [c.pend, ...(c.more ?? [])].find((y) => y?.ref === x.ref); if (q?.dom === undefined || q.to === undefined) return null; const r = US.federalPolicy(a.w!)[q.dom]; return r ? h('p', { class: 'uza', style: 'margin-top:6px' }, `${capital(r.hu)}, a javasolt állás ${n2(q.to)}. A skála két vége: 0 – ${r.lo}; 1 – ${r.hi}.`) : null; }

// ================================================================ mit tehetek most
/** Egy lépés sora: lehetséges lépésnél lenyíló űrlap, különben az ok. */
const act = (a: App, id: string, t: string, sub: string, why: string | null, body: () => Child): V => (why === null ? fold(a, 'me.a.' + id, [h('b', null, t), h('small', null, sub)], body) : h('div', { class: 'li unot', key: 'me.a.' + id }, h('span', { class: 'm' }, h('b', null, t), h('small', null, say(a.w!, why)))));
function actions(a: App, c: US.PersonCard, out: boolean): V {
  const w = a.w!; if (running(a)) return h('section', { class: 'sec', key: 'act' }, h('h3', null, 'Mit tehetek most?'), note('Amíg az idő halad, a lehetőségek naponta változnak. Állítsd meg az órát, és itt megjelenik, melyik lépés lehetséges.'), h('div', { class: 'acts' }, btn('Az óra megállítása', () => a.setSpeed(0), { ico: 'pause' })));
  const R = runRows(w), ok = R.filter((r) => r.ok), runSub = ok.length ? `${num(ok.length)} tisztségre vagy testületbe nyitott most a nevezés` : ''; const L: Child[] = [act(a, 'run', out ? 'Visszatérés: indulás egy tisztségért' : 'Indulás egy tisztségért', runSub, ok.length ? null : R.find((r) => !/legfeljebb 14 hónappal|korhatár, lakóhely/.test(r.why))?.why ?? 'Most egyetlen elérhető tisztségre sem nyitott a nevezés.', () => runPick(a))];
  if (!ok.length && R.length) L.push(fold(a, 'me.a.shut', [h('b', null, 'Mikor indulhatok?'), h('small', null, 'a tagállam és a megye választott tisztségei, mindegyik az okkal')], () => shutList(a, R)));
  if (!out) L.push(
    act(a, 'wd', 'Visszalépés a jelöltségtől', 'a futó verseny elhagyása', dry(w, { c: 'withdraw' }), () => [note('A visszalépés végleges: ebben a versenyben nem indulhatsz újra.'), one(a, 'wd', 'Visszalépek', { c: 'withdraw' }, 'danger')]),
    sponsor(a, c), stance(a, c), current(a, c), switchParty(a, c), found(a, c),
    act(a, 'ret', 'Visszavonulás', 'a pálya lezárása; a tisztség megüresedik', dry(w, { c: 'retire' }), () => (a.v('me.ret', false) ? [warn('Biztosan visszavonulsz? A tisztséged megüresedik, a nyitott kérdések elvesznek. Később egy újabb indulással visszatérhetsz.'), h('div', { class: 'acts' }, btn('Igen, visszavonulok', () => { a.ui['me.ret'] = false; if (send(a, 'ret', { c: 'retire' })) a.toast('A szereplő visszavonult a közélettől.'); }, { kind: 'danger' }), btn('Mégsem', () => a.set('me.ret', false), { kind: 'ghost' })), refusal(a, 'ret')] : [note('A világ a visszavonulás után is halad tovább.'), h('div', { class: 'acts' }, btn('Visszavonulok…', () => a.set('me.ret', true)))])));
  return h('section', { class: 'sec', key: 'act' }, h('h3', null, 'Mit tehetek most?'), h('div', null, L));
}
/** Egyetlen gomb a helyben megjelenő elutasítással. */
const one = (a: App, key: string, label: string, c: UsCommand, kind: 'pri' | 'danger' = 'pri', done = 'A lépés megtörtént.', why: string | null = null): Child => [why ? warn(say(a.w!, why)) : refusal(a, key), h('div', { class: 'acts' }, btn(label, () => { if (send(a, key, c)) { a.ui['o.me.a.' + key] = false; a.toast(done); } }, { kind, off: why !== null }))];

const LV: [string, string][] = [['', 'Minden szint'], ['F', 'szövetségi'], ['S', 'tagállami'], ['L', 'helyi']];
function runPick(a: App): Child {
  const w = a.w!, lv = a.v('me.r.lv', ''), q = a.v('me.r.q', '').trim().toLowerCase(), R = runRows(w), L = R.filter((r) => r.ok && (!lv || r.lv === lv) && (!q || r.t.toLowerCase().includes(q))), own = US.playerView(w)?.race?.c.some((x) => x.h.me && x.inc);
  return [field('Keresés a tisztségek között', a.v('me.r.q', ''), (v) => a.set('me.r.q', v), { ph: 'például polgármester' }), h('div', { class: 'fr ufr' }, select(lv, LV, (v) => a.set('me.r.lv', v), 'Szint')), own ? note('Ha másik tisztségért indulsz, a saját helyed versenyéből kiszállsz.') : null, refusal(a, 'run'),
    L.length ? h('div', { class: 'list' }, windowed(a, 'me.run', L, 12, (r) => h('div', { key: r.of, class: 'li' }, h('span', { class: 'm' }, h('b', null, capital(r.t)), h('small', null, r.day ? `${US.LEVEL_HU[r.lv]} · választás: ${day(r.day)} · nevezés eddig: ${day(r.until)}` : `${US.LEVEL_HU[r.lv]} · ${say(w, r.why)}`), r.n > 1 ? h('small', null, `a testület ${num(r.n)} helye közül az első elérhető`) : null), h('span', { class: 'e' }, btn('Indulok', () => { if (send(a, 'run', { c: 'run', of: r.of })) { a.ui['o.me.a.run'] = false; a.toast('A jelöltség bejegyezve.'); } }, { kind: 'pri', small: true }))))) : empty('A szűrésnek egy most nyitott tisztség sem felel meg.'),
    fold(a, 'me.shutr', h('b', null, 'Amiért most nem indulhatok'), () => shutList(a, R))];
}
function shutList(a: App, R: readonly { ok: boolean; of: string; t: string; why: string; lv: 'F' | 'S' | 'L' }[]): Child { const w = a.w!, L = R.filter((r) => !r.ok); return h('div', { class: 'list' }, pageOf(a, 'me.shut', L, 15, (r) => h('div', { key: r.of, class: 'li' }, h('span', { class: 'm' }, h('b', null, capital(r.t)), h('small', null, say(w, r.why).replace(/\.?$/, '.')))))); }

/** A kezdeményezhető témák: törvényhozóként és kormányzóként a tizenkét terület mindkét iránya, helyi testületben a két népszavazási kérdés. */
function topics(w: World, c: US.PersonCard): { dom: number; dir: -1 | 1; t: string }[] {
  const P = US.federalPolicy(w); if (c.of && /^(M|CC|CE|CB|SB):/.test(c.of)) return [{ dom: 0, dir: -1, t: 'Adóemelés népszavazásra bocsátása' }, { dom: 3, dir: -1, t: 'Kötvénykibocsátás népszavazásra bocsátása' }]; return P.flatMap((p) => ([-1, 1] as const).map((dir) => ({ dom: p.dom, dir, t: `${capital(p.hu)}: ${dir < 0 ? p.lo : p.hi}` })));
}
function sponsor(a: App, c: US.PersonCard): V {
  const w = a.w!, T = topics(w, c), cmd = (i: number): UsCommand => ({ c: 'sponsor', dom: T[i].dom, dir: T[i].dir }), pr = probe(w, T.map((_, i) => cmd(i)));
  return act(a, 'sp', 'Javaslat benyújtása', 'saját kezdeményezés; 90 naponként egy', pr.at >= 0 ? null : pr.why, () => { const i = Math.min(a.v('me.sp', pr.at), T.length - 1); return [h('div', { class: 'fr ufr' }, select(String(i), T.map((t, k): [string, string] => [String(k), t.t]), (v) => a.set('me.sp', Number(v)), 'A javaslat tárgya')), note('A benyújtás után a testület dönt; az eredmény a pálya naplójában olvasható.'), one(a, 'sp', 'Benyújtom', cmd(i), 'pri', 'A javaslat benyújtva.', dry(w, cmd(i)))]; });
}
function stance(a: App, c: US.PersonCard): V {
  const w = a.w!, city = c.of.startsWith('M:') ? US.citySheet(w, Number(c.of.slice(2)))?.ordinances.map((o, i) => ({ dom: i, hu: o.hu, now: o.x, lo: 'nyitottabb, baloldali', hi: 'szigorúbb, jobboldali' })) ?? [] : null, gov = c.of.startsWith('G:') ? US.stateSheet(w, c.st)?.policy : undefined, L = city ?? US.federalPolicy(w).map((p) => ({ dom: p.dom, hu: p.hu, now: gov ? gov.find((g) => g.dom === p.dom)?.x ?? p.fed : p.fed, lo: p.lo, hi: p.hi }));
  const pr = probe(w, L.flatMap((p): UsCommand[] => [0, 1].map((to) => ({ c: 'stance', dom: p.dom, to }))));
  return act(a, 'st', 'Napirendi cél kitűzése', city ? 'városi rendelet kezdeményezése a tanácsnál' : 'a hivatal javaslata egy szakpolitikai területen', pr.at >= 0 ? null : pr.why, () => { const d = a.v('me.st.d', L[Math.floor(pr.at / 2)].dom), p = L.find((x) => x.dom === d) ?? L[0], to = a.v('me.st.to', Math.round((p.now.v ?? 0.5) * 20) / 20), cmd: UsCommand = { c: 'stance', dom: p.dom, to };
    return [h('div', { class: 'fr ufr' }, select(String(p.dom), L.map((x): [string, string] => [String(x.dom), capital(x.hu)]), (v) => { delete a.ui['me.st.to']; a.set('me.st.d', Number(v)); }, 'Terület')), h('p', { class: 'uza' }, `Mostani állás: ${vt(p.now, n2)} `, vbadge(p.now)), slider('A kitűzött cél', to, 0, 1, 0.05, (v) => a.set('me.st.to', v), n2, { sub: `0 – ${p.lo}; 1 – ${p.hi}` }), note(c.of === 'P' ? 'A cél a hivatal napirendjét irányítja: kongresszusi javaslat vagy elnöki rendelet következhet belőle.' : 'Egy kezdeményezés legfeljebb egy lépéssel visz a cél felé; a testület szavaz róla.'), one(a, 'st', 'Kitűzöm', cmd, 'pri', 'A napirendi cél kitűzve.', dry(w, cmd))]; });
}
function current(a: App, c: US.PersonCard): V {
  const w = a.w!, pid = partyId(w), S = pid ? US.partySheet(w, pid) : null, L = S?.currents.filter((x) => x.end === undefined && x.n !== c.cu) ?? [], pr = L.length ? probe(w, L.map((x) => ({ c: 'current', cu: x.id }))) : { at: -1, why: pid ? 'A pártban nincs másik élő áramlat.' : 'Áramlata csak párttagnak lehet.' };
  return act(a, 'cu', 'Áramlat választása', `mostani: ${c.cu ?? 'nincs'}`, pr.at >= 0 ? null : pr.why, () => [h('div', { class: 'list' }, L.map((x) => h('div', { class: 'li', key: x.id }, h('span', { class: 'm' }, h('b', null, x.n), h('small', null, `${leanOf(x.pos, S!.pos, AXIS_ENDS)} · befolyása ${vt(x.w, p0)} `, badge(x.w.b))), h('span', { class: 'e' }, btn('Csatlakozom', () => { if (send(a, 'cu', { c: 'current', cu: x.id })) { a.ui['o.me.a.cu'] = false; a.toast('Áramlatot váltottál.'); } }, { small: true }))))), refusal(a, 'cu')]);
}
/** A játékos pártja (a kártya a pártonkívüli tisztségben a semleges jelet mutatja, a háttere a párt); független játékosnál üres. */
const partyId = (w: World): string => { const c = card0(w), id = c ? (c.bg ?? c.p).id : ''; return US.parties(w).some((p) => p.p.id === id) ? id : ''; };
function switchParty(a: App, c: US.PersonCard): V {
  const w = a.w!, own = partyId(w), L = [...partiesIn(w, c.st).filter((p) => p.p.id !== own).map((p): [string, string] => [p.p.id, p.p.n]), ...(own ? [['-', 'függetlenként tovább'] as [string, string]] : [])], cmd = (k: string): UsCommand => ({ c: 'switch', party: k === '-' ? '' : k }), pr = probe(w, L.map((x) => cmd(x[0])));
  return act(a, 'sw', 'Pártváltás', `mostani párt: ${own ? US.partyTag(w.us!, own).n : 'független'}`, pr.at >= 0 ? null : pr.why, () => { const k = L.some((x) => x[0] === a.v('me.sw', '')) ? a.v('me.sw', '') : L[pr.at][0]; return [h('div', { class: 'fr ufr' }, select(k, L, (v) => a.set('me.sw', v), 'Új párt')), note('Pártalapon választott helyen a pártváltás a hely pártállását is megváltoztatja. Az áramlatot a modell a saját irányodhoz igazítja, utána módosíthatod.'), one(a, 'sw', 'Pártot váltok', cmd(k), 'pri', 'Pártot váltottál.', dry(w, cmd(k)))]; });
}
function found(a: App, c: US.PersonCard): V {
  void c; const w = a.w!, n = a.v('me.fn', ''), gap = partyNameGap(w, n), base = dry(w, { c: 'found', name: freeName(w) });
  return act(a, 'fo', 'Pártalapítás', 'új párt a saját irányod szerint, te leszel az első tagja', base, () => [field('A párt neve', n, (v) => { a.ui['usa.err'] = null; a.set('me.fn', v); }, { max: 48, ph: '3–48 karakter' }), n.trim() && gap ? warn(gap) : null, refusal(a, 'fo'), h('div', { class: 'acts' }, btn('Megalapítom', () => { if (send(a, 'fo', { c: 'found', name: n.trim() })) { a.ui['me.fn'] = ''; a.ui['o.me.a.fo'] = false; a.toast('Az új párt megalakult.'); } }, { kind: 'pri', off: gap !== null }))]);
}
/** Érvényes, még nem foglalt név a pártalapítás általános akadályainak próbájához; a világba soha nem kerül be. */
const freeName = (w: World): string => ['Próbalista', 'Mintalista', 'Kísérleti Kör'].find((x) => partyNameGap(w, x) === null) ?? 'Próbalista';

// ================================================================ heti munka, verseny, napló
function effort(a: App): V {
  const w = a.w!, now = percents(w.player!.us!.eff), e = a.v<number[] | null>('me.eff', null) ?? now, same = e.every((x, i) => x === now[i]);
  return h('section', { class: 'sec', key: 'eff' }, h('h3', null, 'Heti munkamegosztás'), note(US.ASSUMPTIONS[0]), h('div', { style: 'margin-top:10px' }, EFFORT_HU.map(([t, sub], i) => slider(t, e[i], 0, 100, 5, (v) => a.set('me.eff', rebalance(e, i, v)), (v) => `${num(v)}%`, { key: t, sub: `kiemelve: ${sub}` }))),
    refusal(a, 'eff'), h('div', { class: 'acts' }, btn('Munkarend elfogadása', () => { if (send(a, 'eff', { c: 'effort', eff: e.map((x) => x / 100) })) { a.ui['me.eff'] = null; a.toast('Az új munkarend érvényben van.'); } }, { kind: 'pri', off: same }), btn('Egyenletes', () => a.set('me.eff', [25, 25, 25, 25]), { kind: 'ghost', off: e.every((x) => x === 25) }), same ? null : btn('Elvetés', () => a.set('me.eff', null), { kind: 'ghost' })));
}
function race(a: App, P: NonNullable<ReturnType<typeof US.playerView>>): Child {
  if (P.race) return h('section', { class: 'sec', key: 'race' }, h('h3', null, 'A versenyem'), raceCard(a, P.race)); if (P.nom) return h('section', { class: 'sec', key: 'nom' }, h('h3', null, 'Az elnökjelölési küzdelmem'), nomCard(a, P.nom)); return null;
}
function log(a: App, P: NonNullable<ReturnType<typeof US.playerView>>): V {
  const w = a.w!, L = [...P.log].reverse(); return h('section', { class: 'sec', key: 'log' }, h('h3', null, titled(`A pálya naplója (${num(L.length)})`, badge('sim'))), h('div', { class: 'list' }, pageOf(a, 'me.log', L, 15, (x, i) => h('div', { class: 'li', key: `${x.d}-${L.length - i}` }, h('span', { class: 'm' }, h('small', null, `${dayL(x.d)}${x.m ? ' · mérföldkő' : ''}`), x.m ? h('b', null, say(w, x.t)) : h('span', null, say(w, x.t)))))));
}
