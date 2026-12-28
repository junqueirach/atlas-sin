// Sample data must never reach a production build.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
const dist = new URL('../dist/', import.meta.url).pathname.replace(/^\/(\w:)/, '$1');
const marks = ['development fixture', '"2026-12-20T00:01:00-03:00"', '33944.7'];
const files = d => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : [p]; });
const all = files(decodeURIComponent(dist));
const bad = all.filter(f => /\.(js|json|html|css)$/.test(f) && marks.some(m => readFileSync(f, 'utf8').includes(m)));
if (bad.length) { console.error('sample data in build:', bad.join(', ')); process.exit(1); }
console.log(`dist ok: no sample data in ${all.length} files`);
