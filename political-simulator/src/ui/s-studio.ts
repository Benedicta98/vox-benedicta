/** Tévé → Stúdiókiadás: a Meridián műsorai a külső (Unreal) stúdiónak, valós nevekkel a játékhoz vagy fiktív szereplőkkel nyilvános videóhoz. */
import type { App } from '../app/app.ts';
import { type Child, h } from './vdom.ts';
import { btn, kv, note, sec, select } from './kit.ts';
import { copyText } from './saves.ts';
import { GENRES } from '../tv/programs.ts';
import { studioFileName, studioShow, type NameMode, type StudioShow } from '../tv/studio.ts';
import type { ProgramKind } from '../tv/rundown.ts';

const SCREEN: Record<string, string> = { title: 'cím', cards: 'kártyák', bars: 'sávdiagram', seats: 'mandátumok', map: 'térkép', quote: 'idézet', line: 'vonaldiagram', vote: 'szavazás' };
/** fájl letöltése; ahol a böngésző ezt nem engedi (beágyazott nézet), a vágólap marad */
function download(name: string, text: string): boolean {
  try { const u = URL.createObjectURL(new Blob([text], { type: 'application/json' })), x = document.createElement('a'); x.href = u; x.download = name; x.style.display = 'none'; document.body.append(x); x.click(); x.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); return true; } catch { return false; }
}
export function studioOut(a: App): Child {
  const w = a.w!, kind = a.v<string>('st.kind', 'news') as ProgramKind, names = a.v<string>('st.names', 'real') as NameMode;
  let s: StudioShow | null = null, err = ''; try { s = studioShow(w, kind, { names }); } catch (e) { err = e instanceof Error ? e.message : String(e); }
  const json = (): string => JSON.stringify(s, null, 1) + '\n', G = GENRES.find((g) => g.kind === kind)!;
  return [
    note('A kiadás ugyanabból a szimulált állapotból készül, mint a böngészős adás: a megszólalások, a grafikák adatai, a szereplők és a felolvasandó szöveg egy fájlban. A külső stúdió (Unreal) ezt játssza le. Valós személy egyik változatban sem szólal meg és nem jelenik meg szereplőként.'),
    h('div', { class: 'fr' }, select(kind, GENRES.map((g) => [g.kind, g.title]), (v) => a.set('st.kind', v), 'Műsor'), select(names, [['real', 'Valós nevekkel (játékon belüli műsor)'], ['fictional', 'Fiktív szereplőkkel (nyilvános videóhoz)']], (v) => a.set('st.names', v), 'Névváltozat')),
    note(G.about, names === 'fictional' ? ' Ebben a változatban minden valós személy és párt neve kitalált névre cserélődik; a fájl csak akkor készül el, ha az ellenőrzés egyetlen ismert valós nevet sem talál benne.' : ' Ebben a változatban a valós nevek megmaradnak, ezért a SZIMULÁCIÓ feliratnak a műsor teljes hossza alatt látszania kell, és a felvétel nem való nyilvános közzétételre.'),
    err ? note(`A kiadás nem készült el: ${err}`) : !s ? note('Ehhez a műsorhoz most nincs miből adást összeállítani (például nincs elég súlyos friss hír, vagy még nem zárult le év).') : [
      h('div', { class: 'acts', style: 'margin:10px 0 14px' }, btn('Letöltés', () => { const ok = download(studioFileName(s!), json()); a.toast(ok ? `Letöltés: ${studioFileName(s!)}` : 'A letöltést a böngésző nem engedte; használd a másolást.', ok); }, { kind: 'pri', small: true, ico: 'save' }), btn('Másolás a vágólapra', () => { void copyText(json()).then((ok) => a.toast(ok ? `A kiadás a vágólapon van (${Math.round(json().length / 1024)} kB).` : 'A vágólap nem elérhető.', ok)); }, { small: true })),
      h('div', null, kv('Cím', s.title), kv('Felirat', `${s.source.label} · a műsor teljes hossza alatt`), kv('Hossz', `${Math.floor(s.duration / 60)} perc ${s.duration % 60} mp`, ` · ${s.cues.length} megszólalás`), kv('Szereplők', s.cast.map((c) => `${c.name} (${c.role})`).join(', ')), kv('Fájl', studioFileName(s))),
      sec('Forgatókönyv', h('div', { style: 'padding:2px 0 10px' }, s.cues.map((c, i) => h('p', { key: i, class: 'nw' }, h('b', null, s!.cast[c.speaker]?.name ?? ''), ' ', c.text, h('small', null, ` · ${SCREEN[c.screen] ?? c.screen}${c.title ? `: ${c.title}` : ''}`))))),
      sec('Megjegyzés a fájlban', note(s.source.note)),
    ],
  ];
}
