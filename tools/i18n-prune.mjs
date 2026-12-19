// Removes translations whose Polish key no longer appears anywhere in the project.
// Usage: node tools/i18n-prune.mjs
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, allKeys } from './i18n-keys.mjs';

const file = path.join(ROOT, 'public', 'locales', 'en.json');
const dictionary = JSON.parse(fs.readFileSync(file, 'utf8'));
const keys = allKeys();
const unused = Object.keys(dictionary).filter((key) => !keys.has(key));
for (const key of unused) delete dictionary[key];
fs.writeFileSync(file, JSON.stringify(dictionary, null, 2) + '\n');
for (const key of unused) console.log('removed', JSON.stringify(key));
console.log('en.json:', Object.keys(dictionary).length, 'keys');
