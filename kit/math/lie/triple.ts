import type { Triple } from '../domain.ts'

export function add(u: Triple, v: Triple): Triple {
  return [u[0] + v[0], u[1] + v[1], u[2] + v[2]]
}

export function scale(s: number, v: Triple): Triple {
  return [s * v[0], s * v[1], s * v[2]]
}

export function dot(u: Triple, v: Triple): number {
  return u[0] * v[0] + u[1] * v[1] + u[2] * v[2]
}

export function cross(u: Triple, v: Triple): Triple {
  return [
    u[1] * v[2] - u[2] * v[1],
    u[2] * v[0] - u[0] * v[2],
    u[0] * v[1] - u[1] * v[0],
  ]
}

/** v = length · direction. The zero vector gets direction zero. */
export function polar(v: Triple) {
  const length = Math.hypot(...v)
  if (!Number.isFinite(length)) throw new RangeError(`Expected a finite vector, received (${v})`)
  const direction: Triple = length === 0 ? [0, 0, 0] : [v[0] / length, v[1] / length, v[2] / length]
  return { length, direction }
}

/** sin(x)/x. Dividing is accurate for every nonzero x, however small. */
export function sinc(x: number): number {
  return x === 0 ? 1 : Math.sin(x) / x
}
