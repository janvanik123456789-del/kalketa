/**
 * Quantities named in a line of text or a heading (docs/03-jazyk.md): {A} is the name set as in a formula, {=M_max} its
 * value as the sheet has it, {=L | mm} in the unit given. So a conclusion keeps its numbers, and renaming a quantity
 * finds it in the words too.
 */
import { normalizeIdentifier } from './names.js';

export interface TextRef {
  /** Where in the text the braces begin, and how long the whole mark is. */
  readonly index: number;
  readonly length: number;
  /** {=name}: the value; {name}: the name itself. */
  readonly value: boolean;
  /** The name as the calculation has it (rho read as ρ). */
  readonly name: string;
  /** Where the name itself stands in the text, as written. */
  readonly nameIndex: number;
  readonly written: string;
  /** The unit asked for after "|", as written. */
  readonly unit?: string;
}

const MARK = /\{(=)?[ \t]*([\p{L}_][\p{L}\p{M}\p{N}_′]*)[ \t]*(?:\|[ \t]*([^{}|"]+?)[ \t]*)?\}/gu;

/** Words in braces that already mean something: the colours of a part of a text ({red}word{/}). */
const COLOURS = new Set(['gray', 'blue', 'red', 'green']);

/** The words of {…} at the end of a line that say how it is shown; alone in braces they are not a quantity. */
const ATTRIBUTES = new Set(['italic', 'bold', 'rounded', 'exact', 'box', 'polar', 'noeq', 'beside', 'example', 'eq', 'pos']);

export function textRefs(text: string): TextRef[] {
  const out: TextRef[] = [];
  for (const m of text.matchAll(MARK)) {
    const value = m[1] === '=';
    const written = m[2]!;
    const unit = m[3];
    if (!value && (unit !== undefined || COLOURS.has(written))) continue;
    out.push({ index: m.index, length: m[0].length, value, name: normalizeIdentifier(written), nameIndex: m.index + m[0].indexOf(written, 1), written, ...(unit ? { unit } : {}) });
  }
  return out;
}

/** Whether the braces at the end of a heading are a quantity named in it, not how it is shown. */
export function isTextRef(braces: string): boolean {
  const refs = textRefs(braces);
  return refs.length === 1 && refs[0]!.length === braces.length && (refs[0]!.value || !ATTRIBUTES.has(refs[0]!.written));
}
