/**
 * A részletes amerikai modell térképmodulja: a modell oksági naplójának szövetségi és tagállami bejegyzései, és (ha a játszmában be van kapcsolva) a fiktív település.
 * A helyi szintű bejegyzések (évente ezernél több) a Napló lapon olvashatók, a térképre nem kerülnek. A település helye nincs megadva: a befogadó megyéje áll a térképen.
 */
import type { World } from '../world/types.ts';
import type { MapCat, MapEvent } from '../world/mapfeed.ts';
import type { UsEntry } from '../usa/types.ts';
import { entryText } from '../usa/view.ts';
import { links } from '../usa/fiction-view.ts';
import { L } from '../i18n/ui.ts';
import { registerMapModule } from './registry.ts';

const KIND: Record<string, MapCat> = {
  'elect.pres': 'government', 'elect.ec': 'government', 'elect.house': 'government', 'elect.senate': 'government', 'elect.special': 'government', inaug: 'government', succ: 'government', imp: 'government', shutdown: 'government', 'cong.org': 'government',
  'st.gov': 'government', 'st.leg': 'government', 'st.recall': 'government', amend: 'reform', admit: 'reform', reform: 'reform', crisis: 'reform', suspend: 'reform', redist: 'reform', census: 'reform', 'st.rule': 'reform', 'st.amend': 'reform', 'st.ballot': 'reform',
  mov: 'movement', debt: 'economy', 'st.eco': 'economy',
};
const key = (e: UsEntry): string => `${e.d}:${e.k}:${e.u ?? ''}`, CODE = /^[A-Z]{2}$/;
/** csak a szimulációban történt (vagy a homokozóban előidézett) bejegyzés: a kezdőnap előtt eldőlt és a dokumentált tétel nem esemény */
const pick = (w: World, ok: (d: number) => boolean): [UsEntry, string][] => {
  const n = new Map<string, number>(), o: [UsEntry, string][] = [];
  for (const e of w.us?.log.e ?? []) { if (!ok(e.d)) continue; const k = key(e), i = n.get(k) ?? 0; n.set(k, i + 1); if (KIND[e.k] && e.lv !== 'L' && (e.src === 'sim' || e.src === 'user') && (!e.u || CODE.test(e.u))) o.push([e, `us:${k}:${i}`]); } return o;
};
registerMapModule({
  id: 'us',
  events: (w, from, to): MapEvent[] => (w.us ? pick(w, (d) => d > w.start && d >= from && d <= to).map(([e, id]) => ({ id, day: e.d, cat: KIND[e.k], kind: e.k, place: e.u ? { k: 'state' as const, st: e.u } : { k: 'country' as const, c: 'USA' }, w: e.wt, title: entryText(w.us!, e).t, ...(e.k === 'inaug' || e.k === 'succ' ? { turn: 1 as const } : {}) })) : []),
  record: (w, id) => { const d = Number(id.split(':')[1]); return pick(w, (x) => x === d).find((x) => x[1] === id)?.[0] ?? null; },
  targets: (w) => { const t = w.us ? links(w) : null; return t ? [{ id: 'fiction', label: t.n, badge: L('fiktív', 'fictional'), note: L(`A kitalált településnek nincs megadott helye: a jel a befogadó megyét mutatja (${t.county.v}).`, `The fictional town has no set location: the mark shows its host county (${t.county.v}).`), place: { k: 'county', i: Number(t.key.slice(4)) }, open: ['usa', { 'tab.usa': 'fic' }] }] : []; },
});
