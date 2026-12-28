// The project's own rules (see AGENTS.md). If one of these fails, the change is wrong, not the test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { STARTERS, FACES, N_FACE, fits, slotCount, COLORS, SKIN_LVL } from '../src/data.js';
import { SKINN, STARTN } from '../src/text.js';
const root = new URL('..', import.meta.url).pathname.replace(/%20/g, ' '), read = (f) => readFileSync(join(root, f), 'utf8');
const walk = (d) => readdirSync(join(root, d), { withFileTypes: true }).flatMap((e) => (e.name === 'node_modules' || e.name === 'data' ? [] : e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]));
const code = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[\s;{}])\/\/.*$/gm, '$1');

test('the rules of the sea run without a browser', () => {
  for (const f of ['core', 'data', 'sim', 'wire', 'text', 'flags', 'land', 'realm']) { const s = code(read(`src/${f}.js`)); assert.doesNotMatch(s, /\b(document|window|localStorage|sessionStorage|navigator)\s*[.[]|three\.module|\.\/gfx\//, `src/${f}.js uses the browser`); for (const [, p] of s.matchAll(/from '([^']+)'/g)) assert.match(p, /^\.\/(core|data|sim|wire|text|flags|land|realm)\.js$/, `src/${f}.js imports ${p}`); }
});
test('nothing is loaded from other sites', () => {
  for (const f of ['index.html', 'style.css', ...walk('src')]) for (const [u] of code(read(f)).matchAll(/(?:https?:)?\/\/[a-z0-9.-]+\.[a-z]{2,}[^\s'"`)]*/gi)) assert.ok(f === 'src/config.js' || /^http:\/\/www\.w3\.org/.test(u) || (f === 'index.html' && u.startsWith('https://libretide.online/')), `${f} mentions ${u}`);
});
test('no build step and no new packages', () => {
  const a = JSON.parse(read('package.json')), b = JSON.parse(read('server/package.json')); assert.ok(!a.dependencies && !a.devDependencies && !a.scripts.build); assert.deepEqual(Object.keys(b.dependencies), ['ws']); assert.ok(!b.devDependencies);
});
test('players read one language, in one script', () => { for (const f of ['index.html', ...walk('src')]) assert.doesNotMatch(read(f), /[\u0400-\u06FF\u3040-\u9FFF]/, f); });
test('pictures stay light', () => { for (const f of walk('assets')) if (/\.(webp|png|jpe?g|svg)$/.test(f)) assert.ok(statSync(join(root, f)).size < 1e6, `${f} is over 1 MB`); });
test('looks and first ships are complete', () => {
  assert.equal(FACES.length, 16); for (let i = 0; i < N_FACE; i++) statSync(join(root, `assets/a/${i}.webp`)); assert.equal(SKINN.length, SKIN_LVL.length); assert.equal(STARTN.length, STARTERS.length); assert.equal(new Set(COLORS).size, 20);
  for (const s of STARTERS) { assert.equal(s.fit.length, slotCount(0)); s.fit.forEach((m, i) => m && assert.ok(fits(0, i, m), `${s.id}: ${m} in slot ${i}`)); assert.ok(s.fit.includes('mast') && s.fit.includes('cannon')); }
});
