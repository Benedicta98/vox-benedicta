// Builds the whole portal into out/: the website at the root and the learning platform under /irz/.
//   node scripts/portal.mjs          both, side by side
import { spawn } from 'node:child_process';
import { access, cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const site = fileURLToPath(new URL('..', import.meta.url));
const app = fileURLToPath(new URL('../../irz-platform/web', import.meta.url));

const run = (cwd, command, args, env = {}) =>
  new Promise((done, fail) => {
    const p = spawn(command, args, { cwd, env: { ...process.env, ...env }, stdio: 'inherit' });
    p.on('error', fail);
    p.on('exit', (code) => (code === 0 ? done() : fail(new Error(`${command} ${args.join(' ')}: ${code}`))));
  });
const installed = (dir) =>
  access(`${dir}/node_modules`).then(
    () => true,
    () => false,
  );

for (const dir of [site, app]) if (!(await installed(dir))) await run(dir, 'npm', ['ci']);
await Promise.all([
  run(site, 'npx', ['next', 'build']),
  run(app, 'npx', ['vite', 'build', '--outDir', 'dist-portal', '--emptyOutDir'], { IRZ_BASE: '/irz/', VITE_SITE: '/' }),
]);
// An unknown address under /hu/ or /en/ gets that language's own page: the host shows the nearest 404.html.
for (const lang of ['hu', 'en']) {
  await cp(`${site}/out/${lang}/lost/index.html`, `${site}/out/${lang}/404.html`);
  await rm(`${site}/out/${lang}/lost`, { recursive: true });
}
await rm(`${site}/out/irz`, { recursive: true, force: true });
await cp(`${app}/dist-portal`, `${site}/out/irz`, { recursive: true });

// What the site shows before its database is connected (server/start.js): only what is public anyway.
const db = new DatabaseSync(':memory:');
for (const f of ['schema.sql', 'seed.sql', ...(await readdir(`${site}/db/changes`)).sort().map((c) => `changes/${c}`)])
  db.exec(await readFile(`${site}/db/${f}`, 'utf8'));
const all = (sql) => db.prepare(sql).all();
const rows = {
  photos: all('select * from photos where approved = 1 order by position, id'),
  works: all('select * from works where published = 1 order by position, id'),
  settings: all("select * from settings where name in ('videos', 'overrides')"),
};
await mkdir(`${site}/out/start`, { recursive: true });
await writeFile(`${site}/out/start/rows.json`, JSON.stringify(rows));
for (const { id } of rows.photos)
  for (const size of ['small', 'medium', 'large']) await cp(`${site}/db/photos/${id}-${size}.webp`, `${site}/out/start/${id}-${size}.webp`);
console.log('Ready: website/out');
