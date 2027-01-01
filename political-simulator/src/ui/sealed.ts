/**
 * Meg nem nyitott választási eredmény. A választás napján, amíg a megállás doboza nyitva áll, és a játékos az eredményt még nem nyitotta meg, a doboz mögötti
 * térkép sem árulhatja el: semleges színű, és a megjegyzése megmondja, mikor látszik az eredmény. A doboz bármelyik gombja és a választás éjszakája feloldja.
 * Kizárólag a színpad térképére vonatkozik. A listák és a panelek, amelyeket a játékos maga nyit meg, mindig a valódi adatot mutatják.
 */
import type { App } from '../app/app.ts';
import { L } from '../i18n/ui.ts';
import { usPlay } from '../usa/util.ts';
import type { World } from '../world/types.ts';
import { voteOpened } from './breaking.ts';
import { h, type V } from './vdom.ts';

export interface Sealed { id: string; kind: 'parliament' | 'local' | 'us'; /** az amerikai választás éve, és hogy elnökválasztás volt-e */ year?: number; pres?: boolean }
/** Melyik aznapi választás dobozánál áll a játék; `null`, ha a megállás nem ilyen. Tiszta függvény: azt nem nézi, hogy az eredményt megnyitották-e. */
export function voteAt(w: World, p: { why: string; day: number } | null | undefined): Sealed | null {
  if (!p || p.why !== 'election') return null;
  if (usPlay(w)) { const c = w.us?.el.hist.find((q) => q.d === p.day && (q.k === 'pres' || q.k === 'mid')); return c ? { id: 'us' + c.y, kind: 'us', year: c.y, pres: c.k === 'pres' } : null; }
  const e = w.nation.elections.at(-1); return e?.simulated && e.day === p.day && (e.kind === 'parliament' || (e.kind === 'local' && !!e.local)) ? { id: e.id, kind: e.kind } : null;
}
/** A lezárt eredmény, amíg a doboz nyitva van, és a játékos még nem nyitotta meg. */
export function sealedVote(a: App): Sealed | null { const v = a.w ? voteAt(a.w, a.paused) : null; return v && !voteOpened(a, v.id) ? v : null; }

/** A hazai térkép témái, amelyek a legutóbbi országos választás eredményéből készülnek. */
const HOME_RESULT = new Set(['winner', 'party']);
export const homeSealed = (a: App): boolean => a.v('mapHome', false) && HOME_RESULT.has(a.v<string>('homeTheme', 'winner')) && sealedVote(a)?.kind === 'parliament';
export const townsSealed = (a: App): boolean => sealedVote(a)?.kind === 'local';
/**
 * Amit az amerikai térkép a szövetségi választás napján az új eredményből mutat. Tagállamnál és megyénél a „legutóbbi győztes” és az elmozdulás az elnökválasztásé, ezért félidős évben a négy évvel
 * korábbi eredmény áll ott. A megyei tisztségek, a városok és néhány tagállami kamara aznap váltanak; a Kongresszus és a kormányzók januárban, ezért az ő rétegük a hivatalban lévőket mutatja.
 */
const US_PRES = new Set(['st', 'cty']), US_SEATED = new Set(['su', 'sl', 'pl']), US_LOCAL = new Set(['ex', 'sheriff', 'da', 'board']);
/** `year`: az elnökválasztási réteg választott éve */
export function usSealed(a: App, lv: string, metric: string, year?: number): boolean {
  const pres = metric === 'pres', race = pres || metric === 'swing' || metric === 'winner'; if (!race && !US_LOCAL.has(metric)) return false;
  const v = sealedVote(a); if (v?.kind !== 'us') return false; if (!race) return true; if (pres) return !!v.pres && year === v.year;
  return US_PRES.has(lv) ? !!v.pres : metric === 'winner' && US_SEATED.has(lv);
}
export const sealText = (): string => L('Az eredmény a megnyitás után látható', 'The result appears after you open it');
export const sealNote = (): V => h('p', { class: 'seal', role: 'status', key: 'seal' }, sealText());
