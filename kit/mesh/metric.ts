import { kernels } from 'kit/math/discrete'
import type { MeshField, TriangleMesh } from 'kit/mesh-fields'
import { assemble, type Assembly } from './assembly.ts'
import { halfedges } from './build.ts'

/** The metric that a triangle mesh inherits from space, and the pairings it
 * gives on piecewise linear functions. */
export interface MeshMetric {
  readonly mesh: TriangleMesh
  readonly area: number
  integral(u: MeshField): number
  /** ∫ uv, with a third of each triangle's area at each of its corners. */
  inner(u: MeshField, v: MeshField): number
  /** ∫ ∇u · ∇v, exactly. */
  dirichlet(u: MeshField, v: MeshField): number
}

const assemblies = new WeakMap<MeshMetric, Assembly>()

/** Measure a mesh, with or without boundary. The mesh never changes, so one
 * metric serves every field and solver on it. */
export function meshMetric(mesh: TriangleMesh): MeshMetric {
  const { x, faces } = mesh.geometry()
  const S = assemble(halfedges(mesh.vertices, faces), x, faces)
  const g: MeshMetric = Object.freeze({
    mesh,
    area: S.area,
    integral: (u: MeshField) => kernels.dot(S.mass, values(mesh, u)),
    inner(u: MeshField, v: MeshField) {
      const b = values(mesh, v)
      return kernels.dot(
        S.mass,
        values(mesh, u).map((a, i) => a * b[i]!),
      )
    },
    dirichlet(u: MeshField, v: MeshField) {
      const flow = new Float64Array(mesh.vertices)
      S.stiffness(values(mesh, u), flow)
      return kernels.dot(flow, values(mesh, v))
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

/** A copy of the vertex values of u, which must live on this mesh. */
export function values(mesh: TriangleMesh, u: MeshField) {
  if (u.mesh !== mesh) throw new TypeError('Expected a field on this mesh')
  return u.coefficients()
}

/** Evaluate a function of position at the vertices. */
export function sample(mesh: TriangleMesh, f: (x: number, y: number, z: number) => number) {
  const { x } = mesh.geometry()
  return mesh.field(
    Float64Array.from({ length: mesh.vertices }, (_, i) =>
      f(x[3 * i]!, x[3 * i + 1]!, x[3 * i + 2]!),
    ),
  )
}
