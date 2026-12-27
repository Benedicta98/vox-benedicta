/** Semleges fényképész-háttér: szereplők ellenőrzéséhez és arcképek készítéséhez. */
import { Build, hex, M, Scene, tone, type Renderer, type V3 } from './kit.ts';
export function portraitSet(r: Renderer, bg = '#4a4d52'): Scene {
  const s = new Scene(), b = new Build(r, s), m = tone(M.white, bg, { det: undefined, rough: 0.9 }); b.w(m).quad([-6, 0, 4], [6, 0, 4], [6, 0, -3], [-6, 0, -3]).quad([-6, 0, -3], [6, 0, -3], [6, 6, -3], [-6, 6, -3]); b.flush();
  s.lights = [{ type: 'spot', pos: [-1.6, 2.7, 2.6], to: [0, 1.5, 0], color: hex('#fff0e0'), power: 44, outer: 40, inner: 20, shadow: true, soft: 5, size: 1.4 }, { type: 'spot', pos: [2.6, 1.9, 2.0], to: [0, 1.5, 0], color: hex('#dfe8ff'), power: 17, outer: 50, inner: 20, size: 2 }, { type: 'spot', pos: [1.6, 2.8, -2.2], to: [0, 1.55, 0], color: hex('#ffffff'), power: 62, outer: 40, inner: 20, size: 1 }, { type: 'spot', pos: [0, 3.5, 1], to: [0, 1.5, -3], color: hex('#e8eeff'), power: 26, outer: 60, inner: 20 }];
  s.amb = [0.12, 0.125, 0.135] as V3; s.env = { pos: [0, 1.6, 0.5], min: [-6, 0, -3], max: [6, 6, 4] }; s.grid = { min: [-2, 0.4, -2], size: [4, 2.6, 4], n: [3, 3, 3] }; s.exposure = 1.15; s.vig = 0.3; s.bloom = 0.5; return s;
}
