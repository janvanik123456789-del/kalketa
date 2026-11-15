/**
 * Differential equations with their conditions (docs/03-jazyk.md, ch. 9.2):
 *
 *   solve w(x): E·I·w″ == −M(x) in 0 m .. L
 *       w(0 m) == 0 m
 *       w(L) == 0 m
 *
 * An equation of order n in the unknown function (w′, w″, w‴, w⁗) and n
 * conditions on the function or its derivatives anywhere in the interval
 * (a support: w = 0; a fixed end: w = 0 and w′ = 0). The equation is solved
 * for its highest derivative (it is taken as linear in it), then integrated
 * with Dormand–Prince 5(4) in steps of controlled error (odeAdaptive.ts),
 * none longer than 1/200 of the interval. Conditions all at one point give the
 * curve directly, going out from that point both ways; otherwise the values
 * at the start that the conditions leave open are found by shooting: Newton's
 * method on the conditions, which for a linear equation (a beam) is exact in
 * one step, on the points the error control picked.
 * The result is a function: w(x) and its derivatives w′(x), w″(x) … between
 * the grid points by cubic Hermite interpolation.
 */

import { CalcError, diagnostic, fail, type Span } from '../diagnostics.js';
import type { Equation, Expr, Statement } from '../lang/ast.js';
import { divideDims, multiplyDims, powerDim, sameDim, type Dimension } from '../units/dimension.js';
import { baseUnitSymbol, toDisplay } from '../units/display.js';
import { quantity, type FunctionValue, type Quantity, type Value } from '../values/value.js';
import { asQuantity } from './coerce.js';
import type { EvalContext } from './evaluator.js';
import { withBareZero } from './zero.js';
import { adaptivePath, MAX_ADAPTIVE_STEPS, OdeStop, smallAtEnd, stepAlong, type Path } from './odeAdaptive.js';

type SolveStatement = Extract<Statement, { kind: 'solve' }>;
type Evaluate = (expr: Expr, ctx: EvalContext) => Value;

/** The interval over the longest step: no step is longer than the uniform grid of 200 steps used before. */
export const ODE_STEPS = 200;
const MAX_NEWTON = 25;
/** What says that the curve reached a point without a value. */
const UNDEFINED_ON_THE_WAY: ReadonlySet<string> = new Set(['E-DIV-ZERO', 'E-DOMAIN', 'E-NOT-FINITE']);

/** The solution on one grid: the curve, the values it set out with, and how the conditions answer to those. */
interface Solved {
  readonly grid: Grid;
  readonly values: number[];
  readonly sensitivity?: number[][];
}

/** A curve along a grid; `left` is the index of the point it set out from. */
interface Grid {
  readonly left: number;
  readonly xs: readonly number[];
  readonly ys: readonly (readonly number[])[];
  readonly ds: readonly number[];
  /** Whether the step that reached each point, from the origin, was one of the method for stiff equations. */
  readonly implicit: readonly boolean[];
}

/** The name under which the equation reads the k-th derivative of the unknown: w″ -> w″ (w and k primes). */
export function primeName(name: string, order: number): string {
  return name + '′'.repeat(order);
}

/** What the print says about a solution: its order, interval and steps. */
export interface OdeInfo {
  readonly order: number;
  readonly low: Quantity;
  readonly high: Quantity;
  readonly steps: number;
}

interface Condition {
  readonly order: number;
  readonly at: number;
  readonly value: number;
  readonly span: Span;
}

/** The highest derivative of `name` an expression reads (0: none). */
export function orderIn(expr: Expr, name: string): number {
  let order = 0;
  const walk = (node: unknown) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!node || typeof node !== 'object') return;
    const e = node as { kind?: string; name?: string; order?: number; arg?: unknown };
    if (e.kind === 'prime' && e.name === name && e.arg === undefined) order = Math.max(order, e.order ?? 0);
    for (const [key, value] of Object.entries(node)) if (key !== 'span') walk(value);
  };
  walk(expr);
  return order;
}

/** A condition: w(a) == v or w′(a) == v (either side), at a point; its order and both sides. */
export function conditionOf(equation: Equation, name: string): { order: number; at: Expr; value: Expr } | undefined {
  const point = (e: Expr): { order: number; at: Expr } | undefined => {
    if (e.kind === 'call' && e.name === name && e.args.length === 1 && e.named.length === 0) return { order: 0, at: e.args[0]! };
    if (e.kind === 'prime' && e.name === name && e.arg) return { order: e.order, at: e.arg };
    return undefined;
  };
  const left = point(equation.left);
  if (left) return { ...left, value: equation.right };
  const right = point(equation.right);
  if (right) return { ...right, value: equation.left };
  return undefined;
}

export function solveOde(statement: SolveStatement, ctx: EvalContext, evaluate: Evaluate): { fn: FunctionValue; info: OdeInfo } {
  const name = statement.unknowns[0]!.name;
  const variable = statement.ode!.variable;
  if (!statement.range) return fail('E-ODE-RANGE', statement.span, { name });
  const low = asQuantity(evaluate(statement.range.low, ctx), statement.range.low.span);
  const high = asQuantity(evaluate(statement.range.high, ctx), statement.range.high.span);
  if (!sameDim(low.dim, high.dim)) fail('E-UNIT-MISMATCH', statement.range.high.span, { operator: '..', left: baseUnitSymbol(low.dim), right: baseUnitSymbol(high.dim) });
  if (!(high.si > low.si)) fail('E-ODE-RANGE', statement.range.low.span, { name });
  const dimX = low.dim;

  // The equation is the one that reads a derivative; the others are its conditions.
  const equations = statement.equations.map((e) => ({ e, order: Math.max(orderIn(e.left, name), orderIn(e.right, name)) }));
  const differential = equations.filter((x) => x.order > 0);
  if (differential.length !== 1) return fail('E-ODE-FORM', statement.span, { name });
  const { e: equation, order: n } = differential[0]!;
  const raw = equations.filter((x) => x.order === 0).map((x) => ({ x, c: conditionOf(x.e, name) }));
  const wrong = raw.find((r) => !r.c);
  if (wrong) return fail('E-ODE-CONDITION', wrong.x.e.span, { name });
  if (raw.length !== n) return fail('E-ODE-CONDITIONS', statement.span, { name, order: n, found: raw.length });

  // The dimension of the unknown from its conditions: w(0) = 0 m gives metres, w′(0) = 0 a ratio to x.
  let dimW: Dimension | undefined;
  const conditions: Condition[] = raw.map(({ x, c }) => {
    const at = asQuantity(evaluate(c!.at, ctx), c!.at.span);
    if (!sameDim(at.dim, dimX)) fail('E-UNIT-MISMATCH', c!.at.span, { operator: '(', left: baseUnitSymbol(at.dim), right: baseUnitSymbol(dimX) });
    if (at.si < low.si - 1e-12 * (high.si - low.si) || at.si > high.si + 1e-12 * (high.si - low.si)) fail('E-ODE-POINT', c!.at.span, { name });
    const value = asQuantity(evaluate(c!.value, ctx), c!.value.span);
    const own = multiplyDims(value.dim, powerDim(dimX, c!.order));
    if (!dimW) dimW = own;
    else if (!sameDim(dimW, own)) fail('E-UNIT-MISMATCH', x.e.span, { operator: '==', left: baseUnitSymbol(dimW), right: baseUnitSymbol(own) });
    return { order: c!.order, at: at.si, value: value.si, span: x.e.span };
  });
  const dimOf = (k: number) => divideDims(dimW!, powerDim(dimX, k));

  // The highest derivative from the equation, at x with the lower ones y[0..n-1]: the equation is taken
  // as linear in it, its value where left − right is zero (two trials: 0 and 1).
  // The factor of the highest derivative depends on x alone in a linear equation (E·I(x)·w″): the
  // runs of the shooting after the first take it from there, one evaluation less a point; the last
  // run works it out afresh and checks it (an equation where it does not hold goes on without it).
  const factors = new Map<number, number>();
  let reuse = false;
  let mismatch = false;
  let evaluated = false;
  // Written for its highest derivative (w″ == −M(x)/(E·I), y′ == …): the right side is its value, one evaluation a point.
  const explicit = equation.left.kind === 'prime' && equation.left.name === name && !equation.left.arg && equation.left.order === n && orderIn(equation.right, name) < n;
  const highest = (x: number, y: readonly number[]): number => {
    const contextAt = (trial: number): EvalContext => ({
      ...ctx,
      warnings: [],
      lookup: (asked: string, span: Span): Value => {
        if (asked === variable) return quantity(x, dimX);
        for (let k = 0; k <= n; k++) if (asked === primeName(name, k)) return quantity(k < n ? y[k]! : trial, dimOf(k));
        return ctx.lookup(asked, span);
      },
    });
    if (explicit) {
      const value = asQuantity(evaluate(equation.right, contextAt(0)), equation.right.span);
      const [left, right] = withBareZero(quantity(0, dimOf(n)), value, equation.left, equation.right);
      if (!sameDim(left.dim, right.dim)) fail('E-UNIT-MISMATCH', equation.span, { operator: '==', left: baseUnitSymbol(left.dim), right: baseUnitSymbol(right.dim) });
      evaluated = true;
      return right.si;
    }
    const at = (trial: number): Quantity => {
      const inner = contextAt(trial);
      // "m·w″ + k·w == 0": a zero written without a unit is one of the other side's.
      const [left, right] = withBareZero(asQuantity(evaluate(equation.left, inner), equation.left.span), asQuantity(evaluate(equation.right, inner), equation.right.span), equation.left, equation.right);
      if (!sameDim(left.dim, right.dim)) fail('E-UNIT-MISMATCH', equation.span, { operator: '==', left: baseUnitSymbol(left.dim), right: baseUnitSymbol(right.dim) });
      return quantity(left.si - right.si, left.dim);
    };
    const g0 = at(0).si;
    const known = factors.get(x);
    if (reuse && known !== undefined) return -g0 / known;
    const factor = at(1).si - g0;
    // At the first point the equation does not read its highest derivative at all; later the curve reached a point
    // where its factor vanishes ((y − 1)²·y′ at y = 1).
    if (factor === 0) fail(evaluated ? 'E-DIV-ZERO' : 'E-ODE-FORM', equation.span, evaluated ? {} : { name });
    evaluated = true;
    if (known !== undefined && Math.abs(known - factor) > 1e-9 * Math.abs(factor)) mismatch = true;
    factors.set(x, factor);
    return -g0 / factor;
  };

  const a = low.si;
  const b = high.si;
  // All conditions at one point, one for each lower derivative: nothing to search for, the curve goes out from
  // that point both ways. Otherwise (w(0) and w(L)) it goes from the start, the open values found by shooting.
  const atOnePoint = new Set(conditions.map((c) => c.order)).size === n && conditions.every((c) => c.order < n && Math.abs(c.at - conditions[0]!.at) <= 1e-12 * (b - a));
  const origin = atOnePoint ? Math.min(b, Math.max(a, conditions[0]!.at)) : a;
  // No step longer than the uniform grid of before: the curve between the points is interpolated from them.
  const hmax = (b - a) / ODE_STEPS;

  const where = (x: number): string => {
    const shown = toDisplay(quantity(x, dimX, low.hint ? { hint: low.hint } : {}), ctx.registry);
    return `${variable} = ${Number(shown.value.toPrecision(4))}${shown.unit ? ` ${shown.unit}` : ''}`;
  };
  const f = (x: number, y: readonly number[]): number[] => [...y.slice(1), highest(x, y)];
  const undefinedHere = (err: unknown) => err instanceof CalcError && UNDEFINED_ON_THE_WAY.has(err.diagnostic.code);
  const singular = (x: number): never => fail('E-ODE-SINGULAR', equation.span, { name, at: where(x) });
  /** The slope at a point of a fixed grid; a point without a value says where, not only what. */
  const slopeAt = (x: number, y: readonly number[]): number[] => {
    try {
      return f(x, y);
    } catch (err) {
      if (undefinedHere(err)) singular(x);
      throw err;
    }
  };

  /** Steps tried for one curve, both ways from the origin. */
  const budget = { used: 0 };
  /** The curve from the values at the origin in steps of controlled error: the grid of points it picks. */
  const adaptive = (values: readonly number[]): Grid => {
    factors.clear();
    reuse = false;
    mismatch = false;
    budget.used = 0;
    const run = (to: number): Path => {
      try {
        return adaptivePath(f, origin, values, to, hmax, budget, undefinedHere);
      } catch (err) {
        if (!(err instanceof OdeStop)) throw err;
        // The steps shrank to nothing: the solution ends there (a pole, √h at h = 0, a division by zero).
        if (err.reason === 'undefined') singular(err.x);
        // No steps left, even for the method for stiff equations where it took over: a curve swinging faster than any
        // step can follow, or one too stiff even for it.
        return fail(err.path.implicit.at(-1) ? 'E-ODE-STIFF' : 'E-ODE-STEPS', equation.span, { name, at: where(err.x), steps: MAX_ADAPTIVE_STEPS });
      }
    };
    const forward = origin < b ? run(b) : undefined;
    const backward = origin > a ? run(a) : undefined;
    const start = (forward ?? backward)!;
    const xs = [...(backward ? backward.xs.slice(1).reverse() : []), origin, ...(forward ? forward.xs.slice(1) : [])];
    const ys = [...(backward ? backward.ys.slice(1).reverse() : []), [...values], ...(forward ? forward.ys.slice(1) : [])];
    const ks = [...(backward ? backward.ks.slice(1).reverse() : []), start.ks[0]!, ...(forward ? forward.ks.slice(1) : [])];
    const implicit = [...(backward ? backward.implicit.slice(1).reverse() : []), false, ...(forward ? forward.implicit.slice(1) : [])];
    return { left: backward ? backward.xs.length - 1 : 0, xs, ys, ds: ks.map((k) => k[n - 1]!), implicit };
  };
  /** The curve along the points of a grid given (the shooting needs the same points for every trial). */
  const integrate = (mesh: Grid, values: readonly number[]): Grid => {
    const { xs, left, implicit } = mesh;
    const steps = xs.length - 1;
    const ys = new Array<number[]>(steps + 1);
    const ds = new Array<number>(steps + 1);
    ys[left] = [...values];
    const go = (from: number, to: number, k1: readonly number[]): number[] => {
      const x = xs[from]!;
      ds[from] = k1[n - 1]!;
      let next: { y: number[]; k7: number[] } | undefined;
      try {
        next = stepAlong(f, x, ys[from]!, xs[to]! - x, k1, implicit[to]!);
      } catch (err) {
        if (undefinedHere(err)) singular(x);
        throw err;
      }
      if (!next || !next.y.every(Number.isFinite) || !next.k7.every(Number.isFinite)) return singular(x);
      ys[to] = next.y;
      return next.k7;
    };
    let k = slopeAt(xs[left]!, values);
    const atOrigin = k;
    for (let i = left; i < steps; i++) k = go(i, i + 1, k);
    ds[steps] = k[n - 1]!;
    k = atOrigin;
    for (let i = left; i > 0; i--) k = go(i, i - 1, k);
    ds[0] = k[n - 1]!;
    return { left, xs, ys, ds, implicit };
  };
  /** The step of a grid that holds x. */
  const locate = (grid: Grid, x: number): number => {
    let [lo, hi] = [0, grid.xs.length - 1];
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (grid.xs[mid]! <= x) lo = mid;
      else hi = mid;
    }
    return Math.min(lo, grid.xs.length - 2);
  };
  /** The k-th derivative at x between the grid points: cubic Hermite from it and the next one. */
  const sample = (grid: Grid, k: number, x: number): number => {
    const i = locate(grid, x);
    const h = grid.xs[i + 1]! - grid.xs[i]!;
    const t = (x - grid.xs[i]!) / h;
    const value = (j: number) => grid.ys[j]![k]!;
    const slope = (j: number) => (k + 1 < n ? grid.ys[j]![k + 1]! : grid.ds[j]!);
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * value(i) + (t3 - 2 * t2 + t) * h * slope(i) + (-2 * t3 + 3 * t2) * value(i + 1) + (t3 - t2) * h * slope(i + 1);
  };
  const derivativeAt = (grid: Grid, k: number, x: number): number => {
    if (k < n) return sample(grid, k, x);
    // The highest derivative itself: between its values at the grid points.
    const i = locate(grid, x);
    const t = (x - grid.xs[i]!) / (grid.xs[i + 1]! - grid.xs[i]!);
    return grid.ds[i]! * (1 - t) + grid.ds[i + 1]! * t;
  };

  /** Shooting on one grid: the values at the start that make every condition hold. */
  const shoot = (mesh: Grid, from: readonly number[], known?: number[][]): Solved => {
    factors.clear();
    reuse = false;
    mismatch = false;
    const residuals = (values: readonly number[]) => {
      const grid = integrate(mesh, values);
      return { grid, r: conditions.map((c) => derivativeAt(grid, c.order, c.at) - c.value) };
    };
    let values = [...from];
    let current = residuals(values);
    reuse = true;
    const scale = (grid: Grid) => Math.max(1e-300, ...conditions.map((c) => Math.abs(c.value)), ...grid.ys.map((y) => Math.abs(y[0]!)));
    let converged = false;
    let sensitivity: number[][] | undefined;
    for (let iteration = 0; iteration < MAX_NEWTON; iteration++) {
      const size = scale(current.grid);
      const holds = current.r.every((r) => Math.abs(r) <= 1e-9 * size);
      // Values taken over from a coarser grid hold within this tolerance, yet not as well as this grid can: one step always.
      if (holds && iteration > 0) {
        converged = true;
        break;
      }
      // On a finer grid the coarser one's sensitivities still point the way: the first step needs no new runs.
      const matrix = known && iteration === 0 ? known : sensitivities(values, current.r, residuals);
      sensitivity = matrix;
      const delta = solveLinear(matrix, current.r.map((v) => -v));
      if (!delta && holds) {
        converged = true;
        break;
      }
      if (!delta) return fail('E-ODE-CONDITIONS', statement.span, { name, order: n, found: conditions.length });
      values = values.map((p, j) => p + delta[j]!);
      // The run that gives the solution works its factors out afresh.
      reuse = false;
      current = residuals(values);
      if (mismatch) factors.clear();
      reuse = !mismatch;
    }
    if (!converged) {
      const size = scale(current.grid);
      if (!current.r.every((r) => Math.abs(r) <= 1e-7 * size)) fail('E-SOLVE-NO-CONVERGENCE', statement.span, {});
    }
    return { grid: current.grid, values, ...(sensitivity ? { sensitivity } : {}) };
  };
  /**
   * The curve: from the conditions directly when they say all at one point. Otherwise shooting twice: on the grid the
   * error control picks for the first values, then on the one it picks for the values found (a beam: the same).
   */
  const solveOn = (from: readonly number[]): Solved => {
    const first = adaptive(from);
    if (atOnePoint) return { grid: first, values: [...from] };
    const coarse = shoot(first, from);
    return shoot(adaptive(coarse.values), coarse.values, coarse.sensitivity);
  };

  // Where to begin: what the conditions say at the origin; a slope from two values of the function (w(0), w(L));
  // what they leave open from zero, which may be a point without a value (u′ == 1/u): then other values.
  const first = new Array<number>(n).fill(0);
  const open = first.map((_, k) => k);
  for (const c of conditions) {
    if (c.order < n && Math.abs(c.at - origin) <= 1e-12 * (b - a)) {
      first[c.order] = c.value;
      open.splice(open.indexOf(c.order), 1);
    }
  }
  const across = conditions.find((c) => c.order === 0 && Math.abs(c.at - origin) > 1e-12 * (b - a));
  if (n > 1 && across && !open.includes(0) && open.includes(1)) first[1] = (across.value - first[0]!) / (across.at - origin);
  const solveFirst = (): Solved => {
    for (const factor of [0, 1, -1, 0.1, -0.1, 10]) {
      try {
        return solveOn(first.map((v, k) => (factor !== 0 && open.includes(k) ? v + factor : v)));
      } catch (err) {
        if (!(err instanceof CalcError) || err.diagnostic.code !== 'E-ODE-SINGULAR' || open.length === 0) throw err;
      }
    }
    return solveOn(first.map((v, k) => (open.includes(k) ? v - 10 : v)));
  };
  const { grid } = solveFirst();
  const steps = grid.xs.length - 1;
  const inside = (q: Value, span: Span): number => {
    const x = asQuantity(q, span);
    if (!sameDim(x.dim, dimX)) fail('E-UNIT-MISMATCH', span, { operator: '(', left: baseUnitSymbol(x.dim), right: baseUnitSymbol(dimX) });
    const slack = 1e-9 * (b - a);
    if (x.si < a - slack || x.si > b + slack) fail('E-DOMAIN', span, { function: name });
    return Math.min(b, Math.max(a, x.si));
  };
  const fn: FunctionValue = {
    type: 'function',
    name,
    params: [variable],
    body: { kind: 'variable', name: variable, span: statement.span },
    captured: new Map(),
    native: (args, span) => quantity(sample(grid, 0, inside(args[0]!, span)), dimW!),
    derivative: (order, arg, span) => {
      if (order > n) fail('E-ODE-ORDER', span, { name, order: n });
      return quantity(derivativeAt(grid, order, inside(arg, span)), dimOf(order));
    },
  };
  // A curve that has died away far below what it was solved to: its last digits are the solver's.
  if (smallAtEnd(grid.xs, grid.ys, [0], grid.implicit).length > 0) ctx.warnings.push(diagnostic('W-ODE-SMALL', equation.span, { name }));
  return { fn, info: { order: n, low, high, steps } };
}

/** J[i][j] = ∂r_i/∂p_j: how each condition answers to each value at the start. */
function sensitivities(values: readonly number[], at: readonly number[], residuals: (values: readonly number[]) => { r: number[] }): number[][] {
  const columns = values.map((p, j) => {
    const step = 1e-3 * Math.max(Math.abs(p), 1e-6);
    const moved = [...values];
    moved[j] = p + step;
    return residuals(moved).r.map((v, i) => (v - at[i]!) / step);
  });
  return at.map((_, i) => values.map((__, j) => columns[j]![i]!));
}

/** Gaussian elimination with partial pivoting; undefined when the matrix is singular. */
function solveLinear(matrix: number[][], rhs: number[]): number[] | undefined {
  const n = rhs.length;
  const m = matrix.map((row, i) => [...row, rhs[i]!]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(m[r]![col]!) > Math.abs(m[pivot]![col]!)) pivot = r;
    const size = Math.max(...m.map((row) => Math.abs(row[col]!)));
    if (!(Math.abs(m[pivot]![col]!) > 1e-14 * size) || size === 0) return undefined;
    [m[col], m[pivot]] = [m[pivot]!, m[col]!];
    const top = m[col]!;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const row = m[r]!;
      const factor = row[col]! / top[col]!;
      for (let c = col; c <= n; c++) row[c] = row[c]! - factor * top[c]!;
    }
  }
  return m.map((row, i) => row[n]! / row[i]!);
}

