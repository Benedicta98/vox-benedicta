// Puts the portal on Cloudflare's free plan, or brings it up to date. Every step may be repeated.
//   CLOUDFLARE_API_TOKEN=… node scripts/setup.mjs [--backend https://….onrender.com] [--data] [--no-build]
// --backend  where the learning platform's server answers (known once it runs on Render)
// --data     brings the works, videos and photos over again; the first time it happens by itself
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const NAME = 'benedekkis';
const root = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2);
const has = (flag) => args.includes(flag);
const backend = has('--backend') ? args[args.indexOf('--backend') + 1] : undefined;
if (has('--backend') && !/^https:\/\/[\w.-]+$/.test(backend ?? ''))
  throw new Error('--backend needs an address like https://irz-platform.onrender.com');

const run = (command, rest, quiet) => {
  const r = spawnSync(command, rest, {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', quiet ? 'pipe' : 'inherit', 'inherit'],
    env: { ...process.env, CI: '1' },
  });
  if (r.status !== 0) throw new Error(`${command} ${rest.slice(0, 4).join(' ')} did not succeed`);
  return r.stdout ?? '';
};
const wrangler = (...rest) => run('npx', ['wrangler', ...rest]);
/** Commands that answer with JSON may say something else first. */
const list = (...rest) => {
  const said = run('npx', ['wrangler', ...rest], true);
  return JSON.parse(said.slice(said.indexOf('[')));
};

const settings = `${root}/wrangler.toml`;
const fill = async (pattern, value) => {
  const before = await readFile(settings, 'utf8');
  if (!pattern.test(before)) throw new Error(`wrangler.toml has no ${pattern}`);
  await writeFile(
    settings,
    before.replace(pattern, (_, name) => `${name}"${value}"`),
  );
};

console.log('1. Database');
const database = () => list('d1', 'list', '--json').find((d) => d.name === NAME);
if (!database()) wrangler('d1', 'create', NAME, '--location', 'eeur');
await fill(/^(database_id = )".*"/m, database().uuid);

console.log('2. Storage for photos, scores and backups');
const storage = () => list('kv', 'namespace', 'list').find((n) => n.title === `${NAME}-files`);
if (!storage()) wrangler('kv', 'namespace', 'create', `${NAME}-files`);
await fill(/^(id = )".*"/m, storage().id);

console.log('3. The site and its secrets');
if (backend) await fill(/^(IRZ_BACKEND = )".*"/m, backend);
const projects = () => list('pages', 'project', 'list', '--json');
const named = (p) => (p['Project Name'] ?? p.name) === NAME;
if (!projects().some(named)) wrangler('pages', 'project', 'create', NAME, '--production-branch', 'main');
// The key the site and the platform's server share: given from outside (as in the workflow), or made here once. Never printed.
const keep = `${root}/.portal-secrets.json`;
const secrets = await readFile(keep, 'utf8').then(JSON.parse, () => ({}));
for (const k of ['IRZ_LINK_KEY', 'STUDIO_PASSWORD', 'YOUTUBE_API_KEY', 'NOTIFY_URL']) if (process.env[k]) secrets[k] = process.env[k];
if (!secrets.IRZ_LINK_KEY) {
  // A machine that forgets would make a new key every time, and shut the platform's server out.
  if (process.env.GITHUB_ACTIONS) throw new Error('IRZ_LINK_KEY is missing from the repository’s secrets');
  secrets.IRZ_LINK_KEY = randomBytes(32).toString('hex');
}
if (secrets.STUDIO_PASSWORD && secrets.STUDIO_PASSWORD.length < 12) throw new Error('STUDIO_PASSWORD needs at least 12 characters');
await writeFile(keep, JSON.stringify(secrets, null, 2), { mode: 0o600 });
wrangler('pages', 'secret', 'bulk', '.portal-secrets.json', '--project-name', NAME);

// data.mjs leaves a mark when it is through. Until then every run brings the content over; after it, what was deleted stays deleted.
const count = (what) => list('d1', 'execute', 'DB', '--remote', '--json', '--command', `select count(*) as n from ${what}`)[0].results[0].n;
const movedIn = () => count("sqlite_master where name = 'settings'") > 0 && count("settings where name = 'moved-in'") > 0;
if (has('--data') || !movedIn()) {
  console.log('4. Works, videos and photos');
  run(process.execPath, ['scripts/data.mjs', '--remote']);
}

console.log('5. Build and publish');
if (!has('--no-build')) run(process.execPath, ['scripts/portal.mjs']);
wrangler('pages', 'deploy', 'out', '--project-name', NAME, '--branch', 'main', '--commit-dirty=true');
// Content that came after the move, once each (db/changes): after the pages that know how to show it.
run(process.execPath, ['scripts/data.mjs', '--remote', '--changes']);
await rm(`${root}/.wrangler-photos.json`, { force: true });

const address = String(projects().find(named)['Project Domains'] ?? `${NAME}.pages.dev`).split(',')[0];
console.log(`\nReady: https://${address}`);
if (!secrets.STUDIO_PASSWORD) console.log('The studio opens once STUDIO_PASSWORD is set.');
if (!/^IRZ_BACKEND = "https/m.test(await readFile(settings, 'utf8')))
  console.log('The learning platform opens once its server runs: then again with --backend.');
if (address !== `${NAME}.pages.dev`)
  console.log(`The address differs from ${NAME}.pages.dev: change it in src/lib/site.js and in render.yaml, then run this again.`);
