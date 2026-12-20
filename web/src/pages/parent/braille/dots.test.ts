import { describe, expect, it } from 'vitest';
import { translate } from '@shared/braille-tr.js';
import { dotsOf, dotsText, sameDots, WORDS } from './dots';

describe('braille dots', () => {
  it('maps letters to dot numbers', () => {
    expect(dotsOf('a')).toEqual([1]);
    expect(dotsOf('k')).toEqual([1, 3]);
    expect(dotsOf('K')).toEqual([1, 3]);
    expect(dotsOf('m')).toEqual([1, 3, 4]);
    expect(dotsText(dotsOf('b'))).toBe('nokta 1, nokta 2');
  });
  it('every game letter is exactly one cell with at least one dot', () => {
    for (const w of WORDS) for (const ch of w) {
      expect(translate(ch).text, w + ' / ' + ch).toHaveLength(1);
      expect(dotsOf(ch).length, w + ' / ' + ch).toBeGreaterThan(0);
    }
  });
  it('compares dot sets regardless of order', () => {
    expect(sameDots([3, 1], [1, 3])).toBe(true);
    expect(sameDots([1], [1, 3])).toBe(false);
  });
});
