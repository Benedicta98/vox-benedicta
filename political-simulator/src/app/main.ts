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
  stage.labels = globeLabels(app); stage.onHover = (x, y, e) => globeHover(app, x, y, e); stage.onTag = (id) => { if (app.w && !stage.tv) app.go('people', { actor: id }); };
  stage.onPick = (x, y) => { if (app.v('st.pick', false)) { const c = globePick(app, x, y); if (c) app.v<(id: string) => void>('st.onpick', () => {})(c); return; } if (!app.w) return; const c = globePick(app, x, y); if (app.v('mapHome', false) && app.v<string>('oevk', '')) { if (app.screen !== 'country') app.go('country'); app.set('tab.country', 'reg'); return; } if (c && app.screen === 'ideo' && app.w.countries[c]?.pol) { app.ui['ideo.sel'] = ''; app.ui['ideo.c'] = c; app.set('tab.ideo', 'sys'); return; } if (c) { if (app.screen !== 'world') app.go('world'); pickCountry(app, c); } };
  const globe = async (): Promise<void> => { if (stage.place !== 'globe') await stage.go('globe', app.w); paintGlobe(app); };
  app.onScreen = () => {
    lmap.show(app.screen === 'local' && !!app.w?.local && !stage.tv); if (lmap.visible) { syncLocalMap(app); const i = app.v('loc.sel', -1); if (i >= 0) lmap.focusRow(i); }
    const w = app.w; if (!w) { void stage.go('globe', null); stage.globe?.select(null); paintGlobe(app, true); return; } const n = w.nation, s = app.screen; if (stage.tv && s === 'tv') return; app.logAir();
    const homey = s === 'country' || s === 'elections' || s === 'society'; if (!homey && app.v('autoHome', false)) { app.ui.autoHome = false; app.ui.mapHome = false; }
    switch (s) {
      case 'country': case 'archive': case 'elections': case 'society': if (homey) { if (!app.v('mapHome', false)) { app.ui.mapHome = true; app.ui.autoHome = true; } const th = app.v<string>('homeTheme', 'winner'), pol = th === 'winner' || th === 'party'; if (s === 'elections' && !pol) app.ui.homeTheme = 'winner'; if (s === 'society' && pol) app.ui.homeTheme = 'old'; } void globe().then(() => { if (homey) flyTo(app, w.focus); }); break;
      case 'dipl': app.ui.theme = 'rel'; void globe().then(() => flyTo(app, null)); break;
      case 'ideo': { const tb = ideoTab(app), nar = narrowNow(); if (tb !== 'map' || nar) { app.ui.theme = 'regime'; app.ui.mapHome = false; } void globe().then(() => { if (tb === 'sys' || (tb === 'map' && nar)) flyTo(app, ideoCountry(app)); else if (tb === 'world') flyTo(app, null); }); break; } // keskeny képernyőn a pártok térképe a panelen van, a színpadon a földgömb marad
      case 'office': { if (!w.player) { void globe(); break; } const r = app.v<{ issue: string } | null>('rally', null); if (r && w.player) { app.ui.rally = null; const P = n.parties.find((p) => p.id === w.player!.party); void stage.go('square', w, { actors: [w.player.actor], color: P?.color, title: wallOf(P, r.issue) }); break; } const c = Object.values(n.actors).find((x) => x.active && x.role === 'kabinetfőnök'), q = n.situations.find((x) => x.mine && x.actor && x.actor !== w.player?.actor)?.actor; void stage.go('office', w, { actors: w.player.party ? [c?.id, q].filter((x): x is string => !!x) : [w.player.actor] }); break; }
      case 'party': { const P = n.parties.find((p) => p.id === app.v('partySel', w.player?.party ?? n.parties[0].id)); void stage.go('hq', w, { actors: P ? [P.leader] : [], color: P?.color, title: wallOf(P), crowd: 40 }); break; }
      case 'local': void globe(); break;
      case 'usa': app.ui.mapHome = false; app.ui.theme = 'relief'; void globe(); break; // a földgömböt az Egyesült Államok térképe eltakarja: nem repül oda, mert a láthatatlan mozgás csak a képkockákat lassítaná
      case 'house': void stage.go('parliament', w, { title: chamberGfx(w) }); break;
      case 'gov': { const g = n.government; void stage.go('meeting', w, { actors: g ? [g.pm, ...g.ministers.map((m) => m.actor)].filter((x, i, l) => l.indexOf(x) === i).slice(0, 4) : [] }); break; }
      case 'people': { const id = app.v('actor', ''); if (id && n.actors[id]) void stage.go('portrait', w, { actors: [id] }); else void globe(); break; }
      default: void globe();
    }
  };
  // a kiválasztott szereplő és párt váltásakor a helyszín is vált
  let sig = ''; const base = app.draw; app.draw = () => { const k = app.w ? `${app.screen}|${app.screen === 'people' ? app.v('actor', '') : app.screen === 'party' ? app.v('partySel', '') : app.screen === 'ideo' ? `${ideoTab(app)}${ideoTab(app) !== 'world' ? ideoCountry(app) : ''}` : app.screen === 'office' && app.w.player?.local ? `${app.w.player.local.office}${app.w.player.party ?? ''}` : ''}` : ''; if (k !== sig) { const same = sig.split('|')[0] === app.screen; sig = k; if (same) app.onScreen(); } if (app.w && stage.place === 'globe') paintGlobe(app); base(); };
  app.onTick = () => { if (stage.place === 'globe') paintGlobe(app); };
  new ResizeObserver(() => { stage.resize(); stage.poke(); lmap.resize(); usmap.resize(); }).observe(box.stage); addEventListener('resize', () => app.redraw());
  addEventListener('keydown', (e) => { if (!app.w || (e.target as Element).closest?.('input,textarea,select,button') || e.ctrlKey || e.metaKey || e.altKey || stage.walking) return; if (e.key === ' ') { e.preventDefault(); if (stage.tv) stage.tv.setPaused(!stage.tv.paused); else app.toggle(); app.redraw(); } else if (/^[1-5]$/.test(e.key) && !stage.tv) app.setSpeed(+e.key); });
  addEventListener('pointerdown', () => app.snd.unlock(), { once: true }); addEventListener('pagehide', () => { if (app.w) void app.autosave('kilépés'); }); setInterval(() => { app.fps = stage.ema > 0 ? 1000 / stage.ema : 0; }, 1000); setInterval(() => { if (app.w || stage.tv) app.redraw(); }, 1000);
  if (stage.quality !== 'off') await stage.start(async (s, k) => { app.boot = { what: s, k }; app.draw(); await new Promise((r) => setTimeout(r, 0)); }); stage.setQuality(app.settings.quality); app.boot = null; if (stage.globe) { stage.globe.goal.dist = 3.4; stage.globe.spin = 2.2; } app.redraw(); requestAnimationFrame(app.frame);
  installPortraits();
  if (__USDEV__) (await import('./usdev.ts')).installUsDev(usmap);
  void autoCheck(app);
}
void main();
