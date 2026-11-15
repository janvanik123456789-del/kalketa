import { describe, expect, it } from 'vitest';
import { evaluateSheet } from '@kalketa/core';
import { canEditMatrix, editMatrix, lineStart, matrixLiteralAt, matrixTemplate, matrixUses } from '../src/logic/matrixEdit.js';

describe('rows and columns of a matrix of the sheet', () => {
  const line = 'K := [2·k, -k | -k, max(k, 1)] kN/m';
  const at = line.indexOf('[');

  it('reads the items at the top level only, functions and brackets inside them kept', () => {
    expect(matrixLiteralAt(line, at)?.rows).toEqual([
      ['2·k', '-k'],
      ['-k', 'max(k, 1)'],
    ]);
    expect(matrixLiteralAt('v := [1, 2, 3]', 5)).toBeUndefined();
    expect(matrixLiteralAt('A := [[1, 2] | [3, 4]]', 5)?.rows).toEqual([['[1, 2]'], ['[3, 4]']]);
  });

  it('adds a row or a column of zeros beside the item clicked, the unit after the bracket kept', () => {
    expect(editMatrix(line, at, 'rowAbove', 1, 0)).toBe('K := [2·k, -k | 0, 0 | -k, max(k, 1)] kN/m');
    expect(editMatrix(line, at, 'rowBelow', 1, 0)).toBe('K := [2·k, -k | -k, max(k, 1) | 0, 0] kN/m');
    expect(editMatrix(line, at, 'columnLeft', 0, 0)).toBe('K := [0, 2·k, -k | 0, -k, max(k, 1)] kN/m');
    expect(editMatrix(line, at, 'columnRight', 0, 0)).toBe('K := [2·k, 0, -k | -k, 0, max(k, 1)] kN/m');
  });

  it('deletes a row or a column, but keeps a matrix: two rows, one column', () => {
    const three = 'A := [1, 2 | 3, 4 | 5, 6]';
    expect(editMatrix(three, 5, 'deleteRow', 1, 0)).toBe('A := [1, 2 | 5, 6]');
    expect(editMatrix(three, 5, 'deleteColumn', 0, 1)).toBe('A := [1 | 3 | 5]');
    expect(editMatrix('A := [1, 2 | 3, 4]', 5, 'deleteRow', 0, 0)).toBeUndefined();
    expect(editMatrix('A := [1 | 3]', 5, 'deleteColumn', 0, 0)).toBeUndefined();
    expect(canEditMatrix([['1', '2'], ['3']], 'rowBelow')).toBe(false);
  });

  it('gives what the program calculates: zeros take the unit of the others', () => {
    const changed = editMatrix('A := [1, 2 | 3, 4] m', 5, 'columnRight', 0, 1)!;
    const result = evaluateSheet(changed);
    expect(result.diagnostics).toEqual([]);
    expect(result.statements[0]!.displayMatrix).toMatchObject({ rows: 2, cols: 3 });
  });

  it('makes a new matrix of the size picked, the cursor in its first item', () => {
    expect(matrixTemplate(2, 3)).toBe('[‸, 0, 0 | 0, 0, 0]');
    expect(matrixTemplate(3, 1)).toBe('[‸ | 0 | 0]');
  });
});

describe('where a matrix meets another one', () => {
  it('names the lines of products and sums with matrices or vectors, not with numbers', () => {
    const sheet = ['A := [1, 2 | 3, 4]', 'B := [1, 0 | 0, 1]', 'u := [1, 2]', 'C := A·B', 'D := 2·A', 'E := B + A', 'F := A·u', 'G := det(A)'].join('\n');
    expect(matrixUses(evaluateSheet(sheet), 'A', 1)).toEqual([4, 6, 7]);
  });

  it('tells the start of a line in the text', () => {
    expect(lineStart('ab\ncd\nef', 3)).toBe(6);
    expect(lineStart('ab\r\ncd', 2)).toBe(4);
  });
});
