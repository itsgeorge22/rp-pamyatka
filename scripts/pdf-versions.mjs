import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const versions = {};
for (const name of readdirSync('guides/portland').filter(name => /\.(pdf|png)$/.test(name)).sort()) {
    versions[name] = createHash('sha256').update(readFileSync(`guides/portland/${name}`)).digest('hex');
}
writeFileSync('src/pdf-versions.js', `export const pdfVersions = ${JSON.stringify(versions, null, 4)};\n`);
