// same-build.mjs <site>: hoops-gap's dev page with a matrixUnder that checks itself against the forced matrix (same-ext.mjs reads the count).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), [site] = process.argv.slice(2); execFileSync('node', [path.join(HERE, '../hoops-gap/build.mjs'), site, 'dev', '--dev'], { stdio: 'inherit', cwd: path.resolve(HERE, '../../..') });
const f = path.join(site, 'dev.js'), s = fs.readFileSync(f, 'utf8'), m = [...s.matchAll(/function matrixUnder\(n(\d*)\) \{/g)]; if (m.length !== 1) throw new Error(`matrixUnder stands ${m.length} times in the page`);
const v = `n${m[0][1]}`, check = `${m[0][0]}
    ${v}._isDirty = true; const S = window.__same ??= { n: 0, off: 0, worst: 0, by: {} }, one = Array.from(${v}.computeWorldMatrix().asArray()), all = ${v}.computeWorldMatrix(true).asArray(); S.n++; S.by[${v}.name] = (S.by[${v}.name] ?? 0) + 1;
    for (let i = 0; i < 16; i++) if (!Object.is(one[i], all[i])) { S.off++; S.worst = Math.max(S.worst, Math.abs(one[i] - all[i])); break; }
    return ${v}.getWorldMatrix();`;
fs.writeFileSync(f, s.replace(m[0][0], check)); console.log('checked page written');
