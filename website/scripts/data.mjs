// Creates the tables and brings over what the site already had; with --changes, what came after that. Safe to run again.
//   node scripts/data.mjs --local | --remote [--changes]
import { spawnSync } from 'node:child_process';
import { readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const where = process.argv[2];
if (where !== '--local' && where !== '--remote') throw new Error('Say --local or --remote');
const root = fileURLToPath(new URL('..', import.meta.url));
const call = (args, quiet) => {
  const r = spawnSync('npx', ['wrangler', ...args, where], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', quiet ? 'pipe' : 'inherit', 'inherit'],
    env: { ...process.env, CI: '1' },
  });
  if (r.status !== 0) process.exit(r.status ?? 1);
  return r.stdout ?? '';
};
const wrangler = (...args) => call(args);
const execute = (...how) => wrangler('d1', 'execute', 'DB', '--yes', ...how);
/** The rows a question gives back. Wrangler may say something else first. */
const ask = (sql) => {
  const said = call(['d1', 'execute', 'DB', '--json', '--command', sql], true);
  return JSON.parse(said.slice(said.indexOf('[')))[0].results;
};

/** Puts the files of the chosen photographs (db/photos/<id>-<size>.webp) into the storage. */
async function put(chosen) {
  const files = (await readdir(`${root}/db/photos`)).filter((f) => chosen(f.slice(0, 36)));
  if (!files.length) return;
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
}

if (!process.argv.includes('--changes')) {
  execute('--file', 'db/schema.sql');
  execute('--file', 'db/seed.sql');
  await put(() => true);
  // Everything is in its place (see setup.mjs).
  execute('--command', "insert or ignore into settings (name, value, at) values ('moved-in', 'true', 0)");
} else {
  // What came after the move (db/changes), in the order of the names. Each change is brought over once and leaves
  // its mark; from then on the studio has the last word again, and nothing done there is undone by a later run.
  const done = new Set(ask("select name from settings where name like 'change:%'").map((r) => r.name));
  for (const name of (await readdir(`${root}/db/changes`)).sort()) {
    if (done.has(`change:${name}`)) continue;
    const sql = await readFile(`${root}/db/changes/${name}`, 'utf8');
    // First the files of the photographs it adds, so that no row ever points at a picture that is not there yet.
    const added = new Set([...sql.matchAll(/into photos [^;]*? values \('([\w-]{36})'/g)].map((m) => m[1]));
    await put((id) => added.has(id));
    execute('--file', `db/changes/${name}`);
    execute('--command', `insert or ignore into settings (name, value, at) values ('change:${name}', 'true', 0)`);
    console.log(`Brought over: ${name}`);
  }
}
