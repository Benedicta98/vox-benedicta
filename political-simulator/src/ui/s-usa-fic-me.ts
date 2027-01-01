/**
 * A fiktív város „Saját lakó” lapja: egy nagykorú lakó választása vagy létrehozása, a félévenkénti döntés, a heti idő, a testületi szavazatok, az indulások, a cég, a képzés, a költözés és a helyi lista.
 * Csak játszott Egyesült Államoknál, nem megfigyelőként látszik. Ami most nem tehető meg, az a motor okával felsorolva áll (`tryFic`); az esélyek a modell becslései (`chancesOf`).
 */
import type { App } from '../app/app.ts';
import { UNITS, effect } from '../usa/fiction-cmd.ts';
import { ELECTED } from '../usa/fiction-town.ts';
import * as F from '../usa/fiction-view.ts';
import { titleOf } from '../usa/view.ts';
import { btn, field, note, num, select, seg, slider } from './kit.ts';
import { dayL, pageOf, part, usec } from './s-usa-bits.ts';
import { send, why } from './s-usa-fic-box.ts';
import { firm, goRes, ini, line, offices, refused, rows, sb, sure, up, who } from './s-usa-fic-kit.ts';
import { birthOf, ficBusy, minCapital, nameWhy, nextWindow, tryFic } from './s-usa-fic-logic.ts';
import { badge } from './s-usa-kit.ts';
import { type Child, h, type V } from './vdom.ts';

const acts = (...c: Child[]): V => h('div', { class: 'acts' }, c);
const err = (t: string): V => h('p', { class: 'ficerr', role: 'alert' }, t);
/** Mi történne a paranccsal most; futó óránál elég a hónapos pontosság. */
const test = (a: App, c: Parameters<typeof tryFic>[1]): string | null => tryFic(a.w!, c, a.speed > 0);

export function tabMe(a: App): Child {
  const w = a.w!, M = F.mine(w); if (!M) return choose(a, null); if (!M.alive) return choose(a, `${M.who.n} már nem él; új lakót választhatsz.`);
  return [head(a, M), asked(a, M), life(a, M), time(a, M), votes(a, M), runs(a, M), firmSec(a, M), other(a, M)];
}

// ================================================================ választás, létrehozás
function choose(a: App, t: string | null): Child {
  const w = a.w!; if (ficBusy(w)) return [note('Már van országos pályád egy másik szereplővel. Egyszerre egy saját szereplő lehet, ezért most nem választható saját lakó.')];
  const q = a.v<string>('me.q', ''), L = F.residents(w, { group: 'adult', ...(q.trim() ? { q } : {}) })!.rows.filter((r): r is F.AdultRow => !('kid' in r)), n = a.v<string>('me.n', ''), sx = a.v<'0' | '1'>('me.sx', '0'), age = a.v('me.age', 30), bad = nameWhy(w, n), own = a.v('me.new', false);
  return [t ? note(t) : null, note('Egy nagykorú lakó életét irányítod a településen: félévente egy döntés, heti időbeosztás, tisztségek, cég. Ő csak a te döntésedre indul tisztségért. A választás a lakó haláláig szól. Minden lakó kitalált szereplő, a sorsuk nincs előre megírva.'),
    h('div', { class: 'uzsg' }, seg([['0', 'Meglévő lakó'], ['1', 'Új lakó']], own ? '1' : '0', (v) => a.set('me.new', v === '1'), 'A saját lakó')),
    own ? usec('new', 'Új lakó létrehozása', null, field('Név (elöl az utónév, utána a vezetéknév)', n, (v) => a.set('me.n', v), { max: 40, ph: 'például Nora Whitfield' }), bad ? err(bad) : null, h('div', { class: 'uzsg' }, seg([['1', 'Nő'], ['0', 'Férfi']], sx, (v) => a.set('me.sx', v), 'Nem')), slider('Életkor', age, 18, 75, 1, (v) => a.set('me.age', v), (v) => `${v} év`), acts(btn('Létrehozás', () => send(a, 'new', { c: 'fic-new', n: n.trim(), sx: +sx as 0, b: birthOf(w, age) }, 'Létrejött a saját lakód.'), { kind: 'pri', off: !n.trim() || !!bad })), why(a, 'new'), note('Valós személy, a modulból kizárt szereplő vagy meglévő lakó neve nem adható meg.'))
      : usec('old', `Nagykorú lakók (${num(L.length)})`, null, h('label', { class: 'field uzfs' }, h('span', null, 'Keresés név szerint'), h('input', { type: 'search', value: q, autocomplete: 'off', oninput: (e: Event) => { a.ui['usa.p.fic.me'] = 0; a.set('me.q', (e.target as HTMLInputElement).value); } })), why(a, 'me'),
        h('div', { class: 'list' }, pageOf(a, 'fic.me', L, 12, (r) => h('div', { class: 'li uzo', key: r.who.i }, ini(r.who), h('div', { class: 'm' }, h('b', null, who(a, r.who)), h('small', null, `${r.who.age} éves · ${r.work.t} · lakóhely: ${r.home.t}`), r.offices.length ? h('small', null, `tisztsége: ${offices(r.offices)}`) : null), h('div', { class: 'e' }, btn('Őt választom', () => send(a, 'me', { c: 'fic-me', r: r.who.i }, `${r.who.n} a saját lakód.`))))))) ];
}

// ================================================================ helyzet, felkérés
const head = (a: App, M: F.MyView): Child => [h('div', { class: 'uhead', key: 'hd' }, ini(M.who), h('div', null, h('h3', null, M.who.n), h('div', { class: 'pr' }, h('span', { class: 'ub fic' }, M.who.mark), h('span', { class: 'ub me' }, 'te')), h('small', null, [`${M.who.age} éves`, M.card?.work.t, M.card?.public.t].filter(Boolean).join(' · ')))),
  M.card ? [line('tisztsége', M.card.offices.length ? offices(M.card.offices) : 'nincs'), M.card.runs.length ? line('jelölt', offices(M.card.runs)) : null, rows([M.card.w, M.card.kn, M.card.tr])] : null, acts(btn('Teljes lap', () => goRes(a, M.who.i), { ico: 'right', kind: 'ghost' }))];
function asked(a: App, M: F.MyView): Child {
  const q = M.asked; return q ? h('section', { class: 'card', key: 'ask' }, h('h4', null, 'A pártod felkérése'), h('p', null, `A pártod jelöltnek kért fel: ${q.office.hu}.${q.until ? ` A válasz utolsó napja: ${q.until.replace(/\.$/, '')}.` : ''} A hallgatás nemet jelent.`), acts(btn('Elvállalom', () => send(a, 'ask', { c: 'fic-run', of: q.office.of }, 'Elvállaltad a jelöltséget.'), { kind: 'pri' }), btn('Visszautasítom', () => send(a, 'ask', { c: 'fic-quit' }, 'Visszautasítottad a felkérést.'))), why(a, 'ask')) : null;
}

// ================================================================ félévi döntés, heti idő, szavazatok
function life(a: App, M: F.MyView): Child {
  const W = M.window; if (!W) return null; const next = nextWindow(a.w!), open = new Set(W.list.map((o) => o.i)), rest = (Object.keys(F.OPTION_HU) as (keyof typeof F.OPTION_HU)[]).filter((o) => !open.has(o)).map((o) => F.OPTION_HU[o]);
  return usec('life', 'Félévi döntés', badge('est'), note(W.open ? `Ebben a félévben (${W.from} óta) egy lehetőséget választhatsz. A választás sikertelenül is felhasználja a félévet.` : `Ebben a félévben már volt döntés. A következő ablak: ${dayL(next)}`), M.last ? line('a legutóbbi választás', [up(M.last.hu), h('small', null, `${M.last.ok ? 'sikerült' : 'nem sikerült'} · az esélye ${M.last.p.t} volt`)]) : null,
    W.list.length ? W.list.map((o) => h('div', { class: 'li', key: o.i }, h('div', { class: 'm' }, h('b', null, up(o.hu)), h('small', null, o.own ? 'saját döntés: biztosan megtörténik' : `esélye, ha ezt választod: ${o.p.t}`), o.own ? h('small', null, `a szimuláció szerint magától, erre a félévre: ${o.sim.t}`) : null), h('div', { class: 'e' }, btn('Választom', () => send(a, 'life', { c: 'fic-choose', i: o.i }, chosen(a)), { off: !W.open })))) : note('Most egyik lehetőség sem áll nyitva.'), why(a, 'life'), rest.length ? note(`Most nem nyitott lehetőségek: ${rest.join(', ')}.`) : null, note('Az esélyek a modell becslései a lakó korából, vonásaiból, vagyonából és a helyi gazdaságból.'));
}
/** A döntés eredménye az értesítésben: a parancs után a nézet utolsó választása. */
const chosen = (a: App) => (): string => { const l = F.mine(a.w!)?.last; return l ? `${up(l.hu)}: ${l.ok ? 'sikerült' : 'nem sikerült'}.` : 'A döntés megtörtént.'; };
function time(a: App, M: F.MyView): Child {
  const E = M.effort, v = a.v<number[]>('me.e', E.rows.map((r) => r.n)), sum = v.reduce((s, x) => s + x, 0), same = v.every((x, i) => x === E.rows[i].n), [work, study, ties, town, camp] = v;
  return usec('time', 'Heti idő', sb('simulated'), note(`Hetente ${UNITS} egységet oszthatsz be. Az egyenletes beosztás (mindenre 1) a semleges; a további egységek egyre kevesebbet adnak.`), E.rows.map((r, i) => slider(up(r.hu), v[i], 0, UNITS, 1, (x) => a.set('me.e', v.map((y, k) => (k === i ? x : y))), (x) => `${num(x)} egység · hatás ${effect(x) > 0 ? '+' : ''}${num(effect(x), 2)}`, { key: r.hu })),
    h('p', { class: sum > UNITS ? 'ficerr' : 'note', role: 'status' }, `Beosztva ${num(sum)} a ${UNITS} egységből${sum > UNITS ? '; vegyél vissza belőle.' : '.'}`), acts(btn('Beosztás mentése', () => { if (send(a, 'time', { c: 'fic-effort', work, study, ties, town, camp }, 'A heti beosztás elmentve.')) delete a.ui['me.e']; }, { off: same || sum > UNITS })), why(a, 'time'));
}
function votes(a: App, M: F.MyView): Child {
  if (!M.seat) return usec('vote', 'Testületi szavazás', null, note('Szavazni a tanács vagy az iskolaszék tagja és a polgármester tud; a lakódnak most nincs ilyen tisztsége.'));
  return usec('vote', 'Testületi szavazás', sb('simulated'), note(`A szavazatodat előre adhatod le (${M.seat.hu}); a következő ilyen tárgyú szavazáson érvényes.`), M.votes.map((v) => h('div', { class: 'li', key: v.k }, h('div', { class: 'm' }, h('b', null, up(v.hu)), h('small', null, [v.p ? `sürgőssége ${v.p.t}` : 'évente kötelező szavazás', v.said ? `a leadott szavazatod: ${v.said}` : 'még nem szavaztál'].join(' · '))), h('div', { class: 'e ficyn' }, btn('Igen', () => send(a, 'vote', { c: 'fic-vote', i: v.k, yes: 1 }, 'Szavazat leadva: igen.'), { on: v.said === 'igen' }), btn('Nem', () => send(a, 'vote', { c: 'fic-vote', i: v.k, yes: 0 }, 'Szavazat leadva: nem.'), { on: v.said === 'nem' })))), why(a, 'vote'));
}

// ================================================================ indulás
function runs(a: App, M: F.MyView): Child {
  const w = a.w!, us = w.us!, quit = test(a, { c: 'fic-quit' }), rows1 = F.offices(w)!.rows;
  /* előbb a most vállalható indulások gombbal, utánuk a többi tisztség okonként egy sorban */
  const list = (L: readonly { of: string; hu: string; sub?: string }[]): Child => { const no = new Map<string, string[]>(), ok: Child[] = []; for (const o of L) { const t = test(a, { c: 'fic-run', of: o.of as 'FM' }); if (t !== null) { const g = no.get(t); if (g) g.push(o.hu); else no.set(t, [o.hu]); continue; } ok.push(h('div', { class: 'li', key: o.of }, h('div', { class: 'm' }, h('b', null, up(o.hu)), o.sub ? h('small', null, o.sub) : null), h('div', { class: 'e' }, btn(M.above?.office.of === o.of ? 'Újra indulok' : 'Indulok', () => send(a, 'run', { c: 'fic-run', of: o.of as 'FM' }, 'A jelöltség bejegyezve.'))))); } return [ok.length ? h('div', { class: 'list', key: 'ok' }, ok) : note('Most egyik ilyen tisztségért sem indulhatsz.'), [...no].map(([t, N]) => refused(t, `${up(N.join('; '))}.`, t))]; };
  const town = ELECTED.flatMap((of) => { const o = rows1.find((r) => r.of === of), f = M.filings.find((x) => x.office.of === of); return o ? [{ of, hu: o.hu, ...(f ? { sub: `a jelentkezés zárása: ${f.until} · eddigi jelöltek: ${f.cands}` } : {}) }] : []; });
  return usec('run', 'Indulás tisztségért', null, M.above ? line('mostani tisztség a településen túl', [M.above.office.hu, h('small', null, M.above.again ? 'az újraindulást bejelentetted' : 'az újraindulást nem jelentetted be; a hallgatás nemet jelent')]) : null, M.card?.runs.length ? line('folyamatban lévő jelöltség', offices(M.card.runs)) : null,
    quit === null && !M.asked ? acts(sure(a, 'quit', 'Visszalépés a jelöltségtől', 'A megyei és magasabb versenyeknél a visszalépés végleges. Biztosan?', () => send(a, 'run', { c: 'fic-quit' }, 'Visszaléptél a jelöltségtől.'))) : null, why(a, 'run'),
    part(a, 'me.town', 'Települési tisztségek', () => list(town), true), part(a, 'me.up', 'Tisztségek a település fölött', () => [note('Megyei, tagállami és szövetségi versenyek az országos modellben. Nagyobb választókerületben drágább a kampány, és több az ismeretlen vetélytárs.'), list((F.reach(w)?.rows ?? []).map((o) => ({ of: o.of, hu: o.of === 'P' ? o.hu : titleOf(us, o.of) })))]));
}

// ================================================================ cég, találkozó, képzés, költözés, lista
function firmSec(a: App, M: F.MyView): Child {
  const w = a.w!, S = F.firms(w)!.sectors, s = Number(a.v('me.fs', '3')), lo = minCapital(s), max = Math.max(lo, Math.floor(M.card?.w.v ?? 0)), k = Math.min(max, Math.max(lo, a.v('me.fk', lo))), n = a.v<string>('me.fn', ''), bad = nameWhy(w, n), no = test(a, { c: 'fic-found', s: s as 0, n: '', k });
  return usec('firm', 'Cég', null, M.card?.shares.length ? M.card.shares.map((x) => h('div', { key: x.firm.b }, line(firm(a, x.firm), x.q.t), acts(sure(a, 'sell' + x.firm.b, 'Tulajdonrész eladásra kínálása', 'A részed eladásra kerül; a vevőt és az árat a gazdaság adja. Biztosan?', () => send(a, 'sell', { c: 'fic-sell', b: x.firm.b }, 'A tulajdonrész eladó.'))))) : note('Most nincs cégrészed.'), why(a, 'sell'),
    part(a, 'me.found', 'Cégalapítás saját tőkéből', () => [h('div', { class: 'fr ufr' }, select(String(s), S.map((x, i): [string, string] => [String(i), up(x.hu)]), (v) => { delete a.ui['me.fk']; a.set('me.fs', v); }, 'Ágazat')), line('legkisebb saját tőke ebben az ágazatban', `${num(lo)} ezer dollár`), line('ki nem szolgált helyi kereslet', S[s].gap.t, sb('simulated')),
      no === null ? [field('A cég neve (üresen hagyva a modell ad nevet)', n, (v) => a.set('me.fn', v), { max: 40 }), bad ? err(bad) : null, max > lo ? slider('Saját tőke', k, lo, max, 1, (v) => a.set('me.fk', v), (v) => `${num(v)} ezer dollár`) : null, acts(btn('Cég alapítása', () => send(a, 'found', { c: 'fic-found', s: s as 0, n: n.trim(), k }, 'Megalakult a céged.'), { off: !!bad }))] : refused('Cégalapítás', no, 'no'), why(a, 'found')]));
}
function other(a: App, M: F.MyView): Child {
  const w = a.w!, me = M.who.i, home = M.card!.home.v, away = home !== 'a település', here = F.residents(w, { group: 'adult' })!.rows.filter((r) => r.who.i !== me && r.home.v === home), m = a.v<string>('me.meet', ''), has = (i: string): boolean => here.some((r) => r.who.i === i), probe = has(m) ? m : M.card!.ties.find((t) => has(t.who.i))?.who.i ?? here[0]?.who.i /* kiválasztott lakó nélkül egy meglévő ismerőssel próbáljuk: így csak a mindenkire érvényes akadály látszik */, meet = probe === undefined ? 'Nincs azonos helyen élő nagykorú lakó.' : test(a, { c: 'fic-meet', r: probe });
  const study = ([2, 4] as const).map((y) => ({ y, no: test(a, { c: 'fic-study', y }), hu: y === 2 ? 'Kétéves képzés munka mellett' : 'Négyéves nappali képzés' })), C = F.cities(w)!.rows, to = a.v<string>('me.to', away ? '-1' : String(C[0].loc)), mv = test(a, { c: 'fic-move', loc: Number(to) }), ln = a.v<string>('me.ln', ''), lbad = nameWhy(w, ln), lst = test(a, { c: 'fic-list', n: 'Közös Ügyeink Köre' });
  return [usec('meet', 'Találkozó', null, note('Havonta egy lakóval találkozhatsz személyesen; a találkozó a vonásaitok hasonlósága szerint közelebb hoz.'), here.length ? h('div', { class: 'fr ufr' }, select(m, [['', 'Válassz lakót'], ...here.map((r): [string, string] => [r.who.i, `${r.who.n}, ${r.who.age} éves`])], (v) => a.set('me.meet', v), 'Lakó')) : null, meet === null ? acts(btn('Találkozó', () => send(a, 'meet', { c: 'fic-meet', r: m }, 'A találkozó megtörtént.'), { off: !has(m) })) : refused('Találkozó', meet, 'no'), why(a, 'meet')),
    usec('study', 'Képzés', null, study.map((x) => (x.no === null ? h('div', { class: 'li', key: x.y }, h('div', { class: 'm' }, h('b', null, x.hu), h('small', null, 'a fokozat megszerzésének esélyét a képzés végén a szimuláció dönti el')), h('div', { class: 'e' }, btn('Elkezdem', () => send(a, 'study', { c: 'fic-study', y: x.y }, 'A képzés elkezdődött.')))) : refused(x.hu, x.no, String(x.y)))), why(a, 'study')),
    usec('move', 'Költözés', null, h('div', { class: 'fr ufr' }, select(to, [...(away ? [['-1', 'Vissza a településre'] as [string, string]] : []), ...C.filter((c) => c.n !== home).map((c): [string, string] => [String(c.loc), `${c.n}, ${c.st}`])], (v) => a.set('me.to', v), 'Úti cél')), mv === null ? acts(sure(a, 'move', 'Költözés', 'A veled élő család is költözik, és a munkahelyed megszűnik. Biztosan?', () => { if (send(a, 'move', { c: 'fic-move', loc: Number(to) }, 'A háztartás elköltözött.')) delete a.ui['me.to']; })) : refused('Költözés', mv, 'no'), why(a, 'move')),
    usec('list', 'Helyi lista alapítása', null, lst === null ? [field('A lista neve', ln, (v) => a.set('me.ln', v), { max: 40 }), lbad ? err(lbad) : null, acts(btn('Lista alapítása', () => send(a, 'list', { c: 'fic-list', n: ln.trim() }, 'Megalakult a helyi lista.'), { off: !ln.trim() || !!lbad }))] : refused('Helyi lista', lst, 'no'), why(a, 'list'))];
}
