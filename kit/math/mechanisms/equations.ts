import type { Skeleton } from './graph.ts'

// A pose lists the coordinates of every joint, one joint after another. So does
// a velocity, with zeros at the pins.
//
// The bar from a to b with length l is the equation c(q) = (|xₐ − x_b|² − l²)/2l = 0.
// Its derivative along v is u·(vₐ − v_b), the rate at which the bar stretches,
// where u = (xₐ − x_b)/l. The matrix J of these derivatives is the rigidity
// matrix. The second derivative (vₐ − v_b)·(wₐ − w_b)/l does not depend on q.

export type Vector = Float64Array

export function barEquations({ dimension, joints, bars }: Skeleton) {
  const size = dimension * joints

  /** (xₐ − x_b)/l for each bar. At a pose these are unit vectors along the bars.
   * Applied to a velocity it says how those unit vectors change. */
  function directions(x: Vector) {
    const u = new Float64Array(dimension * bars.length)
    for (let e = 0; e < bars.length; e++) {
      const { a, b, length } = bars[e]!
      for (let k = 0; k < dimension; k++) {
        u[dimension * e + k] = (x[dimension * a + k]! - x[dimension * b + k]!) / length
      }
    }
    return u
  }

  /** The dot product of the vectors that u and w assign to bars e and f. */
  function dotAt(u: Vector, e: number, w: Vector, f: number) {
    let sum = 0
    for (let k = 0; k < dimension; k++) sum += u[dimension * e + k]! * w[dimension * f + k]!
    return sum
  }

  function perBar(value: (e: number) => number) {
    const out = new Float64Array(bars.length)
    for (let e = 0; e < bars.length; e++) out[e] = bars[e]!.length * value(e)
    return out
  }

  return {
    size,
    directions,
    dotAt,

    /** c(q), the error in each bar as a length. */
    errors(q: Vector) {
      const u = directions(q)
      return perBar(e => (dotAt(u, e, u, e) - 1) / 2)
    },

    /** J v, where u = directions(q). */
    stretch(u: Vector, v: Vector) {
      const dv = directions(v)
      return perBar(e => dotAt(u, e, dv, e))
    },

    /** D²c(v, w). */
    second(v: Vector, w: Vector) {
      const dv = directions(v)
      const dw = directions(w)
      return perBar(e => dotAt(dv, e, dw, e))
    },

    /** Jᵀs, the forces on the joints when bar e pushes its ends apart with strength s[e]. */
    forces(u: Vector, s: Vector) {
      const f = new Float64Array(size)
      for (let e = 0; e < bars.length; e++) {
        const { a, b } = bars[e]!
        for (let k = 0; k < dimension; k++) {
          const push = s[e]! * u[dimension * e + k]!
          f[dimension * a + k]! += push
          f[dimension * b + k]! -= push
        }
      }
      return f
    },
  }
}

export type BarEquations = ReturnType<typeof barEquations>

export function dot(x: Vector, y: Vector) {
  let sum = 0
  for (let i = 0; i < x.length; i++) sum += x[i]! * y[i]!
  return sum
}

/** x + t y. */
export function add(x: Vector, t: number, y: Vector) {
  const sum = new Float64Array(x.length)
  for (let i = 0; i < x.length; i++) sum[i] = x[i]! + t * y[i]!
  return sum
}

export function largest(x: Vector) {
  let max = 0
  for (let i = 0; i < x.length; i++) max = Math.max(max, Math.abs(x[i]!))
  return max
}
