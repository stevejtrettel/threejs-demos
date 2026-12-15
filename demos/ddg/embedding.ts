import { length, type Surface } from './mesh.ts'
import { dot } from '../laplacian/solve.ts'
import type { Apply, Vector } from '../laplacian/grid.ts'
import { cg } from './fields.ts'

export function lengths(s: Surface, x: Vector) {
  return s.weights.map((_, k) => length(x, s.ends[2 * k]!, s.ends[2 * k + 1]!))
}
export function target(s: Surface) {
  return s.mesh.x.map((v, i) => v * [1.24, 0.96, 0.79][i % 3]!)
}

// One row per edge, with opposite unit directions at its two ends.
// Expose both actions to check derivatives without forming the normal matrix.
export function linearize(s: Surface, x: Vector) {
  const { ends } = s,
    l = lengths(s, x),
    dirs = new Float64Array(3 * l.length)
  for (let e = 0; e < l.length; e++) {
    if (!(l[e]! > 0)) throw Error('Collapsed edge')
    const a = 3 * ends[2 * e]!,
      b = 3 * ends[2 * e + 1]!
    for (let j = 0; j < 3; j++) dirs[3 * e + j] = (x[a + j]! - x[b + j]!) / l[e]!
  }
  const forward: Apply = (v, out) => {
    for (let e = 0; e < l.length; e++) {
      const a = 3 * ends[2 * e]!,
        b = 3 * ends[2 * e + 1]!
      let value = 0
      for (let j = 0; j < 3; j++) value += dirs[3 * e + j]! * (v[a + j]! - v[b + j]!)
      out[e] = value
    }
  }
  const transpose: Apply = (r, out) => {
    out.fill(0)
    for (let e = 0; e < l.length; e++) {
      const a = 3 * ends[2 * e]!,
        b = 3 * ends[2 * e + 1]!
      for (let j = 0; j < 3; j++) {
        const d = dirs[3 * e + j]! * r[e]!
        out[a + j] = out[a + j]! + d
        out[b + j] = out[b + j]! - d
      }
    }
  }
  return { l, forward, transpose }
}
export function fit(s: Surface, goal: Vector, limit = 18, start = s.mesh.x, initialDamping = 0.01) {
  if (goal.length !== s.weights.length || !goal.every((v) => v > 0 && Number.isFinite(v)))
    throw Error('Invalid edge lengths')
  const norm = dot(goal, goal)
  function frame(x: Vector) {
    const r = lengths(s, x).map((v, i) => goal[i]! - v)
    const strain = new Float64Array(s.n)
    for (let k = 0; k < s.ends.length; k++) {
      const i = s.ends[k]!,
        e = k >> 1
      strain[i] = Math.max(strain[i]!, Math.abs(r[e]! / goal[e]!))
    }
    return { x, r, strain, error: Math.sqrt(dot(r, r) / norm) }
  }
  const frames = [frame(start.slice())]
  let damping = initialDamping
  for (let iter = 0; iter < limit; iter++) {
    const { x, r, error } = frames.at(-1)!
    if (error < 1e-9) break
    const { forward, transpose } = linearize(s, x)
    const rhs = new Float64Array(x.length),
      tmp = new Float64Array(goal.length)
    transpose(r, rhs)
    // Scalar damping and zero-start CG keep the update orthogonal to
    // infinitesimal rigid motions in exact arithmetic.
    const A: Apply = (v, y) => {
      forward(v, tmp)
      transpose(tmp, y)
      for (let i = 0; i < v.length; i++) y[i] = y[i]! + damping * v[i]!
    }
    const step = cg(A, new Float64Array(x.length).fill(1), rhs, 1e-5, 240)
    const trial = frame(x.map((v, i) => v + step.x[i]!))
    if (trial.error < error) {
      frames.push(trial)
      damping = Math.max(1e-9, damping * 0.25)
    } else damping *= 10
  }
  return frames
}

// A straight segment of squared lengths is induced by a segment of Gram
// matrices. For the affine targets here it has a smooth realization.
export function staged(s: Surface, goal: Vector, steps = 12, initialDamping = 0.01) {
  const base = lengths(s, s.mesh.x)
  const frames = [fit(s, base, 0)[0]!]
  for (let i = 1; i <= steps; i++) {
    const a = i / steps,
      next = base.map((v, k) => Math.sqrt((1 - a) * v * v + a * goal[k]! ** 2))
    frames.push(fit(s, next, 18, frames.at(-1)!.x, initialDamping).at(-1)!)
  }
  return frames
}
// Distances across the mesh can expose a fold even with exact edge lengths.
export function chordErrors(s: Surface, x: Vector, reference: Vector) {
  const worst = new Float64Array(s.n)
  for (let i = 0; i < s.n; i++)
    for (let k = 0; k < 12; k++) {
      const j = Math.floor((k * s.n) / 12)
      worst[i] = Math.max(worst[i]!, Math.abs(length(x, i, j) - length(reference, i, j)))
    }
  return worst
}
