import { readdirSync, statSync, unlinkSync } from 'node:fs';
import { join, resolve } from 'node:path';

const assetsDir = resolve(import.meta.dirname, '..', 'dist', 'assets');
let removed = 0;
let bytes = 0;
for (const name of readdirSync(assetsDir)) {
  if (!name.endsWith('.woff')) continue;
  const file = join(assetsDir, name);
  bytes += statSync(file).size;
  unlinkSync(file);
  removed++;
}
console.log(`Pruned ${removed} legacy .woff fallbacks (${(bytes / 1024 / 1024).toFixed(1)} MB); modern browsers use the bundled .woff2 files.`);
