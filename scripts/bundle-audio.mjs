// Listening recordings shipped with the site: every public/audio/<key>.mp3 is listed in src/lib/bundled-audio.json
// (key -> short content hash, used for cache busting). Run after adding/replacing files: node scripts/bundle-audio.mjs
// A recording uploaded in 관리자 → 리스닝 음원 (D1) always wins over a bundled one.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const dir = new URL('../public/audio/', import.meta.url);
const out = {};
for (const f of readdirSync(dir).filter((f) => /^[a-z0-9_]+-[0-9a-f]{8}\.mp3$/.test(f)).sort()) {
  const buf = readFileSync(new URL(f, dir));
  if (buf.length > 1_400_000) throw new Error(`${f} is over 1.4 MB`);
  out[f.slice(0, -4)] = createHash('sha256').update(buf).digest('hex').slice(0, 10);
}
writeFileSync(new URL('../src/lib/bundled-audio.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
console.log(`bundled audio: ${Object.keys(out).length} files`);
