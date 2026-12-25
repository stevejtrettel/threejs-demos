import type { MeshField, TriangleMesh } from 'kit/mesh-fields'
import type { Vector } from 'kit/math/discrete'
import { curvature as vertexCurvature } from '../common/curvature.ts'
import { halfedges, type Halfedges } from '../common/halfedges.ts'
import { assemble, type Assembly } from './assembly.ts'

/** The metric a triangle mesh inherits from space, and the pairings it gives
 * on piecewise linear functions. */
export interface MeshMetric {
  readonly mesh: TriangleMesh
  readonly area: number
  readonly connectivity: Halfedges
  integral(u: MeshField): number
  /** ∫ uv, with one third of each triangle's area at each corner. */
  inner(u: MeshField, v: MeshField): number
  /** ∫ ∇u · ∇v, exactly. */
  dirichlet(u: MeshField, v: MeshField): number
}

const assemblies = new WeakMap<MeshMetric, Assembly>()

export function meshMetric(mesh: TriangleMesh): MeshMetric {
  const { x, faces } = mesh.geometry()
  const S = assemble(halfedges(mesh.vertices, faces), x, faces)
  const g: MeshMetric = Object.freeze({
    mesh,
    area: S.area,
    connectivity: S.connectivity,
    integral: (u: MeshField) => dot(S.mass, values(g, u)),
    inner(u: MeshField, v: MeshField) {
      const b = values(g, v)
      return dot(S.mass, values(g, u).map((a, i) => a * b[i]!))
    },
    dirichlet(u: MeshField, v: MeshField) {
      const flow = new Float64Array(mesh.vertices)
      S.stiffness(values(g, u), flow)
      return dot(flow, values(g, v))
    },
  })
  assemblies.set(g, S)
  return g
}

export function assembly(g: MeshMetric) {
  const S = assemblies.get(g)
  if (!S) throw new TypeError('Expected a mesh metric')
  return S
}

export function values(g: MeshMetric, u: MeshField) {
  if (u.mesh !== g.mesh) throw new TypeError('Field on another mesh')
  return u.coefficients()
}

function dot(a: Vector, b: Vector) {
  let sum = 0
  for (let i = 0; i < a.length; i++) sum += a[i]! * b[i]!
  return sum
}

/** Evaluate a function of position at the vertices. */
export function sample(mesh: TriangleMesh, f: (x: number, y: number, z: number) => number) {
  const { x } = mesh.geometry()
  return mesh.field(Float64Array.from({ length: mesh.vertices }, (_, i) => f(x[3 * i]!, x[3 * i + 1]!, x[3 * i + 2]!)))
}

/** Gaussian curvature and the size of the mean curvature. */
export function curvature(g: MeshMetric) {
  if (g.connectivity.loops.length) throw new RangeError('Curvature needs a surface without boundary')
  const { gaussian, mean } = vertexCurvature(assembly(g))
  return { gaussian: g.mesh.field(gaussian), mean: g.mesh.field(mean) }
}
