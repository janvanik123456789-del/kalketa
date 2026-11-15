import { describe, expect, it } from 'vitest';
import { defaultRegistry, evaluateSheet } from '@kalketa/core';
import { alignedResult } from '../src/logic/aligned.js';
import { segments } from '../src/logic/segments.js';
import { forTransfer } from '../src/logic/transfer.js';

describe('a result laid over the text as it is now', () => {
  const before = 'a := 2 m\nsolve x: x^2 == 4 in 0 .. 5\nb := a·3';
  const result = evaluateSheet(before);

  it('takes the lines from the text: a new condition under a solve belongs to it at once', () => {
    const now = 'a := 2 m\nsolve x: x^2 == 4 in 0 .. 5\n    guess x = 1\nb := a·3';
    const aligned = alignedResult(result, now, defaultRegistry);
    const rows = segments(now, aligned.sheet.statements, undefined, aligned.source).map((s) => [s.start, s.end]);
    expect(rows).toEqual([[1, 1], [2, 3], [4, 4]]);
  });

  it('keeps the values of the lines that did not change, moved to where they stand; a changed line waits', () => {
    const now = 'c := 1\na := 2 m\nb := a·4';
    const aligned = alignedResult(result, now, defaultRegistry);
    expect(aligned.statements.map((s) => [s.statement.span.line, s.status, s.display?.value])).toEqual([
      [1, 'none', undefined],
      [2, 'ok', 2],
      [3, 'none', undefined],
    ]);
  });

  it('moves the messages and checks with their lines', () => {
    const wrong = evaluateSheet('a := 2 m + 3 s\ncheck a > 0 m');
    const aligned = alignedResult(wrong, 'x := 1\na := 2 m + 3 s\ncheck a > 0 m', defaultRegistry);
    expect(aligned.diagnostics.map((d) => [d.code, d.span.line])).toContainEqual(['E-UNIT-MISMATCH', 2]);
  });

  it('is the result itself when the text is the one calculated', () => {
    expect(alignedResult(result, before, defaultRegistry)).toBe(result);
  });
});

describe('a result for the way from the worker', () => {
  it('leaves out functions and instances of classes, keeps data, maps, shared parts', () => {
    const r = evaluateSheet('solve y(x): y′ == y in 0 .. 1\n    y(0) == 1\nk := y(1)');
    const copied = forTransfer(r);
    expect(() => structuredClone(copied)).not.toThrow();
    expect(copied.values.get('k')).toMatchObject({ type: 'quantity' });
    expect((copied.values.get('y') as { native?: unknown }).native).toBeUndefined();
    expect(copied.statements[0]!.statement).toBe(copied.sheet.statements[0]);
  });
});
