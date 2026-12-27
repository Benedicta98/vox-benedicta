/** Apró virtuális DOM: a képernyők tiszta függvények, a frissítés megőrzi a görgetést, a fókuszt és a beírt szöveget. */
export interface V { t: string; p: Record<string, unknown>; c: Child[]; k?: string | number }
export type Child = V | string | number | null | undefined | false | Child[];
interface Live { t: string; k?: string | number; p: Record<string, unknown>; el: HTMLElement | SVGElement | Text; txt?: string; c: Live[] }
const SVG = 'http://www.w3.org/2000/svg';
export function h(t: string, p?: Record<string, unknown> | null, ...c: Child[]): V { const q = p ?? {}; return { t, p: q, c, k: q.key as string | number | undefined }; }
const flat = (c: Child[], out: (V | string)[] = []): (V | string)[] => { for (const x of c) { if (x === null || x === undefined || x === false) continue; if (Array.isArray(x)) flat(x, out); else if (typeof x === 'object') out.push(x); else { const s = String(x); if (typeof out[out.length - 1] === 'string') out[out.length - 1] += s; else out.push(s); } } return out; };
function setProp(el: HTMLElement | SVGElement, k: string, v: unknown, old: unknown): void {
  if (k === 'key' || k === 'ref') return; const e = el as unknown as Record<string, unknown>;
  if (k.startsWith('on')) { e[k] = v ?? null; return; }
  if (k === 'value') { if (document.activeElement !== el || el.tagName === 'SELECT' || (el as HTMLInputElement).type === 'range' ? e.value !== String(v ?? '') : v === '' && old !== '' && old !== undefined) e.value = String(v ?? ''); return; }
  if (k === 'checked' || k === 'disabled' || k === 'selected' || k === 'open') { e[k] = !!v; return; }
  if (v === old) return; if (k === 'html') { el.innerHTML = String(v ?? ''); return; }
  if (v === null || v === undefined || v === false) el.removeAttribute(k === 'class' ? 'class' : k); else el.setAttribute(k, v === true ? '' : String(v));
}
function make(v: V | string, svg: boolean): Live {
  if (typeof v === 'string') return { t: '#', p: {}, el: document.createTextNode(v), txt: v, c: [] };
  const S = svg || v.t === 'svg', el = (S ? document.createElementNS(SVG, v.t) : document.createElement(v.t)) as HTMLElement; const L: Live = { t: v.t, k: v.k, p: {}, el, c: [] };
  if (v.p.html === undefined) sync(el, L, v.c, S && v.t !== 'foreignObject'); update(L, v); return L;
}
function update(L: Live, v: V): void { const el = L.el as HTMLElement; for (const k in L.p) if (!(k in v.p)) setProp(el, k, undefined, L.p[k]); for (const k in v.p) setProp(el, k, v.p[k], L.p[k]); L.p = v.p; const r = v.p.ref as ((e: HTMLElement) => void) | undefined; if (r) r(el); }
function sync(el: Element, L: Live, kids: Child[], svg: boolean): void {
  const next = flat(kids), old = L.c, keyed = new Map<string | number, Live>(), rest: Live[] = []; for (const o of old) if (o.k !== undefined) keyed.set(o.k, o); else rest.push(o);
  const out: Live[] = []; let ri = 0;
  for (const n of next) {
    let m: Live | undefined; const t = typeof n === 'string' ? '#' : n.t, k = typeof n === 'string' ? undefined : n.k;
    if (k !== undefined) { m = keyed.get(k); if (m && m.t === t) keyed.delete(k); else m = undefined; } else { for (let j = ri; j < Math.min(rest.length, ri + 4); j++) if (rest[j] && rest[j].t === t) { m = rest[j]; rest.splice(j, 1); break; } }
    if (!m) m = make(n, svg); else if (typeof n === 'string') { if (m.txt !== n) { m.txt = n; (m.el as Text).data = n; } } else { if (n.p.html === undefined) sync(m.el as Element, m, n.c, (svg || n.t === 'svg') && n.t !== 'foreignObject'); update(m, n); } out.push(m);
  } void (ri = 0);
  const keep = new Set(out); for (const o of old) if (!keep.has(o)) (o.el as ChildNode).remove();
  let cur: ChildNode | null = el.firstChild; for (const o of out) { if (o.el === cur) cur = cur.nextSibling; else el.insertBefore(o.el, cur); } L.c = out;
}
const roots = new WeakMap<Element, Live>();
export function render(root: Element, ...c: Child[]): void { let L = roots.get(root); if (!L) { root.textContent = ''; roots.set(root, (L = { t: 'root', p: {}, el: root as HTMLElement, c: [] })); } sync(root, L, c, false); }
