/** Önkormányzati élet a felületen: időközi választások, testület és koalíció, az idei költségvetés, a kistelepülések egyszerűsített gazdálkodása, a helyi kampány. Minden érték szimuláció vagy modell. */
import type { App } from '../app/app.ts';
import { type Child, h, type V } from './vdom.ts';
import { btn, dot, kv, meter, note, num, pct, row, sec, select, stat } from './kit.ts';
import { fmtDate } from '../core/calendar.ts';
import { ymd } from '../core/calendar.ts';
import type { LocalBy, LocalCamp } from '../world/types.ts';
import { ROWS, fullName } from '../local/data.ts';
import { AREAS, CAPITAL_KEY, govOf, keyOf } from '../local/gov.ts';
import { blocColor, blocName } from '../local/sim.ts';
import { ledKey } from '../local/career.ts';
import { BY_RULES, KIND_BY, VACANT, bodyOf, budgetBlocked, bysOf, byNeed, coalOf, majority, mayorOf, partnerPrice, stance, whyText } from '../local/life.ts';
import { CAMP_ACTIONS, CAMP_DAYS, campLeft, campMult, campOf, campScore, msgFit, nextLocalDay } from '../local/camp.ts';
import { isSmall, smallView } from '../local/small.ts';

const tag = (a: App, b: string): V => h('span', { class: 'ptag' }, dot(blocColor(a.w!.nation, b)), blocName(a.w!.nation, b));
const src = (r: { src: string; url: string }): V => h('a', { href: r.url, target: '_blank', rel: 'noopener' }, r.src);
const kindOf = (b: LocalBy): string => (b.kind === 'ward' ? `${KIND_BY.ward}, ${b.ward + 1}. kerület` : KIND_BY[b.kind]);

/** Kitűzött és megtartott időközi választások egy településen; a játékos a saját településén jelentkezhet. */
export function byPanel(a: App, key: string): V | null {
  const w = a.w!, st = w.local!, p = w.player, lc = p?.local, home = !!lc && keyOf(lc.town) === key, list = bysOf(w, key), done = (st.byDone ?? []).filter((d) => d.key === key).slice(-2).reverse(), i = key === CAPITAL_KEY ? -1 : +key;
  const vac = i >= 0 ? st.names[i] === VACANT : st.capital?.name === VACANT; if (!list.length && !done.length && !vac) return null;
  return sec('Időközi választás', vac && !list.some((b) => b.kind !== 'ward') ? note('A polgármesteri tisztség betöltetlen. Az általános önkormányzati választásig időközi választás már nem tartható; addig a hivatal ügyvivő vezetéssel működik (modell).') : null,
    list.map((b) => { const reg = b.day - BY_RULES.reg.v, mine = home && lc!.byRun?.day === b.day, kind = b.kind === 'ward' ? 'ward' : 'mayor', q = home && !lc!.office ? byNeed(w, kind) : null, led = home && ledKey(w) === key;
      return h('div', { class: 'card', key: `${b.kind}${b.ward}`, style: 'margin-bottom:10px' }, h('h4', null, `${fmtDate(b.day, 'hu', true)}: ${kindOf(b)}`), kv('Ok', whyText(b.why), `megüresedés: ${fmtDate(b.called, 'hu', true)}`), kv('Jelöltek bejelentése', `${fmtDate(reg, 'hu', true).replace(/\.$/, '')}-ig`, w.day > reg ? 'lejárt' : `${reg - w.day} nap múlva`), b.prev ? kv('A hely eddigi gazdája', tag(a, b.prev)) : null,
        q ? kv('Ajánlásaid', `${num(Math.min(q.got, q.need * 9))} / ${num(q.need)}`, q.got >= q.need ? 'összegyűlne' : 'még kevés') : null, mine ? kv('Jelöltséged', lc!.byRun!.reg ? 'nyilvántartásba vett jelölt' : 'jelentkeztél; az ajánlásokat a határnapon számolják') : null, led && b.kind === 'council' ? note('Hivatalban lévő polgármesterként külön jelentkezés nélkül indulsz.') : null,
        home && !led ? h('div', { class: 'acts', style: 'margin-top:8px' }, !mine && (kind === 'mayor' || lc!.office !== 'councillor') ? btn(kind === 'ward' ? 'Indulok képviselőjelöltként' : 'Indulok polgármesterjelöltként', () => a.do({ k: 'lby', kind }), { small: true, kind: 'pri', off: w.day > reg }) : null, mine ? btn('Visszalépek', () => a.do({ k: 'lby', kind: '' }), { small: true, kind: 'ghost' }) : null) : null); }),
    done.map((d) => h('div', { key: `d${d.day}${d.kind}${d.ward}`, style: 'margin-bottom:8px' }, h('p', { class: 'note', style: 'margin:0 0 4px;color:var(--ink)' }, `${fmtDate(d.day, 'hu', true)}: ${kindOf(d)} (${whyText(d.why)})`), d.race.map(([b, v], k) => row(h('span', null, tag(a, b), k === 0 && d.name ? ` ${d.name}` : ''), v / 1000, pct(v / 1000, 0))), d.you ? note(`A te eredményed: ${d.you.place}. hely, ${pct(d.you.share / 1000, 0)}.`) : null)),
    note(`${key === CAPITAL_KEY || !isSmall(i) ? BY_RULES.mayor.text : 'A tízezer lakos alatti településen a megüresedett polgármesteri tisztségre időközi választást tartanak.'} ${BY_RULES.reg.text} Forrás: `, src(BY_RULES.reg), '.'), note(`${BY_RULES.lag.text} Az eredmények szimulációk; a megválasztottak kitalált szereplők.`));
}

/** A testület összetétele a polgármester szemszögéből, a koalíció és az idei költségvetés. */
function councilPanel(a: App, key: string): V | null {
  const w = a.w!, st = w.local!, i = key === CAPITAL_KEY ? -1 : +key, g = st.gov?.[key]; if (!g) return null; const m = mayorOf(st, i), body = bodyOf(st, i), led = ledKey(w) === key, p = w.player, M = majority(w, key), C = coalOf(w, key), L = g.life, y = ymd(w.day).y, fy = L?.fy?.year === y ? L.fy : undefined, last = L?.votes?.at(-1);
  if (!body.length) return null; const vac = L?.vacant !== undefined;
  const word = (b: string): string => { if (b === m) return 'a polgármester csoportja'; if (C[b]) return 'koalíciós partner'; const s = stance(w, key, b); return s >= 0.65 ? 'többnyire támogatja' : s >= 0.45 ? 'megosztott' : s > 0.2 ? 'többnyire ellenzi' : 'ellenzék'; };
  return sec('Testület és koalíció', vac ? note('A polgármesteri tisztség betöltetlen: az időközi választásig a testület nem szavaz a költségvetésről (modell).') : kv('A polgármester többsége', M.has ? 'megvan' : 'nincs', `${M.own + M.partners} szavazat a ${M.tot}-ből${M.partners ? ` (ebből ${M.partners} a partnereké)` : ''}; a polgármester szavazata is számít`),
    h('div', { class: 'list' }, body.map(([b, k]) => { const pr = b !== m && !C[b] ? partnerPrice(w, key, b) : null, c = C[b];
      return h('div', { class: 'kv wrap', key: b }, h('span', null, tag(a, b), h('small', { style: 'display:block;color:var(--dim)' }, c ? `${word(b)}; az ára: ${AREAS[c.a].name.toLowerCase()} legalább ${pct(c.f, 0)}` : pr && led ? (pr.ok ? `${word(b)}; megállapodás ára: ${AREAS[pr.a].name.toLowerCase()} +${num(pr.share * 100)} százalékpont` : `${word(b)}; ${pr.why}`) : word(b))),
        h('b', { style: 'display:inline-flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:flex-end' }, `${k} hely`, led && !vac && c ? btn('Felmondom', () => a.do({ k: 'lsess', what: 'uncoal', bloc: b }), { small: true, kind: 'ghost' }) : led && !vac && pr?.ok ? btn('Megállapodás', () => a.do({ k: 'lsess', what: 'coal', bloc: b }), { small: true, off: (p?.influence ?? 0) < 4, hint: '4 befolyás' }) : null)); })),
    L?.forced ? note(`A testület többségének módosítása érvényben van a ciklus végéig: ${AREAS[L.forced.a].name.toLowerCase()} a kiadások legalább ${pct(L.forced.f, 0)}-át kapja.`) : null,
    vac ? null : [kv(`${y}. évi költségvetés`, fy ? (fy.ok ? 'elfogadva' : `elutasítva (${fy.tries}. alkalommal)`) : led || ymd(w.day).m < 2 ? 'még nem tárgyalták' : 'elfogadva', fy && !fy.ok ? 'amíg nincs elfogadott költségvetés, új beruházás nem indítható, és a lakosság elégedettsége romlik (modell)' : undefined),
      last ? [h('p', { class: 'note', style: 'margin:8px 0 2px' }, `Legutóbbi szavazás (${fmtDate(last.day, 'hu', true)}): ${last.title} – ${last.yes} igen, ${last.no} nem, ${last.ok ? 'elfogadva' : 'elutasítva'}.`), led ? last.by.map(([b, yes, k]) => row(tag(a, b), k ? yes / k : 0, `${yes} / ${k}`)) : null] : null,
      led && !(fy?.ok) ? h('div', { class: 'acts', style: 'margin-top:8px' }, btn('A költségvetést a testület elé terjesztem', () => a.do({ k: 'lsess', what: 'budget' }), { small: true, kind: 'pri' }), btn('Alkuval terjesztem be', () => a.do({ k: 'lsess', what: 'budget', push: true }), { small: true, off: (p?.influence ?? 0) < 8, hint: '8 befolyás: a bizonytalan csoportok meggyőzése' })) : null,
      led && budgetBlocked(g) ? note('Mit tehetsz: köss megállapodást egy csoporttal, csökkentsd az adókat a Költségvetés űrlapon, vagy alkudj. A harmadik elutasítás után a többség a saját módosításával fogadja el a költségvetést; válságban lévő településen a testület a feloszlásáról is szavazhat.') : null],
    note('A csoportok viszonya a polgármesterhez, a koalíció ára, a szavazás menete és a költségvetés el nem fogadásának következményei a játék modelljei. A vonatkozó törvények (Mötv., Áht.) szövegét a fejlesztéskor nem tudtuk megnyitni, ezért jogszabályi határidőt és jogkövetkezményt a játék nem állít.'));
}

/** A tízezer lakos alatti település egyszerűsített gazdálkodása. */
function smallPanel(a: App, i: number): V | null {
  const v = smallView(a.w!, i); if (!v) return null;
  return sec('Gazdálkodás (egyszerűsített modell)', h('div', { class: 'stats', style: 'margin-bottom:8px' }, stat('Éves bevétel', `${num(v.income, v.income < 100 ? 1 : 0)} M Ft`, 'modellérték'), stat('Éves kiadás', `${num(v.spend, v.spend < 100 ? 1 : 0)} M Ft`, v.bal < 0 ? `hiány: ${num(-v.bal, 1)} M Ft` : 'egyensúlyban'), stat('Elégedettség', String(v.sat), 'modellérték')),
    row('Adósság az éves költségvetéshez képest', v.debt / 0.6, pct(v.debt, 0)),
    note('Modellértékek, nem hivatalos költségvetési adatok. A bevétel a lakosságszámból és az országos gazdaságból, a kiadás egy lakosságtól független alapköltségből és egy fejenkénti részből áll; a szerkezeti hiányból adósság lesz. A település elégedettsége befolyásolja, hogy a polgármester a következő választáson marad-e. A játék itt nem követ külön költségvetési döntéseket.'));
}

/** A település lapjának és a polgármesteri fülnek az önkormányzati életről szóló része. */
export function townLife(a: App, i: number): Child {
  const w = a.w!, st = w.local; if (!st || st.kind === 'none') return null; const key = keyOf(i);
  return [byPanel(a, key), councilPanel(a, key), i >= 0 && !govOf(st, i) ? smallPanel(a, i) ?? sec('Helyi ügyek', note('Ennél a településnél a játék nem modellez gazdálkodást.')) : null];
}

const campRow = (a: App, name: Child, c: LocalCamp | undefined, town: number): V => { const s = campScore(a.w!, town, c); return h('div', { class: 'kv wrap' }, h('span', null, name, h('small', { style: 'display:block;color:var(--dim)' }, c ? `kopogtatás: ${c.door} hét · média: ${c.media} · üzenet: ${c.msg >= 0 ? AREAS[c.msg].name.toLowerCase() : 'nincs'}${c.debate !== undefined ? ` · vita: ${c.debate > 0.25 ? 'jól sikerült' : c.debate < -0.25 ? 'rosszul sikerült' : 'kiegyenlített'}` : ''}` : 'még nem kampányol')), h('b', null, `×${num(campMult(s), 2)}`)); };
/** Helyi kampány a karrierlapon: a szavazás előtti hetekben. */
export function campPanel(a: App): V | null {
  const w = a.w!, p = w.player, lc = p?.local, st = w.local; if (!p || !lc || !st) return null; const left = campLeft(w), E = nextLocalDay(w.day);
  if (!left) return lc.run ? sec('Kampány', note(`A helyi kampány a szavazás előtti ${CAMP_DAYS} napban zajlik (a játék modellje): ${fmtDate(E - CAMP_DAYS, 'hu', true).replace(/\.$/, '')}-tól.`)) : null;
  if (!lc.run) return sec('Kampány', note('Folyik a kampány, de nem vagy jelölt.'));
  const c = campOf(w, lc), riv = st.rivals?.town === lc.town && st.rivals.year === c.year ? st.rivals.c : {}, fit = msgFit(w, lc.town, c.msg), s = campScore(w, lc.town, c);
  return sec('Kampány', h('div', { class: 'stats', style: 'margin-bottom:8px' }, stat('A szavazásig', `${left} nap`, fmtDate(E, 'hu', true)), stat('Kampánykassza', `${num(c.fund)} e Ft`, 'modellérték'), h('div', { class: 'stat' }, h('span', { class: 'l' }, 'A kampányod ereje'), h('span', { class: 'v' }, `${num(s * 100)}`), h('div', { style: 'margin:5px 0 3px' }, meter(s)), h('span', { class: 's' }, `szorzó: ×${num(campMult(s), 2)}`))),
    select(String(c.msg), [['-1', 'Nincs fő üzenet'], ...AREAS.slice(0, 6).map((x, k) => [String(k), x.name] as [string, string])], (v) => a.do({ k: 'lcamp', id: 'msg', area: +v }), 'A kampány fő üzenete'), c.msg >= 0 ? note(govOf(st, lc.town) ? `Az üzenet találósága: ${pct(fit, 0)}. Az ér a legtöbbet, ami a település leggyengébb területéről szól.` : 'Ezen a településen a játék nem követi a területek állapotát, ezért minden üzenet egyformán ér.') : null,
    h('div', { class: 'list', style: 'margin-top:6px' }, CAMP_ACTIONS.map((d) => h('button', { key: d.id, type: 'button', class: 'li', disabled: p.actions < d.time || c.fund < d.money || (d.id === 'debate' && (c.debate !== undefined || left > 21 || lc.run === 'councillor')), onclick: () => a.do({ k: 'lcamp', id: d.id }) }, h('span', { class: 'm' }, h('b', null, d.name), h('small', null, d.hint)), h('span', { class: 'e' }, [d.time ? `${d.time} idő` : '', d.money ? `${d.money} e Ft` : ''].filter(Boolean).join(' · '))))),
    h('p', { class: 'note', style: 'margin:10px 0 2px' }, 'A jelöltek kampánya (a szorzó a jelölt szavazataira hat):'), h('div', { class: 'list' }, campRow(a, h('b', null, 'Te'), c, lc.town), Object.entries(riv).filter(([b]) => b !== lc.bloc || lc.bloc === 'FUGG').map(([b, x]) => campRow(a, tag(a, b), x, lc.town))),
    note('Minden jelöltre ugyanaz a képlet érvényes: személyes jelenlét, helyi média, az üzenet találósága és a vita. A kampány hossza, a költségek és a hatások a játék modelljének értékei.'));
}
export const townTitle = (i: number): string => (i < 0 ? 'Budapest' : fullName(ROWS[i]));
