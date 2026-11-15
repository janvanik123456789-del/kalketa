/**
 * Integrals, derivatives and sums with a variable of their own
 * (docs/03-jazyk.md, ch. 7.1c):
 *
 *   integral(q·x·(L − x)/2, x: 0 m .. L)      adaptive Gauss–Kronrod (G7K15)
 *   derivative(w(x), x: L/2, order: 2)         Ridders' extrapolation (1st and 2nd order)
 *   sum(1/k², k: 1 .. 100)
 *
 * The variable is local: x inside the call does not read or change an x of
 * the sheet (as in Calcpad). Units follow the operation: an integral has the
 * unit of the integrand times the variable, a derivative the unit of the
 * expression over the variable (as in EngineeringPaper.xyz).
 */

import { CalcError, diagnostic, fail, type Span } from '../diagnostics.js';
import type { Expr, NamedArg, Statement } from '../lang/ast.js';
import { divideDims, isDimensionless, multiplyDims, powerDim, sameDim } from '../units/dimension.js';
import { baseUnitSymbol } from '../units/display.js';
import type { ResolvedUnit } from '../units/unitExpr.js';
import { quantity, type MatrixValue, type Quantity, type Value, type VectorValue } from '../values/value.js';
import { accurateSum } from '../values/sum.js';
import { exact } from '../values/exact.js';
import { isPlainZero, matrix, normalized, withZerosOfUnit } from '../functions/linear.js';
import { asComplex, asQuantity } from './coerce.js';
import { shownUnitsOff, warnOnce, withoutShownUnits, type EvalContext } from './evaluator.js';
import { differentiate } from './differentiate.js';
import { extremum, rootsOf } from './roots.js';
import { inlineCalls, solveStatement } from './solver.js';
import { withBareZero } from './zero.js';

type CallExpr = Extract<Expr, { kind: 'call' }>;
type Evaluate = (expr: Expr, ctx: EvalContext) => Value;

/** Relative accuracy aimed at by the integral. */
const INTEGRAL_TOLERANCE = 1e-10;
const MAX_DEPTH = 40;
/** The narrowest part of the interval divided further around a jump of the integrand (relative to the whole). */
const JUMP_WIDTH = 1e-9;
const MAX_EVALUATIONS = 200_000;
const MAX_TERMS = 1_000_000;

/** The form each function with its own variable is written in, as a term code the catalog translates. */
const FORMS: Readonly<Record<string, string>> = {
  integral: 'form.integral',
  derivative: 'form.derivative',
  sum: 'form.sum',
  max_of: 'form.max_of',
  min_of: 'form.min_of',
  maximize: 'form.maximize',
  minimize: 'form.minimize',
  roots: 'form.roots',
  solve: 'form.solve',
  first: 'form.first',
  matrix: 'form.matrix',
  vector: 'form.vector',
};

/** E-CALCULUS-FORM with the form of this function, not of others. */
export function formError(call: CallExpr, span: Span): never {
  return fail('E-CALCULUS-FORM', span, { function: call.name, form: FORMS[call.name] ?? 'form.sum' });
}

/** The named argument that binds the variable (not an option such as order:). */
function binding(call: CallExpr, options: readonly string[]): NamedArg | undefined {
  const binders = call.named.filter((n) => !options.includes(n.name));
  if (binders.length > 1) fail('E-NAMED-ARG', binders[1]!.nameSpan, { function: call.name, argument: binders[1]!.name, problem: 'unknown' });
  return binders[0];
}

/** True when a call is the form with its own variable: sum(1/k², k: 1 .. n), not sum(series). */
export function isBindingCall(call: CallExpr): boolean {
  return call.named.some((n) => n.name !== 'order');
}

export function callCalculus(call: CallExpr, ctx: EvalContext, evaluate: Evaluate): Value {
  switch (call.name) {
    case 'integral':
      return integral(call, ctx, evaluate);
    case 'derivative':
      return derivative(call, ctx, evaluate);
    case 'roots':
      return rootsOf(call, ctx, evaluate);
    case 'solve':
      return solveValue(call, ctx, evaluate);
    case 'first':
      return firstWhole(call, ctx, evaluate);
    case 'max_of':
    case 'min_of': {
      // The value of the extreme, in its unit; maximize and minimize give its place.
      const { body, variable } = parts(call, []);
      const [low, high] = range(variable, call, ctx, evaluate);
      const f = asFunction(body, variable.name, low, ctx, evaluate, call.span);
      const place = extremum(call, (x) => withoutShownUnits(() => f(x)), low, high);
      return f(asQuantity(place, call.span).si);
    }
    case 'matrix':
      return matrixOfIndices(call, ctx, evaluate);
    case 'vector':
      return vectorOfIndices(call, ctx, evaluate);
    case 'minimize':
    case 'maximize': {
      // minimize(s(a, b), a: 500, b: 1e-4): from guesses, any number of them.
      if (call.named.length > 0 && call.named.every((n) => n.value.kind !== 'range')) return fromGuesses(call, ctx, evaluate);
      const { body, variable } = parts(call, []);
      const [low, high] = range(variable, call, ctx, evaluate);
      const f = asFunction(body, variable.name, low, ctx, evaluate, call.span);
      // Only the place of the extreme is kept, in the unit of the interval: no unit of f is shown.
      return extremum(call, (x) => withoutShownUnits(() => f(x)), low, high);
    }
    default:
      return sum(call, ctx, evaluate);
  }
}

/**
 * solve(eq, x: a .. b), solve(eq, x: guess), solve(eq, x): the root as a value, so a function can be defined
 * by an equation (λ of the Colebrook equation) and a column of a table can solve one in each row.
 */
function solveValue(call: CallExpr, ctx: EvalContext, evaluate: Evaluate): Value {
  const equation = call.args[0];
  const last = call.args[1];
  const bound = call.named[0];
  const variable = bound ? { name: bound.name, span: bound.nameSpan } : last?.kind === 'variable' ? { name: last.name, span: last.span } : undefined;
  if (!equation || equation.kind !== 'binary' || equation.operator !== '==' || !variable || call.named.length > 1 || call.args.length !== (bound ? 1 : 2)) return fail('E-SOLVE-VALUE-FORM', call.span);
  const value = bound?.value;
  const statement: Extract<Statement, { kind: 'solve' }> = {
    kind: 'solve',
    unknowns: [variable],
    equations: [{ left: equation.left, right: equation.right, span: equation.span }],
    ...(value?.kind === 'range' ? { range: { low: value.low, high: value.high } } : {}),
    guesses: value && value.kind !== 'range' ? [{ name: variable.name, nameSpan: variable.span, value }] : [],
    span: call.span,
  };
  return solveStatement(statement, ctx, evaluate).values[0]!;
}

/**
 * first(condition, n: 1 .. 50): the least whole number in the range (or number of a unit: t: 1 yr .. 20 yr) for
 * which the condition holds, tried one after another. When to replace a machine, how many bolts.
 */
function firstWhole(call: CallExpr, ctx: EvalContext, evaluate: Evaluate): Value {
  const { body, variable } = parts(call, []);
  const [low, high] = range(variable, call, ctx, evaluate);
  const step = low.hint?.factor ?? 1;
  const start = low.si / step;
  // A bound of 0.01 m tries no whole metre: said so, not "outside the domain" (Strata, task 01, 2026-11-10).
  if (Math.abs(start - Math.round(start)) > 1e-9 * Math.max(1, Math.abs(start))) {
    fail('E-FIRST-WHOLE', variable.value.span, { low: `${Number(start.toPrecision(12))}${low.hint && low.hint.symbol ? ` ${low.hint.symbol}` : ''}` });
  }
  let failed: CalcError | undefined;
  for (let k = Math.round(start); k * step <= high.si * (1 + Math.sign(high.si) * 1e-12); k++) {
    if (k - start > MAX_TERMS) fail('E-RANGE-SIZE', call.span);
    const here = quantity(k * step, low.dim, low.hint ? { hint: low.hint } : {});
    let holds: Value;
    try {
      holds = evaluate(body, { ...ctx, lookup: (n, at) => (n === variable.name ? here : ctx.lookup(n, at)) });
    } catch (err) {
      // A point where the condition cannot be calculated (0/0 at the bound) is no point where it holds: the search
      // goes on; it ended there before. The error is said when no point holds.
      if (!(err instanceof CalcError)) throw err;
      failed ??= err;
      continue;
    }
    if (holds.type !== 'boolean') return fail('E-TYPE', body.span, { expected: 'boolean', found: holds.type === 'quantity' ? 'number' : holds.type });
    if (holds.value) return here;
  }
  if (failed) throw failed;
  return fail('E-FIRST-NONE', call.span);
}

/**
 * The least or greatest value of an expression from a guess for each variable: the simplex of Nelder and Mead in units
 * of the guesses, begun again from where it stopped until that no longer helps. It needs no derivatives, and a long
 * narrow valley (fitting by least squares) takes it time, not success.
 */
function fromGuesses(call: CallExpr, ctx: EvalContext, evaluate: Evaluate): Value {
  if (call.args.length !== 1) return formError(call, call.span);
  const body = call.args[0]!;
  const sign = call.name === 'maximize' ? -1 : 1;
  const guesses = call.named.map((n) => ({ name: n.name, q: asQuantity(evaluate(n.value, ctx), n.value.span) }));
  const size = guesses.length;
  const scales = guesses.map((g) => Math.abs(g.q.si) || 1);
  const value = (u: readonly number[]): number => {
    const at = guesses.map((g, i) => ({ ...g.q, si: (1 + u[i]!) * scales[i]! * (g.q.si < 0 ? -1 : 1) + (g.q.si === 0 ? -scales[i]! : 0) }));
    const inner: EvalContext = { ...ctx, warnings: [], iterating: true, lookup: (n, where) => {
      const i = guesses.findIndex((g) => g.name === n);
      return i >= 0 ? at[i]! : ctx.lookup(n, where);
    } };
    try {
      const q = asQuantity(evaluate(body, inner), body.span);
      return Number.isFinite(q.si) ? sign * q.si : Infinity;
    } catch (err) {
      if (err instanceof CalcError && ['E-DOMAIN', 'E-DIV-ZERO', 'E-NOT-FINITE'].includes(err.diagnostic.code)) return Infinity;
      throw err;
    }
  };
  let best: number[] = new Array<number>(size).fill(0);
  let bestValue = value(best);
  if (!Number.isFinite(bestValue)) return fail('E-SOLVE-NO-ROOT', call.span);
  let spread = 0.2;
  for (let restart = 0; restart < 60; restart++) {
    const simplex: { u: number[]; f: number }[] = [{ u: best, f: bestValue }];
    for (let i = 0; i < size; i++) {
      const u = [...best];
      u[i]! += spread * (Math.abs(1 + u[i]!) || 1);
      simplex.push({ u, f: value(u) });
    }
    for (let step = 0; step < 400 * size; step++) {
      simplex.sort((p, q) => p.f - q.f);
      const [low, high] = [simplex[0]!, simplex[size]!];
      if (Math.abs(high.f - low.f) <= 1e-15 * (Math.abs(low.f) + 1e-300) && step > 10) break;
      const centre = new Array<number>(size).fill(0);
      for (let i = 0; i < size; i++) for (let j = 0; j < size; j++) centre[j]! += simplex[i]!.u[j]! / size;
      const toward = (k: number) => centre.map((c, j) => c + k * (high.u[j]! - c));
      const reflected = toward(-1);
      const fr = value(reflected);
      if (fr < low.f) {
        const expanded = toward(-2);
        const fe = value(expanded);
        simplex[size] = fe < fr ? { u: expanded, f: fe } : { u: reflected, f: fr };
      } else if (fr < simplex[size - 1]!.f) {
        simplex[size] = { u: reflected, f: fr };
      } else {
        const contracted = toward(fr < high.f ? -0.5 : 0.5);
        const fc = value(contracted);
        if (fc < Math.min(fr, high.f)) simplex[size] = { u: contracted, f: fc };
        else for (let i = 1; i <= size; i++) {
          const u = simplex[i]!.u.map((v, j) => low.u[j]! + 0.5 * (v - low.u[j]!));
          simplex[i] = { u, f: value(u) };
        }
      }
    }
    simplex.sort((p, q) => p.f - q.f);
    const gain = bestValue - simplex[0]!.f;
    const moved = Math.hypot(...simplex[0]!.u.map((v, j) => v - best[j]!));
    [best, bestValue] = [simplex[0]!.u, simplex[0]!.f];
    if (gain <= 1e-14 * (Math.abs(bestValue) + 1e-300) && moved <= 1e-9) break;
    spread = Math.max(1e-6, moved * 0.5);
  }
  const results = guesses.map((g, i) => quantity((1 + best[i]!) * scales[i]! * (g.q.si < 0 ? -1 : 1) + (g.q.si === 0 ? -scales[i]! : 0), g.q.dim, g.q.hint ? { hint: g.q.hint } : {}));
  return results.length === 1 ? results[0]! : { type: 'vector', items: results };
}

/** The one expression of the call and its variable. */
function parts(call: CallExpr, options: readonly string[]): { body: Expr; variable: NamedArg } {
  const variable = binding(call, options);
  if (!variable || call.args.length !== 1) return formError(call, call.span);
  return { body: call.args[0]!, variable };
}

function range(variable: NamedArg, call: CallExpr, ctx: EvalContext, evaluate: Evaluate): [Quantity, Quantity] {
  const r = variable.value;
  if (r.kind !== 'range') return formError(call, r.span);
  // A bound written as a bare 0 is in the unit of the other one (h: 0 .. h_1).
  const [low, high] = withBareZero(asQuantity(evaluate(r.low, ctx), r.low.span), asQuantity(evaluate(r.high, ctx), r.high.span), r.low, r.high);
  if (!sameDim(low.dim, high.dim)) fail('E-UNIT-MISMATCH', r.span, { operator: '..', left: baseUnitSymbol(low.dim), right: baseUnitSymbol(high.dim) });
  return [low, high];
}

/** The expression as a function of its variable: the value of the variable carries the dimension and unit of `like`. */
function asFunction(body: Expr, name: string, like: Quantity, ctx: EvalContext, evaluate: Evaluate, span: Span, part?: 're' | 'im'): (si: number) => Quantity {
  let dim: Quantity['dim'] | undefined;
  return (si: number) => {
    const local: Value = quantity(si, like.dim, like.hint ? { hint: like.hint } : {});
    const inner: EvalContext = { ...ctx, lookup: (n, at) => (n === name ? local : ctx.lookup(n, at)) };
    const given = asComplex(evaluate(body, inner), body.span);
    if (given.im && !part) fail('E-COMPLEX-ARG', body.span);
    const { im: _im, exact: _given, ...real } = given;
    const value: Quantity = !part ? given : part === 're' ? real : { ...real, si: given.im ?? 0 };
    // Every value of the expression must have the same dimension.
    if (dim === undefined) dim = value.dim;
    else if (!sameDim(dim, value.dim)) fail('E-UNIT-MISMATCH', span, { operator: '∫', left: baseUnitSymbol(dim), right: baseUnitSymbol(value.dim) });
    return value;
  };
}

// ---------------------------------------------------------------- integral

// Gauss–Kronrod 7–15 points (QUADPACK): Kronrod nodes, their weights, and the weights of the 7-point Gauss rule on every second node.
const XGK = [0.991455371120812639, 0.949107912342758525, 0.864864423359769073, 0.741531185599394440, 0.586087235467691130, 0.405845151377397167, 0.207784955007898468, 0];
const WGK = [0.022935322010529225, 0.063092092629978553, 0.104790010322250184, 0.140653259715525919, 0.169004726639267903, 0.190350578064785410, 0.204432940075298892, 0.209482141084727828];
const WG = [0.129484966168869693, 0.279705391489276668, 0.381830050505118945, 0.417959183673469388];

/**
 * The tanh–sinh rule: its points crowd exponentially towards the ends, so what f does there hardly counts. The
 * value when two halvings of its step agree, else undefined (a jump inside the interval, where it is no better).
 */
function doubleExponential(g: (x: number) => number, a: number, b: number): number | undefined {
  const half = (b - a) / 2;
  /** One point t: its distance from the end is worked out on its own, as it soon falls below the rounding of x. */
  const term = (t: number): number => {
    const u = (Math.PI / 2) * Math.sinh(t);
    const weight = (Math.PI / 2) * Math.cosh(t) / Math.cosh(u) ** 2;
    // 1 ∓ tanh u: how far from the nearer end.
    const off = 1 / (Math.exp(Math.abs(u)) * Math.cosh(u));
    const x = t > 0 ? b - half * off : a + half * off;
    // A point that rounds to the end itself adds nothing that is known.
    if (weight === 0 || x === a || x === b) return 0;
    let value: number;
    try {
      value = g(x);
    } catch (err) {
      if (err instanceof CalcError && err.diagnostic.code !== 'E-TIME-LIMIT') return 0;
      throw err;
    }
    return Number.isFinite(value) ? weight * value : 0;
  };
  const LIMIT = 4;
  let h = 0.5;
  let sum = term(0);
  for (let k = 1; k * h <= LIMIT; k++) sum += term(k * h) + term(-k * h);
  let previous = sum * h * half;
  for (let level = 1; level <= 7; level++) {
    h /= 2;
    // The points of the finer step that the coarser one lacks: the odd multiples.
    for (let k = 1; k * h <= LIMIT; k += 2) sum += term(k * h) + term(-k * h);
    const current = sum * h * half;
    if (level >= 2 && Math.abs(current - previous) <= 1e-9 * Math.abs(current)) return current;
    previous = current;
  }
  return undefined;
}

/**
 * f next to an end as C·d^p, d the distance from it (an algebraic singularity: 1/√x, x^−0.999 at 0): p and C from f at
 * 10⁻⁸, 10⁻¹⁰ and 10⁻¹² of the interval from the end, when the two exponents they give agree. Undefined where f is
 * no clean power there (it has no value, changes sign, or does not grow towards the end).
 */
function powerAtEnd(g: (x: number) => number, end: number, toward: 1 | -1, length: number): { p: number; c: number; near: number } | undefined {
  // The distance of each point as the numbers have it (1 − 10⁻¹² is 1.0000889·10⁻¹² from 1): exact, being a difference
  // of two numbers close to each other, and what f itself works with.
  const xs = [1e-8, 1e-10, 1e-12].map((r) => end + toward * r * length);
  const distances = xs.map((x) => Math.abs(x - end));
  let values: number[];
  try {
    values = xs.map((x) => g(x));
  } catch {
    return undefined;
  }
  if (!values.every((v) => Number.isFinite(v) && v !== 0) || !values.every((v) => Math.sign(v) === Math.sign(values[0]!))) return undefined;
  const exponent = (i: number) => Math.log(Math.abs(values[i + 1]!) / Math.abs(values[i]!)) / Math.log(distances[i + 1]! / distances[i]!);
  const [p1, p2] = [exponent(0), exponent(1)];
  if (!(p2 < -1e-6) || Math.abs(p1 - p2) > 1e-6 * Math.max(1, Math.abs(p2))) return undefined;
  return { p: p2, c: values[2]! / distances[2]! ** p2, near: distances[2]! };
}

/**
 * The integral with each end that is a power singularity taken apart: from the end to 10⁻¹² of the interval exactly,
 * C·d^(p+1)/(p+1), the rest by `rule` in decades away from the end (each its own accuracy). 'diverges' for p ≤ −1;
 * undefined where no end is such a singularity, or the rest does not settle.
 */
function withPowerEnds(g: (x: number) => number, a: number, b: number, rule: (a: number, b: number) => number | undefined): number | 'diverges' | undefined {
  const length = b - a;
  const lowEnd = powerAtEnd(g, a, 1, length);
  const highEnd = powerAtEnd(g, b, -1, length);
  if (!lowEnd && !highEnd) return undefined;
  if ((lowEnd && lowEnd.p <= -1 + 1e-9) || (highEnd && highEnd.p <= -1 + 1e-9)) return 'diverges';
  const tail = (end: { p: number; c: number; near: number } | undefined) => (end ? (end.c * end.near ** (end.p + 1)) / (end.p + 1) : 0);
  // Cuts at 10⁻¹², 10⁻¹¹ … 10⁻¹ of the interval from each singular end, and its middle.
  const cuts = new Set<number>([a + (lowEnd ? lowEnd.near : 0), b - (highEnd ? highEnd.near : 0), a + length / 2]);
  for (let k = 1; k <= 11; k++) {
    if (lowEnd) cuts.add(a + lowEnd.near * 10 ** k);
    if (highEnd) cuts.add(b - highEnd.near * 10 ** k);
  }
  const points = [...cuts].sort((x, y) => x - y);
  let total = tail(lowEnd) + tail(highEnd);
  for (let i = 0; i + 1 < points.length; i++) {
    const part = rule(points[i]!, points[i + 1]!);
    if (part === undefined) return undefined;
    total += part;
  }
  return total;
}

/** ∞ or inf as a bound of an integral: 1 for ∞, -1 for -∞, else 0. */
function infinityIn(e: Expr): number {
  if (e.kind === 'variable' && (e.name === '∞' || e.name === 'inf')) return 1;
  if (e.kind === 'unit' && e.unit.kind === 'unit-name' && (e.unit.name === '∞' || e.unit.name === 'inf')) return 1;
  if (e.kind === 'unary' && e.operator === '-') return -infinityIn(e.operand);
  return 0;
}

/** x: 0 .. ∞ by x = a + t/(1 − t), x: −∞ .. ∞ by x = t/(1 − t²): the tanh-sinh rule handles the ends these make. */
function integralToInfinity(call: CallExpr, ctx: EvalContext, evaluate: Evaluate, body: Expr, variable: NamedArg, lowEnd: number, highEnd: number): Value {
  const r = variable.value as Extract<Expr, { kind: 'range' }>;
  const finite = lowEnd === 0 ? asQuantity(evaluate(r.low, ctx), r.low.span) : highEnd === 0 ? asQuantity(evaluate(r.high, ctx), r.high.span) : quantity(0);
  if (lowEnd >= 0 && highEnd <= 0) formError(call, r.span);
  const f = asFunction(body, variable.name, finite, ctx, evaluate, call.span);
  const point = (t: number): { x: number; weight: number } => {
    if (lowEnd !== 0 && highEnd !== 0) return { x: t / (1 - t * t), weight: (1 + t * t) / (1 - t * t) ** 2 };
    const u = t / (1 - t);
    return { x: lowEnd === 0 ? finite.si + u : finite.si - u, weight: 1 / (1 - t) ** 2 };
  };
  let sample: Quantity | undefined;
  const g = (t: number): number => {
    const { x, weight } = point(t);
    const value = sample ? withoutShownUnits(() => f(x)) : f(x);
    sample ??= value;
    return value.si * weight;
  };
  const before = ctx.warnings.length;
  const value = lowEnd !== 0 && highEnd !== 0 ? doubleExponential(g, -1, 1) : doubleExponential(g, 0, 1);
  for (let i = ctx.warnings.length - 1; i >= before; i--) if (ctx.warnings[i]!.code === 'W-UNDERFLOW') ctx.warnings.splice(i, 1);
  // An integrand that does not die out (sin x) has no value: said, not guessed.
  if (value === undefined || !sample) return fail('E-INTEGRAL-DIVERGES', call.span);
  return quantity(value, multiplyDims(sample.dim, finite.dim), combinedHint(sample.hint, finite.hint, '*', 1));
}

function integral(call: CallExpr, ctx: EvalContext, evaluate: Evaluate): Value {
  const { body, variable } = parts(call, []);
  if (variable.value.kind === 'range') {
    const [lowEnd, highEnd] = [infinityIn(variable.value.low), infinityIn(variable.value.high)];
    if (lowEnd !== 0 || highEnd !== 0) return integralToInfinity(call, ctx, evaluate, body, variable, lowEnd, highEnd);
  }
  const [low, high] = range(variable, call, ctx, evaluate);
  // A complex integrand (a Fourier transform): its two parts one after the other.
  const complex = [0.31, 0.5, 0.83].some((t) => {
    const at = quantity(low.si + (high.si - low.si) * t, low.dim, low.hint ? { hint: low.hint } : {});
    try {
      return !!asComplex(evaluate(body, { ...ctx, warnings: [], lookup: (n, where) => (n === variable.name ? at : ctx.lookup(n, where)) }), body.span).im;
    } catch (err) {
      if (err instanceof CalcError) return false;
      throw err;
    }
  });
  if (complex) {
    const re = integralOfPart(call, ctx, evaluate, 're') as Quantity;
    const im = integralOfPart(call, ctx, evaluate, 'im') as Quantity;
    return { ...re, ...(im.si ? { im: im.si } : {}) };
  }
  return integralOfPart(call, ctx, evaluate, undefined);
}

function integralOfPart(call: CallExpr, ctx: EvalContext, evaluate: Evaluate, part: 're' | 'im' | undefined): Value {
  const { body, variable } = parts(call, []);
  const [low, high] = range(variable, call, ctx, evaluate);
  const f = asFunction(body, variable.name, low, ctx, evaluate, call.span, part);
  let sample: Quantity | undefined;
  let evaluations = 0;
  const g = (x: number) => {
    evaluations++;
    // The first point gives the unit of the result; the others only their numbers.
    const value = sample ? withoutShownUnits(() => f(x)) : f(x);
    sample ??= value;
    return value.si;
  };
  /** f at an end of an interval, where the rule has no point; undefined where f has no value (1/√x at 0). */
  const atEnd = (x: number): number | undefined => {
    try {
      const v = g(x);
      return Number.isFinite(v) ? v : undefined;
    } catch (err) {
      if (err instanceof CalcError && err.diagnostic.code !== 'E-TIME-LIMIT') return undefined;
      throw err;
    }
  };
  const rule = (a: number, b: number): { kronrod: number; error: number; size: number } => {
    const centre = (a + b) / 2;
    const half = (b - a) / 2;
    const fc = g(centre);
    let kronrod = WGK[7]! * fc;
    let gauss = WG[3]! * fc;
    // ∫|f|: how big the values are, whatever their sum (a work over a turn is nearly zero).
    let size = WGK[7]! * Math.abs(fc);
    // The two outermost points on each side: the trend of f towards the ends.
    const outer: number[] = [];
    for (let j = 0; j < 7; j++) {
      const dx = half * XGK[j]!;
      const [left, right] = [g(centre - dx), g(centre + dx)];
      if (j < 2) outer.push(left, right);
      const sumPair = left + right;
      kronrod += WGK[j]! * sumPair;
      size += WGK[j]! * (Math.abs(left) + Math.abs(right));
      if (j % 2 === 1) gauss += WG[(j - 1) / 2]! * sumPair;
    }
    // Between the outermost points and the ends neither rule looks: a jump there (a condition switching f just
    // before the upper limit) is seen only by f at the ends. f there far off the trend of the two outermost
    // points (more than ten times their own step) is a jump, and counts as an error of the size of the gap.
    const gap = half * (1 - XGK[0]!);
    const reach = (1 - XGK[0]!) / (XGK[0]! - XGK[1]!);
    const jumpAt = (end: number | undefined, last: number, before: number) => {
      if (end === undefined) return 0;
      const off = Math.abs(end - (last + (last - before) * reach));
      return off > 10 * Math.abs(last - before) + 1e-12 * (Math.abs(end) + Math.abs(last)) ? Math.abs(end - last) : 0;
    };
    const jump = Math.max(jumpAt(atEnd(a), outer[0]!, outer[2]!), jumpAt(atEnd(b), outer[1]!, outer[3]!));
    return { kronrod: kronrod * half, error: Math.max(Math.abs((kronrod - gauss) * half), jump * gap), size: Math.abs(size * half) };
  };
  let accurate = true;
  const warningsBefore = ctx.warnings.length;
  const whole = rule(low.si, high.si);
  // Relative to the result, or to ∫|f| where the parts cancel out (QUADPACK): a result near zero needs no
  // more digits than the values it is made of have.
  const tolerance = Math.max(INTEGRAL_TOLERANCE * Math.max(Math.abs(whole.kronrod), whole.size), 1e-300);
  /** Adaptive bisection of [a, b], against a tolerance of the whole span (`over`, `aim`): the integral, by default. */
  const adapt = (a: number, b: number, estimate: { kronrod: number; error: number; size: number }, depth: number, over = high.si - low.si, aim = tolerance): number => {
    if (estimate.error <= aim * Math.abs((b - a) / over) || estimate.error === 0) return estimate.kronrod;
    // A jump of f (a condition switching it) never meets the criterion above, as its error shrinks only with the
    // width: an interval this narrow adds less than the accuracy aimed at, and is not divided further.
    if (Math.abs(b - a) <= JUMP_WIDTH * Math.abs(high.si - low.si) && estimate.error <= 4 * JUMP_WIDTH * whole.size) return estimate.kronrod;
    // Too deep or too many points: the estimate stands, with a warning.
    if (depth >= MAX_DEPTH || evaluations > MAX_EVALUATIONS) {
      accurate = false;
      return estimate.kronrod;
    }
    const middle = (a + b) / 2;
    return adapt(a, middle, rule(a, middle), depth + 1, over, aim) + adapt(middle, b, rule(middle, b), depth + 1, over, aim);
  };
  let value = low.si === high.si ? 0 : adapt(low.si, high.si, whole, 0);
  if (!accurate) {
    // A singularity at an end (1/√x at 0) is beyond this rule, not beyond the integral.
    const atEnds = doubleExponential(g, low.si, high.si);
    // One so strong that nearly all of the area lies closer to the end than any point can (x^−0.999: 92 % below
    // 10⁻³⁷): the part next to the end from its power, the rest by the rule.
    const powered = atEnds === undefined ? withPowerEnds(g, low.si, high.si, (a, b) => {
      accurate = true;
      // Each piece to the accuracy of its own value: next to the end a narrow piece holds much of the area.
      const first = rule(a, b);
      const part = adapt(a, b, first, 0, b - a, Math.max(INTEGRAL_TOLERANCE * Math.max(Math.abs(first.kronrod), first.size), 1e-300));
      return accurate ? part : undefined;
    }) : undefined;
    if (powered === 'diverges') return fail('E-INTEGRAL-DIVERGES', call.span);
    if (atEnds !== undefined) value = atEnds;
    else if (powered !== undefined) value = powered;
    else ctx.warnings.push(diagnostic('W-CALCULUS-ACCURACY', call.span, { function: call.name }));
  }
  // A zero far out in the tail (exp(−x²) at x = 500) is what the integral expects there.
  for (let i = ctx.warnings.length - 1; i >= warningsBefore; i--) if (ctx.warnings[i]!.code === 'W-UNDERFLOW') ctx.warnings.splice(i, 1);
  const f0 = sample ?? f(low.si);
  return quantity(value, multiplyDims(f0.dim, low.dim), combinedHint(f0.hint, low.hint, '*', 1));
}

// ---------------------------------------------------------------- derivative

/** Enough for what is written by hand; a formula doubles with every order. */
const MAX_ORDER = 10;

function derivative(call: CallExpr, ctx: EvalContext, evaluate: Evaluate): Value {
  const { body, variable } = parts(call, ['order']);
  if (variable.value.kind === 'range') formError(call, variable.value.span);
  const at = asQuantity(evaluate(variable.value, ctx), variable.value.span);
  const orderArg = call.named.find((n) => n.name === 'order');
  const order = orderArg ? asQuantity(evaluate(orderArg.value, ctx), orderArg.value.span) : quantity(1);
  if (!isDimensionless(order.dim) || !Number.isInteger(order.si) || order.si < 0 || order.si > MAX_ORDER) fail('E-DOMAIN', orderArg?.value.span ?? call.span, { function: call.name });
  // Higher orders by hand, as formulas: differences of differences would be mostly noise by then.
  if (order.si === 0 || order.si > 2) {
    let formula: Expr | undefined = inlineCalls(body, ctx);
    for (let i = 0; i < order.si && formula; i++) formula = differentiate(formula, variable.name);
    if (!formula) fail('E-DOMAIN', orderArg?.value.span ?? call.span, { function: call.name });
    return asFunction(formula, variable.name, at, ctx, evaluate, call.span)(at.si);
  }
  const f = asFunction(body, variable.name, at, ctx, evaluate, call.span);
  const f0 = f(at.si);
  // A step from the size of the point, or of its unit when the point is zero (0 m, 0 mm).
  const scale = Math.max(Math.abs(at.si), at.hint && !isDimensionless(at.dim) ? at.hint.factor : 1);
  const difference =
    order.si === 1 ? (h: number) => (f(at.si + h).si - f(at.si - h).si) / (2 * h) : (h: number) => (f(at.si + h).si - 2 * f0.si + f(at.si - h).si) / (h * h);
  const value = ridders(difference, 0.05 * scale);
  noteKink(f, at.si, scale, f0.si, call, ctx);
  return quantity(value, divideDims(f0.dim, powerDim(at.dim, order.si)), combinedHint(f0.hint, at.hint, '/', order.si));
}

/**
 * A corner of f at x: the central difference of |x| at 0 is a calm 0, though there is no derivative. At a corner the
 * slopes from the left and from the right stay apart however short the step; on a smooth curve they close with it.
 */
function noteKink(f: (si: number) => Quantity, x: number, scale: number, f0: number, call: CallExpr, ctx: EvalContext): void {
  if (ctx.iterating || shownUnitsOff()) return;
  const gap = (h: number): { gap: number; size: number } => {
    const right = (f(x + h).si - f0) / h;
    const left = (f0 - f(x - h).si) / h;
    return { gap: Math.abs(right - left), size: Math.max(Math.abs(right), Math.abs(left)) };
  };
  try {
    const wide = gap(1e-4 * scale);
    const narrow = gap(1e-5 * scale);
    if (narrow.gap > 0.5 * wide.gap && narrow.gap > 1e-6 * Math.max(narrow.size, Math.abs(f0) / scale)) warnOnce(diagnostic('W-DERIVATIVE-KINK', call.span, {}), ctx);
  } catch (err) {
    // Beside a point where f has no value: nothing to compare.
    if (!(err instanceof CalcError)) throw err;
  }
}

/**
 * Ridders' method (Numerical Recipes, dfridr): central differences with a
 * shrinking step, extrapolated to step zero (Richardson), keeping the
 * estimate with the smallest error.
 */
function ridders(difference: (h: number) => number, h0: number): number {
  const CON = 1.4;
  const CON2 = CON * CON;
  const N = 10;
  const table: number[][] = Array.from({ length: N }, () => new Array<number>(N).fill(0));
  let h = h0;
  table[0]![0] = difference(h);
  let best = table[0]![0]!;
  let error = Infinity;
  for (let i = 1; i < N; i++) {
    h /= CON;
    table[0]![i] = difference(h);
    let factor = CON2;
    for (let j = 1; j <= i; j++) {
      table[j]![i] = (table[j - 1]![i]! * factor - table[j - 1]![i - 1]!) / (factor - 1);
      factor *= CON2;
      const e = Math.max(Math.abs(table[j]![i]! - table[j - 1]![i]!), Math.abs(table[j]![i]! - table[j - 1]![i - 1]!));
      if (e <= error) {
        error = e;
        best = table[j]![i]!;
      }
    }
    if (Math.abs(table[i]![i]! - table[i - 1]![i - 1]!) >= 2 * error) break;
  }
  return best;
}

// ---------------------------------------------------------------- sum

function sum(call: CallExpr, ctx: EvalContext, evaluate: Evaluate): Value {
  const { body, variable } = parts(call, []);
  const [low, high] = range(variable, call, ctx, evaluate);
  if (!isDimensionless(low.dim) || !Number.isInteger(low.si) || !Number.isInteger(high.si)) fail('E-DOMAIN', variable.value.span, { function: call.name });
  if (high.si - low.si + 1 > MAX_TERMS) fail('E-RANGE-SIZE', variable.value.span);
  // A sum of matrices or series goes item by item: the stiffness matrix of a structure from those of its members.
  const termAt = (k: number): Value => evaluate(body, { ...ctx, lookup: (n, at) => (n === variable.name ? quantity(k) : ctx.lookup(n, at)) });
  const opening = high.si >= low.si ? termAt(low.si) : undefined;
  if (opening?.type === 'matrix' || opening?.type === 'vector') {
    let total: MatrixValue | VectorValue = opening;
    for (let k = low.si + 1; k <= high.si; k++) total = addedItems(total, termAt(k), body.span);
    return { ...total, items: withZerosOfUnit(total.items) };
  }
  let total: Quantity | undefined;
  // The parts summed with compensation (values/sum.ts): terms of very different size keep the small ones.
  const re: number[] = [];
  const ims: number[] = [];
  for (let k = low.si; k <= high.si; k++) {
    const term = asComplex(k === low.si && opening ? opening : termAt(k), body.span);
    if (total && !sameDim(total.dim, term.dim)) fail('E-UNIT-MISMATCH', call.span, { operator: '∫', left: baseUnitSymbol(total.dim), right: baseUnitSymbol(term.dim) });
    if (!total) total = term;
    re.push(term.si);
    ims.push(term.im ?? 0);
  }
  if (!total) return quantity(0);
  if (re.length === 1) return total;
  const { exact: _exact, im: _im, ...rest } = total;
  const im = accurateSum(ims);
  return { ...rest, si: accurateSum(re), ...(im ? { im } : {}) };
}

/** A term added to a matrix or series, item by item; a zero without a unit (outside a member) adds nothing. */
function addedItems(total: MatrixValue | VectorValue, term: Value, span: Span): MatrixValue | VectorValue {
  const shape = (v: Value) => (v.type === 'matrix' ? `${v.rows}×${v.cols}` : v.type === 'vector' ? `${v.items.length}` : v.type);
  if (term.type !== total.type || shape(term) !== shape(total)) fail('E-MATRIX-SHAPE', span, { operator: 'Σ', left: shape(total), right: shape(term) });
  const added = (term as MatrixValue | VectorValue).items;
  const items = total.items.map((a, k) => {
    const b = added[k]!;
    if (isPlainZero(b)) return a;
    if (isPlainZero(a)) return b;
    if (!sameDim(a.dim, b.dim)) fail('E-UNIT-MISMATCH', span, { operator: 'Σ', left: baseUnitSymbol(a.dim), right: baseUnitSymbol(b.dim) });
    const { exact: _exact, ...rest } = a;
    const im = (a.im ?? 0) + (b.im ?? 0);
    return { ...rest, si: a.si + b.si, ...(im ? { im } : {}) };
  });
  return { ...total, items };
}

/** matrix(f(i, j), i: 1 .. n, j: 1 .. m): a matrix from the indices of its items. */
function matrixOfIndices(call: CallExpr, ctx: EvalContext, evaluate: Evaluate): Value {
  const [rowVar, colVar] = call.named;
  if (call.args.length !== 1 || call.named.length !== 2) return formError(call, call.span);
  const body = call.args[0]!;
  const rows = wholeNumbers(rowVar!, call, ctx, evaluate);
  const cols = wholeNumbers(colVar!, call, ctx, evaluate);
  if (rows.length * cols.length > MAX_TERMS) fail('E-RANGE-SIZE', call.span);
  const items: Quantity[] = [];
  for (const i of rows) {
    for (const j of cols) {
      const lookup = (n: string, at: Span): Value => (n === rowVar!.name ? indexValue(i) : n === colVar!.name ? indexValue(j) : ctx.lookup(n, at));
      items.push(asComplex(evaluate(body, { ...ctx, lookup }), body.span));
    }
  }
  return normalized(matrix(rows.length, cols.length, withZerosOfUnit(items)));
}

/** vector(f(i), i: 1 .. n): a series from the index of its items, all of one unit. */
function vectorOfIndices(call: CallExpr, ctx: EvalContext, evaluate: Evaluate): Value {
  const { body, variable } = parts(call, []);
  const numbers = wholeNumbers(variable, call, ctx, evaluate);
  if (numbers.length > MAX_TERMS) fail('E-RANGE-SIZE', call.span);
  const items = withZerosOfUnit(
    numbers.map((k) => asComplex(evaluate(body, { ...ctx, lookup: (n, at) => (n === variable.name ? indexValue(k) : ctx.lookup(n, at)) }), body.span)),
  );
  items.forEach((q) => {
    if (!sameDim(q.dim, items[0]!.dim)) fail('E-UNIT-MISMATCH', body.span, { operator: ',', left: baseUnitSymbol(items[0]!.dim), right: baseUnitSymbol(q.dim) });
  });
  return { type: 'vector', items };
}

/** An index is an exact number: 1/(i + j - 1) stays a fraction. */
function indexValue(k: number): Quantity {
  return quantity(k, undefined, { exact: exact(BigInt(k))! });
}

function wholeNumbers(variable: NamedArg, call: CallExpr, ctx: EvalContext, evaluate: Evaluate): number[] {
  const [low, high] = range(variable, call, ctx, evaluate);
  if (!isDimensionless(low.dim) || !Number.isInteger(low.si) || !Number.isInteger(high.si) || high.si < low.si) fail('E-DOMAIN', variable.value.span, { function: call.name });
  if (high.si - low.si + 1 > MAX_TERMS) fail('E-RANGE-SIZE', variable.value.span);
  return Array.from({ length: high.si - low.si + 1 }, (_, k) => low.si + k);
}

// ---------------------------------------------------------------- units

/**
 * The unit symbol of a result: kN/m · m = kN, kN · m, mm / m, mm / m² for
 * the second derivative. Without symbols (or when they do not combine
 * readably) none: the result is shown in SI units.
 */
function combinedHint(f: ResolvedUnit | undefined, x: ResolvedUnit | undefined, op: '*' | '/', power: number): { hint?: ResolvedUnit } {
  if (!f || !x || /[()]/.test(f.symbol + x.symbol)) return {};
  const xp = power === 1 ? x.symbol : `${x.symbol}²`;
  const xFactor = x.factor ** power;
  const xDim = powerDim(x.dim, power);
  if (op === '*') {
    if (f.symbol.endsWith(`/${x.symbol}`)) return { hint: { symbol: f.symbol.slice(0, -x.symbol.length - 1), factor: f.factor * x.factor, dim: multiplyDims(f.dim, x.dim) } };
    if (/\//.test(f.symbol) || /[·/]/.test(x.symbol)) return {};
    // s · s is s², m² · m is m³ (integral(t, t: 0 s .. 2 s) was "2 s·s", Strata 2026-11-09).
    // The exponent written after a symbol: '' is 1, '²' is 2 …; f = x^k gives x^(k+1).
    const powers = ['', '²', '³', '⁴'];
    const k = powers.findIndex((p) => f.symbol === `${x.symbol}${p}`) + 1;
    const symbol = k >= 1 && k < powers.length ? `${x.symbol}${powers[k]}` : `${f.symbol}·${x.symbol}`;
    return { hint: { symbol, factor: f.factor * x.factor, dim: multiplyDims(f.dim, x.dim) } };
  }
  if (/[·/]/.test(x.symbol) || /\//.test(f.symbol)) return {};
  // m³ over m is m² (dV/dh, the area of the level; Strata task 05 had 14,4 m³/m), m² over m² is no unit.
  const exponents = ['', '²', '³', '⁴'];
  const k = exponents.findIndex((p) => f.symbol === `${x.symbol}${p}`) + 1;
  if (k > power) {
    const left = k - power;
    return { hint: { symbol: `${x.symbol}${exponents[left - 1]}`, factor: f.factor / xFactor, dim: divideDims(f.dim, xDim) } };
  }
  if (k === power) return {};
  // kN·m over m is kN.
  if (power === 1 && f.symbol.endsWith(`·${x.symbol}`)) return { hint: { symbol: f.symbol.slice(0, -x.symbol.length - 1), factor: f.factor / xFactor, dim: divideDims(f.dim, xDim) } };
  return { hint: { symbol: `${f.symbol}/${xp}`, factor: f.factor / xFactor, dim: divideDims(f.dim, xDim) } };
}
