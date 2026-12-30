/** Indítás: betűk és stíluslap betöltése, az alkalmazás és a képkockák összekötése. Közös a két változatban (önálló és összekapcsolt). */
import gpsCss from '../../../political-simulator/src/ui/style.css';
import zmCss from '../ui/zm.css';
import wght from '@fontsource-variable/archivo/files/archivo-latin-standard-normal.woff2';
import ext from '@fontsource-variable/archivo/files/archivo-latin-ext-standard-normal.woff2';
import { App, type LinkApi } from '../ui/app.ts';
import { render } from '../ui/kit.ts';
import { shell } from '../ui/shell.ts';

export function boot(link: LinkApi | null): App {
  const face = (url: string, range: string): string => `@font-face{font-family:Archivo;font-style:normal;font-display:swap;font-weight:100 900;font-stretch:62% 125%;src:url(${url}) format('woff2-variations');unicode-range:${range}}`;
  const st = document.createElement('style'); st.textContent = face(wght, 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD') + face(ext, 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF') + gpsCss + zmCss; document.head.append(st);
  const root = document.getElementById('zm')!, a = new App(link, (x) => { root.className = x.m ? '' : 'start'; render(root, shell(x)); });
  a.applyTheme(); if (typeof matchMedia === 'function') matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => { a.applyTheme(); a.draw(); });
  // Beágyazott megjelenítőben a lap új változata újratölti az oldalt. A befogadó felület megőrzi, melyik mentésnél tartott a játék, és újratöltés után onnan folytatjuk; máshol a kezdőképernyő jön.
  const hot = (globalThis as { claude?: { hot?: { ready?: (f: (d: { save?: string } | null) => void) => void; snapshot?: (f: () => unknown) => void; data?: { save?: string } } } }).claude?.hot;
  let started = false; const start = (d: { save?: string } | null | undefined): void => { if (started) return; started = true; void a.store.open().then(async () => { await a.refresh(); if (d?.save && !a.m && a.saves.some((x) => x.id === d.save)) await a.load(d.save); }); };
  a.onResume = () => { try { hot?.snapshot?.(() => (a.m && a.resume ? { save: a.resume } : {})); } catch { /* a megőrzés kényelmi szolgáltatás: hiba esetén a játék megy tovább */ } };
  if (hot?.ready) { try { hot.ready(start); } catch { start(null); } setTimeout(() => start(null), 3000); } else start(hot?.data);
  const loop = (now: number): void => { a.frame(now); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  // a háttérben lévő lapon a böngésző nem ad képkockát: ott ritkább időzítő viszi tovább az időt
  setInterval(() => { if (document.hidden) a.frame(performance.now()); }, 250);
  (window as unknown as { zm: App }).zm = a; return a;
}
