// Speech-to-text post-processing for codes and PINs ("ali bir iki üç" → "ALI123").
const DIGITS: Record<string, string> = { 'sıfır': '0', 'bir': '1', 'iki': '2', 'üç': '3', 'dört': '4', 'beş': '5', 'altı': '6', 'yedi': '7', 'sekiz': '8', 'dokuz': '9' };

/** Replaces Turkish digit words with digits, word by word: "bir iki" → "1 2". */
export const digitWords = (t: string) => t.toLocaleLowerCase('tr').split(/\s+/).filter(Boolean).map(w => DIGITS[w] ?? w).join(' ');

/** Numeric fields (PIN, SMS code): digits only. */
export const toDigits = (t: string) => digitWords(t).replace(/\D/g, '');

/** Letter-by-letter codes (invite codes): no spaces, ASCII upper case ("i" → "I", not "İ"; codes are ASCII). */
export const toSpelled = (t: string) => digitWords(t)
  .replace(/[^\p{L}\p{N}]/gu, '')
  .toUpperCase()
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export type SpellMode = 'text' | 'spell' | 'digits';
export const applySpell = (t: string, mode: SpellMode) => (mode === 'digits' ? toDigits(t) : mode === 'spell' ? toSpelled(t) : t.trim());
