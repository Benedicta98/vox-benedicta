// Loads the world data pack from disk (Node only). The browser preview fetches the same file.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { World } from './world.js';

const DEFAULT_PATH = fileURLToPath(new URL('../../data/world/world.json', import.meta.url));

let cached = null;

/** Parses the data pack and builds the World. The default pack is cached per process. */
export function loadWorld(path = DEFAULT_PATH) {
  if (path === DEFAULT_PATH && cached) return cached;
  const world = new World(JSON.parse(readFileSync(path, 'utf8')));
  if (path === DEFAULT_PATH) cached = world;
  return world;
}
