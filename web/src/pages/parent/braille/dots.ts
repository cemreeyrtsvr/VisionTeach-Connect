// Braille cell maths for the "Gizli şifre" game. Dots come from shared/braille-tr.js (Unicode Braille: bit n-1 = dot n),
// so the game and the "Braille'e gönder" export can never disagree. Words use single-cell letters only (no â î û, no digits).
import { translate } from '@shared/braille-tr.js';

export const WORDS = ['ev', 'top', 'kedi', 'elma', 'araba', 'balon', 'kalem', 'masa', 'su', 'okul', 'çiçek', 'şeker', 'göz', 'süt', 'ördek'];
export const DOTS = [1, 2, 3, 4, 5, 6] as const;

/** 'k' → [1, 3] */
export function dotsOf(letter: string): number[] {
  const bits = (translate(letter.toLocaleLowerCase('tr')).text.codePointAt(0) ?? 0x2800) - 0x2800;
  return DOTS.filter(n => bits & (1 << (n - 1)));
}
export const sameDots = (a: number[], b: number[]) => a.length === b.length && [...a].sort().join() === [...b].sort().join();
export const dotsText = (dots: number[]) => dots.map(n => 'nokta ' + n).join(', ');
export const pickWord = (not?: string) => {
  const pool = WORDS.filter(w => w !== not);
  return pool[Math.floor(Math.random() * pool.length)] ?? WORDS[0]!;
};
/** Perkins-style keys: F D S = dots 1 2 3, J K L = dots 4 5 6. */
export const KEY_DOT: Record<string, number> = { f: 1, d: 2, s: 3, j: 4, k: 5, l: 6 };
