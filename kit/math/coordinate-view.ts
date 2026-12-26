import { surface } from './maps.ts'
import type { Triple } from './domain.ts'

/** Angles are in radians. A line's limit specifies the half-width of the
 * displayed chart, not a bound on the evolving coordinate. */
export type Axis = 'angle' | { limit: number }
export type CoordinateShape = 'plane' | 'cylinder' | 'torus'

/** One parametrization for numeric samples, picking and shader expressions.
 * u,v are normalized so the displayed rectangle is [-1,1]². */
export function coordinateMap<S>(
  shape: CoordinateShape,
  u: S,
  v: S,
  ops: {
    constant: (n: number) => S
    add: (a: S, b: S) => S
    mul: (a: S, b: S) => S
    sin: (x: S) => S
    cos: (x: S) => S
  },
): [S, S, S] {
  const { constant: k, add, mul, sin, cos } = ops
  if (shape === 'plane') return [u, v, k(0)]
  const a = mul(k(Math.PI), u),
    b = mul(k(Math.PI), v)
  const r = shape === 'torus' ? add(k(0.66), mul(k(0.3), cos(b))) : k(0.63)
  const y = shape === 'torus' ? mul(k(0.3), sin(b)) : mul(k(0.73), v)
  return [mul(r, sin(a)), y, mul(r, cos(a))]
}

const numeric = {
  constant: (x: number) => x,
  add: (x: number, y: number) => x + y,
  mul: (x: number, y: number) => x * y,
  sin: Math.sin,
  cos: Math.cos,
}

export function coordinateView(x: Axis, y: Axis, wrap = true) {
  const a = x === 'angle' ? Math.PI : x.limit,
    b = y === 'angle' ? Math.PI : y.limit
  if (!(a > 0 && b > 0 && Number.isFinite(a) && Number.isFinite(b)))
    throw new RangeError('Invalid chart limits')
  const swap = wrap && x !== 'angle' && y === 'angle'
  const shape: CoordinateShape = !wrap
    ? 'plane'
    : x === 'angle' && y === 'angle'
      ? 'torus'
      : x === 'angle' || y === 'angle'
        ? 'cylinder'
        : 'plane'
  function project(s: number, t: number): Triple {
    const u = s / a,
      v = t / b
    return coordinateMap(shape, swap ? v : u, swap ? u : v, numeric)
  }
  return {
    shape,
    swap,
    limits: [a, b] as const,
    project,
    patch: surface([-a, a], [-b, b], project),
  }
}
