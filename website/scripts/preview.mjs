// Puts the built site on an address of its own, to be looked at before it goes live.
//   CLOUDFLARE_API_TOKEN=… node scripts/preview.mjs        (after npm run portal)
// It is a separate Pages project without a database, storage or secrets: whatever happens there cannot reach the
// live site, its messages or the learning platform. Search engines are asked to stay away.
import { spawnSync } from 'node:child_process';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const NAME = 'benedekkis-elonezet';
const LIVE = 'https://benedekkis.pages.dev';
const root = fileURLToPath(new URL('..', import.meta.url));
const dir = await mkdtemp(join(tmpdir(), 'preview-'));
// The pages, and everything the functions are made of (tests/site.test.mjs bundles them from this copy).
for (const part of ['out', 'functions', 'server', 'src/lib', 'src/i18n', 'src/content'])
  await cp(join(root, part), join(dir, part), { recursive: true });
await rm(join(dir, 'functions/irz'), { recursive: true, force: true });
await rm(join(dir, 'out/irz'), { recursive: true, force: true });

const edit = async (file, change) => writeFile(join(dir, 'out', file), change(await readFile(join(dir, 'out', file), 'utf8')));
await edit('_headers', (s) => s.replace(/^\/\*\n/, '/*\n  X-Robots-Tag: noindex, nofollow\n'));
// The platform exists once: the preview's doors lead to the real one.
await edit('_redirects', (s) => `/irz ${LIVE}/irz/ 302\n/irz/* ${LIVE}/irz/:splat 302\n${s}`);
await edit('_routes.json', () => JSON.stringify({ version: 1, include: ['/', '/api/*'], exclude: [] }));
await writeFile(join(dir, 'wrangler.toml'), `name = "${NAME}"\ncompatibility_date = "2026-12-01"\npages_build_output_dir = "out"\n`);
if (process.argv.includes('--dry')) {
  console.log(dir);
  process.exit();
}

const wrangler = (...args) => {
  const r = spawnSync(join(root, 'node_modules/.bin/wrangler'), args, {
    cwd: dir,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
    env: { ...process.env, CI: '1' },
  });
  if (r.status !== 0) throw new Error(`wrangler ${args.slice(0, 3).join(' ')} did not succeed\n${r.stdout}`);
  return r.stdout;
};
const said = wrangler('pages', 'project', 'list', '--json');
const known = JSON.parse(said.slice(said.indexOf('['))).some((p) => (p['Project Name'] ?? p.name) === NAME);
if (!known) wrangler('pages', 'project', 'create', NAME, '--production-branch', 'main');
console.log(wrangler('pages', 'deploy', 'out', '--project-name', NAME, '--branch', 'main', '--commit-dirty=true'));
await rm(dir, { recursive: true, force: true });
console.log(`Ready: https://${NAME}.pages.dev`);
