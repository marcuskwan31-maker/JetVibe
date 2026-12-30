// Writes the list of all game files into public/sw.js, which keeps them for playing without
// internet. Run it after changing anything in public/:   node tools/offline.mjs
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../public/', import.meta.url)), TEXT = /\.(js|css|html|json|svg|webmanifest)$/;
const files = {};
let size = 0;
for (const name of readdirSync(root, { recursive: true })) {
  const path = String(name).replaceAll('\\', '/');
  if (!/\.\w+$/.test(path) || path === 'sw.js' || path.startsWith('.well-known/') || /\.(txt|apk)$/.test(path)) continue;
  let data = readFileSync(root + path);
  size += data.length;
  if (TEXT.test(path)) data = data.toString('utf8').replaceAll('\r\n', '\n'); // (git may change line ends)
  files[path] = createHash('sha256').update(data).digest('hex').slice(0, 10);
}
const list = Object.keys(files).sort().map((p) => `  '${p}': '${files[p]}',`).join('\n');
const sw = root + 'sw.js', old = readFileSync(sw, 'utf8').replaceAll('\r\n', '\n');
writeFileSync(sw, old.replace(/(\/\/ FILES-START\n)[^]*?(\/\/ FILES-END)/, (_, a, b) => `${a}const FILES = {\n${list}\n};\n${b}`));
console.log(`${Object.keys(files).length} files, ${(size / 1e6).toFixed(1)} MB`);
