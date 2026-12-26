import { backwardEulerHeat, meanCurvatureStep, meshMetric, sample, type MeshMetric } from 'kit/mesh'
import { triangleMesh } from 'kit/mesh-fields'
import { prepare, requireComplete, solve } from 'kit/math/problems'
import { sphere, torus } from '../ddg/mesh.ts'

type Vector = Float64Array
const dot = (a: Vector, b: Vector) => a.reduce((sum, v, i) => sum + v * b[i]!, 0)

export function seed(ring: boolean, level: number, ripple: number) {
  const mesh = ring ? torus(2 ** (level + 1)) : sphere(level)
  for (let i = 0; i < mesh.x.length; i += 3) {
    const x = mesh.x[i]!,
      y = mesh.x[i + 1]!,
      z = mesh.x[i + 2]!
    const wave = ring
      ? Math.cos(4 * Math.atan2(y, x))
      : x * (x * x - 3 * y * y) + 0.55 * (3 * z * z - 1)
    const axis = ring ? 0.9 / Math.hypot(x, y) : 0
    mesh.x[i] = x * (1 + ripple * wave * (1 - axis))
    mesh.x[i + 1] = y * (1 + ripple * wave * (1 - axis))
    mesh.x[i + 2] = z * (1 + ripple * wave)
  }
  return meshMetric(triangleMesh(mesh))
}

export function flowStep(g: MeshMetric, dt: number) {
  return meshMetric(requireComplete(meanCurvatureStep(g, dt)))
}

// Discrete rescaling about the barycentric area centroid after each
// unconstrained step. The next step uses the rescaled metric.
export function normalizedStep(g: MeshMetric, dt: number) {
  const next = flowStep(g, dt)
  const scale = Math.sqrt(g.area / next.area)
  const { x, faces } = next.mesh.geometry()
  const center = [0, 1, 2].map(k => next.integral(sample(next.mesh, (...p) => p[k]!)) / next.area)
  return meshMetric(
    triangleMesh({ x: x.map((v, i) => center[i % 3]! + scale * (v - center[i % 3]!)), faces }),
  )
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

// W = Σ Aᵢ|pᵢ|², where p is half the gradient of area per unit area Aᵢ. Here
// Aᵢ is a third of the area around vertex i, so it varies smoothly even
// across right angles. The gradient at a corner is n × opposite edge / 2.
export function bending(g: MeshMetric) {
  const { x, faces: f } = g.mesh.geometry()
  const p = new Float64Array(x.length),
    mass = new Float64Array(g.mesh.vertices)
  for (let i = 0; i < f.length; i += 3) {
    const n = cross(diff(x, f[i + 1]!, f[i]!), diff(x, f[i + 2]!, f[i]!))
    const size = Math.hypot(...n)
    for (let j = 0; j < 3; j++) {
      const at = f[i + j]!
      const across = cross(n, diff(x, f[i + ((j + 2) % 3)]!, f[i + ((j + 1) % 3)]!))
      for (let k = 0; k < 3; k++) p[3 * at + k]! += across[k]! / (2 * size)
      mass[at]! += size / 6
    }
  }
  p.forEach((v, i) => (p[i] = v / (2 * mass[Math.floor(i / 3)]!)))
  const density = mass.map((_, i) => p[3 * i]! ** 2 + p[3 * i + 1]! ** 2 + p[3 * i + 2]! ** 2)
  return { energy: dot(density, mass), density, p, mass }
}

// ∇W = Hess(area) p − sum_faces avg(|p|²) ∇area_face.
// Differentiate each face gradient n × opposite_edge / 2 along p.
export function gradient(surface: MeshMetric, { p, density } = bending(surface)) {
  const { faces: f, x } = surface.mesh.geometry()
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
export function willmoreStep(surface: MeshMetric, dt: number) {
  if (!(dt > 0 && Number.isFinite(dt))) throw Error('Invalid time step')
  const { mesh } = surface
  const b = bending(surface),
    g = gradient(surface, b)
  // A heat step for time √(dt/2) is one shifted solve.
  const heat = prepare(surface, backwardEulerHeat({ dt: Math.sqrt(dt / 2), tolerance: 1e-9 }))
  const dx = new Float64Array(g.length)
  for (let k = 0; k < 3; k++) {
    const initial = mesh.field(b.mass.map((m, i) => g[3 * i + k]! / m))
    const w = requireComplete(solve({ initial, steps: 2 }, heat))
    for (let i = 0; i < mesh.vertices; i++) dx[3 * i + k] = -dt * w.at(i)
  }
  const slope = dot(g, dx)
  const { x: start, faces } = mesh.geometry()
  for (let fraction = 1; fraction >= 1 / 1024; fraction /= 2) {
    const x = start.map((v, i) => v + fraction * dx[i]!)
    const trial = meshMetric(triangleMesh({ x, faces }))
    if (bending(trial).energy <= b.energy + 1e-4 * fraction * slope)
      return { surface: trial, fraction }
  }
  throw Error('Bending energy line search stalled')
}
