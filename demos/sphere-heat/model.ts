import { backwardEulerHeat, meshMetric, sample, type MeshMetric } from 'kit/mesh'
import { triangleMesh, type MeshField } from 'kit/mesh-fields'
import { prepare, requireComplete, solve } from 'kit/math/problems'
import { sphere } from '../ddg/mesh.ts'

export function unitSphere(level: number) {
  if (!Number.isInteger(level) || level < 0 || level > 5)
    throw new RangeError('Expected sphere level 0–5')
  return meshMetric(triangleMesh(sphere(level)))
}

/** Normalized lumped L² error on the current polyhedron. */
export function error(g: MeshMetric, u: MeshField, v: MeshField) {
  if (u.mesh !== v.mesh) throw new TypeError('Different surfaces')
  const d = g.mesh.field(u.coefficients().map((x, i) => x - v.at(i)))
  return Math.sqrt(g.inner(d, d) / g.area)
}

export function evolve(g: MeshMetric, time: number, steps: number) {
  const initial = sample(g.mesh, x => x)
  const method = prepare(g, backwardEulerHeat({ dt: time / steps }))
  const run = solve({ initial, steps }, method)
  const field = requireComplete(run)
  return {
    initial,
    field,
    time,
    steps,
    report: run.report,
    workspaceBytes: method.workspaceBytes,
    drift: g.integral(field) - g.integral(initial),
    ...compare(g, field, time, steps),
  }
}

/** References use the same nodes and mass pairing as the displayed field. */
export function compare(g: MeshMetric, field: MeshField, time: number, steps: number) {
  const exact = sample(g.mesh, x => Math.exp(-2 * time) * x)
  const factor = Math.exp(-steps * Math.log1p((2 * time) / steps))
  const discreteTime = sample(g.mesh, x => factor * x)
  const difference = g.mesh.field(field.coefficients().map((x, i) => x - discreteTime.at(i)))
  return {
    exact,
    difference,
    totalError: error(g, field, exact),
    spaceError: error(g, field, discreteTime),
    timeError: error(g, discreteTime, exact),
  }
}
