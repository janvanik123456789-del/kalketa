/**
 * A result of the calculation as it can go from the worker to the window (structured clone): the same data without
 * what lives only where it was made. Functions (the solution of a differential equation calculates through a closure,
 * native and derivative) and instances of classes (the registry of units of a sheet) are left out; what the window
 * reads of them, the data of a fitted curve, its name and parameters, stays. Parts shared within the result stay
 * shared, so a value met in many places is copied once.
 */
export function forTransfer<T>(value: T): T {
  return copy(value, new Map()) as T;
}

function copy(value: unknown, seen: Map<object, unknown>): unknown {
  if (typeof value === 'function') return undefined;
  if (value === null || typeof value !== 'object') return value;
  const known = seen.get(value);
  if (known !== undefined) return known;
  if (Array.isArray(value)) {
    const out: unknown[] = [];
    seen.set(value, out);
    for (const item of value) out.push(copy(item, seen));
    return out;
  }
  if (value instanceof Map) {
    const out = new Map<unknown, unknown>();
    seen.set(value, out);
    for (const [k, v] of value) out.set(k, copy(v, seen));
    return out;
  }
  if (value instanceof Set) {
    const out = new Set<unknown>();
    seen.set(value, out);
    for (const v of value) out.add(copy(v, seen));
    return out;
  }
  // An instance of a class (the registry of units): methods would be lost on the way; the window has its own.
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) return undefined;
  const out: Record<string, unknown> = {};
  seen.set(value, out);
  for (const key of Object.keys(value)) {
    const v = copy((value as Record<string, unknown>)[key], seen);
    if (v !== undefined) out[key] = v;
  }
  return out;
}
