/**
 * Fókusz megőrzése, amikor a megnyomott vezérlő a saját hatására eltűnik, letiltódik vagy máshová kerül az oldalon (az áthelyezett elem is elveszti a fókuszt). Enélkül a fókusz az oldal törzsére esik: a billentyűzettel élőnek elölről kell bejárnia az oldalt,
 * a következő szóköz pedig a szimuláció óráját indítja (app/main.ts). A párbeszédlap (blocks.ts: openSheet) ugyanezt a nyitóelemre végzi el.
 */
const gone = (e: Element | null): boolean => !e || !e.isConnected || e === document.body || e === document.documentElement || !!(e as HTMLButtonElement).disabled;

/**
 * A következő újrarajzolás után a `find` által megadott elemre teszi a fókuszt, de csak akkor, ha az addigi fókusz elveszett. Az alkalmazás képkockánként, gyors időnél ritkábban rajzol,
 * ezért legfeljebb `tries` képkockán át vár. Ha a fókuszt közben a játékos máshová vitte, nem nyúl hozzá.
 */
export function refocus(find: () => HTMLElement | null | undefined, tries = 45): void {
  if (typeof document === 'undefined') return; /* képernyő nélküli futás (teszt) */ const was = document.activeElement; if (!was || was === document.body) return; let n = 0;
  const look = (): void => { const on = document.activeElement; if (gone(on)) { find()?.focus(); return; } if (on === was && ++n < tries) requestAnimationFrame(look); };
  requestAnimationFrame(look);
}
/** az első létező elem a megadott kiválasztók közül */
export const firstOf = (...q: string[]): HTMLElement | null => { for (const s of q) { const e = document.querySelector<HTMLElement>(s); if (e) return e; } return null; };
