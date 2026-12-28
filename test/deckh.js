// the deck heights the picture uses, read from the source: the drawing code itself needs a browser
import { readFileSync } from 'node:fs';
export const DECK = JSON.parse(/export const DECK = (\[[^\]]+\])/.exec(readFileSync(new URL('../src/gfx/ships.js', import.meta.url), 'utf8'))[1]);
