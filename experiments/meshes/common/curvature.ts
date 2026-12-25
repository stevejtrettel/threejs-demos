import type { Apply, Vector } from 'kit/math/discrete'

interface CurvatureData {
  readonly mesh: { readonly x: Vector }
  readonly stiffness: Apply
  /** 2π minus the angles around each vertex. */
  readonly defect: Vector
  /** Mixed Voronoi areas of Meyer et al. (2003). */
  readonly mixed: Vector
}

/** Curvatures at the vertices of a closed surface. Gaussian curvature is the
 * angle defect per unit area. The mean curvature vector is Kx/2 per unit
 * area, and we return its length, so the sign is lost. */
export function curvature({ mesh: { x }, stiffness, defect, mixed }: CurvatureData) {
  const n = mixed.length
  const squared = new Float64Array(n)
  const out = new Float64Array(n)
  for (let axis = 0; axis < 3; axis++) {
    stiffness(mixed.map((_, i) => x[3 * i + axis]!), out)
    for (let i = 0; i < n; i++) squared[i] = squared[i]! + out[i]! ** 2
  }
  return {
    gaussian: defect.map((angle, i) => angle / mixed[i]!),
    mean: squared.map((s, i) => Math.sqrt(s) / (2 * mixed[i]!)),
  }
}
