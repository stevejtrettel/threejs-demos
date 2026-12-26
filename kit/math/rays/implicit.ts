import type { Triple } from '../domain.ts'
import { prepare, valueAndGradient, type Formula } from '../functions/index.ts'
import { dot } from '../lie/triple.ts'
import { checkUnit, pointAt, unit, type Ray } from './ray.ts'
import type { Meeting, Shape } from './solids.ts'

export interface ImplicitOptions {
  /** Look for the surface only in this convex region. */
  within: Shape
  /** Distance between samples along a ray. */
  step: number
}

/** A function along a ray, with its derivative in distance. */
type Height = (t: number) => { value: number; slope: number }

/**
 * The solid where F < 0, bounded by the surface F = 0.
 *
 * The search samples F and its derivative along the ray. It finds the first
 * crossing if F turns, from rising to falling or back, at most once between
 * neighboring samples. Two crossings closer together than that can be missed,
 * and then the answer is a later crossing or none.
 *
 * A polynomial of degree n turns at most n - 1 times along a line, so for a
 * quadric any step will do.
 */
export function implicitSolid(F: Formula, { within, step }: ImplicitOptions): Shape {
  if (F.source.size !== 3 || F.target.size !== 1)
    throw new TypeError('Expected a scalar function on R³')
  if (!(step > 0 && Number.isFinite(step))) throw new RangeError('Expected a positive step')
  const run = prepare(valueAndGradient(F))
  const out = new Float64Array(4)

  function evaluate(p: Triple) {
    run(Float64Array.from(p), out)
    const gradient: Triple = [out[1]!, out[2]!, out[3]!]
    return { value: out[0]!, gradient }
  }

  function height(ray: Ray, sign: number): Height {
    return t => {
      const { value, gradient } = evaluate(pointAt(ray, t))
      return { value: sign * value, slope: sign * dot(gradient, ray.direction) }
    }
  }

  const rounding = (p: Triple) => 1e-10 * step + 1e-14 * Math.hypot(...p)

  /** Whether p is on the surface, judging its distance by |F|/|∇F|. */
  function touches(p: Triple, near: number) {
    const { value, gradient } = evaluate(p)
    return Math.abs(value) <= near * Math.hypot(...gradient)
  }

  function startsInside(ray: Ray) {
    if (!within.startsInside(ray)) return false
    const { value, slope } = height(ray, 1)(0)
    return touches(ray.point, rounding(ray.point)) ? slope < 0 : value < 0
  }

  /** The part of the ray in the region. */
  function span(ray: Ray): [from: number, to: number] | undefined {
    if (within.startsInside(ray)) return [0, within.meet(ray, true)?.distance ?? Infinity]
    const enter = within.meet(ray, false)
    if (!enter) return undefined
    const rest = { point: pointAt(ray, enter.distance), direction: ray.direction }
    return [enter.distance, enter.distance + (within.meet(rest, true)?.distance ?? Infinity)]
  }

  function meet(ray: Ray, inside = startsInside(ray)): Meeting | undefined {
    checkUnit(ray.direction)
    const range = span(ray)
    if (!range) return undefined
    if (range[1] === Infinity) throw new RangeError('The region must be bounded')
    // The sign of F says which side this is, except at the surface. If it denies
    // what the caller says, allow for the rounding of a long flight.
    const negative = height(ray, 1)(range[0]).value < 0
    const near = negative === inside ? rounding(ray.point) : 1e-6 * step
    const onSurface = range[0] === 0 && touches(ray.point, near)
    const starts = onSurface ? inside : negative
    const t = firstZero(height(ray, starts ? -1 : 1), range, step, onSurface)
    if (t === undefined) return undefined
    return { distance: t, normal: unit(evaluate(pointAt(ray, t)).gradient), entering: !starts }
  }
  return { startsInside, meet }
}

/** Where h first goes from positive to negative. With startsAtZero, the value
 * at the start is only rounding, and the slope says where h goes from there. */
function firstZero(h: Height, [from, to]: [number, number], step: number, startsAtZero: boolean) {
  let a = from
  let before = h(a)
  if (startsAtZero && before.slope < 0) return a
  const count = Math.max(1, Math.ceil((to - from) / step))
  for (let i = 1; i <= count; i++) {
    const b = from + (to - from) * (i / count)
    const after = h(b)
    if (after.value < 0) return zeroBetween(h, a, b)
    // Falling, then rising: h may have dipped below zero and come back. It can
    // also start or end the dip level, at a maximum.
    if (before.slope <= 0 && after.slope >= 0) {
      const below = dip(h, a, b)
      if (below !== undefined) return zeroBetween(h, a, below)
    }
    a = b
    before = after
  }
  return undefined
}

/** A point of [a, b] where h < 0, if there is one, given that h does not rise
 * at a or fall at b, and turns once between. Bisect for the turning point. */
function dip(h: Height, a: number, b: number) {
  const rounding = Number.EPSILON * b
  while (b - a > rounding) {
    const middle = a + (b - a) / 2
    const { value, slope } = h(middle)
    if (value < 0) return middle
    if (slope < 0) a = middle
    else b = middle
  }
  return undefined
}

/** Where h goes from positive to negative, given h(b) < 0 and h positive just
 * after a. Newton's method, except that a step that leaves the bracket, or
 * shrinks too slowly, becomes a bisection. */
function zeroBetween(h: Height, a: number, b: number) {
  const rounding = 4 * Number.EPSILON * b
  let t = a + (b - a) / 2
  let last = b - a
  for (;;) {
    const { value, slope } = h(t)
    if (value === 0) return t
    if (value > 0) a = t
    else b = t
    let next = t - value / slope
    if (Math.abs(next - t) <= rounding) return next
    if (!(next > a && next < b && Math.abs(next - t) < last / 2)) next = a + (b - a) / 2
    if (next === a || next === b) return next
    last = Math.abs(next - t)
    t = next
  }
}
