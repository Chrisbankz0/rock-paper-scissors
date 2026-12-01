// Builds the playable game into ../games/chroma/ (served by Shoot's site as /games/chroma/).
// Run: npm run build
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const out = new URL('../games/chroma/', import.meta.url);
mkdirSync(out, { recursive: true });

await build({
  entryPoints: ['src/ui/main.ts'],
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['es2019', 'safari13'],
  outfile: new URL('app.js', out).pathname.replace(/^\/([A-Za-z]:)/, '$1'),
  loader: { '.json': 'json' },
  legalComments: 'none',
});

// Cache-busting version, so phones never mix a new page with an old script.
const js = readFileSync(new URL('app.js', out)), css = readFileSync(new URL('app.css', out));
const v = createHash('sha1').update(js).update(css).digest('hex').slice(0, 8);
writeFileSync(new URL('index.html', out), readFileSync('src/ui/index.html', 'utf8').replaceAll('__V__', v));
copyFileSync('src/ui/icon.svg', new URL('icon.svg', out));
console.log(`built games/chroma/ (v${v}, app.js ${(js.length / 1024).toFixed(0)} KB, app.css ${(css.length / 1024).toFixed(0)} KB)`);
