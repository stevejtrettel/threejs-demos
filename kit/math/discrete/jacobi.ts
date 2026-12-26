import type { Apply, Vector } from './grid.ts'
import { iteration } from './iteration.ts'

/** Conjugate gradients for a symmetric positive map, scaled by its diagonal. */
export function jacobi(apply: Apply, diagonal: Vector) {
  if (!diagonal.every(Number.isFinite)) throw new RangeError('Unrepresentable operator')
  const inverse: Apply = (v, out) => {
    for (let i = 0; i < out.length; i++) out[i] = v[i]! / diagonal[i]!
  }
  return iteration(
    diagonal.length,
    apply,
    { apply: inverse, bytes: diagonal.byteLength },
    { verify: apply },
  )
}
