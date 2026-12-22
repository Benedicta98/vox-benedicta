// Creates the tables and brings over what the site already had. Safe to run again.
//   node scripts/data.mjs --local | --remote
import { spawnSync } from 'node:child_process';
import { readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const where = process.argv[2];
if (where !== '--local' && where !== '--remote') throw new Error('Say --local or --remote');
const root = fileURLToPath(new URL('..', import.meta.url));
const wrangler = (...args) => {
  const r = spawnSync('npx', ['wrangler', ...args, where], { cwd: root, stdio: ['ignore', 'inherit', 'inherit'], env: { ...process.env, CI: '1' } });
  if (r.status !== 0) process.exit(r.status ?? 1);
};

wrangler('d1', 'execute', 'DB', '--yes', '--file', 'db/schema.sql');
wrangler('d1', 'execute', 'DB', '--yes', '--file', 'db/seed.sql');
const files = await readdir(`${root}/db/photos`);
const bulk = await Promise.all(
  files.map(async (f) => {
    const [, id, size] = /^(.+)-(small|medium|large)\.webp$/.exec(f);
    return { key: `photo/${id}/${size}`, value: (await readFile(`${root}/db/photos/${f}`)).toString('base64'), base64: true };
  }),
);
const list = `${root}/.wrangler-photos.json`;
await writeFile(list, JSON.stringify(bulk));
try {
  wrangler('kv', 'bulk', 'put', '.wrangler-photos.json', '--binding', 'FILES');
} finally {
  await rm(list, { force: true });
}
// Everything is in its place (see setup.mjs).
wrangler('d1', 'execute', 'DB', '--yes', '--command', "insert or ignore into settings (name, value, at) values ('moved-in', 'true', 0)");
