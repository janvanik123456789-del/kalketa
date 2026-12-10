import { describe, expect, it } from 'vitest';
import { findMatches, replaceMatches } from '../src/logic/find.js';

const source = 'L := 2.5 m\nL_b := 6 m\nM := q·L^2/8 | kN·m\n"Délka l nosníku"\nx := max(L, 2.5 m)';
const any = { matchCase: false, wholeWord: false };
const word = { matchCase: true, wholeWord: true };

describe('find in a calculation', () => {
  it('finds in formulas and text, with or without case and whole names', () => {
    expect(findMatches(source, 'L', any, false).map((m) => m.line)).toEqual([1, 2, 3, 4, 4, 5]);
    expect(findMatches(source, 'L', word, false).map((m) => m.line)).toEqual([1, 3, 5]);
    expect(findMatches(source, 'nosník', any, false)).toEqual([{ line: 4, start: 9, end: 15 }]);
    expect(findMatches(source, '', any, false)).toEqual([]);
  });

  it('takes the text as typed: a decimal comma and ";" between arguments', () => {
    expect(findMatches(source, '2,5', any, true).map((m) => m.line)).toEqual([1, 5]);
    expect(findMatches(source, '2,5', any, false)).toEqual([]);
    expect(findMatches(source, 'max(L; 2,5', any, true)).toHaveLength(1);
    // A character of the pattern language is only itself.
    expect(findMatches(source, 'max(', any, false)).toHaveLength(1);
  });

  it('replaces one or all, in file notation again, other lines untouched', () => {
    const all = findMatches(source, 'L', word, true);
    expect(replaceMatches(source, all, 'l_0', true).split('\n')).toEqual(['l_0 := 2.5 m', 'L_b := 6 m', 'M := q·l_0^2/8 | kN·m', '"Délka l nosníku"', 'x := max(l_0, 2.5 m)']);
    expect(replaceMatches(source, [findMatches(source, '2,5', any, true)[1]!], '3,75', true).split('\n')[4]).toBe('x := max(L, 3.75 m)');
  });
});

describe('names of quantities only', () => {
  const sheet = [
    'm := 5 kg',
    'M := 3 kN·m',
    'f(m) := m·2',
    'check "m je hmotnost m": m < 6 kg  \' m v komentáři',
    '"Text o m a M"',
    'table T:',
    '    | m [kg] |',
    '    | 1 |',
    'z := T.m + max(m, 2 kg)',
  ].join('\n');
  const names = (query: string) => findMatches(sheet, query, { matchCase: false, wholeWord: false, names: true }, false);

  it('finds the quantity where it is defined and read, not units, text, comments or columns', () => {
    expect(names('m').map((x) => [x.line, x.start])).toEqual([[1, 0], [3, 2], [3, 8], [4, 25], [9, 15]]);
    expect(names('M').map((x) => x.line)).toEqual([2]);
    expect(names('T').map((x) => x.line)).toEqual([6, 9]);
  });

  it('renames the quantity and leaves the unit and the text alone', () => {
    const renamed = replaceMatches(sheet, names('m'), 'm_0', false).split('\n');
    expect(renamed.slice(0, 5)).toEqual([
      'm_0 := 5 kg',
      'M := 3 kN·m',
      'f(m_0) := m_0·2',
      'check "m je hmotnost m": m_0 < 6 kg  \' m v komentáři',
      '"Text o m a M"',
    ]);
    expect(renamed[8]).toBe('z := T.m + max(m_0, 2 kg)');
  });
});

describe('renaming a quantity named in words', () => {
  it('takes {name} and {=name} of a text and a heading with it, not the words', () => {
    const sheet = ['## Moment {M}', 'M := 3 kN·m', '"M je {=M | N·m}, viz {M}."'].join('\n');
    const found = findMatches(sheet, 'M', { matchCase: false, wholeWord: false, names: true }, false);
    expect(replaceMatches(sheet, found, 'M_Ed', false).split('\n')).toEqual(['## Moment {M_Ed}', 'M_Ed := 3 kN·m', '"M je {=M_Ed | N·m}, viz {M_Ed}."']);
  });
});
