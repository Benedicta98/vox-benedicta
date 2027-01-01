/** Belépési pont: betűk, színpad, felület összekötése, képernyő → helyszín. */
import { autoCheck } from '../ui/datapage.ts';
import { LocalMap } from '../local/map.ts';
import { syncLocalMap } from '../ui/s-local.ts';
import { mountUsMap, syncUsMap } from '../ui/usmap-hud.ts';
import css from '../ui/style.css';
import { extraCss } from '../ui/css/index.ts';
import wght from '@fontsource-variable/archivo/files/archivo-latin-standard-normal.woff2';
import ext from '@fontsource-variable/archivo/files/archivo-latin-ext-standard-normal.woff2';
import { App } from './app.ts';
import { installPortraits } from './portrait-assets.ts';
import { Stage } from './stage.ts';
import { renderAll } from '../ui/shell.ts';
import { flyTo, globeHover, globeLabels, globePick, paintGlobe } from '../ui/globeview.ts';
import { pickCountry } from '../ui/s-world.ts';
import { hasFigure } from '../ui/s-person.ts';
import { ideoCountry, ideoTab, narrowNow } from '../ui/s-ideo.ts';
import { chamberGfx } from '../tv/rundown.ts';
import { ISSUES } from '../gov/policies.ts';
import { cap } from '../i18n/hungarian.ts';
import type { Party } from '../world/types.ts';

/** A fejlesztői kapocs kapcsolója: a tools/build.mjs állandóként helyettesíti be (kiadási buildben hamis, így a kapocs kódja kimarad). */
declare const __USDEV__: boolean;

/** Fülsor: ha nem fér ki, az aktív fül látszódjon, és a jobb szélen halványulás jelezze, hogy van még fül. */
let tabSig = '';
const tabMore = (s: HTMLElement): void => { s.dataset.more = String((s.scrollLeft + s.clientWidth < s.scrollWidth - 4 ? 1 : 0) + (s.scrollLeft > 4 ? 2 : 0)); };
function tabStrip(): void {
  const s = document.querySelector<HTMLElement>('.tabs'); if (!s) { tabSig = ''; return; }
  const t = s.querySelector<HTMLElement>('.on'), sig = `${s.textContent}|${t?.textContent ?? ''}`;
  if (t && sig !== tabSig && s.scrollWidth > s.clientWidth) { const l = t.offsetLeft - s.offsetLeft, r = l + t.offsetWidth; if (l < s.scrollLeft + 8) s.scrollLeft = Math.max(0, l - 28); else if (r > s.scrollLeft + s.clientWidth - 8) s.scrollLeft = r - s.clientWidth + 28; }
  tabSig = sig; tabMore(s);
}
if (typeof document !== 'undefined') document.addEventListener('wheel', (e) => { const s = (e.target as HTMLElement | null)?.closest?.('.tabs') as HTMLElement | null; if (s && s.scrollWidth > s.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { s.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
if (typeof document !== 'undefined') document.addEventListener('scroll', (e) => { const s = e.target as HTMLElement; if (s?.classList?.contains('tabs')) tabMore(s); }, true);
const wallOf = (p?: Party, issue?: string) => (p ? { k: 'party' as const, id: p.id, name: p.name, short: p.short, color: p.color, line: cap(ISSUES[(issue ?? p.focusIssue) as keyof typeof ISSUES] ?? '') } : undefined);

const mk = (id: string): HTMLElement => { const d = document.createElement(id === 'nav' ? 'nav' : id === 'top' ? 'header' : id === 'stage' ? 'main' : 'div'); d.id = id; return d; };
async function main(): Promise<void> {
  const st = document.createElement('style'); st.textContent = css + '\n' + extraCss; document.head.append(st); const root = document.getElementById('app')!, box = Object.fromEntries(['top', 'kp', 'nav', 'stage', 'panel'].map((k) => [k, mk(k)])); root.append(...Object.values(box)); box.stage.append(mk('hud')); document.body.append(mk('tip')); box.nav.setAttribute('aria-label', 'Képernyők');
  await Promise.all([[wght, 'U+0000-00FF,U+2000-206F,U+2212'], [ext, 'U+0100-02BA']].map(async ([u, r]) => { try { const f = new FontFace('Archivo', `url(${u})`, { weight: '100 900', stretch: '62% 125%', unicodeRange: r }); await f.load(); document.fonts.add(f); } catch { /* rendszerbetűvel is működik */ } }));
  const app = new App(), stage = new Stage(box.stage, app.snd); app.stage = stage; (window as unknown as Record<string, unknown>).sim = app; stage.quality = app.settings.quality; app.draw = () => { renderAll(app); tabStrip(); syncUsMap(app); }; stage.onChange = () => app.redraw(); app.draw();
  const lmap = new LocalMap(box.stage, document.getElementById('hud')); app.lmap = lmap; lmap.onView = () => {}; const usmap = mountUsMap(app, box.stage, document.getElementById('hud'));
  app.applyTheme(); matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => app.applyTheme());
  void app.store.open().then(() => app.refreshSaves());
  stage.labels = globeLabels(app); stage.onHover = (x, y, e) => globeHover(app, x, y, e); stage.onTag = (id) => { if (app.w && !stage.tv) app.go('people', { actor: id, pq: '', fl: '' }); };
  stage.onPick = (x, y) => { if (app.v('st.pick', false)) { const c = globePick(app, x, y); if (c) app.v<(id: string) => void>('st.onpick', () => {})(c); return; } if (!app.w) return; const c = globePick(app, x, y); if (app.v('mapHome', false) && app.v<string>('oevk', '')) { if (app.screen !== 'country') app.go('country'); app.set('tab.country', 'reg'); return; } if (c && app.screen === 'ideo' && app.w.countries[c]?.pol) { app.ui['ideo.sel'] = ''; app.ui['ideo.c'] = c; app.set('tab.ideo', 'sys'); return; } if (c) { if (app.screen !== 'world') app.go('world'); pickCountry(app, c); } };
  /* ami a színpadot teljesen eltakarja, az alatt a 3D-réteg nem rajzol: teljes panel, síktérképek, és minden elem, amely `data-cover` jelölést visel, amíg takar */
  stage.hidden = () => app.panel === 'full' || (!stage.tv && (lmap.visible || usmap.visible)) || !!document.querySelector('[data-cover]'); stage.onRestore = () => paintGlobe(app, true);
  const globe = async (): Promise<void> => { if (stage.place !== 'globe') await stage.go('globe', app.w); paintGlobe(app); };
  app.onScreen = () => {
    lmap.show(app.screen === 'local' && !!app.w?.local && !stage.tv); if (lmap.visible) { syncLocalMap(app); const i = app.v('loc.sel', -1); if (i >= 0) lmap.focusRow(i); }
    const w = app.w; if (!w) { void stage.go('globe', null); stage.globe?.select(null); paintGlobe(app, true); return; } const n = w.nation, s = app.screen; if (stage.tv && s === 'tv') return; app.logAir();
    /* A színpad a képernyő tartalmához illő nézetet kapja, a játékos saját térképválasztása pedig megmarad: a program által beállított érték mellett külön tároljuk, mit választott ő. */
    const own = (key: string, def: unknown, want?: unknown, fits: (v: unknown) => boolean = (v) => v === want): void => { const cur = app.v<unknown>(key, def); if (cur !== app.ui['auto.' + key]) app.ui['my.' + key] = cur; const mine = app.v<unknown>('my.' + key, def); app.ui[key] = app.ui['auto.' + key] = want === undefined || fits(mine) ? mine : want; };
    const tb = s === 'ideo' ? ideoTab(app) : app.v<string>('tab.' + s, ''), at = [s, tb, s === 'ideo' ? ideoCountry(app) : '', s === 'people' ? app.v('actor', '') + app.v('pq', '') + app.v('fl', '') : ''].join('|'), again = app.ui['stage.at'] === at && stage.place === 'globe'; app.ui['stage.at'] = at;
    /* földgömb: a `to` ország fölé áll, null: a teljes Föld, undefined: marad, ahol volt; ugyanarra a képernyőre visszatérve nem nyúl a nézethez */
    const earth = (theme?: string, to?: string | null, ok?: (v: unknown) => boolean): void => { if (again) { void globe(); return; } own('mapHome', false, theme === undefined ? undefined : false); own('theme', 'relief', theme, ok); void globe().then(() => { if (to !== undefined) flyTo(app, to); }); };
    const calmView = (to?: string | null): void => earth('relief', to);
    /* a saját ország térképe: `want` az a téma, amely a képernyőhöz illik, `ok`: melyik másik felel meg */
    const homeMap = (want?: string, ok?: string[]): void => { if (again) { void globe(); return; } own('mapHome', false, true); own('homeTheme', 'winner', want, (v) => v === want || !!ok?.includes(String(v))); void globe().then(() => flyTo(app, w.focus)); };
    const seats = (): void => homeMap('winner', ['party']), rooms = app.settings.rooms;
    switch (s) {
      case 'country': homeMap(); break;
      case 'elections': seats(); break;
      case 'society': homeMap('old', ['unemp', 'gdp']); break;
      case 'eco': if (tb === 'live') homeMap('unemp', ['gdp']); else homeMap('gdp', ['unemp']); break;
      case 'archive': if (tb === '' || tb === 'el') seats(); else calmView(null); break;
      case 'world': if (app.v('mapHome', false) !== app.ui['auto.mapHome'] ? app.v('mapHome', false) : app.v('my.mapHome', false)) homeMap(); else { earth(); if (!again) void globe().then(() => flyTo(app, app.v('sel', '') || null)); } break;
      case 'dipl': earth('rel', null); break;
      case 'ideo': { const nar = narrowNow(); if (tb === 'map' && !nar) { void globe(); break; } earth('regime', tb === 'world' ? null : ideoCountry(app), (v) => v === 'regime' || v === 'demidx'); break; } // keskeny képernyőn a pártok térképe a panelen van, a színpadon a földgömb marad
      case 'office': { if (!w.player || !rooms) { homeMap(); break; } const r = app.v<{ issue: string } | null>('rally', null); if (r && w.player) { app.ui.rally = null; const P = n.parties.find((p) => p.id === w.player!.party); void stage.go('square', w, { actors: [w.player.actor], color: P?.color, title: wallOf(P, r.issue) }); break; } const c = Object.values(n.actors).find((x) => x.active && x.role === 'kabinetfőnök'), q = n.situations.find((x) => x.mine && x.actor && x.actor !== w.player?.actor)?.actor; void stage.go('office', w, { actors: w.player.party ? [c?.id, q].filter((x): x is string => !!x) : [w.player.actor] }); break; }
      case 'party': { if (!rooms) { seats(); break; } const P = n.parties.find((p) => p.id === app.v('partySel', w.player?.party ?? n.parties[0].id)); void stage.go('hq', w, { actors: P ? [P.leader] : [], color: P?.color, title: wallOf(P), crowd: 40 }); break; }
      case 'local': void globe(); break;
      case 'usa': own('mapHome', false, false); own('theme', 'relief', 'relief'); void globe(); break; // a földgömböt az Egyesült Államok térképe eltakarja: nem repül oda, mert a láthatatlan mozgás csak a képkockákat lassítaná
      case 'house': if (!rooms) seats(); else void stage.go('parliament', w, { title: chamberGfx(w) }); break;
      case 'gov': { if (!rooms) { seats(); break; } const g = n.government; void stage.go('meeting', w, { actors: g ? [g.pm, ...g.ministers.map((m) => m.actor)].filter((x, i, l) => l.indexOf(x) === i).slice(0, 4) : [] }); break; }
      case 'people': { const id = app.v('actor', ''), fl = app.v<string>('fl', ''); if (id && hasFigure(w, id) && rooms) void stage.go('portrait', w, { actors: [id] }); else if (!id && fl && !app.v('pq', '')) earth('relief', fl.slice(0, fl.indexOf('|'))); else seats(); break; }
      case 'more': break; // a menü alatt az előző képernyő nézete marad
      case 'net': case 'chronicle': void globe(); break; // mindkettő maga rendezi a színpadát
      case 'sandbox': seats(); break;
      default: calmView(null);
    }
  };
  // a kiválasztott szereplő és párt váltásakor a helyszín is vált
  let sig = ''; const base = app.draw; app.draw = () => { const k = app.w ? `${app.screen}|${app.screen === 'people' ? app.v('actor', '') + app.v('pq', '') + app.v('fl', '') : app.screen === 'party' ? app.v('partySel', '') : app.screen === 'ideo' ? `${ideoTab(app)}${ideoTab(app) !== 'world' ? ideoCountry(app) : ''}` : app.screen === 'office' && app.w.player?.local ? `${app.w.player.local.office}${app.w.player.party ?? ''}` : ''}` : ''; if (k !== sig) { const same = sig.split('|')[0] === app.screen; sig = k; if (same) app.onScreen(); } if (app.w && stage.place === 'globe') paintGlobe(app); base(); };
  app.onTick = () => { if (stage.place === 'globe') paintGlobe(app); };
  new ResizeObserver(() => { stage.resize(); stage.poke(); lmap.resize(); usmap.resize(); }).observe(box.stage); addEventListener('resize', () => app.redraw());
  addEventListener('keydown', (e) => { if (!app.w || (e.target as Element).closest?.('input,textarea,select,button') || e.ctrlKey || e.metaKey || e.altKey || stage.walking) return; if (e.key === ' ') { e.preventDefault(); if (stage.tv) stage.tv.setPaused(!stage.tv.paused); else app.toggle(); app.redraw(); } else if (/^[1-5]$/.test(e.key) && !stage.tv) app.setSpeed(+e.key); });
  addEventListener('pointerdown', () => app.snd.unlock(), { once: true }); addEventListener('pagehide', () => void app.leaving()); document.addEventListener('visibilitychange', () => { if (document.hidden) void app.leaving(); }); setInterval(() => { app.fps = stage.ema > 0 ? 1000 / stage.ema : 0; }, 1000); setInterval(() => { if (app.w || stage.tv) app.redraw(); }, 1000);
  if (stage.quality !== 'off') await stage.start(async (s, k) => { app.boot = { what: s, k }; app.draw(); await new Promise((r) => setTimeout(r, 0)); }); stage.setQuality(app.settings.quality); app.boot = null; if (stage.globe) { stage.globe.goal.dist = 3.4; stage.globe.spin = 2.2; } app.redraw(); requestAnimationFrame(app.frame);
  installPortraits(); setTimeout(() => stage.warm(), 600);
  if (__USDEV__) (await import('./usdev.ts')).installUsDev(usmap);
  void autoCheck(app);
}
void main();
