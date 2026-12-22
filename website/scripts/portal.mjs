// Builds the whole portal into out/: the website at the root and the learning platform under /irz/.
//   node scripts/portal.mjs          both, side by side
import { spawn } from 'node:child_process';
import { cp, rm, access } from 'node:fs/promises';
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
await rm(`${site}/out/irz`, { recursive: true, force: true });
await cp(`${app}/dist-portal`, `${site}/out/irz`, { recursive: true });
console.log('Ready: website/out');
