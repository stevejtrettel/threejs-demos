import { kernels, type Apply, type Vector } from 'kit/math/discrete'

/** Conjugate gradients, scaled by the diagonal of a symmetric positive map. */
export function jacobi(apply: Apply, diagonal: Vector) {
  if (!diagonal.every(Number.isFinite)) throw new RangeError('Unrepresentable operator')
  const inverse: Apply = (v, out) => {
    for (let i = 0; i < out.length; i++) out[i] = v[i]! / diagonal[i]!
  }
  return kernels.iteration(diagonal.length, apply, { apply: inverse, bytes: diagonal.byteLength }, { verify: apply })
}
