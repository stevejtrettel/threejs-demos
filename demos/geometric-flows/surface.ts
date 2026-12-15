import { assemble, sphere, torus, type Surface } from '../ddg/mesh.ts'
import { extrapolatedStep } from '../ddg/flow.ts'
import { cg } from '../ddg/fields.ts'
import { dot } from '../laplacian/solve.ts'
import type { Vector } from '../laplacian/grid.ts'

export function seed(ring: boolean, level: number, ripple: number) {
  const mesh = ring ? torus(2 ** (level + 1)) : sphere(level)
  for (let i = 0; i < mesh.x.length; i += 3) {
    const x = mesh.x[i]!,
      y = mesh.x[i + 1]!,
      z = mesh.x[i + 2]!
    const wave = ring ? Math.cos(4 * Math.atan2(y, x)) : x * (x * x - 3 * y * y) + 0.55 * (3 * z * z - 1)
    const axis = ring ? 0.9 / Math.hypot(x, y) : 0
    mesh.x[i] = x * (1 + ripple * wave * (1 - axis))
    mesh.x[i + 1] = y * (1 + ripple * wave * (1 - axis))
    mesh.x[i + 2] = z * (1 + ripple * wave)
  }
  return assemble(mesh)
}

// Discrete rescaling about the barycentric area centroid after each
// unconstrained step. The next step uses the rescaled metric.
export function normalizedStep(s: Surface, dt: number) {
  const { surface: t } = extrapolatedStep(s, dt)
  const scale = Math.sqrt(s.area / t.area)
  const x = t.mesh.x.slice()
  for (let k = 0; k < 3; k++) {
    let center = 0
    for (let i = 0; i < t.n; i++) center += t.mass[i]! * x[3 * i + k]!
    center /= t.area
    for (let i = k; i < x.length; i += 3) x[i] = center + scale * (x[i]! - center)
  }
  return assemble({ x, faces: s.mesh.faces })
}

// W = 1/4 (Kx)^T M^-1 (Kx). Here M is barycentric, so it varies
// smoothly even across right angles. Kx is the Euclidean area gradient.
export function bending(s: Surface) {
  const p = new Float64Array(s.mesh.x.length),
    tmp = new Float64Array(s.n)
  for (let k = 0; k < 3; k++) {
    s.stiffness(
      tmp.map((_, i) => s.mesh.x[3 * i + k]!),
      tmp,
    )
    for (let i = 0; i < s.n; i++) p[3 * i + k] = tmp[i]! / (2 * s.mass[i]!)
  }
  const density = s.mass.map((_, i) => p[3 * i]! ** 2 + p[3 * i + 1]! ** 2 + p[3 * i + 2]! ** 2)
  return { energy: dot(density, s.mass), density, p }
}

type V = [number, number, number]
const diff = (x: Vector, i: number, j: number): V => [
  x[3 * i]! - x[3 * j]!,
  x[3 * i + 1]! - x[3 * j + 1]!,
  x[3 * i + 2]! - x[3 * j + 2]!,
]
const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]

// ∇W = Hess(area) p − sum_faces avg(|p|²) ∇area_face.
// Differentiate each face gradient n × opposite_edge / 2 along p.
export function gradient(s: Surface, { p, density } = bending(s)) {
  const { faces: f, x } = s.mesh
  const g = new Float64Array(x.length)
  for (let i = 0; i < f.length; i += 3) {
    const a = f[i]!,
      b = f[i + 1]!,
      c = f[i + 2]!
    const u = diff(x, b, a),
      v = diff(x, c, a),
      n = cross(u, v)
    const size = Math.hypot(...n)
    const dn = cross(diff(p, b, a), v),
      other = cross(u, diff(p, c, a))
    let component = 0
    for (let k = 0; k < 3; k++) {
      n[k] = n[k]! / size
      dn[k] = dn[k]! + other[k]!
      component += dn[k]! * n[k]!
    }
    const avg = (density[a]! + density[b]! + density[c]!) / 3
    for (let k = 0; k < 3; k++) dn[k] = (dn[k]! - component * n[k]!) / size - avg * n[k]!
    for (let j = 0; j < 3; j++) {
      const r = f[i + ((j + 1) % 3)]!,
        q = f[i + ((j + 2) % 3)]!,
        index = 3 * f[i + j]!
      const h = cross(dn, diff(x, q, r)),
        l = cross(n, diff(p, q, r))
      for (let k = 0; k < 3; k++) g[index + k] = g[index + k]! + 0.5 * (h[k]! + l[k]!)
    }
  }
  return g
}

// Stabilized descent. The two shifted solves damp fourth-order stiffness.
// The filter tends to the inverse mass as dt tends to zero.
export function willmoreStep(s: Surface, dt: number) {
  if (!(dt > 0 && Number.isFinite(dt))) throw Error('Invalid time step')
  const b = bending(s),
    g = gradient(s, b)
  const a = Math.sqrt(dt / 2)
  const diag = s.diagonal.map((v, i) => s.mass[i]! + a * v)
  const shift = (x: Vector, y: Vector) => {
    s.stiffness(x, y)
    for (let i = 0; i < s.n; i++) y[i] = s.mass[i]! * x[i]! + a * y[i]!
  }
  function solve(rhs: Vector) {
    const z = cg(shift, diag, rhs, 1e-9)
    if (!(z.error < 1e-7)) throw Error('Unresolved bending solve')
    return z.x
  }
  const dx = new Float64Array(g.length)
  for (let k = 0; k < 3; k++) {
    const z = solve(s.mass.map((_, i) => g[3 * i + k]!))
    const w = solve(z.map((v, i) => v * s.mass[i]!))
    for (let i = 0; i < s.n; i++) dx[3 * i + k] = -dt * w[i]!
  }
  const slope = dot(g, dx)
  for (let fraction = 1; fraction >= 1 / 1024; fraction /= 2) {
    const x = s.mesh.x.map((v, i) => v + fraction * dx[i]!)
    const trial = assemble({ x, faces: s.mesh.faces })
    if (bending(trial).energy <= b.energy + 1e-4 * fraction * slope) return { surface: trial, fraction }
  }
  throw Error('Bending energy line search stalled')
}
