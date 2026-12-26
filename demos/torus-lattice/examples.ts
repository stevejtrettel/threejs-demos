import { triangleMesh, type TriangleMesh } from 'kit/mesh-fields'
import { torus } from '../ddg/mesh.ts'
import { grow, type System } from '../atlas/solve.ts'
import { triangulate } from '../atlas/mesh.ts'
import { model, project } from '../pinkall/model.ts'
import { reducePeriod, type Period } from './periods.ts'

// The elliptical section makes three half turns around the hole.
const twist = 0.5,
  R = 0.85,
  r = 0.28
export const implicit: System = ([x = 0, y = 0, z = 0]) => {
  const h = Math.hypot(x, y),
    a = h - R,
    t = 3 * Math.atan2(y, x),
    c = Math.cos(t),
    s = Math.sin(t)
  const value = a * a + z * z + twist * (c * (a * a - z * z) + 2 * s * a * z) - r * r
  const radial = 2 * (a + twist * (c * a + s * z)),
    angular = 3 * twist * (-s * (a * a - z * z) + 2 * c * a * z)
  return [
    [
      value,
      [
        (radial * x - (angular * y) / h) / h,
        (radial * y + (angular * x) / h) / h,
        2 * (z + twist * (s * a - c * z)),
      ],
    ],
  ]
}
export function example(id: number, n: number): { mesh: TriangleMesh; reference: Period | null } {
  if (id === 0)
    return { mesh: triangleMesh(torus(n)), reference: [0, Math.sqrt(0.9 ** 2 - 0.38 ** 2) / 0.38] }
  if (id === 3) {
    const spacing = 1.8 / n
    const { charts, limited } = grow(implicit, [R + r / Math.sqrt(1 + twist), 0, 0], spacing, 60000)
    if (limited) throw Error('Mesh budget exhausted')
    const { faces } = triangulate(implicit, charts, spacing)
    return {
      mesh: triangleMesh({
        x: Float64Array.from(charts.flatMap(c => c.p)),
        faces: Uint32Array.from(faces.flat()),
      }),
      reference: null,
    }
  }
  const hopf = id === 1 ? model(0, 3, 0) : model(0.31, 3, 0.23)
  const { x, faces } = torus(n)
  for (let j = 0; j < n; j++) {
    const row = hopf.fiber(j / n)
    for (let i = 0; i < 2 * n; i++)
      x.set(project(row.lift((2 * Math.PI * i) / n), 0), 3 * (j * 2 * n + i))
  }
  return { mesh: triangleMesh({ x, faces }), reference: reducePeriod(hopf.modulus).tau }
}
