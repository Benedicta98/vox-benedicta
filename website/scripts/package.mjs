// One zip to drop on Cloudflare's dashboard: the finished site (out/) with everything it answers in one _worker.js.
//   npm run portal && node scripts/package.mjs [file.zip]
import { spawnSync } from 'node:child_process';
import { cp, mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const zip = resolve(process.argv[2] ?? `${root}/benedekkis.zip`);
const work = await mkdtemp(join(tmpdir(), 'portal-'));
const run = (cwd, command, ...args) => {
  const r = spawnSync(command, args, { cwd, stdio: ['ignore', 'ignore', 'inherit'] });
  if (r.status !== 0) throw new Error(`${command} ${args.join(' ')}: ${r.status ?? r.error}`);
};
try {
  await cp(`${root}/out`, `${work}/site`, { recursive: true });
  run(root, 'npx', 'wrangler', 'pages', 'functions', 'build', 'functions', '--outdir', `${work}/worker`, '--fallback-service', 'ASSETS');
  await cp(`${work}/worker/index.js`, `${work}/site/_worker.js`);
  const files = (await readdir(`${work}/site`, { recursive: true, withFileTypes: true })).filter((f) => f.isFile()).length;
  if (files > 1000) throw new Error(`${files} files: the dashboard takes 1000`);
  await rm(zip, { force: true });
  run(`${work}/site`, 'zip', '-q', '-r', '-X', zip, '.');
  console.log(`Ready: ${zip} (${files} files)`);
} finally {
  await rm(work, { recursive: true, force: true });
}
