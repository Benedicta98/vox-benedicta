/** A kézi vezetőjavítások (world-manual.mjs) alkalmazása a meglévő data/people/world.json fájlon, új letöltés nélkül. Futtatás: node tools/data/people-manual.mjs */
import fs from 'node:fs';
import { applyManual } from './world-manual.mjs';
const F = new URL('../../data/people/world.json', import.meta.url), w = JSON.parse(fs.readFileSync(F, 'utf8')), P = new Map(w.people.map((p) => [p.q, p]));
applyManual(w.offices, P);
const used = new Set(Object.values(w.offices).flat().map((r) => r[1]));
w.people = [...P.values()].filter((p) => used.has(p.q)).sort((a, b) => a.q.localeCompare(b.q));
fs.writeFileSync(F, JSON.stringify(w));
console.log('világ: országok', Object.keys(w.offices).length, '| személyek', w.people.length);
