// Phones and tablets get the "made for computers" page. Every kind of computer gets the game.
import test from 'node:test';
import assert from 'node:assert/strict';
import { handheld } from '../src/start.js';

test('who is told to come back on a computer', () => {
  const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', win = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)';
  for (const d of [{ ua: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) Mobile', touch: 5, fine: false }, { ua: 'Mozilla/5.0 (Linux; Android 14; SM-S921B)', touch: 5, fine: true }, { ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', touch: 5, fine: false }, { ua: mac, touch: 5, fine: false }, { ua: 'Mozilla/5.0 (X11; Linux x86_64)', touch: 5, fine: false }]) assert.equal(handheld(d), true, d.ua);
  for (const d of [{ ua: win, touch: 0, fine: true }, { ua: win, touch: 10, fine: true }, { ua: mac, touch: 0, fine: true }, { ua: 'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0)', touch: 10, fine: true }, { ua: 'Mozilla/5.0 (X11; Linux x86_64)', touch: 0, fine: false }]) assert.equal(handheld(d), false, d.ua);
});
