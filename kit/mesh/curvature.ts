import { dot } from 'kit/math'
import { measure } from './triangle.ts'
import { assembly, type MeshMetric } from './metric.ts'

/** Curvatures at the vertices of a surface without boundary, by Meyer,
 * Desbrun, Schröder and Barr (2003).
 *
 * Gaussian curvature is 2π minus the angles at the vertex, per unit area. The
 * mean curvature vector is Kx/2 per unit area, with K the stiffness. We return
 * its length, so the sign is lost. */
export function curvature(g: MeshMetric) {
  const { connectivity, x, faces, stiffness } = assembly(g)
  if (connectivity.loops.length) throw new RangeError('Curvature needs a surface without boundary')
  const n = g.mesh.vertices
  const { defect, near } = anglesAndAreas(x, faces, n)

  const squared = new Float64Array(n)
  const out = new Float64Array(n)
  for (let axis = 0; axis < 3; axis++) {
    stiffness(
      squared.map((_, i) => x[3 * i + axis]!),
      out,
    )
    for (let i = 0; i < n; i++) squared[i]! += out[i]! ** 2
  }
  return {
    gaussian: g.mesh.field(defect.map((angle, i) => angle / near[i]!)),
    mean: g.mesh.field(squared.map((s, i) => Math.sqrt(s) / (2 * near[i]!))),
  }
}

/** The angle defect at each vertex and the area nearest to it. An obtuse
 * triangle does not contain its circumcenter, so half of it goes to the obtuse
 * corner and a quarter to each of the others. */
export function anglesAndAreas(x: Float64Array, faces: Uint32Array, vertices: number) {
  const defect = new Float64Array(vertices).fill(2 * Math.PI)
  const near = new Float64Array(vertices)
  for (let f = 0; f < faces.length / 3; f++) {
    const { corners, twiceArea, sides, dots } = measure(x, faces, f)
    const obtuse = dots.findIndex(d => d < 0)
    for (let k = 0; k < 3; k++) {
      defect[corners[k]!]! -= Math.atan2(twiceArea, dots[k]!)
      if (obtuse >= 0) {
        near[corners[k]!]! += twiceArea / (k === obtuse ? 4 : 8)
      } else {
        const wedge = (dot(sides[k]!, sides[k]!) * dots[k]!) / (8 * twiceArea)
        near[corners[(k + 1) % 3]!]! += wedge
        near[corners[(k + 2) % 3]!]! += wedge
      }
    }
  }
  return { defect, near }
}
