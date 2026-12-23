// Runs after `expo export`. Expo puts the fonts and icons under /assets/node_modules/@expo/..., and Cloudflare
// answers paths with an "@" with a redirect that some browsers follow forever, so the font and every icon went
// missing. This moves them to paths without "@" and updates the code that points at them.
import { existsSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dist = new URL('../dist', import.meta.url).pathname;
const files = (dir) => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? files(join(dir, n)) : [join(dir, n)]));

const root = join(dist, 'assets/node_modules');
const scoped = existsSync(root) ? readdirSync(root).filter((n) => n.startsWith('@')) : [];
for (const name of scoped) renameSync(join(root, name), join(root, name.slice(1)));

for (const f of files(dist).filter((x) => /\.(js|html|css|json|map)$/.test(x))) {
  const before = readFileSync(f, 'utf8');
  const after = scoped.reduce((s, name) => s.replaceAll(`assets/node_modules/${name}/`, `assets/node_modules/${name.slice(1)}/`), before);
  if (after !== before) writeFileSync(f, after);
}

// While a new version is going live, a page can ask for a file that is already gone (or not there yet) and stay
// blank. Load it again: up to three times in two minutes, so a real problem can't loop. Inline and first in the
// page, so it works even when the app's own code is the file that is missing.
const RELOAD = `<script>(function(){function stale(m){if(!/Unexpected token '<'|Requiring unknown module|Loading module .* failed/.test(m))return;try{var now=Date.now(),t=JSON.parse(sessionStorage.getItem('tvkids:reloads')||'[]').filter(function(x){return now-x<120000});if(t.length>=3)return;t.push(now);sessionStorage.setItem('tvkids:reloads',JSON.stringify(t));setTimeout(function(){location.reload()},t.length>1?4000:300)}catch(e){}}addEventListener('error',function(e){stale(String(e.message))});addEventListener('unhandledrejection',function(e){stale(String(e.reason&&e.reason.message||e.reason))})})()</script>`;
const page = join(dist, 'index.html');
const html = readFileSync(page, 'utf8');
if (!html.includes('<head>')) throw new Error('index.html has no <head>');
writeFileSync(page, html.replace('<head>', `<head>${RELOAD}`));

// "icon@2x.png" files stay: their names are put together at run time, and only the unused navigation headers need them
const left = files(dist).filter((f) => /\/@/.test(f.slice(dist.length)));
if (left.length) throw new Error(`These files would not load on Cloudflare:\n${left.join('\n')}`);
console.log(`web assets: ${scoped.length} folders renamed`);
