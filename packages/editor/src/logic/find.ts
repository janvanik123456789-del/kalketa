/**
 * Find and replace in the text of a calculation (Edit > Find, Ctrl+F). The text is searched as the person sees and types
 * it: with a decimal comma "2,5" is found where the file holds 2.5. The two notations have the same length (one
 * character for another), so a place in one is the same place in the other.
 */
import { defaultRegistry, fromDecimalComma, parse, textRefs, toDecimalComma, tokenize } from '@kalketa/core';

export interface FindOptions {
  readonly matchCase: boolean;
  /** Only where the text found is no part of a longer name: L, not L_b. */
  readonly wholeWord: boolean;
  /**
   * Only names of quantities as the calculation reads them: no text, comments, units or table columns. Then the query
   * is the whole name, case and all, as names are (L is not l), and replacing renames it.
   */
  readonly names?: boolean;
}

export interface Match {
  /** 1-based line of the source. */
  readonly line: number;
  /** Offsets within the line. */
  readonly start: number;
  readonly end: number;
}

/** A character of a name or a number: letters of any alphabet, digits, the index _ and the primes. */
const NAME_CHAR = /[\p{L}\p{M}\p{N}_′″‴⁗]/u;

const shown = (line: string, decimalComma: boolean) => (decimalComma ? toDecimalComma(line) : line);

export function findMatches(source: string, query: string, options: FindOptions, decimalComma: boolean): Match[] {
  if (!query) return [];
  if (options.names) return findNames(source, query);
  const pattern = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), options.matchCase ? 'gu' : 'giu');
  const out: Match[] = [];
  source.split('\n').forEach((raw, i) => {
    const text = shown(raw, decimalComma);
    for (const found of text.matchAll(pattern)) {
      const [start, end] = [found.index, found.index + found[0].length];
      if (options.wholeWord && (NAME_CHAR.test(text.charAt(start - 1)) || NAME_CHAR.test(text.charAt(end)))) continue;
      out.push({ line: i + 1, start, end });
    }
  });
  return out;
}

/** The source with the matches given replaced; lines without one stay as they were, to the character. */
export function replaceMatches(source: string, matches: readonly Match[], replacement: string, decimalComma: boolean): string {
  const lines = source.split('\n');
  const byLine = new Map<number, Match[]>();
  for (const m of matches) byLine.set(m.line, [...(byLine.get(m.line) ?? []), m]);
  for (const [line, found] of byLine) {
    let text = shown(lines[line - 1]!, decimalComma);
    // From the end, so the places before stay where they are.
    for (const m of [...found].sort((a, b) => b.start - a.start)) text = text.slice(0, m.start) + replacement + text.slice(m.end);
    lines[line - 1] = decimalComma ? fromDecimalComma(text) : text;
  }
  return lines.join('\n');
}

/**
 * The places where the calculation reads or defines the name: from the parsed sheet, so a unit written alike (3 kN·m
 * with a mass m), a word of a text or a column of a table (T.m) is not one; a {name} in a text is.
 */
export function findNames(source: string, name: string): Match[] {
  const words = new Map<number, string>();
  for (const token of tokenize(source).tokens) if (token.type === 'ident') words.set(token.span.offset, token.text);
  const offsets = new Set<number>();
  const walk = (node: unknown): void => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) return node.forEach(walk);
    const n = node as { kind?: string; name?: unknown; span?: { offset: number }; nameSpan?: { offset: number } };
    if (typeof n.name === 'string' && n.kind !== 'unit-name' && n.kind !== 'member') {
      const at = (n.nameSpan ?? n.span)?.offset;
      if (at !== undefined && words.get(at) === name) offsets.add(at);
    }
    for (const [key, value] of Object.entries(node)) if (key !== 'span' && key !== 'nameSpan') walk(value);
  };
  const statements = parse(source, { isUnit: (u) => defaultRegistry.isUnit(u) }).sheet.statements;
  walk(statements);
  // {name} and {=name} in the words of a text or a heading name the quantity too.
  for (const s of statements) {
    if (s.kind !== 'text' && s.kind !== 'heading') continue;
    for (const ref of textRefs(source.slice(s.span.offset, s.span.offset + s.span.length))) if (ref.written === name) offsets.add(s.span.offset + ref.nameIndex);
  }
  const starts = [0];
  for (let i = source.indexOf('\n'); i >= 0; i = source.indexOf('\n', i + 1)) starts.push(i + 1);
  return [...offsets]
    .sort((a, b) => a - b)
    .map((at) => {
      let line = starts.length;
      while (starts[line - 1]! > at) line--;
      return { line, start: at - starts[line - 1]!, end: at - starts[line - 1]! + name.length };
    });
}
