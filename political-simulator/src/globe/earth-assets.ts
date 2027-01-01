/** A földgömb beágyazott képei. Ha a data/geo mappában van earth-day.webp, earth-night.webp vagy earth-height.png, a build (tools/data/earth.mjs) ennek a modulnak a helyére azokat teszi. */
import relief from '../../data/geo/relief.png';

export const day: string | null = null;
export const night: string | null = null;
export const height: string = relief;
