// Adds a content hash to the app.js / style.css URLs in index.html (cache busting). Runs automatically before
// `wrangler deploy` / `wrangler dev` (wrangler.jsonc → build.command), so the files can be cached by browsers for a year.
import { readFileSync, writeFileSync, renameSync } from 'node:fs';
import { createHash } from 'node:crypto';
const pub = new URL('../public/', import.meta.url);
const h = (f) => createHash('sha256').update(readFileSync(new URL(f, pub))).digest('hex').slice(0, 10);
let html = readFileSync(new URL('index.html', pub), 'utf8');
for (const f of ['app.js', 'style.css']) html = html.replace(new RegExp(`/${f.replace('.', '\\.')}(\\?v=[0-9a-f]+)?"`), `/${f}?v=${h(f)}"`);
const stamped = html.match(/\/(app\.js|style\.css)\?v=[0-9a-f]+/g);
// never leave a half-written or empty index.html behind (a killed dev server used to truncate it): write a temp file, then rename
if (!stamped || stamped.length < 2 || html.length < 500) throw new Error('index.html looks wrong — not stamping (restore it with git checkout public/index.html)');
const tmp = new URL(`index.html.${process.pid}.tmp`, pub);
writeFileSync(tmp, html); renameSync(tmp, new URL('index.html', pub));
console.log('stamped', stamped.join(' '));
