/**
 * A result of the calculation laid over the text as it is now. The calculation runs in a worker and its result comes a
 * moment after the text changed; the window must never lay out the text by an older one (a new line of conditions under
 * a solve would be taken for a line of its own, and edited so). So the statements, their lines and places come from the
 * text itself (parsing is quick), and each statement whose text did not change keeps what was calculated for it, its
 * messages moved to where it stands now. A statement new or changed has no value yet: it waits for the next result.
 */
import { parse, type Diagnostic, type SheetResult, type Span, type StatementResult, type UnitRegistry } from '@kalketa/core';
import type { Layer, LayerEvaluation } from '@kalketa/sheet';

export function alignedResult(result: SheetResult, source: string, registry: UnitRegistry): SheetResult {
  if (result.source === source) return result;
  const parsed = parse(source, { isUnit: (name) => registry.isUnit(name), predefined: [...result.tables.keys(), ...result.imports.keys()] });
  const textAt = (text: string, span: Span) => text.slice(span.offset, span.offset + span.length);
  // The statements calculated, by their text, in their order: a line written twice is matched in turn.
  const calculated = new Map<string, number[]>();
  result.statements.forEach((r, i) => {
    const key = textAt(result.source, r.statement.span);
    const list = calculated.get(key);
    if (list) list.push(i);
    else calculated.set(key, [i]);
  });
  const moved = new Map<number, number>();
  const statements = parsed.sheet.statements.map((statement, i): StatementResult => {
    const old = calculated.get(textAt(source, statement.span))?.shift();
    if (old === undefined) return { statement, status: 'none', dependencies: [], tableReads: [], diagnostics: [] };
    moved.set(old, i);
    const r = result.statements[old]!;
    const shift = { offset: statement.span.offset - r.statement.span.offset, line: statement.span.line - r.statement.span.line };
    return { ...r, statement, diagnostics: r.diagnostics.map((d) => movedDiagnostic(d, shift)) };
  });
  return {
    ...result,
    source,
    sheet: parsed.sheet,
    statements,
    diagnostics: [...parsed.diagnostics, ...statements.flatMap((s) => s.diagnostics)],
    checks: result.checks.flatMap((c) => (moved.has(c.statement) ? [{ ...c, statement: moved.get(c.statement)! }] : [])),
  };
}

function movedDiagnostic(d: Diagnostic, shift: { offset: number; line: number }): Diagnostic {
  if (!d.span || (shift.offset === 0 && shift.line === 0)) return d;
  return { ...d, span: { ...d.span, offset: d.span.offset + shift.offset, line: d.span.line + shift.line } };
}

/** The sheet and each auxiliary calculation laid over their texts as they are now. */
export function alignedEvaluation(evaluation: LayerEvaluation, source: string, layers: readonly Layer[], registry: UnitRegistry): LayerEvaluation {
  const aux = new Map([...evaluation.aux].map(([id, r]) => [id, alignedResult(r, layers.find((l) => l.id === id)?.text ?? r.source, registry)] as const));
  return { ...evaluation, main: alignedResult(evaluation.main, source, registry), aux };
}
