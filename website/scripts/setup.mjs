// Puts the portal on Cloudflare's free plan, or brings it up to date. Every step may be repeated.
//   CLOUDFLARE_API_TOKEN=… node scripts/setup.mjs [--backend https://….onrender.com] [--data] [--no-build]
// --backend  where the learning platform's server answers (known once it runs on Render)
// --data     brings the works, videos and photos over; happens by itself for a new database
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { access, readFile, rm, writeFile } from 'node:fs/promises';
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
let fresh = false;
const database = () => list('d1', 'list', '--json').find((d) => d.name === NAME);
if (!database()) {
  wrangler('d1', 'create', NAME, '--location', 'eeur');
  fresh = true;
}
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
// The key the site and the platform's server share is made here, once, and never printed.
const keep = `${root}/.portal-secrets`;
const known = await access(keep).then(
  () => true,
  () => false,
);
if (!known) await writeFile(keep, `IRZ_LINK_KEY=${randomBytes(32).toString('hex')}\n`, { mode: 0o600 });
wrangler('pages', 'secret', 'bulk', '.portal-secrets', '--project-name', NAME);

if (fresh || has('--data')) {
  console.log('4. Works, videos and photos');
  run(process.execPath, ['scripts/data.mjs', '--remote']);
}

console.log('5. Build and publish');
if (!has('--no-build')) run(process.execPath, ['scripts/portal.mjs']);
wrangler('pages', 'deploy', 'out', '--project-name', NAME, '--branch', 'main', '--commit-dirty=true');
await rm(`${root}/.wrangler-photos.json`, { force: true });

const address = String(projects().find(named)['Project Domains'] ?? `${NAME}.pages.dev`).split(',')[0];
console.log(`\nReady: https://${address}`);
console.log(
  `Still to do by hand: STUDIO_PASSWORD on the dashboard; IRZ_LINK_KEY from website/.portal-secrets on Render${backend ? '' : '; then again with --backend'}.`,
);
if (address !== `${NAME}.pages.dev`)
  console.log(`The address differs from ${NAME}.pages.dev: change it in src/lib/site.js and in render.yaml, then run this again.`);
