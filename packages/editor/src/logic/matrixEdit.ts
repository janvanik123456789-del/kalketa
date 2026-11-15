/**
 * Rows and columns of a matrix written in the sheet ([1, 2 | 3, 4]) added or deleted from its context menu.
 * The change is one of the text: the literal is split at its top-level "," and "|", the new items are a bare 0
 * (among items of one unit it takes theirs, as [0, 1 m | 1 m, 0] does), and the literal is written again.
 */

import type { Expr, SheetResult } from '@kalketa/core';

export type MatrixAction = 'rowAbove' | 'rowBelow' | 'columnLeft' | 'columnRight' | 'deleteRow' | 'deleteColumn';

export const MATRIX_ACTIONS: readonly MatrixAction[] = ['rowAbove', 'rowBelow', 'columnLeft', 'columnRight', 'deleteRow', 'deleteColumn'];

export interface MatrixLiteral {
  /** Offsets of "[" and just after "]" in the text. */
  readonly start: number;
  readonly end: number;
  /** The items as written, trimmed, row by row. */
  readonly rows: readonly (readonly string[])[];
}

const OPEN = '([{';
const CLOSE = ')]}';

/** The matrix literal starting with "[" at `start`; undefined where there is none or it is no matrix (a vector [1, 2]). */
export function matrixLiteralAt(text: string, start: number): MatrixLiteral | undefined {
  if (text[start] !== '[') return undefined;
  const rows: string[][] = [[]];
  let depth = 0;
  let from = start + 1;
  let quoted = false;
  for (let i = start + 1; i < text.length; i++) {
    const ch = text[i]!;
    if (ch === '"') quoted = !quoted;
    if (quoted) continue;
    if (OPEN.includes(ch)) depth++;
    else if (CLOSE.includes(ch)) {
      if (depth === 0) {
        if (ch !== ']') return undefined;
        rows.at(-1)!.push(text.slice(from, i).trim());
        if (rows.length < 2 || rows.some((r) => r.some((item) => item === ''))) return undefined;
        return { start, end: i + 1, rows };
      }
      depth--;
    } else if (depth === 0 && (ch === ',' || ch === '|')) {
      rows.at(-1)!.push(text.slice(from, i).trim());
      if (ch === '|') rows.push([]);
      from = i + 1;
    }
  }
  return undefined;
}

/** The literal as the sheet writes it: [a, b | c, d]. */
export function writeMatrix(rows: readonly (readonly string[])[]): string {
  return `[${rows.map((r) => r.join(', ')).join(' | ')}]`;
}

/**
 * Whether the action can be done: a matrix keeps two rows (one row is a vector) and one column;
 * a matrix whose rows differ in length is left to be corrected by hand.
 */
export function canEditMatrix(rows: readonly (readonly string[])[], action: MatrixAction): boolean {
  const cols = rows[0]?.length ?? 0;
  if (rows.some((r) => r.length !== cols)) return false;
  if (action === 'deleteRow') return rows.length > 2;
  if (action === 'deleteColumn') return cols > 1;
  return true;
}

/** The items after the action at item (row, col), both from 0. */
export function editMatrixRows(rows: readonly (readonly string[])[], action: MatrixAction, row: number, col: number): string[][] {
  const cols = rows[0]!.length;
  const zeros = (n: number) => Array.from({ length: n }, () => '0');
  const copy = rows.map((r) => [...r]);
  switch (action) {
    case 'rowAbove':
      copy.splice(row, 0, zeros(cols));
      return copy;
    case 'rowBelow':
      copy.splice(row + 1, 0, zeros(cols));
      return copy;
    case 'columnLeft':
      return copy.map((r) => (r.splice(col, 0, '0'), r));
    case 'columnRight':
      return copy.map((r) => (r.splice(col + 1, 0, '0'), r));
    case 'deleteRow':
      copy.splice(row, 1);
      return copy;
    case 'deleteColumn':
      return copy.map((r) => (r.splice(col, 1), r));
  }
}

/** The text with the matrix starting at `start` changed; undefined where it is no matrix or the action cannot be done. */
export function editMatrix(text: string, start: number, action: MatrixAction, row: number, col: number): string | undefined {
  const literal = matrixLiteralAt(text, start);
  if (!literal || !canEditMatrix(literal.rows, action)) return undefined;
  const r = Math.min(Math.max(row, 0), literal.rows.length - 1);
  const c = Math.min(Math.max(col, 0), literal.rows[0]!.length - 1);
  return text.slice(0, literal.start) + writeMatrix(editMatrixRows(literal.rows, action, r, c)) + text.slice(literal.end);
}

/** A new matrix of rows × cols for the toolbar: the cursor (‸) in its first item, zeros elsewhere. */
export function matrixTemplate(rows: number, cols: number): string {
  const items = Array.from({ length: rows }, (_, i) => Array.from({ length: cols }, (__, j) => (i === 0 && j === 0 ? '‸' : '0')));
  return writeMatrix(items);
}

/**
 * Lines where the matrix `name` is multiplied, added or subtracted with another matrix or a vector (A·B, A + C,
 * K·u): there its size must match the other's, so the menu says so before the size changes.
 */
export function matrixUses(result: SheetResult, name: string, ownLine: number): number[] {
  const shaped = new Set(
    result.statements.filter((s) => s.statement.kind === 'definition' && (s.displayMatrix || s.displayList)).map((s) => (s.statement as { name: string }).name),
  );
  const isShaped = (e: Expr) => (e.kind === 'variable' && e.name !== name && shaped.has(e.name)) || e.kind === 'matrix' || e.kind === 'vector';
  const isOwn = (e: Expr) => e.kind === 'variable' && e.name === name;
  const lines = new Set<number>();
  const visit = (e: unknown, line: number): void => {
    if (!e || typeof e !== 'object') return;
    if (Array.isArray(e)) return e.forEach((item) => visit(item, line));
    const node = e as Expr;
    if (node.kind === 'binary' && (node.operator === '*' || node.operator === '+' || node.operator === '-')) {
      if ((isOwn(node.left) && isShaped(node.right)) || (isOwn(node.right) && isShaped(node.left))) lines.add(line);
    }
    for (const value of Object.values(e)) if (value && typeof value === 'object') visit(value, line);
  };
  for (const s of result.statements) {
    const line = s.statement.span.line;
    if (line !== ownLine) visit(s.statement, line);
  }
  return [...lines].sort((a, b) => a - b);
}

/** Offset of the start of a line (1-based) in the text. */
export function lineStart(text: string, line: number): number {
  let at = 0;
  for (let i = 1; i < line; i++) {
    const next = text.indexOf('\n', at);
    if (next < 0) return text.length;
    at = next + 1;
  }
  return at;
}
