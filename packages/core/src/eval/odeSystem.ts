/**
 * More differential equations together, and unknown numbers in them (docs/03-jazyk.md, ch. 9.2):
 *
 *   solve (a(t), b(t)): a′ == -k_1·a + k_2·b, b′ == k_1·a - k_2·b in 0 s .. 60 s      A ⇌ B
 *       a(0 s) == 1 mol/l
 *       b(0 s) == 0 mol/l
 *
 *   solve w(x), P: E·I·w″ + P·w == 0 in 0 m .. L        the critical force
 *       w(0 m) == 0 m, w(L) == 0 m, w′(0 m) == 0.01
 *       guess P = 800 kN
 *
 * Each equation is taken as linear in the highest derivatives, which may mix (L_1·i_1′ + M·i_2′ == u): their values are
 * a small system at every point. Integrated with Dormand–Prince 5(4) in steps of controlled error (odeAdaptive.ts).
 * Conditions all at one point give the curves directly; otherwise the values at the start and the unknown numbers are
 * found by Newton's method on the conditions. An unknown number needs a condition of its own, and a guess: which mode of
 * a beam comes out depends on it.
 */

import { CalcError, diagnostic, fail, type Span } from '../diagnostics.js';
import type { Expr, Statement } from '../lang/ast.js';
import { divideDims, multiplyDims, powerDim, sameDim, type Dimension } from '../units/dimension.js';
import { baseUnitSymbol } from '../units/display.js';
import { quantity, type FunctionValue, type Quantity, type Value } from '../values/value.js';
import { asQuantity } from './coerce.js';
import type { EvalContext } from './evaluator.js';
import { conditionOf, ODE_STEPS, orderIn, primeName, type OdeInfo } from './ode.js';
import { adaptivePath, MAX_ADAPTIVE_STEPS, OdeStop, smallAtEnd, stepAlong, type Path } from './odeAdaptive.js';
import { withBareZero } from './zero.js';

type SolveStatement = Extract<Statement, { kind: 'solve' }>;
type Evaluate = (expr: Expr, ctx: EvalContext) => Value;

/** Errors of a point the curves reach without a value: the solution ends there or the steps were too long. */
const UNDEFINED_ON_THE_WAY: ReadonlySet<string> = new Set(['E-DIV-ZERO', 'E-DOMAIN', 'E-NOT-FINITE']);
const MAX_NEWTON = 40;

interface Curve {
  readonly name: string;
  readonly order: number;
  /** Where its value stands in the state; its derivatives follow. */
  readonly first: number;
  dim: Dimension | undefined;
}

interface Grid {
  readonly xs: readonly number[];
  readonly ys: readonly (readonly number[])[];
  /** The highest derivative of each curve at each point. */
  readonly ds: readonly (readonly number[])[];
  readonly left: number;
  /** Whether the step that reached each point, from the origin, was one of the method for stiff equations. */
  readonly implicit: readonly boolean[];
}

export interface OdeSystemResult {
  readonly values: ReadonlyMap<string, Value>;
  readonly info: OdeInfo;
}

export function solveOdeSystem(statement: SolveStatement, ctx: EvalContext, evaluate: Evaluate): OdeSystemResult {
  const ode = statement.ode!;
  const names = ode.functions ?? [statement.unknowns[0]!.name];
  const parameters = statement.unknowns.map((u) => u.name).filter((u) => !names.includes(u));
  const first = names[0]!;
  const variable = ode.variable;
  if (!statement.range) return fail('E-ODE-RANGE', statement.span, { name: first });
  const low = asQuantity(evaluate(statement.range.low, ctx), statement.range.low.span);
  const high = asQuantity(evaluate(statement.range.high, ctx), statement.range.high.span);
  if (!sameDim(low.dim, high.dim)) fail('E-UNIT-MISMATCH', statement.range.high.span, { operator: '..', left: baseUnitSymbol(low.dim), right: baseUnitSymbol(high.dim) });
  if (!(high.si > low.si)) fail('E-ODE-RANGE', statement.range.low.span, { name: first });
  const dimX = low.dim;
  const [a, b] = [low.si, high.si];

  // Which equations are differential, and the order of each curve.
  const reads = (e: { left: Expr; right: Expr }, name: string) => Math.max(orderIn(e.left, name), orderIn(e.right, name));
  const differential = statement.equations.filter((e) => names.some((name) => reads(e, name) > 0));
  const others = statement.equations.filter((e) => !differential.includes(e));
  let offset = 0;
  const curves: Curve[] = names.map((name) => {
    const order = Math.max(0, ...differential.map((e) => reads(e, name)));
    if (order === 0) fail('E-ODE-FORM', statement.span, { name });
    const curve: Curve = { name, order, first: offset, dim: undefined };
    offset += order;
    return curve;
  });
  const size = offset;
  if (differential.length !== curves.length) return fail('E-ODE-FORM', statement.span, { name: first });

  // The numbers sought: their guesses give their units.
  const guesses = parameters.map((name) => {
    const guess = statement.guesses.find((g) => g.name === name);
    if (!guess) return fail('E-ODE-GUESS', statement.span, { name });
    return asQuantity(evaluate(guess.value, ctx), guess.value.span);
  });

  // The conditions, and through them the units of the curves.
  const conditions = others.map((e) => {
    for (const curve of curves) {
      const c = conditionOf(e, curve.name);
      if (!c) continue;
      const at = asQuantity(evaluate(c.at, ctx), c.at.span);
      if (!sameDim(at.dim, dimX)) fail('E-UNIT-MISMATCH', c.at.span, { operator: '(', left: baseUnitSymbol(at.dim), right: baseUnitSymbol(dimX) });
      if (at.si < a - 1e-12 * (b - a) || at.si > b + 1e-12 * (b - a)) fail('E-ODE-POINT', c.at.span, { name: curve.name });
      const value = asQuantity(evaluate(c.value, ctx), c.value.span);
      const own = multiplyDims(value.dim, powerDim(dimX, c.order));
      if (!curve.dim) curve.dim = own;
      else if (!sameDim(curve.dim, own)) fail('E-UNIT-MISMATCH', e.span, { operator: '==', left: baseUnitSymbol(curve.dim), right: baseUnitSymbol(own) });
      return { curve, order: c.order, at: at.si, value: value.si };
    }
    return fail('E-ODE-CONDITION', e.span, { name: first });
  });
  if (conditions.length !== size + parameters.length || curves.some((c) => !c.dim)) {
    return fail('E-ODE-CONDITIONS', statement.span, { name: first, order: size + parameters.length, found: conditions.length });
  }
  const dimOf = (curve: Curve, k: number) => divideDims(curve.dim!, powerDim(dimX, k));

  // Written for the highest derivatives (a′ == …, b′ == …, each curve on the left of one equation, none of them on the
  // right): the right sides are their values, one evaluation of each a point.
  const own = curves.map((curve) =>
    differential.find((e) => e.left.kind === 'prime' && e.left.name === curve.name && !e.left.arg && e.left.order === curve.order && curves.every((d) => orderIn(e.right, d.name) < d.order)),
  );
  const explicit = own.every(Boolean) && new Set(own).size === curves.length;
  // The highest derivatives at x: each equation at zero and at one for each of them gives a small linear system.
  const highest = (x: number, y: readonly number[], p: readonly number[]): number[] => {
    const contextAt = (trial: readonly number[]): EvalContext => ({
      ...ctx,
      warnings: [],
      iterating: true,
      lookup: (asked: string, span: Span): Value => {
        if (asked === variable) return quantity(x, dimX);
        const q = parameters.indexOf(asked);
        if (q >= 0) return quantity(p[q]!, guesses[q]!.dim, guesses[q]!.hint ? { hint: guesses[q]!.hint! } : {});
        for (const [c, curve] of curves.entries()) {
          for (let k = 0; k <= curve.order; k++) {
            if (asked === primeName(curve.name, k)) return quantity(k < curve.order ? y[curve.first + k]! : trial[c]!, dimOf(curve, k));
          }
        }
        return ctx.lookup(asked, span);
      },
    });
    const zero = curves.map(() => 0);
    if (explicit) {
      const inner = contextAt(zero);
      const tops = own.map((e, c) => {
        const value = asQuantity(evaluate(e!.right, inner), e!.right.span);
        const [left, right] = withBareZero(quantity(0, dimOf(curves[c]!, curves[c]!.order)), value, e!.left, e!.right);
        if (!sameDim(left.dim, right.dim)) fail('E-UNIT-MISMATCH', e!.span, { operator: '==', left: baseUnitSymbol(left.dim), right: baseUnitSymbol(right.dim) });
        return right.si;
      });
      if (!tops.every(Number.isFinite)) fail('E-ODE-SINGULAR', statement.span, { name: first, at: where(x) });
      evaluated = true;
      return tops;
    }
    const residualsWith = (trial: readonly number[]): number[] => {
      const inner = contextAt(trial);
      return differential.map((e) => {
        const [left, right] = withBareZero(asQuantity(evaluate(e.left, inner), e.left.span), asQuantity(evaluate(e.right, inner), e.right.span), e.left, e.right);
        if (!sameDim(left.dim, right.dim)) fail('E-UNIT-MISMATCH', e.span, { operator: '==', left: baseUnitSymbol(left.dim), right: baseUnitSymbol(right.dim) });
        return left.si - right.si;
      });
    };
    const base = residualsWith(zero);
    const columns = curves.map((_, j) => {
      const r = residualsWith(zero.map((_, i) => (i === j ? 1 : 0)));
      return r.map((v, i) => v - base[i]!);
    });
    const matrix = base.map((_, i) => columns.map((column) => column[i]!));
    // Values past the range of numbers on the way (a stiff system run with too long a step) are no fault of the form
    // of the equations: the curves have no value there. Only at the very first point does no solution mean the form.
    const finite = base.every(Number.isFinite) && columns.every((column) => column.every(Number.isFinite));
    const solved = finite ? solveLinear(matrix, base.map((v) => -v)) : undefined;
    if (!solved) {
      if (!evaluated) fail('E-ODE-FORM', statement.span, { name: first });
      fail('E-ODE-SINGULAR', statement.span, { name: first, at: where(x) });
    }
    evaluated = true;
    return solved;
  };
  /** Whether the equations were solved for their highest derivatives once. */
  let evaluated = false;
  const where = (x: number) => `${variable} = ${Number(x.toPrecision(4))}`;

  // All conditions at one point, one for each state, and nothing sought: the curves go out from there both ways.
  const direct = parameters.length === 0 && conditions.every((c) => c.order < c.curve.order && Math.abs(c.at - conditions[0]!.at) <= 1e-12 * (b - a));
  const origin = direct ? Math.min(b, Math.max(a, conditions[0]!.at)) : a;
  // No step longer than the uniform grid of before: the curves between the points are interpolated from them.
  const hmax = (b - a) / ODE_STEPS;

  /** The slopes of the whole state at x, as the integration takes them. */
  const integrateSlope = (x: number, y: readonly number[], p: readonly number[]): number[] => {
    const top = highest(x, y, p);
    const slope = new Array<number>(size);
    curves.forEach((curve, c) => {
      for (let k = 0; k < curve.order - 1; k++) slope[curve.first + k] = y[curve.first + k + 1]!;
      slope[curve.first + curve.order - 1] = top[c]!;
    });
    return slope;
  };
  /** The highest derivative of each curve, from the slopes of the state. */
  const tops = (k: readonly number[]) => curves.map((curve) => k[curve.first + curve.order - 1]!);
  // A point without a value on the way (once the form of the equations is known good): a shorter step, or the end.
  const undefinedHere = (err: unknown) => evaluated && err instanceof CalcError && (UNDEFINED_ON_THE_WAY.has(err.diagnostic.code) || err.diagnostic.code === 'E-ODE-SINGULAR');
  const singular = (x: number): never => fail('E-ODE-SINGULAR', statement.span, { name: first, at: where(x) });

  /** Steps tried for the curves, both ways from the origin. */
  const budget = { used: 0 };
  /** The curves from the state at the origin in steps of controlled error: the grid of points they pick. */
  const adaptive = (start: readonly number[], p: readonly number[]): Grid => {
    budget.used = 0;
    const f = (x: number, y: readonly number[]) => integrateSlope(x, y, p);
    const run = (to: number): Path => {
      try {
        return adaptivePath(f, origin, start, to, hmax, budget, undefinedHere);
      } catch (err) {
        if (!(err instanceof OdeStop)) throw err;
        // The steps shrank to nothing: the curves end there (a pole). No steps left, even for the method for stiff
        // equations where it took over: too stiff even for it, or swinging faster than any step can follow.
        if (err.reason === 'undefined') singular(err.x);
        return fail(err.path.implicit.at(-1) ? 'E-ODE-STIFF' : 'E-ODE-STEPS', statement.span, { name: first, at: where(err.x), steps: MAX_ADAPTIVE_STEPS });
      }
    };
    const forward = origin < b ? run(b) : undefined;
    const backward = origin > a ? run(a) : undefined;
    const begin = (forward ?? backward)!;
    const xs = [...(backward ? backward.xs.slice(1).reverse() : []), origin, ...(forward ? forward.xs.slice(1) : [])];
    const ys = [...(backward ? backward.ys.slice(1).reverse() : []), [...start], ...(forward ? forward.ys.slice(1) : [])];
    const ks = [...(backward ? backward.ks.slice(1).reverse() : []), begin.ks[0]!, ...(forward ? forward.ks.slice(1) : [])];
    const implicit = [...(backward ? backward.implicit.slice(1).reverse() : []), false, ...(forward ? forward.implicit.slice(1) : [])];
    return { xs, ys, ds: ks.map(tops), left: backward ? backward.xs.length - 1 : 0, implicit };
  };
  /** The curves along the points of a grid given (Newton's method needs the same points for every trial). */
  const integrate = (mesh: Grid, start: readonly number[], p: readonly number[]): Grid => {
    const { xs, left, implicit } = mesh;
    const steps = xs.length - 1;
    const ys = new Array<number[]>(steps + 1);
    const ds = new Array<number[]>(steps + 1);
    const f = (x: number, y: readonly number[]) => integrateSlope(x, y, p);
    const guarded = <T>(x: number, run: () => T): T => {
      try {
        return run();
      } catch (err) {
        if (undefinedHere(err)) singular(x);
        throw err;
      }
    };
    const go = (from: number, to: number, k1: readonly number[]): number[] => {
      const x = xs[from]!;
      ds[from] = tops(k1);
      const next = guarded(x, () => stepAlong(f, x, ys[from]!, xs[to]! - x, k1, implicit[to]!));
      if (!next || !next.y.every(Number.isFinite) || !next.k7.every(Number.isFinite)) return singular(x);
      ys[to] = next.y;
      return next.k7;
    };
    ys[left] = [...start];
    let k = guarded(xs[left]!, () => f(xs[left]!, start));
    const atOrigin = k;
    for (let i = left; i < steps; i++) k = go(i, i + 1, k);
    ds[steps] = tops(k);
    k = atOrigin;
    for (let i = left; i > 0; i--) k = go(i, i - 1, k);
    ds[0] = tops(k);
    return { xs, ys, ds, left, implicit };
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
  /** The k-th derivative of a curve at x: cubic Hermite between the grid points, the highest one linear. */
  const at = (grid: Grid, curve: Curve, c: number, k: number, x: number): number => {
    const i = locate(grid, x);
    const h = grid.xs[i + 1]! - grid.xs[i]!;
    const t = (x - grid.xs[i]!) / h;
    if (k >= curve.order) return grid.ds[i]![c]! * (1 - t) + grid.ds[i + 1]![c]! * t;
    const value = (j: number) => grid.ys[j]![curve.first + k]!;
    const slope = (j: number) => (k + 1 < curve.order ? grid.ys[j]![curve.first + k + 1]! : grid.ds[j]![c]!);
    const [t2, t3] = [t * t, t * t * t];
    return (2 * t3 - 3 * t2 + 1) * value(i) + (t3 - 2 * t2 + t) * h * slope(i) + (-2 * t3 + 3 * t2) * value(i + 1) + (t3 - t2) * h * slope(i + 1);
  };

  // What the conditions say at the origin; the rest from zero, the numbers from their guesses.
  const startState = new Array<number>(size).fill(0);
  for (const c of conditions) if (c.order < c.curve.order && Math.abs(c.at - origin) <= 1e-12 * (b - a)) startState[c.curve.first + c.order] = c.value;
  const startValues = [...startState, ...guesses.map((g) => g.si)];

  const residuals = (mesh: Grid, values: readonly number[]) => {
    const grid = integrate(mesh, values.slice(0, size), values.slice(size));
    return { grid, r: conditions.map((c) => at(grid, c.curve, curves.indexOf(c.curve), c.order, c.at) - c.value) };
  };

  /** Newton's method on the conditions, on one grid: the open values at the start and the numbers sought. */
  const solveOn = (mesh: Grid, from: readonly number[]): { grid: Grid; values: number[] } => {
    let values = [...from];
    let current = residuals(mesh, values);
    const scales = conditions.map((c) => {
      const curve = c.curve;
      let big = Math.abs(c.value);
      for (const y of current.grid.ys) big = Math.max(big, Math.abs(y[curve.first + Math.min(c.order, curve.order - 1)]!));
      return big || 1;
    });
    for (let iteration = 0; iteration < MAX_NEWTON; iteration++) {
      const holds = current.r.every((r, i) => Math.abs(r) <= 1e-9 * scales[i]!);
      if (holds && iteration > 0) return { grid: current.grid, values };
      const before = current.r;
      const columns = values.map((p, j) => {
        const step = 1e-4 * Math.max(Math.abs(p), Math.abs(startValues[j]!) * 1e-2, 1e-6);
        const moved = [...values];
        moved[j] = p + step;
        return residuals(mesh, moved).r.map((v, i) => (v - before[i]!) / step);
      });
      const matrix = before.map((_, i) => values.map((__, j) => columns[j]![i]!));
      const delta = solveLinear(matrix, before.map((v) => -v));
      if (!delta) {
        if (holds) return { grid: current.grid, values };
        return fail('E-ODE-CONDITIONS', statement.span, { name: first, order: size + parameters.length, found: conditions.length });
      }
      // A step that makes things worse is cut, as a shot too far may leave where the equation has a value.
      let damping = 1;
      const norm = (r: readonly number[]) => Math.hypot(...r.map((v, i) => v / scales[i]!));
      for (;;) {
        const trial = values.map((v, j) => v + damping * delta[j]!);
        try {
          const next = residuals(mesh, trial);
          if (damping < 1 / 64 || norm(next.r) < norm(before) * 1.5 || iteration === 0) {
            values = trial;
            current = next;
            break;
          }
        } catch (err) {
          if (!(err instanceof CalcError) || damping < 1 / 64) throw err;
        }
        damping /= 2;
      }
    }
    if (current.r.every((r, i) => Math.abs(r) <= 1e-7 * scales[i]!)) return { grid: current.grid, values };
    return fail('E-SOLVE-NO-CONVERGENCE', statement.span, {});
  };

  // Conditions at one point: the curves directly. Otherwise Newton's method twice: on the grid the error control picks
  // for the first values, then on the one it picks for the values found.
  const startGrid = (values: readonly number[]) => adaptive(values.slice(0, size), values.slice(size));
  let solved: { grid: Grid; values: number[] };
  if (direct) solved = { grid: startGrid(startValues), values: [...startValues] };
  else {
    const coarse = solveOn(startGrid(startValues), startValues);
    solved = solveOn(startGrid(coarse.values), coarse.values);
  }
  const steps = solved.grid.xs.length - 1;

  const values = new Map<string, Value>();
  const grid = solved.grid;
  const inside = (q: Value, span: Span, name: string): number => {
    const x = asQuantity(q, span);
    if (!sameDim(x.dim, dimX)) fail('E-UNIT-MISMATCH', span, { operator: '(', left: baseUnitSymbol(x.dim), right: baseUnitSymbol(dimX) });
    const slack = 1e-9 * (b - a);
    if (x.si < a - slack || x.si > b + slack) fail('E-DOMAIN', span, { function: name });
    return Math.min(b, Math.max(a, x.si));
  };
  curves.forEach((curve, c) => {
    const fn: FunctionValue = {
      type: 'function',
      name: curve.name,
      params: [variable],
      body: { kind: 'variable', name: variable, span: statement.span },
      captured: new Map(),
      native: (args, span) => quantity(at(grid, curve, c, 0, inside(args[0]!, span, curve.name)), curve.dim!),
      derivative: (order, arg, span) => {
        if (order > curve.order) fail('E-ODE-ORDER', span, { name: curve.name, order: curve.order });
        return quantity(at(grid, curve, c, order, inside(arg, span, curve.name)), dimOf(curve, order));
      },
    };
    values.set(curve.name, fn);
  });
  parameters.forEach((name, i) => {
    const guess = guesses[i] as Quantity;
    values.set(name, quantity(solved.values[size + i]!, guess.dim, guess.hint ? { hint: guess.hint } : {}));
  });
  // Curves that have died away far below what they were solved to (Robertson's A at t = 10¹¹): their last digits are the solver's.
  const small = smallAtEnd(grid.xs, grid.ys, curves.map((c) => c.first), grid.implicit);
  for (const j of small) ctx.warnings.push(diagnostic('W-ODE-SMALL', statement.span, { name: curves.find((c) => c.first === j)!.name }));
  return { values, info: { order: Math.max(...curves.map((c) => c.order)), low, high, steps } };
}


function solveLinear(matrix: readonly (readonly number[])[], rhs: readonly number[]): number[] | undefined {
  const n = rhs.length;
  const m = matrix.map((row, i) => [...row, rhs[i]!]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(m[r]![col]!) > Math.abs(m[pivot]![col]!)) pivot = r;
    const big = Math.max(...m.map((row) => Math.abs(row[col]!)));
    if (big === 0 || !(Math.abs(m[pivot]![col]!) > 1e-14 * big)) return undefined;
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
