/** Szereplők: lista, adatlap (jellem, célok, emlékezet, kapcsolatok) és beszélgetés. */
import { netLink, openNet } from './s-net.ts';
import { ideoLink } from './s-ideo.ts';
import { deviation, docDeviation, influence, partyLabel, PERSONA, PERSONA_HU, persona, posOf } from '../polity/ideology.ts';
import { partyStanceOfReal, type Stance, STANCE_NOTE, stanceOfReal } from '../polity/stances.ts';
import { AXES, DIM, fmtDelta } from '../polity/dims.ts';
import type { App } from '../app/app.ts';
import type { Page } from './shell.ts';
import type { Actor, IssueId, World } from '../world/types.ts';
import { type Child, h, type V } from './vdom.ts';
import { avatar, btn, empty, face, kv, note, num, ptag, relWord, row, sec, select, stat } from './kit.ts';
import { chronRows } from './s-timeline.ts';
import { prov } from './blocks.ts';
import { isNarrow } from './layout.ts';
import { careerView, cohortView, currentsView, foreignPage, GONE, ledView, none, officeList, pathView, personHead, personTab, personTabs, photoCredit, tallyStats, whoName } from './s-person.ts';
import { chronOf, cohortOf, docStations, homeLife, join, ledElections, nameOf, simStations, type Station, tally } from '../people/life.ts';
import { factionHead } from '../polity/view.ts';
import { actor, inGov, isPlayerPm, politicians } from '../game/context.ts';
import { describe, relate, SKILL_HU, TRAIT_HU } from '../actors/create.ts';
import { ageOn, HU, type Person } from '../people/db.ts';
import { personIn } from '../people/seed.ts';
import { isHistoric } from '../institutions/modules/hu-history.ts';
import { iso } from '../core/calendar.ts';
import { argue, Pen } from '../tv/talk.ts';
import { Rng, seedState } from '../core/rng.ts';
import { fmtDate, ymd } from '../core/calendar.ts';
import { cap, fixArt, theW } from '../i18n/hungarian.ts';
import { ISSUES, POLICY } from '../gov/policies.ts';
import { partyLine } from '../gov/parliament.ts';
import { compat } from '../politics/formation.ts';
import { many } from '../i18n/plural.ts';
import { L, t } from '../i18n/ui.ts';
import { interviewProgram, pressProgram } from '../tv/rundown.ts';
import { ask } from './s-gov.ts';
import { findIssue, findParty, findPolicy, fold } from './match.ts';
import { rephrase } from '../ai/adapter.ts';
import { fullName, KIND_HU, ROWS } from '../local/data.ts';
import { blocColor, blocName, capitalIsDocumented, mayorIsDocumented, mayorName } from '../local/sim.ts';

const GOAL: Record<string, string> = { leadership: 'vezető akar lenni', ministry: 'miniszteri tárcát szeretne', policy: 'egy ügyért dolgozik', wealth: 'befolyást és vagyont gyűjt', legacy: 'maradandót akar alkotni', unity: 'a pártegységet őrzi', truth: 'az igazság kiderítése', career: 'az előrelépését keresi' };
const KIND: [string, string][] = [['all', 'Mindenki'], ['politician', 'Politikusok'], ['mp', 'Országgyűlési képviselők'], ['mayor', 'Polgármesterek'], ['real', 'Valós személyek'], ['fict', 'Kitalált szereplők'], ['journalist', 'Újságírók'], ['adviser', 'Tanácsadók'], ['institution', 'Intézmények'], ['diplomat', 'Diplomaták']];
/** Jelölés: dokumentált valós személy vagy a játék kitalált szereplője. */
export const origin = (real: boolean): V => h('span', { class: `orig ${real ? 'real' : 'fict'}`, title: real ? 'Valós személy. A tisztségei dokumentáltak; minden, ami a játékban történik vele, szimuláció.' : 'A játék kitalált szereplője.' }, real ? 'valós' : 'kitalált');
const MAYOR_TEXT = ROWS.map((r) => fold(fullName(r)));
const initials = (s: string): string => s.replace(/(^|\s)(dr|ifj|id|özv|prof)\.?(?=\s)/gi, ' ').trim().split(/[\s-]+/).slice(0, 2).map((x) => x[0]).join('');
/** Polgármesterek: a kiinduló hivatalos eredmény szerinti valós személyek és a játékban megválasztott kitalált szereplők, a település adatlapjára mutatva. */
function mayors(a: App, q: string, search: V): Child {
  const w = a.w!, n = w.nation, st = w.local!, hits: number[] = [], cnt: Record<string, number> = {}, pt = a.v<string>('ppl.b', ''); let real = 0, fict = 0, none = 0;
  st.mayor.forEach((b) => { if (b) cnt[b] = (cnt[b] ?? 0) + 1; });
  const filt = h('div', { class: 'fr' }, select('mayor', KIND.filter((x) => x[0] !== 'real' && x[0] !== 'fict' || Object.values(n.actors).some((y) => y.q)), (v) => a.set('ppl.k', v), 'Fajta'), select(cnt[pt] ? pt : '', [['', 'Minden jelölő'], ...Object.entries(cnt).sort((x, y) => y[1] - x[1]).map(([b, c]) => [b, `${blocName(n, b)} (${num(c)})`] as [string, string])], (v) => a.set('ppl.b', v), 'Jelölő'));
  ROWS.forEach((r, i) => { const nm = mayorName(st, i); if (!nm) none++; else if (mayorIsDocumented(st, i)) real++; else fict++; if ((!pt || st.mayor[i] === pt) && (!q || MAYOR_TEXT[i].includes(q) || fold(nm).includes(q))) hits.push(i); });
  hits.sort((x, y) => ROWS[y].v - ROWS[x].v);
  const C = st.capital, cap1 = C && (!pt || C.bloc === pt) && (!q || fold('Budapest főpolgármester ' + C.name).includes(q)) ? h('button', { key: 'cap', type: 'button', class: 'li', onclick: () => a.go('local', { 'tab.local': 'bp' }) }, h('span', { class: 'av', style: `--c:${blocColor(n, C.bloc)}` }, initials(C.name)), h('span', { class: 'm' }, h('b', null, C.name), h('small', null, `főpolgármester · Budapest · ${blocName(n, C.bloc)}`)), h('span', { class: 'e' }, origin(capitalIsDocumented(st)))) : null;
  return [search, filt, note(`${num(ROWS.length)} település: ${num(real)} helyen dokumentált valós személy a polgármester${fict ? `, ${num(fict)} helyen a játékban megválasztott kitalált szereplő` : ''}${none ? `, ${num(none)} helyen a tisztség betöltetlen vagy a betöltője nem állapítható meg` : ''}. A sorra kattintva a település adatlapja nyílik meg.`),
    h('div', { class: 'list', style: 'margin-top:10px' }, cap1, hits.slice(0, 160).map((i) => { const r = ROWS[i], nm = mayorName(st, i), b = st.mayor[i]; return h('button', { key: i, type: 'button', class: 'li', onclick: () => a.go('local', { 'tab.local': 'set', 'loc.sel': i }) }, h('span', { class: 'av', style: `--c:${nm ? blocColor(n, b) : '#77736a'}` }, nm ? initials(nm) : '?'), h('span', { class: 'm' }, h('b', null, nm || 'Betöltetlen vagy nincs adat'), h('small', null, `${fullName(r)} · ${KIND_HU[r.k]}${nm ? ` · ${blocName(n, b)}` : ''}`)), h('span', { class: 'e' }, nm ? origin(mayorIsDocumented(st, i)) : null)); })),
    hits.length > 160 ? note(`A lista a ${num(160)} legnagyobb települést mutatja a ${num(hits.length)} találatból. Szűkítsd a keresést névvel vagy településnévvel.`) : null, hits.length || cap1 ? null : empty('Nincs találat.')];
}
export function people(a: App): Page {
  const w = a.w!, n = w.nation, id = a.v('actor', ''), A = actor(n, id), pq = a.v('pq', ''), fl = a.v('fl', ''), back = btn('Lista', () => { a.ui.actor = ''; a.ui.pq = ''; a.ui.fl = ''; a.onScreen(); a.redraw(); }, { small: true, kind: 'quiet', ico: 'left' });
  if (A) return { ...card(a, A), right: back };
  if (id) return { title: nameOf(w, id)?.name ?? L('Korábbi szereplő', 'Former figure'), right: back, body: ghost(a, id) };
  const D = personIn(w.scenario, pq); if (D) return { ...mpCard(a, D), right: back };
  const F = fl && !pq ? foreignPage(a, fl) : null; if (F) return F;
  const hasLocal = !!w.local && w.local.kind !== 'none', k0 = a.v<string>('ppl.k', 'all'), k = k0 === 'mayor' && !hasLocal ? 'all' : k0, pt = a.v<string>('ppl.p', ''), q = fold(a.v('ppl.q', '')), some = Object.values(n.actors).some((x) => x.q);
  const search = h('label', { class: 'field' }, h('input', { type: 'text', value: a.v('ppl.q', ''), placeholder: k === 'mayor' ? 'Név vagy település' : 'Név vagy tisztség', 'aria-label': 'Keresés', oninput: (e: Event) => a.set('ppl.q', (e.target as HTMLInputElement).value) })), filt = h('div', { class: 'fr' }, select(k, (some ? KIND : KIND.filter((x) => x[0] !== 'real' && x[0] !== 'fict')).filter((x) => x[0] !== 'mayor' || hasLocal), (v) => a.set('ppl.k', v), 'Fajta'), select(pt, [['', 'Minden párt'], ...n.parties.filter((p) => p.active).map((p) => [p.id, p.short] as [string, string])], (v) => a.set('ppl.p', v), 'Párt'));
  const sub = some ? 'Valós személyek dokumentált tisztségekkel és kitalált szereplők. Ami a játékban történik, szimuláció.' : 'Kitalált emberek saját jellemmel, célokkal és emlékezettel.';
  if (k === 'mayor') return { title: t('Szereplők'), sub, body: mayors(a, q, search) };
  if (k === 'mp') {
    const l = n.mps.filter((m) => (!pt || m.party === pt) && (!q || fold(m.name).includes(q))).sort((x, y) => x.seat - y.seat), cn = (cid: string | null): string => (cid ? n.cons.find((c) => c.id === cid)?.name ?? cid : 'listáról');
    return { title: t('Szereplők'), sub, body: [search, filt, note(`${num(n.mps.length)} képviselő, közülük ${num(n.mps.filter((m) => m.q).length)} dokumentált valós személy.${n.mps.some((m) => m.approx) ? ' A játék a 2026-os körzetbeosztást használja, ezért a korábbi ciklusok egyes körzeti besorolásai közelítők.' : ''}${n.mps.some((m) => m.unknown) ? ` ${num(n.mps.filter((m) => m.unknown).length)} mandátum birtokosáról nincs adat.` : ''}`), h('div', { class: 'list', style: 'margin-top:10px' }, l.slice(0, 220).map((m, i) => { const P = n.parties.find((p) => p.id === m.party), go = m.actor && n.actors[m.actor] ? () => a.go('people', { actor: m.actor, pq: '' }) : m.q ? () => a.go('people', { pq: m.q, actor: '' }) : undefined; return h(go ? 'button' : 'div', { key: m.seat + '.' + i, type: go ? 'button' : undefined, class: 'li', onclick: go }, face(m.name, m.q, P?.color, !!m.unknown), h('span', { class: 'm' }, h('b', null, m.unknown ? 'Nincs adat a képviselő személyéről' : m.name), h('small', null, `${P?.short ?? ''} · ${cn(m.cid)}${m.approx ? ' (közelítő besorolás)' : ''}`)), h('span', { class: 'e' }, m.unknown ? null : origin(!!m.q))); })), l.length ? null : empty('Nincs találat.')] };
  }
  const l = Object.values(n.actors).filter((x) => x.active && (k === 'all' || (k === 'real' ? !!x.q : k === 'fict' ? !x.q : x.kind === k)) && (!pt || x.party === pt) && (!q || fold(x.name + ' ' + x.role).includes(q))).sort((x, y) => y.fame - x.fame);
  return { title: t('Szereplők'), sub, body: [search, filt, h('div', { class: 'list', style: 'margin-top:10px' }, l.slice(0, 90).map((x) => person(a, x))), l.length ? null : empty('Nincs találat.')] };
}
export const person = (a: App, x: Actor, extra?: Child): V => { const n = a.w!.nation, P = n.parties.find((p) => p.id === x.party), mixed = !!x.q || Object.values(n.actors).some((y) => y.q); return h('button', { key: x.id, type: 'button', class: 'li', onclick: () => a.go('people', { actor: x.id, pq: '', fl: '' }) }, avatar(x, P?.color), h('span', { class: 'm' }, h('b', null, x.name), h('small', null, `${cap(x.role)}${P ? ` · ${P.short}` : ''}`)), h('span', { class: 'e' }, extra ?? [mixed ? origin(!!x.q) : null, ` ${num(x.fame * 100)} ismertség`])); };
/** A dokumentált pálya forrása és a lista határai. */
function docNote(p: Person, w: World): Child {
  return note(L('A dokumentált tisztségek forrása: ', 'Source of the documented offices: '), /^Q\d+$/.test(p.q) ? h('a', { href: `https://www.wikidata.org/wiki/${p.q}`, target: '_blank', rel: 'noopener' }, 'Wikidata') : L('hivatalos választási adat vagy sajtóforrás', 'official election data or press'), p.wiki ? [', ', h('a', { href: `https://hu.wikipedia.org/wiki/${encodeURIComponent(p.wiki)}`, target: '_blank', rel: 'noopener' }, 'Wikipédia')] : null,
    L(`. Az adatok lekérdezésének napja: ${HU.retrieved.replace(/-/g, '. ')}. A lista nem teljes életrajz: csak az szerepel benne, amihez a forrás időpontot ad, és a játék kezdőnapjáig tart; ami utána történik, az szimuláció.`, `. Retrieved: ${HU.retrieved}. Not a full biography: only offices with a dated source, up to the start day; what follows is simulation.`), isHistoric(w.scenario) ? L(' A fénykép, ha van, mai felvétel, nem korabeli.', ' The photo, if any, is recent, not from the period.') : '');
}
/** Születési adat; életkor csak annál áll, aki ma is szerepel a közéletben (a visszavonultak további sorsát a játék nem követi). */
const bornOf = (x: Actor, D: Person | undefined, w: World): string => { if (x.q ? !D?.b : false) return L('születési dátum: nincs adat', 'date of birth: no data'); const b = D?.b ? D.b.replace(/-/g, '. ') + '.' : String(x.born), y = D?.b ? ageOn(D, iso(w.day)) : ymd(w.day).y - x.born; return `${L('született', 'born')}: ${b}${x.active ? L(` (${y} éves)`, ` (aged ${y})`) : ''}`; };
const partyTag = (a: App, id?: string | null): Child => { const P = a.w!.nation.parties.find((p) => p.id === id); return P ? ptag(P, () => a.go('party', { partySel: P.id })) : null; };
/** A játszott ország szereplőjének lapja: négy fül, az elsőn az áttekintés. */
function card(a: App, x: Actor): Page {
  const w = a.w!, n = w.nation, me = actor(n, w.player?.actor), self = me?.id === x.id, P = n.parties.find((p) => p.id === x.party), D = personIn(w.scenario, x.q), cur = personTab<'sum' | 'talk'>(a, 'a|' + x.id), tab = (t: string) => (): void => a.set('ppl.tab', t), R = me && !self ? relate(x, me) : 0;
  const st = homeLife(w, x), color = (s: Station): string | undefined => (s.k === 'lead' ? n.parties.find((p) => p.id === s.party || p.short === s.party)?.color : undefined), ch = chronOf(n, x.id), led = ledElections(w, x);
  const head = personHead({ name: x.name, q: x.q, real: !!x.q, color: P?.color, role: cap(x.role), party: partyTag(a, x.party), born: bornOf(x, D, w), label: D ? L('a kezdőnap utáni események szimuláltak', 'events after the start day are simulated') : cap(describe(x)),
    acts: cur !== 'sum' && cur !== 'talk' ? null : cur === 'talk' ? btn(L('Vissza az adatlapra', 'Back to the profile'), tab('sum'), { small: true, ico: 'left' }) : [btn(self ? L('Megszólalás', 'Speak') : x.q ? L('Kérdés a szóvivőhöz', 'Ask the spokesperson') : L('Beszélgetés', 'Conversation'), tab('talk'), { small: true, ico: 'chat' }), x.active ? btn(L('Kapcsolati háló', 'Network'), () => openNet(a, 'ppl', x.id), { small: true, ico: 'net' }) : null] });
  const gap = st.some((s) => s.k === 'min' && s.src === 'sim') || (D && st.some((s) => s.k === 'min' && s.open)) ? note(L('A kormányalakításkor kinevezett miniszterek névsorát a játék csak a hivatalban lévő kormánynál őrzi, ezért a miniszteri sorban hézag lehet.', 'The list of ministers appointed when a government is formed is kept only for the current one, so ministerial terms may have gaps.')) : null;
  const body = (): Child => {
    if (cur === 'talk') return [x.q ? note('Szimulált beszélgetés. A válaszokat a játék állítja elő a játékbeli helyzetből; nem a valós személy nyilatkozatai.') : null, talk(a, x, me, self)];
    if (cur === 'car') return [officeList(a, st, [gap, D ? docNote(D, w) : null]), cohortView(cohortOf(w, x.ageEst ? null : x.born), true), lifeStory(a, x)];
    if (cur === 'pol') {
      const lead = st.filter((s) => s.k === 'lead' && s.src === 'sim' && s.from !== null), last = lead.at(-1), LP = last ? n.parties.find((p) => p.id === last.party) : undefined, same = lead.filter((s) => s.party === last?.party);
      return [ledView(led, st.some((s) => s.k === 'lead')), P ? currentsView(L(`Áramlatok a pártjában (${P.short})`, `Currents in the party (${P.short})`), P.factions.map((f) => ({ name: f.name, share: f.share, loyalty: f.loyalty, own: !x.q && (f.head === x.id || f.by === x.id), head: (() => { const q = factionHead(n, P, f); return q ? [L('vezetője: ', 'led by '), whoName(a, { id: q.id, name: q.name, gone: false })] : null; })() })), x.q ? L('Valós személyhez a játék nem rendel áramlatot.', 'The game never assigns a real person to a current.') : L('A súly az áramlat aránya a párton belül.', 'The weight is the current’s share within the party.')) : sec(L('Párt és áramlatok', 'Party and currents'), empty(L('Nincs pártja.', 'No party.'))),
        pathView(w, LP, last ? (same[0].from ?? null) : null, last ? last.to : null), stance(a, x), x.q ? params(x) : who(x)];
    }
    if (cur === 'rel') return [network(a, x), sec([L('Emlékei a játékban', 'Memories in the game'), x.mem.length ? prov('sim') : null], memory(w, x))];
    const top = led.filter((e) => e.first).length;
    return [me && !self ? row('Viszonya hozzád', (R + 100) / 200, `${relWord(R)} (${num(R)})`, undefined, 0.5) : null,
      h('div', { class: 'stats duo' }, tallyStats(tally(st, w.day)), stat(L('Választás pártelnökként', 'Elections as party leader'), led.length ? num(led.length) : none(), led.length ? L(`${top} első hely; országos listák`, `${top} first ${many(top, 'place')}; national lists`) : undefined), stat(L('Népszerűség a játékban', 'Approval in the game'), num(x.approval), L('0–100, szimuláció', '0–100, simulation')), stat(L('Ismertség a játékban', 'Recognition in the game'), num(x.fame * 100), L('0–100, szimuláció', '0–100, simulation'))),
      careerView(w, st, color), sec([L('Legutóbbi események', 'Latest events'), ch.length ? prov('sim') : null], ch.length ? chronRows(a, ch.slice(0, 3), false) : empty('A játék kezdete óta nem történt vele feljegyzett változás.'), ch.length ? h('div', { class: 'acts' }, btn(L('Az események okokkal', 'The events with their causes'), tab('car'), { small: true })) : null), photoCredit(x.q)];
  };
  return { title: x.name, ...(isNarrow() ? {} : { sub: `${cap(x.role)}${P ? ` · ${P.short}` : ''}` }), tabs: personTabs(a, cur), body: [head, h('div', { key: cur }, body())] };
}
/** A teljes szimulált élettörténet a krónikából, okokkal. */
function lifeStory(a: App, x: Actor): Child { const l = chronOf(a.w!.nation, x.id); return sec([L('Szimulált élettörténet', 'Simulated life story'), prov('sim')], note(x.q ? 'Szimulált események a játékban. Nem a valós személy életrajzi adatai.' : 'A szereplő pályája a játék kezdete óta.'), l.length ? chronRows(a, l.slice(0, 80)) : empty('A játék kezdete óta nem történt vele feljegyzett változás.')); }
/** Képviselő, aki a játékban nem önálló szereplő: dokumentált pálya és a mostani mandátuma. */
function mpCard(a: App, D: Person): Page {
  const w = a.w!, n = w.nation, m = n.mps.find((x) => x.q === D.q), P = n.parties.find((p) => p.id === m?.party), cur = personTab(a, 'q|' + D.q), voted = n.elections.some((e) => e.kind === 'parliament' && e.day > w.start), st: Station[] = join(docStations(w, D), m ? [{ k: 'mp' as const, lane: 'mp', t: 'országgyűlési képviselő', from: voted ? null : w.start, to: null, now: true, src: 'sim' as const, ...(voted ? {} : { held: true }) }] : [], w.day);
  const body = (): Child => cur === 'car' ? [officeList(a, st, docNote(D, w)), cohortView(cohortOf(w, D.b ? +D.b.slice(0, 4) : null), true)]
    : cur === 'pol' ? [ledView([], st.some((s) => s.k === 'lead')), docStance(a, D.q)]
    : cur === 'rel' ? [sec(L('Kapcsolatai', 'Relations'), empty(L('A játékban nem önálló szereplő: nincs adat.', 'Not an individual figure in the game: no data.')))]
    : [tally(st, w.day).some((t) => t.k !== 'oth' && t.k !== 'mp') ? h('div', { class: 'stats duo' }, tallyStats(tally(st, w.day))) : null, careerView(w, st), photoCredit(D.q), note('Ez a személy a játékban képviselőként szerepel, saját döntések nélkül. Ami a játék indulása után történik vele, az szimuláció.')];
  return { title: D.n, ...(isNarrow() ? {} : { sub: m ? `Országgyűlési képviselő${P ? ` · ${P.short}` : ''}` : 'Valós személy' }), tabs: personTabs(a, cur), body: [personHead({ name: D.n, q: D.q, real: true, color: P?.color, role: m ? 'Országgyűlési képviselő' : L('Nem tölt be tisztséget a játékban', 'Holds no office in the game'), party: partyTag(a, P?.id), born: D.b ? `${L('született', 'born')}: ${D.b.replace(/-/g, '. ')}. (${ageOn(D, iso(w.day))} ${L('éves', 'years old')})` : L('születési dátum: nincs adat', 'date of birth: no data') }), h('div', { key: cur }, body())] };
}
/** Törölt szereplő: a motor az adatlapját már nem őrzi, csak a krónika bejegyzései maradtak meg róla. */
function ghost(a: App, id: string): Child {
  const w = a.w!, l = chronOf(w.nation, id); return [note(`${cap(GONE())}. ${L('A régen visszavonult szereplőket a játék törli; ami a krónikában megmaradt róluk, itt olvasható.', 'Long-retired figures are removed from the game; what the chronicle still says about them is listed here.')}`), careerView(w, simStations(w, id)), sec([L('A krónika bejegyzései', 'Chronicle entries'), l.length ? prov('sim') : null], l.length ? chronRows(a, l.slice(0, 60)) : empty(none()))];
}
/** Valós képviselő dokumentált besorolása. */
function docStance(a: App, q: string): Child { void a; const own = stanceOfReal(q), ctx = partyStanceOfReal(q), nm = (s: Stance): string => cap(s.src.map((e) => e.hu).join(', ')); return sec([L('Dokumentált besorolás', 'Documented classification'), own || ctx ? prov('doc') : null], own ? kv('Dokumentált besorolása', nm(own), ' forrás: Wikidata') : null, ctx ? kv(ctx.party.former ? 'Legutóbbi pártjának besorolása' : 'Pártjának dokumentált besorolása', nm(ctx), ` ${ctx.party.name}; forrás: Wikidata`) : null, own || ctx ? null : empty(none()), note(L('Valós személyhez a játék nem rendel jellemvonást és egyéni álláspontot.', 'The game assigns no traits or personal position to a real person.'))); }
/** Politikai profil: kitalált szereplőnél személyiségjegyek és saját álláspont; valós személynél a pártja irányvonala és a forrásban dokumentált ideológiai besorolás (jellemvonást a program nem rendel hozzá). */
function stance(a: App, x: Actor): Child {
  const w = a.w!, n = w.nation, P = n.parties.find((p) => p.id === x.party), pr = persona(n, x), pos = posOf(n, x), dv = deviation(n, x), link = P?.ideo && P.active ? h('p', { style: 'margin:8px 0 0' }, ideoLink(a, 'map', 'A párt profilja az ideológiai térképen', w.focus, P.id)) : null;
  if (!pr) {
    // valós személy: csak dokumentált adat. A saját besorolás és a pártszintű háttér külön sor; a tengelyértékekből számolt eltérés a program becslése.
    const own = stanceOfReal(x.q), ctx = partyStanceOfReal(x.q), dd = docDeviation(x.q, iso(w.day)), names = (q: Stance): string => q.src.map((e) => e.hu).join(', ');
    return sec('Politikai profil', P?.ideo ? kv('Irányvonal', cap(partyLabel(P)), ' a pártja hivatalos álláspontja') : null,
      own ? kv('Dokumentált besorolása', cap(names(own)), ' forrás: Wikidata') : null,
      dd ? kv('Eltérés a pártja besorolásától', cap(AXES.map((k, j) => (dd[j] ? `${DIM[k].name.toLowerCase()}: ${dd[j] > 0 ? DIM[k].hi : DIM[k].lo} irányba` : '')).filter(Boolean).join('; ')), ' a program becslése a dokumentált besorolásokból') : null,
      ctx ? kv(ctx.party.former ? 'Legutóbbi pártjának besorolása' : 'Pártjának dokumentált besorolása', cap(names(ctx)), ` ${ctx.party.name}; forrás: Wikidata`) : null,
      kv('Politikai befolyás a játékban', num(influence(n, x) * 100)),
      note(`${own ? `${cap(STANCE_NOTE.own)}. ${dd ? 'Az eltérés a személy és a pártja dokumentált besorolásának különbségéből számolt becslés; a játék akkor számol vele, ha a szereplő a szimulációban pártelnök lesz.' : 'A besorolás nem tér el érdemben a pártjáétól: a játékban a pártja hivatalos irányvonalát képviseli.'}` : 'Erről a személyről a forrás (Wikidata) nem közöl saját ideológiai besorolást: a játékban a pártja hivatalos irányvonalát képviseli, egyéni álláspontot a program nem feltételez róla.'}${ctx ? ' A pártszintű besorolás a párt mai besorolása, nem a személy saját álláspontja.' : ''} Személyiségjegyeket a program valós személyhez nem rendel; a befolyás a játékbeli tisztségből és ismertségből számolt érték, nem a személy értékelése.`), link);
  }
  return sec('Politikai profil', PERSONA.map((k) => row(PERSONA_HU[k], pr[k], num(pr[k] * 100))), pos && P?.ideo ? [h('div', { style: 'height:10px' }), AXES.map((k, j) => kv(DIM[k].name, `${num(pos[j] * 100)} · ${pos[j] < 0.4 ? DIM[k].lo : pos[j] > 0.6 ? DIM[k].hi : 'közép'}`, Math.abs(dv[j]) >= 0.02 ? ` a párt vonalához képest ${fmtDelta(dv[j])}` : ' a párt vonalán'))] : null,
    note('Kitalált szereplő: a személyiségjegyei és a saját álláspontja a játék adatai. Az álláspontja eltérhet a pártja hivatalos irányvonalától; ha pártelnök lesz, a pártot idővel a saját irányába húzza. A befolyás a tisztségéből, ismertségéből és a mögötte álló áramlat súlyából számolt érték.'), link);
}
/** Valós személy játékbeli adatai: jellemvonás nincs, a készségek a dokumentált tisztségekből számított paraméterek. */
const params = (x: Actor): Child => [sec('Készségek a játékban', (Object.keys(SKILL_HU) as (keyof typeof SKILL_HU)[]).map((k) => row(cap(SKILL_HU[k]), x.skills[k], num(x.skills[k] * 100)))), note('Ezek szimulációs paraméterek, nem tények és nem értékelések a személyről. A kiinduló értékek kizárólag a dokumentált tisztségekből készülnek, mindenkire ugyanazzal a szabállyal: például a pénzügyminiszteri múlt a gazdasági készséget, a parlamentben töltött évek a szakpolitikai készséget emelik. Valós személyhez a játék nem rendel jellemvonást; a döntéseit a játékbeli helyzet, a pártja és a játék során szerzett emlékei alakítják.')];
const who = (x: Actor): Child => [sec('Célok', x.goals.length ? x.goals.map((g, i) => h('p', { key: i, style: 'margin:0 0 6px' }, cap(GOAL[g.kind] ?? g.kind) + (g.kind === 'policy' && g.target ? `: ${ISSUES[g.target as IssueId] ?? ''}` : '') + '.')) : empty('Nincsenek kiolvasható céljai.'), kv('Szívügye', cap(ISSUES[x.issue]))), sec('Jellem', (Object.keys(TRAIT_HU) as (keyof typeof TRAIT_HU)[]).map((k) => { const v = x.traits[k], [lo, hi] = TRAIT_HU[k]; return row(cap(v >= 0.5 ? hi : lo), Math.abs(v - 0.5) * 2, v > 0.85 || v < 0.15 ? 'nagyon' : Math.abs(v - 0.5) > 0.2 ? 'eléggé' : 'kissé'); })), sec('Képességek', (Object.keys(SKILL_HU) as (keyof typeof SKILL_HU)[]).map((k) => row(cap(SKILL_HU[k]), x.skills[k], num(x.skills[k] * 100)))), note('A jellem és a tapasztalat határozza meg, mit dönt. A sikeres és kudarcos lépéseiből tanul.')];
function memory(w: World, x: Actor): Child { const n = w.nation, l = [...x.mem].sort((p, q) => q.day - p.day).slice(0, 30); return l.length ? h('div', { class: 'list' }, l.map((m, i) => { const o = n.actors[m.who as string]?.name ?? n.parties.find((p) => p.id === m.who)?.short ?? ''; return h('div', { key: i, class: 'li' }, h('span', { class: 'm' }, h('b', null, cap(m.kind)), h('small', null, `${fmtDate(m.day, 'hu', true)}${o ? ` · ${o}` : ''}`)), h('span', { class: 'e' }, x.q ? (m.v > 0 ? 'kedvező' : m.v < 0 ? 'kedvezőtlen' : 'semleges') : m.v > 0.5 ? 'hálás érte' : m.v > 0 ? 'jó emlék' : m.v < -0.5 ? 'nem bocsátotta meg' : m.v < 0 ? 'neheztel' : 'semleges')); })) : empty('Még nincs említésre méltó emléke. A tárgyalások, ígéretek és viták nyomot hagynak benne.'); }
/** Személyes viszonyok a játékban. Két valós személy között a játék viszonyt nem mutat: az a valós személyekről szóló állításnak hatna. */
function network(a: App, x: Actor): Child { const n = a.w!.nation, l = Object.entries(x.rel).map(([id, v]) => [n.actors[id], v] as const).filter(([o]) => o?.active && o.id !== x.id && !(x.q && o.q)).sort((p, q) => q[1] - p[1]), up = l.filter((q) => q[1] > 0).slice(0, 6), dn = l.filter((q) => q[1] < 0).slice(-6).reverse(); return [x.q ? note(L('Szimulált viszonyok kitalált szereplőkkel. Két valós személy között a játék nem állít személyes viszonyt.', 'Simulated relations with fictional figures. The game states no personal relation between two real persons.')) : null, h('p', { style: 'margin:0 0 12px' }, netLink(a, 'ppl', x.id, L('Megnyitás a kapcsolati hálóban', 'Open in the network'))), sec([L('Szövetségesei', 'Allies'), prov('sim')], up.length ? up.map(([o, v]) => person(a, o, h('b', null, num(v)))) : empty('Nincs közeli szövetségese.')), sec([L('Riválisai', 'Rivals'), prov('sim')], dn.length ? dn.map(([o, v]) => person(a, o, h('b', null, num(v)))) : empty('Nincs nyílt riválisa.'))]; }
type Line = { me: boolean; text: string };
/** Beszélgetés: a válasz a szereplő jelleméből, emlékeiből és a világ adataiból áll össze. */
function talk(a: App, x: Actor, me: Actor | undefined, self: boolean): Child {
  const w = a.w!, n = w.nation, key = 'talk.' + x.id, log = a.v<Line[]>(key, []), P = n.parties.find((p) => p.id === x.party), mine = w.player?.party, acts: V[] = [];
  const say = (q: string, r: string): void => { a.ui[key] = [...log, { me: true, text: q }, { me: false, text: r }].slice(-14); a.redraw(); void rephrase(a.settings.ai, r, x.q ? `${P ? `${P.short} kitalált szóvivője` : 'Egy hivatal kitalált szóvivője'} egy politikai szimulációban.` : `${x.name}, ${x.role}. Jellem: ${describe(x)}.`).then((y) => { if (!y || y === r) return; const l = a.v<Line[]>(key, []), i = l.map((z) => z.text).lastIndexOf(r); if (i >= 0) { l[i] = { me: false, text: y }; a.redraw(); } }); };
  if (self) return [note('Te magad. Válaszd ki, hol szólalj meg.'), h('div', { class: 'acts' }, btn('Sajtótájékoztató', () => void a.air(pressProgram(w, x)), { ico: 'tv', kind: 'pri' }), btn('Tévéinterjú', () => void a.air(interviewProgram(w, x)), { ico: 'tv' }))];
  const q = (l: string, f: () => string): V => btn(l, () => say(l, f()), { small: true, key: l }); const pen = (s: string): Pen => new Pen(new Rng(seedState(`${w.seed}/${w.day}/${x.id}/${s}/${log.length}`)));
  if (me) acts.push(btn('Négyszemközt (1 idő)', () => { const r = a.do({ k: 'act', id: 'meet', actor: x.id }, true); if (r.ok) say('Üljünk le négyszemközt.', r.text); }, { small: true, key: 'm', off: w.player!.actions < 1 }));
  if (me && P && P.id === mine) acts.push(ask(a, 'purge' + x.id, 'Kizárás a pártból', () => a.do({ k: 'purge', actor: x.id })));
  const b = n.bills.filter((y) => ['committee', 'debate', 'vote'].includes(y.stage)).pop(); const free = (): void => { const s = a.v('talk.q', '').trim(); if (!s) return; a.ui['talk.q'] = ''; say(s, answer(w, x, me, s, pen(s))); };
  if (x.q && !P) return [note('Valós személy a játékban nem szólal meg, és pártja sincs, amelynek szóvivője válaszolhatna.'), sec('Nyilvánosan', h('div', { class: 'acts' }, btn('Interjú a stúdióban', () => void a.air(interviewProgram(w, x)), { small: true, ico: 'tv' })))];
  return [h('div', { class: 'chat', style: 'max-height:none' }, log.map((l, i) => h('p', { key: i, class: `msg ${l.me ? 'me' : 'ai'}` }, l.text)), log.length ? null : note(x.q ? (P ? `Valós személy a játékban nem szólal meg. A kérdéseidre ${theW(P.short)} kitalált szóvivője válaszol, a párt programja és a játék adatai alapján; a válasz szimuláció.` : 'Valós személy a játékban nem szólal meg, és pártja sincs, amelynek szóvivője válaszolhatna.') : `Kérdezz bármit az ügyekről, pártokról, terveiről. ${x.name} a saját jelleme és emlékei szerint válaszol.`)), h('div', { class: 'fr', style: 'margin:10px 0' }, h('label', { class: 'field', style: 'margin:0' }, h('input', { type: 'text', value: a.v('talk.q', ''), placeholder: x.q ? 'Kérdezd a szóvivőt' : 'Írj neki', 'aria-label': x.q ? 'Kérdés a párt szóvivőjének' : `Üzenet: ${x.name}`, oninput: (e: Event) => { a.ui['talk.q'] = (e.target as HTMLInputElement).value; }, onkeydown: (e: KeyboardEvent) => { if (e.key === 'Enter') free(); } })), h('button', { type: 'button', class: 'btn', onclick: free }, 'Küldés')), h('div', { class: 'acts', style: 'gap:6px' }, ...(x.q ? (P ? [q(`Mi a párt álláspontja erről: ${ISSUES[P.focusIssue]}?`, () => argue(w, pen('i'), x, P.focusIssue)), q('Min dolgozik most a párt?', () => partyWork(w, x)), b ? q('Támogatja a párt a napirenden lévő javaslatot?', () => onBill(w, x, b.id)) : null] : []) : [q(`Mit gondol erről: ${ISSUES[x.issue]}?`, () => argue(w, pen('i'), x, x.issue)), q('Mire készül?', () => plans(w, x, me, pen('p'))), me ? q('Hogy állunk mi ketten?', () => between(w, x, me)) : null, b && P ? q('Támogatja a napirenden lévő javaslatot?', () => onBill(w, x, b.id)) : null]), acts), sec('Nyilvánosan', h('div', { class: 'acts' }, btn('Interjú a stúdióban', () => void a.air(interviewProgram(w, x)), { small: true, ico: 'tv' }), x.id === n.government?.pm ? btn('Sajtótájékoztató', () => void a.air(pressProgram(w, x)), { small: true, ico: 'tv' }) : null))];
}
/** A tervek valós céljaiból beszél; hogy mennyit árul el, az a bizalmon és a zárkózottságon múlik. */
function plans(w: World, x: Actor, me: Actor | undefined, pen: Pen): string {
  const n = w.nation, g = [...x.goals].sort((p, q) => q.w - p.w)[0], open = (me ? relate(x, me) : 0) + (x.traits.openness - 0.5) * 50 > -5, P = n.parties.find((q) => q.id === x.party), t = g?.target ? n.actors[g.target as string]?.name ?? '' : '', i = ISSUES[(g?.kind === 'policy' && g.target ? g.target : x.issue) as IssueId], pl = P?.pledges.find((q) => q.state === 'open'), next = pl ? ` A pártom most ezen dolgozik: ${POLICY.get(pl.policy)!.name.toLowerCase()}.` : '';
  if (!open && x.traits.integrity < 0.75) return pen.pick([`Dolgozom, ez a tervem.${next}`, `Ezt majd akkor mondom el, amikor itt az ideje.${next}`]);
  const L: Record<string, string[]> = { leadership: ['Nem titok: egyszer szeretném én vezetni a pártot.', 'Ha megüresedik az elnöki szék, indulok.'], ministry: ['Tárcát szeretnék. Ott lehet igazán tenni valamit.', 'Kormányzati munkára készülök, miniszteri szinten.'], policy: [`Egy dolgot akarok végigvinni, és ez az ügyem: ${i}.`, `Addig nem megyek sehova, amíg ezen a területen nem lépünk: ${i}.`], legacy: ['Olyan intézményeket akarok hagyni magam után, amelyek nélkülem is működnek.'], unity: ['A táborok között keresek embereket, akikkel lehet beszélni.'], wealth: ['A pártnak pénz kell, az üzleti kapcsolatokat építem.'], truth: ['Egy ügyet nyomozok végig. A nevet még nem mondom.'], career: ['Szeretnék előrébb lépni. A következő listán jobb helyet kérek.', 'Építem a pályámat: ismertség, szövetségesek, türelem.'] };
  return `${pen.pick(L[g?.kind ?? 'career'] ?? L.career)}${t ? ` Ebben ő számít: ${t}.` : ''}${next}`;
}
function between(w: World, x: Actor, me: Actor): string { const R = relate(x, me), m = [...x.mem].filter((y) => y.who === me.id || y.who === 'player').sort((p, q) => Math.abs(q.v * q.w) - Math.abs(p.v * p.w))[0], base = R > 45 ? 'Számíthat rám, és ezt nem mindenkinek mondom.' : R > 15 ? 'Jól tudunk együtt dolgozni.' : R > -10 ? 'Korrekt a viszonyunk, se több, se kevesebb.' : R > -40 ? 'Őszinte leszek: nem bízom önben.' : 'Köztünk ezt már nehéz lesz helyrehozni.'; return m ? `${base} ${m.v > 0 ? 'Nem felejtem el, ami jó volt' : 'Nem felejtettem el, ami történt'}: ${m.kind}, ${fmtDate(m.day, 'hu', true)}.` : base; }
function onBill(w: World, x: Actor, id: string): string { const b = w.nation.bills.find((y) => y.id === id)!, L = b.lines[x.party!] ?? partyLine(w, b, x.party!); return `„${b.title}”? ${L > 0.5 ? 'Igen, a frakciónk megszavazza.' : L > 0.14 ? 'Hajlunk rá, de még tárgyalunk.' : L > -0.14 ? 'Valószínűleg tartózkodunk.' : L > -0.5 ? 'Így inkább nem.' : 'Szó sem lehet róla.'}`; }
/**
 * Valós személy a játékban nem szólal meg: a kérdésekre a pártja kitalált szóvivője válaszol, a párt nevében, a program és a játék adatai alapján.
 * Személyről, személyes tervről és személyes viszonyról nincs válasz.
 */
function spokes(w: World, x: Actor, s: string, pen: Pen): string {
  const n = w.nation, f = fold(s), i = findIssue(f), p = findParty(n, f), pol = findPolicy(f), X = n.parties.find((q) => q.id === x.party);
  if (/^(szia|udv|jo nap|hello|csa)/.test(f)) return 'Üdvözlöm! A párt álláspontjáról tudok beszélni.';
  if (/koszon/.test(f)) return 'Nincs mit.';
  if (Object.values(n.actors).some((o) => o.name.length > 4 && f.includes(fold(o.name)))) return 'Személyekről nem nyilatkozom. Ügyekről, pártokról és a programunkról kérdezhet.';
  if (p && X && p.id !== X.id) { const c = compat(n, X, p); return fixArt(`${cap(theW(p.short))}? ${inGov(n, p.id) && inGov(n, X.id) ? 'Koalícióban dolgozunk velük.' : c > 0.25 ? 'A programunk több ponton közel áll az övékhez.' : c > -0.1 ? 'Egyes ügyekben van közös pont, másokban nincs.' : 'A programunk messze áll az övékétől.'}`); }
  if (pol) { const d = POLICY.get(pol)!, pl = X?.pledges.find((q) => q.policy === pol && q.state === 'open'); return pl ? `Erről vállalásunk van: ${d.name.toLowerCase()}, ${num(n.policy[pol], d.step < 1 ? 1 : 0)} helyett ${num(pl.target, d.step < 1 ? 1 : 0)} ${d.unit}.` : `${d.name}: ma ${num(n.policy[pol], d.step < 1 ? 1 : 0)} ${d.unit}. ${argue(w, pen, x, d.issue)}`; }
  if (i) return argue(w, pen, x, i);
  if (/(valasztas|esely|nyer)/.test(f) && X) return `A legutóbbi mérés szerint ${num((n.support[X.id] ?? 0) * 100)} százalék körül állunk.`;
  return 'Ügyekről, pártokról és a programunkról tudok beszélni. Melyik ügyre gondol?';
}
/** Amin a párt most dolgozik: a nyitott vállalása (a szóvivő válasza). */
function partyWork(w: World, x: Actor): string { const P = w.nation.parties.find((q) => q.id === x.party), pl = P?.pledges.find((q) => q.state === 'open'); return pl ? `A párt most ezen dolgozik: ${POLICY.get(pl.policy)!.name.toLowerCase()}.` : 'A pártnak most nincs nyitott vállalása.'; }
/** szabad szöveg: ügy, párt, eszköz vagy személy felismerése a kérdésben */
export function answer(w: World, x: Actor, me: Actor | undefined, s: string, pen: Pen): string {
  if (x.q) return spokes(w, x, s, pen);
  const n = w.nation, f = fold(s), i = findIssue(f), p = findParty(n, f), pol = findPolicy(f), X = n.parties.find((q) => q.id === x.party);
  const who = Object.values(n.actors).find((o) => o.active && o.id !== x.id && f.includes(fold(o.name))) ?? Object.values(n.actors).find((o) => o.active && o.id !== x.id && o.fame > 0.4 && fold(o.name).split(/\s+/).some((z) => z.length > 4 && f.includes(z)));
  if (/^(szia|udv|jo nap|hello|csa)/.test(f)) return pen.pick(['Üdvözlöm! Miről beszéljünk?', 'Jó napot! Tíz percem van, hallgatom.']);
  if (/koszon/.test(f)) return pen.pick(['Én köszönöm. Maradjunk kapcsolatban.', 'Nincs mit.']);
  if (me && /(mi ketten|viszony|haragsz|bizol|bizik|kozottunk|szamithat)/.test(f) && !p) return between(w, x, me);
  if (who) { const R = relate(x, who); return fixArt(`${who.name}? ${R > 30 ? 'Megbízom benne, jó munkát végez.' : R > 5 ? 'Rendes ember, bár nem mindenben értünk egyet.' : R > -20 ? 'Nem állunk közel egymáshoz.' : 'Róla inkább nem mondanék semmit, amit később megbánok.'}`); }
  if (p && X && p.id !== X.id) { const c = compat(n, X, p); return fixArt(`${cap(theW(p.short))}? ${inGov(n, p.id) && inGov(n, X.id) ? `Koalícióban dolgozunk, ${c > 0.1 ? 'és ez jól is működik' : 'néha feszült, de működik'}.` : c > 0.25 ? 'Velük el tudok képzelni együttműködést.' : c > -0.1 ? 'Egyes ügyekben szóba állunk velük, többre nem ígérek semmit.' : 'Velük nincs közös alapunk.'}`); }
  if (pol) { const d = POLICY.get(pol)!, pl = X?.pledges.find((q) => q.policy === pol && q.state === 'open'); return pl ? `Erről vállalásunk van: ${d.name.toLowerCase()}, ${num(n.policy[pol], d.step < 1 ? 1 : 0)} helyett ${num(pl.target, d.step < 1 ? 1 : 0)} ${d.unit}.` : `${d.name}: ma ${num(n.policy[pol], d.step < 1 ? 1 : 0)} ${d.unit}. ${argue(w, pen, x, d.issue)}`; }
  if (i) return argue(w, pen, x, i);
  if (/(terv|keszul|akar|cel|jovo|indul)/.test(f)) return plans(w, x, me, pen);
  if (/(valasztas|esely|nyer)/.test(f) && X) return `${num((n.support[X.id] ?? 0) * 100)} százalék körül állunk. ${(n.support[X.id] ?? 0) > 0.3 ? 'Ebből győzelem is lehet.' : 'Van még dolgunk.'}`;
  return pen.pick(['Ezt pontosabban kérdezze: egy ügyről, egy pártról vagy egy emberről tudok érdemben beszélni.', 'Nem kerülöm a választ, csak nem értem a kérdést. Melyik ügyre gondol?']);
}
void politicians; void isPlayerPm;
