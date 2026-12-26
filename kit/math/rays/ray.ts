import type { Triple } from '../domain.ts'
import { add, scale } from '../points.ts'
import { polar } from '../lie/triple.ts'

/** The half-line point + t direction, t ≥ 0. The direction has length 1, so t
 * is distance. */
export interface Ray {
  readonly point: Triple
  readonly direction: Triple
}

/** The ray from a point in any nonzero direction. */
export function ray(point: Triple, direction: Triple): Ray {
  if (!point.every(Number.isFinite))
    throw new RangeError(`Expected a finite point, received (${point})`)
  return { point, direction: unit(direction) }
}

export function pointAt({ point, direction }: Ray, distance: number): Triple {
  return add(point, scale(distance, direction))
}

export function unit(v: Triple): Triple {
  const { length, direction } = polar(v)
  if (length === 0) throw new RangeError('The zero vector has no direction')
  return direction
}

/** Distances along a ray and the laws of reflection are wrong for other lengths. */
export function checkUnit(...vectors: Triple[]) {
  for (const [x, y, z] of vectors) {
    if (!(Math.abs(x * x + y * y + z * z - 1) < 1e-9)) {
      throw new RangeError(
        `Expected a unit vector, received (${[x, y, z]}). ray(point, direction) makes its direction unit`,
      )
    }
  }
}
