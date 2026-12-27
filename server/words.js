// Names and chat. A short list of words that have no place on a public sea; owners can remove people for the rest.
const BAD = ['nigg', 'fagg', 'kike', 'chink', 'tranny', 'retard', 'rapist', 'hitler', 'nazi', 'heil', 'cunt', 'whore', 'porn'];
const flat = (s) => s.normalize('NFKD').toLowerCase().replace(/[013457$@!]/g, (c) => ({ 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', $: 's', '@': 'a', '!': 'i' })[c]).replace(/[^\p{L}]/gu, '');
export const rude = (s) => { const f = flat(s); return BAD.some((w) => f.includes(w)); };
export const clean = (s) => s.split(/(\s+)/).map((w) => (rude(w) ? '*'.repeat(w.length) : w)).join('');
// control characters, invisible and direction-changing marks are used to fake other people's names
export const tidy = (s, n) => String(s ?? '').normalize('NFC').replace(/[\p{C}\u115f\u1160\u3164]/gu, '').replace(/\s+/g, ' ').trim().slice(0, n);
