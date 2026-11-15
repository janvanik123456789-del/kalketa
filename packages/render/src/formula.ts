/**
 * Expression -> math layout, either symbolic ("q·L²/8") or with values
 * substituted ("12 kN/m · (5 m)² / 8").
 *
 * The parser drops the user's parentheses, so they are put back from operator
 * precedence. Division is set as a fraction, which needs no parentheses.
 */

import type { BinaryOperator, Expr, UnitExpr } from '@kalketa/core';
import { formatUnit } from '@kalketa/core';
import { bar, cases, frac, mi, mn, mo, mtext, mu, nameNode, nroot, paren, row, sqrt, sub, sup, type MathNode, subsup, underover, table } from './math.js';

export interface FormulaOptions {
  /** Formats a number literal written in the sheet (full precision, locale separators). */
  readonly literal: (value: number) => string;
  /** Separator of function arguments: "," or ";" when the decimal separator is ",". */
  readonly argumentSeparator: string;
  readonly booleans: { readonly true: string; readonly false: string };
  /** The words of a value by a condition: "pro" and "jinak" (if(c, a, b) under a brace); English without them. */
  readonly conditionWords?: { readonly if: string; readonly otherwise: string };
  /** Value to print instead of a variable or column; undefined keeps the symbol. */
  readonly substitute?: (expr: Expr) => Substituted | undefined;
  /** Names set as plain text, not as math symbols: blocks ("Prosty_nosnik" as "Prosty nosnik"). */
  readonly textNames?: ReadonlySet<string>;
  /** Formats a date literal: "29. 9. 2026"; ISO when absent. */
  readonly date?: (days: number) => string;
  /** Column names read from more than one row in this formula: printed with their row. */
  readonly qualifiedMembers?: ReadonlySet<string>;
  /** Variables holding the result of a block: N1.M_max is printed as M_max(N1). */
  readonly recordNames?: ReadonlySet<string>;
  /** Positions of the sheet by their names (Pos1) and as printed (Pos. 1). */
  readonly positionLabels?: ReadonlyMap<string, string>;
}

export interface Substituted {
  readonly node: MathNode;
  /** A negative number or a number with a unit needs parentheses in some places. */
  readonly negative: boolean;
  readonly hasUnit: boolean;
}

interface Rendered {
  readonly node: MathNode;
  /** Binding strength: higher binds tighter. */
  readonly prec: number;
  readonly negative?: boolean;
}

const ATOM = 10;
const OPERATOR_TEXT: Readonly<Record<string, string>> = {
  '+': '+', '-': '−', '±': '±', '*': '·', '==': '=', '!=': '≠', '<': '<', '<=': '≤', '>': '>', '>=': '≥', and: '∧', or: '∨',
};
const PRECEDENCE: Readonly<Record<BinaryOperator, number>> = {
  or: 1, and: 2, '==': 3, '!=': 3, '<': 3, '<=': 3, '>': 3, '>=': 3, '+': 4, '-': 4, '±': 4, '*': 5, '/': ATOM, '^': 7,
};

/** Thin space between a number and its unit. */
export const THIN_SPACE = mtext(' ');

export function formulaNode(expr: Expr, options: FormulaOptions): MathNode {
  // A column name read from two different rows (stridac.cena + kabel.cena) is
  // printed with its row, cena(stridac), so the two can be told apart.
  const clashing = clashingMembers(expr);
  return render(expr, clashing.size > 0 ? { ...options, qualifiedMembers: clashing } : options).node;
}

function clashingMembers(expr: Expr): Set<string> {
  const objects = new Map<string, Set<string>>();
  const visit = (e: Expr): void => {
    switch (e.kind) {
      case 'member':
        if (e.object.kind === 'variable') {
          const set = objects.get(e.name) ?? new Set<string>();
          set.add(e.object.name);
          objects.set(e.name, set);
        }
        return visit(e.object);
      case 'unary':
        return visit(e.operand);
      case 'binary':
        visit(e.left);
        return visit(e.right);
      case 'call':
        e.args.forEach(visit);
        e.named.forEach((n) => visit(n.value));
        return;
      case 'vector':
        return e.items.forEach(visit);
      case 'matrix':
        return e.rows.forEach((r) => r.forEach(visit));
      case 'index':
        visit(e.object);
        return visit(e.index);
      default:
        return;
    }
  };
  visit(expr);
  return new Set([...objects].filter(([, set]) => set.size > 1).map(([name]) => name));
}

/** True when substitution would print something different from the formula. */
export function hasSubstitutableParts(expr: Expr): boolean {
  switch (expr.kind) {
    case 'variable':
    case 'member':
      return true;
    case 'unary':
      return hasSubstitutableParts(expr.operand);
    case 'binary':
      return hasSubstitutableParts(expr.left) || hasSubstitutableParts(expr.right);
    case 'call':
      return SUBSTITUTED_CALLS.has(expr.name) || expr.args.some(hasSubstitutableParts) || expr.named.some((n) => hasSubstitutableParts(n.value));
    case 'range':
      return hasSubstitutableParts(expr.low) || hasSubstitutableParts(expr.high);
    case 'vector':
      return expr.items.some(hasSubstitutableParts);
    default:
      return false;
  }
}

const PRIMES = ['', '′', '″', '‴', '⁗'];

/** Statistics of a series of the sheet: with the numbers put in, their value stands for them (t̄ = 18,62 s). */
export const SUBSTITUTED_CALLS: ReadonlySet<string> = new Set(['mean', 'stdev', 'median', 'len']);

function render(expr: Expr, o: FormulaOptions): Rendered {
  if (expr.kind === 'call' && SUBSTITUTED_CALLS.has(expr.name)) {
    const value = o.substitute?.(expr);
    if (value) return { node: value.node, prec: value.negative ? 3.5 : value.hasUnit ? 6 : ATOM, negative: value.negative };
  }
  if (expr.kind === 'variable' || expr.kind === 'member') {
    const value = o.substitute?.(expr);
    if (value) return { node: value.node, prec: value.negative ? 3.5 : value.hasUnit ? 6 : ATOM, negative: value.negative };
  }

  switch (expr.kind) {
    case 'number': {
      // A negative number (a coefficient the solver wrote, −10) as a minus before it: 4·5·(−10).
      if (expr.value < 0) {
        const operand = render({ ...expr, value: -expr.value }, o);
        return { node: row(mo('−'), operand.node), prec: 6, negative: true };
      }
      const n = expr.imaginary ? row(literalNode(o.literal(expr.value)), mi('j')) : literalNode(o.literal(expr.value));
      return { node: expr.unit ? row(n, THIN_SPACE, mu(formatUnit(expr.unit))) : n, prec: expr.unit ? 6 : ATOM };
    }
    case 'unit':
      return { node: mu(unitText(expr.unit)), prec: ATOM };
    case 'string':
      return { node: mtext(`"${expr.value}"`), prec: ATOM };
    case 'date':
      return { node: mtext(o.date ? o.date(expr.days) : new Date(expr.days * 86_400_000).toISOString().slice(0, 10)), prec: ATOM };
    case 'boolean':
      return { node: mtext(expr.value ? o.booleans.true : o.booleans.false), prec: ATOM };
    case 'variable':
      // Constants are upright (ISO 80000-2): π, not the italic 𝜋.
      return { node: expr.name === 'π' ? mi('π', true) : nameNode(expr.name), prec: ATOM };
    case 'prime': {
      // w″, and at a point w′(0 m).
      const head = row(nameNode(expr.name), mo(PRIMES[expr.order] ?? '′'.repeat(expr.order)));
      return { node: expr.arg ? row(head, paren(render(expr.arg, o).node)) : head, prec: ATOM };
    }
    case 'member':
      // The value of a block names its use: N1.M_max -> M_max(N1).
      if (expr.object.kind === 'variable' && o.positionLabels?.has(expr.object.name)) {
        return { node: row(nameNode(expr.name), paren(mtext(o.positionLabels.get(expr.object.name)!))), prec: ATOM };
      }
      if (expr.object.kind === 'variable' && (o.recordNames?.has(expr.object.name) || o.qualifiedMembers?.has(expr.name))) {
        return { node: row(nameNode(expr.name), paren(nameNode(expr.object.name))), prec: ATOM };
      }
      // A value read from a table by its row (pick(Prvky, "Mn").A): the column with the row, A(Mn), as on paper.
      if (expr.object.kind === 'call' && expr.object.name === 'pick' && expr.object.args.length === 2 && expr.object.named.length === 0) {
        const key = expr.object.args[1]!;
        return { node: row(nameNode(expr.name), paren(key.kind === 'string' ? mtext(key.value) : render(key, o).node)), prec: ATOM };
      }
      // A column of a row found here (find_min(T, by: N).pouzdro): the search is the formula, not the name alone.
      if (expr.object.kind === 'call') return { node: row(render(expr.object, o).node, mo('.'), nameNode(expr.name)), prec: ATOM };
      // Printed as the column name: profil.W_y -> W_y.
      return { node: nameNode(expr.name), prec: ATOM };
    case 'unary': {
      const operand = render(expr.operand, o);
      if (expr.operator === '+') return operand;
      const symbol = expr.operator === 'not' ? '¬' : expr.operator === '±' ? '±' : '−';
      // −(−7), not −−7: a negative operand keeps its parentheses.
      return { node: row(mo(symbol), wrap(operand, operand.prec <= 5 || !!operand.negative)), prec: 6, negative: true };
    }
    case 'binary':
      // A unit after a group reads like a unit after a number: "(3 + 4j) Ω".
      if (expr.operator === '*' && expr.right.kind === 'unit') {
        // "(3 + 4j) Ω"; a single name or number needs no parentheses: "kurz CZK".
        const group = render(expr.left, o);
        return { node: row(group.prec >= ATOM ? group.node : paren(group.node), THIN_SPACE, render(expr.right, o).node), prec: 6 };
      }
      // −ρ·g/E as the books write it: the minus before the fraction, not in its numerator.
      if (expr.operator === '/') {
        const positive = withoutLeadingMinus(expr.left);
        if (positive) return { node: row(mo('−'), frac(render(positive, o).node, render(expr.right, o).node)), prec: 6, negative: true };
      }
      // a + −b·c as on paper, a − b·c (the solver's coefficients are built so); a − −b is a + b.
      if (expr.operator === '+' || expr.operator === '-') {
        const positive = withoutLeadingMinus(expr.right);
        if (positive) return renderBinary(expr.operator === '+' ? '-' : '+', render(expr.left, o), render(positive, o));
      }
      return renderBinary(expr.operator, render(expr.left, o), render(expr.right, o));
    case 'call':
      return renderCall(expr, o);
    case 'vector': {
      const parts: MathNode[] = [];
      expr.items.forEach((item, i) => {
        if (i > 0) parts.push(mo(o.argumentSeparator));
        parts.push(render(item, o).node);
      });
      return { node: row(mo('['), ...parts, mo(']')), prec: ATOM };
    }
    case 'range':
      return { node: row(render(expr.low, o).node, mo('…'), render(expr.high, o).node), prec: ATOM };
    case 'matrix':
      return { node: row(mo('['), table(expr.rows.map((r) => r.map((item) => render(item, o).node)), expr.span.offset), mo(']')), prec: ATOM };
    case 'index': {
      // CF[1] is written CF₁.
      const object = render(expr.object, o);
      const index = expr.column ? row(render(expr.index, o).node, mo(','), render(expr.column, o).node) : render(expr.index, o).node;
      return { node: expr.object.kind === 'variable' ? sub(object.node, index) : row(wrap(object, object.prec < ATOM), mo('['), index, mo(']')), prec: ATOM };
    }
  }
}

/** −a·b without its minus (a·b); undefined when it does not start with one. */
function withoutLeadingMinus(expr: Expr): Expr | undefined {
  if (expr.kind === 'unary' && expr.operator === '-') return expr.operand;
  if (expr.kind === 'binary' && expr.operator === '*') {
    const left = withoutLeadingMinus(expr.left);
    return left ? { ...expr, left } : undefined;
  }
  return undefined;
}

function renderBinary(op: BinaryOperator, left: Rendered, right: Rendered): Rendered {
  const prec = PRECEDENCE[op];
  switch (op) {
    case '/':
      return { node: frac(left.node, right.node), prec: ATOM };
    case '^':
      return { node: sup(wrap(left, left.prec < ATOM), right.node), prec };
    case '*':
      // −m₁·(−m₂) starts with a minus: after another factor it goes in parentheses, 2·(−m₁·(−m₂)).
      return { node: row(wrap(left, left.prec < prec), mo('·'), wrap(right, right.prec < prec || !!right.negative)), prec, ...(left.negative ? { negative: true } : {}) };
    case '+':
    case '-':
    case '±':
      return { node: row(wrap(left, left.prec < prec), mo(OPERATOR_TEXT[op]!), wrap(right, right.prec < prec || (op !== '+' && right.prec === prec) || !!right.negative)), prec };
    default:
      return { node: row(wrap(left, left.prec <= prec), mo(OPERATOR_TEXT[op]!), wrap(right, right.prec <= prec)), prec };
  }
}

/** A number as written; a very small or large one as on paper: 1E-9 is 1·10⁻⁹. */
function literalNode(text: string): MathNode {
  const e = /^(.*)E([-+]?\d+)$/.exec(text);
  return e ? row(mn(e[1]!), mo('·'), sup(mn('10'), mn(e[2]!.replace('-', '−').replace('+', '')))) : mn(text);
}

function renderCall(expr: Extract<Expr, { kind: 'call' }>, outer: FormulaOptions): Rendered {
  // The unknown of solve(a == b, x: …), the number of first(…, n: …) and the indices of matrix(…) are their own, no value of the sheet is put in.
  const last = expr.args[1];
  const own = expr.name === 'matrix' || expr.name === 'vector' || expr.name === 'max_of' || expr.name === 'min_of' ? expr.named.map((n) => n.name) : expr.name === 'solve' || expr.name === 'first' ? [expr.named[0]?.name ?? (last?.kind === 'variable' ? last.name : undefined)] : [];
  const o: FormulaOptions = own.length === 0 ? outer : { ...outer, substitute: (e) => (e.kind === 'variable' && own.includes(e.name) ? undefined : outer.substitute?.(e)) };
  const calculus = renderCalculus(expr, o);
  if (calculus) return calculus;
  const args = expr.args.map((a) => render(a, o).node);
  if (expr.name === 'sqrt' && args.length === 1) return { node: sqrt(args[0]!), prec: ATOM };
  if (expr.name === 'cbrt' && args.length === 1) return { node: nroot(args[0]!, mn('3')), prec: ATOM };
  if (expr.name === 'root' && args.length === 2 && expr.named.length === 0) return { node: nroot(args[0]!, args[1]!), prec: ATOM };
  if (expr.name === 'abs' && args.length === 1) return { node: row(mo('|'), args[0]!, mo('|')), prec: ATOM };
  // n! and the number of ways to choose k of n as on paper: (n over k).
  if (expr.name === 'factorial' && args.length === 1) return { node: row(wrap(render(expr.args[0]!, o), render(expr.args[0]!, o).prec < ATOM), mo('!')), prec: ATOM };
  if (expr.name === 'nchoosek' && args.length === 2) return { node: paren(table([[args[0]!], [args[1]!]])), prec: ATOM };
  // Resistances in parallel as electrical books write them: R_1 ∥ R_2, at the priority of a product.
  if (expr.name === 'parallel' && args.length === 2 && expr.named.length === 0) {
    const [left, right] = expr.args.map((a) => render(a, o));
    return { node: row(wrap(left!, left!.prec < PRECEDENCE['*']), mo('∥'), wrap(right!, right!.prec <= PRECEDENCE['*'])), prec: PRECEDENCE['*'] };
  }
  if (expr.name === 'floor' && args.length === 1) return { node: row(mo('⌊'), args[0]!, mo('⌋')), prec: ATOM };
  if (expr.name === 'ceil' && args.length === 1) return { node: row(mo('⌈'), args[0]!, mo('⌉')), prec: ATOM };
  // if(c, a, b) as on paper: a for c, b otherwise, under one brace; an if in the last branch adds its rows.
  if (expr.name === 'if' && expr.args.length === 3 && expr.named.length === 0) {
    const words = o.conditionWords ?? { if: 'if', otherwise: 'otherwise' };
    const rows: (readonly [MathNode, MathNode])[] = [];
    let at: Expr = expr;
    while (at.kind === 'call' && at.name === 'if' && at.args.length === 3 && at.named.length === 0) {
      rows.push([render(at.args[1]!, o).node, row(mtext(`${words.if} `), render(at.args[0]!, o).node)]);
      at = at.args[2]!;
    }
    rows.push([render(at, o).node, mtext(words.otherwise)]);
    return { node: cases(rows), prec: ATOM };
  }
  // The mean and standard deviation of a series as on paper: t̄ and s_t for mean(t_i) and stdev(t_i).
  const series = expr.args.length === 1 && expr.named.length === 0 && expr.args[0]!.kind === 'variable' ? expr.args[0].name : undefined;
  if (series && (expr.name === 'mean' || expr.name === 'stdev')) {
    // t_i is the i-th item: the mean is t̄; another index stays under the bar (x̄_A).
    const at = series.indexOf('_');
    const base = at > 0 ? series.slice(0, at) : series;
    const index = at > 0 ? series.slice(at + 1) : undefined;
    if (expr.name === 'stdev') return { node: sub(mi('s'), nameNode(index && index !== 'i' ? series : base)), prec: ATOM };
    const over = bar(nameNode(base));
    return { node: index && index !== 'i' ? sub(over, nameNode(index)) : over, prec: ATOM };
  }
  const parts: MathNode[] = [];
  args.forEach((a, i) => {
    if (i > 0) parts.push(mo(o.argumentSeparator));
    parts.push(a);
  });
  for (const named of expr.named) {
    if (parts.length > 0) parts.push(mo(o.argumentSeparator));
    parts.push(mtext(`${named.name}: `), render(named.value, o).node);
  }
  const name = o.textNames?.has(expr.name)
    ? mtext(expr.name.replaceAll('_', ' '))
    : expr.name.includes('_')
      ? sub(mi(expr.name.split('_')[0]!, [...expr.name.split('_')[0]!].length > 1), mi(expr.name.split('_').slice(1).join(','), true))
      : // A function of one letter (the sheet's P(k), f(x)) is italic as in its definition; sin, ln upright.
        mi(expr.name, [...expr.name].length > 1);
  return { node: row(name, paren(row(...parts))), prec: ATOM };
}

/**
 * integral(f, x: a .. b) as ∫ₐᵇ f dx, derivative(f, x: a) as d/dx f at x = a,
 * sum(f, k: 1 .. n) as Σ. The variable stays a symbol when values are put in.
 */
function renderCalculus(expr: Extract<Expr, { kind: 'call' }>, o: FormulaOptions): Rendered | undefined {
  const unbounded = renderUnbounded(expr, o);
  if (unbounded) return unbounded;
  // roots(p, x): x is the variable of the call, never a value of the sheet put in.
  if (expr.name === 'roots' && expr.args.length === 2 && expr.args[1]!.kind === 'variable') {
    const name = expr.args[1].name;
    const inner: FormulaOptions = { ...o, substitute: (e) => (e.kind === 'variable' && e.name === name ? undefined : o.substitute?.(e)) };
    return { node: row(mi('roots', true), paren(row(render(expr.args[0]!, inner).node, mo(o.argumentSeparator), nameNode(name)))), prec: ATOM };
  }
  // minimize(f, x: a .. b) as arg min over a ≤ x ≤ b of f.
  if ((expr.name === 'minimize' || expr.name === 'maximize') && expr.args.length === 1) {
    const variable = expr.named[0];
    if (variable?.value.kind === 'range') {
      const inner: FormulaOptions = { ...o, substitute: (e) => (e.kind === 'variable' && e.name === variable.name ? undefined : o.substitute?.(e)) };
      const body = render(expr.args[0]!, inner);
      const where = row(render(variable.value.low, o).node, mo('≤'), nameNode(variable.name), mo('≤'), render(variable.value.high, o).node);
      return { node: row(underover(mi(expr.name === 'minimize' ? 'arg min' : 'arg max', true), where, row()), wrap(body, body.prec < 5)), prec: 5 };
    }
  }
  if (!['integral', 'derivative', 'sum'].includes(expr.name) || expr.args.length !== 1) return undefined;
  const variable = expr.named.find((n) => n.name !== 'order');
  if (!variable) return undefined;
  const inner: FormulaOptions = { ...o, substitute: (e) => (e.kind === 'variable' && e.name === variable.name ? undefined : o.substitute?.(e)) };
  const body = render(expr.args[0]!, inner);
  const x = nameNode(variable.name);
  const d = mi('d', true);
  if (expr.name === 'derivative') {
    if (variable.value.kind === 'range') return undefined;
    // Any order but the first shows, also one given by a name: dⁿ/dxⁿ.
    const order = expr.named.find((n) => n.name === 'order')?.value;
    const shownOrder = order && !(order.kind === 'number' && order.value === 1) ? render(order, o).node : undefined;
    const operator = shownOrder ? frac(sup(d, shownOrder), row(d, sup(x, shownOrder))) : frac(d, row(d, x));
    // The point: d/dx f |x = a; none to say where the point is x itself.
    if (variable.value.kind === 'variable' && variable.value.name === variable.name) return { node: row(operator, wrap(body, body.prec < 5)), prec: 5 };
    const at = sub(mo('|'), row(x, mo('='), render(variable.value, o).node));
    return { node: row(operator, wrap(body, body.prec < 5), at), prec: 5 };
  }
  if (variable.value.kind !== 'range') return undefined;
  const low = render(variable.value.low, o).node;
  const high = render(variable.value.high, o).node;
  if (expr.name === 'integral') return { node: row(subsup(mo('∫'), low, high), wrap(body, body.prec < 5), THIN_SPACE, d, x), prec: 5 };
  return { node: row(underover(mo('∑'), row(x, mo('='), low), high), wrap(body, body.prec < 5)), prec: 5 };
}

/**
 * Σ and ∫ of theory, without bounds: sum(ΔS·y^2) as Σ ΔS·y² (also the sum of a
 * series), sum(F_i·a_i, i) as Σᵢ F_i·a_i, integral(y^2, dS) as ∫ y² dS.
 */
function renderUnbounded(expr: Extract<Expr, { kind: 'call' }>, o: FormulaOptions): Rendered | undefined {
  if (expr.named.length > 0 || (expr.name !== 'sum' && expr.name !== 'integral')) return undefined;
  if (expr.name === 'sum' && expr.args.length === 1) {
    const body = render(expr.args[0]!, o);
    return { node: row(mo('∑'), wrap(body, body.prec < 5)), prec: 5 };
  }
  if (expr.args.length !== 2) return undefined;
  const by = expr.args[1]!;
  const name = by.kind === 'variable' ? by.name : by.kind === 'unit' && by.unit.kind === 'unit-name' ? by.unit.name : undefined;
  if (!name) return undefined;
  const body = render(expr.args[0]!, o);
  if (expr.name === 'sum') return { node: row(underover(mo('∑'), nameNode(name), row()), wrap(body, body.prec < 5)), prec: 5 };
  // dS is d and S; a name without the d (integral(f, x)) gets one.
  const variable = name.length > 1 && name.startsWith('d') ? name.slice(1) : name;
  return { node: row(mo('∫'), wrap(body, body.prec < 5), THIN_SPACE, mi('d', true), nameNode(variable)), prec: 5 };
}

function wrap(r: Rendered, needed: boolean): MathNode {
  return needed ? paren(r.node) : r.node;
}

function unitText(unit: UnitExpr): string {
  return formatUnit(unit);
}
