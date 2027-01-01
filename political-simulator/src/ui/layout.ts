/**
 * Elrendezés és betűméret: egy helyen dől el, mikor keskeny vagy alacsony a képernyő, és mekkora a szöveg.
 * A töréspontok megegyeznek a style.css feltételeivel: ha az egyik változik, a másikat is módosítani kell.
 */
const W = (): number => (typeof innerWidth === 'number' ? innerWidth : 1440), H = (): number => (typeof innerHeight === 'number' ? innerHeight : 860);
/** Alacsony ablak (200 százalékos nagyítás, fekvő telefon): a színpad és a panel egymás mellett, keskeny menüvel. */
export const isShort = (): boolean => H() <= 560 && W() >= 520;
/** Keskeny elrendezés: telefon, álló táblagép vagy alacsony ablak. */
export const isNarrow = (): boolean => W() <= 760 || W() / H() <= 0.9 || H() <= 560;
/** Kevés a hely a panelen: a kabinetfőnök beviteli sora gombra nyílik. */
export const isTight = (): boolean => isNarrow() || H() <= 700;

/** A választható szövegméretek százalékban. */
export const TEXT_SIZES = [100, 115, 130] as const;
export type TextSize = (typeof TEXT_SIZES)[number];
let ts = 1;
/** A szöveg nagyítása szorzóként (1, 1,15 vagy 1,3); a stíluslapban ugyanez a --ts változó. */
export const textScale = (): number => ts;
export function setTextScale(p: number): void { ts = (TEXT_SIZES as readonly number[]).includes(p) ? p / 100 : 1; if (typeof document !== 'undefined') document.documentElement.style.setProperty('--ts', String(ts)); }
/**
 * A csomagok stíluslapjaiban képpontban megadott betűméretek a beállított szövegmérethez igazodnak: a `font-size: 13px` és a `font: 600 13px/1.4 …`
 * értéke a --ts szorzót kapja. Az 1 képpont alatti (SVG-egységben adott) és a már számított (calc, clamp, var) méretekhez nem nyúl.
 */
export const scaleType = (css: string): string => css
  .replace(/(font-size:\s*)([1-9]\d*\.?\d*px)/g, '$1calc($2*var(--ts,1))')
  .replace(/([;{\s]font:\s*(?:[\w%-]+\s+)*?)(\d*\.?\d+px)/g, '$1calc($2*var(--ts,1))');
