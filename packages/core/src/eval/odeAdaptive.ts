/**
 * The integrator of differential equations: the explicit Runge–Kutta pair of Dormand and Prince, 5(4), with control of
 * the error of every step (Hairer, Nørsett & Wanner, Solving ODE I, II.4–5). A step whose estimated error is past the
 * tolerance is tried again shorter; a step well within it lets the next one be longer. Steps are never longer than
 * the caller says (the grid of a curve shown and interpolated stays as fine as the uniform grid used before), and
 * shorter where the curve asks for it: a jump of the load, a fast swing, a curve that bends sharply.
 *
 * A point without a value on the way (√h below zero, a division by zero) or a number that is no longer finite makes
 * the step shorter too; where the steps shrink to nothing, the solution itself ends there. Where the steps are held
 * short by stability rather than by accuracy, the equation is stiff: the Rosenbrock method takes over from there.
 */

import { eigenvalues, type C } from '../functions/general.js';

export type Slope = (x: number, y: readonly number[]) => number[];

/** Relative tolerance of a step, against the largest value each component has had so far. */
export const ODE_RTOL = 1e-10;
/** Steps (tried) for the whole interval, both ways from its origin: past this, the integration stops. */
export const MAX_ADAPTIVE_STEPS = 50_000;
/** Where the explicit method stops being stable on the negative real axis, about h·|λ| = 3.3; steps held near it. */
const STIFF_RATIO = 1.5;

// The coefficients of Dormand–Prince 5(4) (DOPRI5).
const C2 = 1 / 5;
const C3 = 3 / 10;
const C4 = 4 / 5;
const C5 = 8 / 9;
const A21 = 1 / 5;
const [A31, A32] = [3 / 40, 9 / 40];
const [A41, A42, A43] = [44 / 45, -56 / 15, 32 / 9];
const [A51, A52, A53, A54] = [19372 / 6561, -25360 / 2187, 64448 / 6561, -212 / 729];
const [A61, A62, A63, A64, A65] = [9017 / 3168, -355 / 33, 46732 / 5247, 49 / 176, -5103 / 18656];
const [B1, B3, B4, B5, B6] = [35 / 384, 500 / 1113, 125 / 192, -2187 / 6784, 11 / 84];
// The fifth order solution less the fourth: the estimate of the error of a step.
const [E1, E3, E4, E5, E6, E7] = [71 / 57600, -71 / 16695, 71 / 1920, -17253 / 339200, 22 / 525, -1 / 40];

/** One step of DOPRI5 from (x, y) with the slope k1 there: the new state, its slope (the next k1) and the error. */
export function dopriStep(f: Slope, x: number, y: readonly number[], h: number, k1: readonly number[]): { y: number[]; k7: number[]; error: number[] } {
  const at = (weights: readonly (readonly [number, readonly number[]])[]) => y.map((v, j) => v + h * weights.reduce((s, [w, k]) => s + w * k[j]!, 0));
  const k2 = f(x + C2 * h, at([[A21, k1]]));
  const k3 = f(x + C3 * h, at([[A31, k1], [A32, k2]]));
  const k4 = f(x + C4 * h, at([[A41, k1], [A42, k2], [A43, k3]]));
  const k5 = f(x + C5 * h, at([[A51, k1], [A52, k2], [A53, k3], [A54, k4]]));
  const k6 = f(x + h, at([[A61, k1], [A62, k2], [A63, k3], [A64, k4], [A65, k5]]));
  const next = at([[B1, k1], [B3, k3], [B4, k4], [B5, k5], [B6, k6]]);
  const k7 = f(x + h, next);
  const error = y.map((_, j) => h * (E1 * k1[j]! + E3 * k3[j]! + E4 * k4[j]! + E5 * k5[j]! + E6 * k6[j]! + E7 * k7[j]!));
  return { y: next, k7, error };
}

/**
 * One step of the Rosenbrock method of Shampine (Kaps–Rentrop form, order 4 with an embedded 3, A-stable; Hairer &
 * Wanner, Solving ODE II, IV.7): linearly implicit, one Jacobian and one LU decomposition of I/(γ·h) − ∂f/∂y a step,
 * no Newton iterations. Its stability does not hold the step short where a mode dies away fast: the method for stiff
 * equations. Undefined where the matrix is singular (a shorter step is tried).
 */
export function rosenbrockStep(f: Slope, x: number, y: readonly number[], h: number, f0: readonly number[]): { y: number[]; error: number[] } | undefined {
  const n = y.length;
  const jac = jacobian(f, x, y, f0);
  const dx = Math.sqrt(Number.EPSILON) * Math.max(Math.abs(x), Math.abs(h));
  const fx = f(x + dx, y).map((v, i) => (v - f0[i]!) / dx);
  const solve = luSolver(jac.map((row, i) => row.map((v, j) => (i === j ? 1 / (GAMMA * h) : 0) - v)));
  if (!solve) return undefined;
  const at = (terms: readonly (readonly [number, readonly number[]])[]) => y.map((v, j) => v + terms.reduce((s, [w, g]) => s + w * g[j]!, 0));
  const g1 = solve(f0.map((v, i) => v + h * R_C1X * fx[i]!));
  const f2 = f(x + R_A2X * h, at([[R_A21, g1]]));
  const g2 = solve(f2.map((v, i) => v + h * R_C2X * fx[i]! + (R_C21 * g1[i]!) / h));
  const f3 = f(x + R_A3X * h, at([[R_A31, g1], [R_A32, g2]]));
  const g3 = solve(f3.map((v, i) => v + h * R_C3X * fx[i]! + (R_C31 * g1[i]! + R_C32 * g2[i]!) / h));
  const g4 = solve(f3.map((v, i) => v + h * R_C4X * fx[i]! + (R_C41 * g1[i]! + R_C42 * g2[i]! + R_C43 * g3[i]!) / h));
  const next = at([[R_B1, g1], [R_B2, g2], [R_B3, g3], [R_B4, g4]]);
  const error = Array.from({ length: n }, (_, i) => R_E1 * g1[i]! + R_E2 * g2[i]! + R_E3 * g3[i]! + R_E4 * g4[i]!);
  return { y: next, error };
}

// Shampine's parameters of the Rosenbrock method above.
const GAMMA = 1 / 2;
const [R_A21, R_A31, R_A32] = [2, 48 / 25, 6 / 25];
const [R_C21, R_C31, R_C32, R_C41, R_C42, R_C43] = [-8, 372 / 25, 12 / 5, -112 / 125, -54 / 125, -2 / 5];
const [R_B1, R_B2, R_B3, R_B4] = [19 / 9, 1 / 2, 25 / 108, 125 / 108];
const [R_E1, R_E2, R_E3, R_E4] = [17 / 54, 7 / 36, 0, 125 / 108];
const [R_C1X, R_C2X, R_C3X, R_C4X] = [1 / 2, -3 / 2, 121 / 50, 29 / 250];
const [R_A2X, R_A3X] = [1, 3 / 5];

/** ∂f/∂y at (x, y) by differences, J[i][j] = ∂f_i/∂y_j. */
function jacobian(f: Slope, x: number, y: readonly number[], f0: readonly number[]): number[][] {
  // A small part of a state beside a large one (B ≈ 1e-5 beside A ≈ 1 in Robertson's kinetics) moves by a share
  // of the whole state, not of itself alone.
  const size = Math.max(...y.map(Math.abs)) || 1;
  const columns = y.map((_, j) => {
    const dy = 1e-7 * Math.max(Math.abs(y[j]!), 1e-3 * size);
    const moved = f(x, y.map((v, k) => (k === j ? v + dy : v)));
    return moved.map((v, r) => (v - f0[r]!) / dy);
  });
  return y.map((_, i) => y.map((__, j) => columns[j]![i]!));
}

/** LU decomposition with partial pivoting: a solver of M·g = r; undefined for a singular or not finite matrix. */
function luSolver(matrix: number[][]): ((r: readonly number[]) => number[]) | undefined {
  const n = matrix.length;
  const m = matrix.map((row) => [...row]);
  const order = Array.from({ length: n }, (_, i) => i);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(m[r]![col]!) > Math.abs(m[pivot]![col]!)) pivot = r;
    if (!(Math.abs(m[pivot]![col]!) > 0) || !Number.isFinite(m[pivot]![col]!)) return undefined;
    [m[col], m[pivot]] = [m[pivot]!, m[col]!];
    [order[col], order[pivot]] = [order[pivot]!, order[col]!];
    for (let r = col + 1; r < n; r++) {
      const factor = m[r]![col]! / m[col]![col]!;
      m[r]![col] = factor;
      for (let c = col + 1; c < n; c++) m[r]![c] = m[r]![c]! - factor * m[col]![c]!;
    }
  }
  return (rhs) => {
    const z = order.map((i) => rhs[i]!);
    for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) z[i] = z[i]! - m[i]![j]! * z[j]!;
    for (let i = n - 1; i >= 0; i--) {
      for (let j = i + 1; j < n; j++) z[i] = z[i]! - m[i]![j]! * z[j]!;
      z[i] = z[i]! / m[i]![i]!;
    }
    return z;
  };
}

/**
 * One step along a grid given, by the method that reached its end when the grid was made: the new state and its slope.
 * The shooting needs the same points and the same method for every trial; a stiff stretch stays with Rosenbrock.
 */
export function stepAlong(f: Slope, x: number, y: readonly number[], h: number, k1: readonly number[], implicit: boolean): { y: number[]; k7: number[] } | undefined {
  if (!implicit) {
    const { y: next, k7 } = dopriStep(f, x, y, h, k1);
    return { y: next, k7 };
  }
  return implicitStep(f, x, y, h, k1);
}

/** One step of the method for stiff equations: the new state, its error estimate and the slope there. */
function implicitStep(f: Slope, x: number, y: readonly number[], h: number, k1: readonly number[]): { y: number[]; error: number[]; k7: number[] } | undefined {
  const step = rosenbrockStep(f, x, y, h, k1);
  return step && step.y.every(Number.isFinite) ? { ...step, k7: f(x + h, step.y) } : undefined;
}

/**
 * A curve from its origin: the points in the order reached, the slope at each, the step that reached it and whether
 * that step was one of the method for stiff equations.
 */
export interface Path {
  readonly xs: number[];
  readonly ys: number[][];
  readonly ks: number[][];
  readonly hs: number[];
  readonly implicit: boolean[];
}

/** Why an integration stopped before the end: a point without a value (or the steps shrank to nothing), or no steps left. */
export class OdeStop {
  constructor(
    readonly reason: 'undefined' | 'steps',
    readonly x: number,
    readonly path: Path,
    readonly cause?: unknown,
  ) {}
}

/** Steps left, at the pace of a stiff stretch, past which the method for stiff equations takes over. */
const SWITCH_STEPS = 2000;
/** The relative tolerance of a step of the method for stiff equations (order 4: tighter would cost many steps). */
export const IMPLICIT_RTOL = 1e-8;

/**
 * The curve from (x0, y0) to x1 in steps of controlled error, none longer than hmax. `undefinedHere` tells an error of
 * the equation that means a point without a value (it shortens the step) from one that is a mistake of the sheet
 * (thrown on). `budget` counts the steps of the whole interval, shared by both ways from the origin.
 *
 * Every 500 steps the pace is looked at: where the steps are held short by stability (h·|Re λ| past 1.5) and more
 * than 2000 would still be needed at that pace, the equation is stiff and the Rosenbrock method goes on from there.
 */
export function adaptivePath(f: Slope, x0: number, y0: readonly number[], x1: number, hmax: number, budget: { used: number }, undefinedHere: (err: unknown) => boolean): Path {
  const direction = x1 >= x0 ? 1 : -1;
  const length = Math.abs(x1 - x0);
  const path: Path = { xs: [x0], ys: [[...y0]], ks: [], hs: [0], implicit: [false] };
  let k1: number[];
  try {
    k1 = f(x0, y0);
  } catch (err) {
    if (undefinedHere(err)) throw new OdeStop('undefined', x0, path, err);
    throw err;
  }
  path.ks.push(k1);
  if (length === 0) return path;
  // Each component against the largest value it has had: a rate that swings through zero keeps its measure.
  const scale = y0.map(Math.abs);
  // The shortest step: a few units of the last digit of x where the curve is (near the start of a long interval
  // too, Robertson to t = 10¹¹ needs steps of 10⁻⁴ at t = 0), never below 10⁻¹⁸ of the interval.
  const smallestAt = (at: number) => Math.max(1e2 * Number.EPSILON * Math.abs(at), 1e-18 * length);
  let [x, y] = [x0, [...y0]];
  let h = direction * Math.min(hmax, length);
  /** Steps taken in a row at the shortest length though their error was past the tolerance. */
  let forced = 0;
  /** Where the curve was 500 steps ago: a curve that no longer moves on (u·u′ = −1 held at u = 0) ends there. */
  let checkpoint = x0;
  let tried = 0;
  let implicit = false;
  while (direction * (x1 - x) > 1e-12 * length) {
    if (++budget.used > MAX_ADAPTIVE_STEPS) throw new OdeStop('steps', x, path);
    if (++tried % 500 === 0) {
      const moved = Math.abs(x - checkpoint);
      if (moved < 1e-9 * Math.max(Math.abs(x), Math.abs(checkpoint)) + 1e-18 * length) throw new OdeStop('undefined', x, path);
      // Steps held short by stability do not grow again: stiff, the method for it from here on.
      const needed = (Math.abs(x1 - x) / moved) * 500;
      if (!implicit && needed > SWITCH_STEPS && Math.abs(h) * decay(f, x, y) > STIFF_RATIO) implicit = true;
      checkpoint = x;
    }
    if (direction * (x + h - x1) > 0) h = x1 - x;
    let trial: { y: number[]; k7: number[]; error: number[] } | undefined;
    let cause: unknown;
    try {
      if (implicit) {
        trial = implicitStep(f, x, y, h, k1);
      } else trial = dopriStep(f, x, y, h, k1);
      if (trial && (!trial.y.every(Number.isFinite) || !trial.k7.every(Number.isFinite))) trial = undefined;
    } catch (err) {
      if (!undefinedHere(err)) throw err;
      cause = err;
    }
    if (!trial) {
      // No value within the step: shorter, until it is no step at all.
      h /= 4;
      if (Math.abs(h) < smallestAt(x)) throw new OdeStop('undefined', x, path, cause);
      continue;
    }
    const rtol = implicit ? IMPLICIT_RTOL : ODE_RTOL;
    let worst = 0;
    trial.error.forEach((e, j) => {
      const size = rtol * Math.max(scale[j]!, Math.abs(y[j]!), Math.abs(trial!.y[j]!));
      if (size > 0) worst = Math.max(worst, Math.abs(e) / size);
      else if (e !== 0) worst = Infinity;
    });
    // Order 5 of Dormand–Prince, 4 of Rosenbrock: how the error goes with the step.
    const power = implicit ? -0.25 : -0.2;
    const shorter = h * Math.max(0.2, Math.min(0.9, 0.9 * worst ** power));
    // A jump of the right side (a load that starts at a point, a curve rising from zero there) has an error of the order
    // of the step itself: a step as short as can be is taken as it is. Many of them in a row are no jump: the curve ends.
    const smallest = smallestAt(x);
    const atShortest = worst > 1 && Math.abs(shorter) < smallest;
    if (atShortest && ++forced > 50) throw new OdeStop('undefined', x, path);
    if (worst <= 1 || atShortest) {
      if (!atShortest) forced = 0;
      x = Math.abs(x1 - (x + h)) <= 1e-12 * length ? x1 : x + h;
      y = trial.y;
      k1 = trial.k7;
      y.forEach((v, j) => (scale[j] = Math.max(scale[j]!, Math.abs(v))));
      path.xs.push(x);
      path.ys.push(y);
      path.ks.push(k1);
      path.hs.push(Math.abs(h));
      path.implicit.push(implicit);
      const grow = worst === 0 ? 5 : Math.min(5, Math.max(0.2, 0.9 * worst ** power));
      h = direction * Math.min(hmax, Math.max(Math.abs(h) * grow, atShortest ? 5 * smallest : 0));
    } else {
      h = shorter;
    }
  }
  return path;
}

/**
 * The first point of a path where its steps were held by stability, not by accuracy: h·|Re λ| past 1.5 for an
 * eigenvalue λ < 0 of ∂f/∂y, a mode dying away faster than the step could follow (Robertson, Van der Pol with a
 * large μ). Undefined where none was: the steps ran out for another reason (a curve swinging very fast).
 * Tried at up to 200 points spread over the path, from its origin.
 */
export function stiffAlong(path: Path, f: Slope): number | undefined {
  const count = path.xs.length;
  const stride = Math.max(1, Math.floor(count / 200));
  for (let i = 1; i < count; i += stride) {
    if (path.hs[i]! * decay(f, path.xs[i]!, path.ys[i]!) > STIFF_RATIO) return path.xs[i]!;
  }
  return undefined;
}

/** The fastest mode that dies away at (x, y), as a rate; 0 where none does or the equation has no value there. */
export function decay(f: Slope, x: number, y: readonly number[]): number {
  try {
    const jac = jacobian(f, x, y, f(x, y));
    const values = eigenvalues(jac.map((row) => row.map((v): C => [v, 0])));
    return Math.max(0, ...(values ?? []).filter(([re]) => Number.isFinite(re)).map(([re]) => -re));
  } catch {
    return 0;
  }
}

/**
 * Components of a curve that stay, over the last tenth of the interval, below ten times the error each step was
 * allowed (relative to the largest value the component had): their digits there are not the solution's, they are
 * the solver's. Robertson's A at t = 10¹¹ is 2·10⁻⁸ after 1: a value of 4·10⁻⁸ there would be a guess. A curve that
 * only passes through zero is not held small that long. The indices given are those of the components looked at.
 */
export function smallAtEnd(xs: readonly number[], ys: readonly (readonly number[])[], indices: readonly number[], implicit: readonly boolean[]): number[] {
  const tolerance = implicit.some(Boolean) ? IMPLICIT_RTOL : ODE_RTOL;
  const end = xs[xs.length - 1]!;
  const from = end - (end - xs[0]!) / 10;
  return indices.filter((j) => {
    const largest = ys.reduce((most, y) => Math.max(most, Math.abs(y[j]!)), 0);
    if (largest === 0) return false;
    const limit = 10 * tolerance * largest;
    return ys.every((y, i) => xs[i]! < from || Math.abs(y[j]!) < limit);
  });
}
