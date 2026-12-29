/**
 * Politikusportrék: szabad licencű képek a Wikimedia Commonsról, kivágva és átméretezve (tools/data/portraits*.mjs).
 * A jegyzék személyenként rögzíti a szerzőt, a licencet és a forrásoldalt. Ahol nincs kép, a felület monogramot mutat.
 */
import idx from '../../data/people/portraits.json' with { type: 'json' };

export type PortraitSet = 'hu' | 'w';
export interface Portrait { q: string; set: PortraitSet; i: number; author: string; lic: string; licUrl: string; page: string; file: string; /** a Commons szerkezeti adata („ábrázolja”) is ezt a személyt nevezi meg */ dep: boolean }
interface SetInfo { size: number; cols: number; rows: number; n: number }
interface PortraitFile { status: string; source: string; url: string; retrieved: string; note: string; sets: Record<PortraitSet, SetInfo>; licences: Record<string, number>; items: Record<string, [PortraitSet, number, string, string, string, string, string, (0 | 1)?]> }
export const PORTRAITS = idx as unknown as PortraitFile;
export const portraitCount = Object.keys(PORTRAITS.items).length;
export const portraitOf = (q?: string | null): Portrait | undefined => { const v = q ? PORTRAITS.items[q] : undefined; return v ? { q: q!, set: v[0], i: v[1], author: v[2], lic: v[3], licUrl: v[4], page: v[5], file: v[6], dep: !!v[7] } : undefined; };
/** A kép helye az atlaszban, CSS-háttérként; az atlasz címét a --pa-hu és a --pa-w változó hordozza. */
export function atlasStyle(p: Portrait): string {
  const s = PORTRAITS.sets[p.set], c = p.i % s.cols, r = Math.floor(p.i / s.cols), pos = (k: number, n: number): string => (n > 1 ? `${((k / (n - 1)) * 100).toFixed(3)}%` : '0%');
  return `background-image:var(--pa-${p.set});background-size:${s.cols * 100}% ${s.rows * 100}%;background-position:${pos(c, s.cols)} ${pos(r, s.rows)}`;
}
/** A kép kötelező forrásmegjelölése egy sorban. */
export const creditOf = (p: Portrait): string => `${p.author} · ${p.lic} · Wikimedia Commons`;
export const allPortraits = (): Portrait[] => Object.keys(PORTRAITS.items).map((q) => portraitOf(q)!);
