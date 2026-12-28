// Shared test helpers.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { World } from '../sim/world/world.js';
import { loadWorld } from '../sim/world/load-node.js';
import { makeSyntheticWorldData } from '../sim/world/synthetic.js';

const REAL = fileURLToPath(new URL('../data/world/world.json', import.meta.url));
let synthetic = null;

/** True once the real world data pack has been built. */
export function hasRealWorld() {
  return existsSync(REAL);
}

/** The real world pack (cached per process). Throws if it has not been built. */
export function realWorld() {
  return loadWorld();
}

/** Small invented world — for tests of logic that does not depend on real geography. */
export function syntheticWorld() {
  if (!synthetic) synthetic = new World(makeSyntheticWorldData());
  return synthetic;
}

/** The real world when available, the synthetic one otherwise. */
export function testWorld() {
  return hasRealWorld() ? realWorld() : syntheticWorld();
}

/** Sum of a typed array. */
export function sum(arr) {
  let t = 0;
  for (let i = 0; i < arr.length; i++) t += arr[i];
  return t;
}
