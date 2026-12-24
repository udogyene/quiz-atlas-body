// Builds the viewer into dist/: the scene (body.js), the page and its script, and the data in
// public/. `npm run site` builds; `npm start` builds and serves it on http://localhost:8000.
import { copyFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { build, context } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'dist');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
await build({
  entryPoints: { body: path.join(root, 'src/body/index.js'), viewer: path.join(root, 'src/viewer.js') },
  bundle: true, minify: true, format: 'iife', target: 'es2020', outdir: out, logLevel: 'warning',
  banner: { js: 'window.__atlas = window.__atlas || { subjects: {} };' },
});
copyFileSync(path.join(root, 'src/viewer.html'), path.join(out, 'index.html'));
for (const f of readdirSync(path.join(root, 'public'))) copyFileSync(path.join(root, 'public', f), path.join(out, f));
console.log(`dist/: ${readdirSync(out).length} files`);
if (process.argv.includes('--serve')) {
  const c = await context({});
  const { port } = await c.serve({ servedir: out, port: 8000 });
  console.log(`http://localhost:${port}/`);
}
