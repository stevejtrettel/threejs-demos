import { solveCycle, tau, type Loop } from '../curve-shortening/model.ts'
export type Winding = readonly [number, number]
export const R = 0.9,
  r = 0.38

// Leave angles unwrapped. Crossing a seam adds the deck transformation
// 2π(p,q). The displacement solved for below is strictly periodic.
export function loop([p, q]: Winding, n: number, wave: number) {
  if (!Number.isInteger(p) || !Number.isInteger(q) || (!p && !q) || !Number.isInteger(n) || n < 4)
    throw Error('Invalid loop')
  const x = new Float64Array(2 * n)
  for (let i = 0; i < n; i++) {
    const t = (tau * i) / n
    x[2 * i] = p * t + (p ? 0 : wave * 0.55 * Math.sin(3 * t))
    x[2 * i + 1] = q * t + 1.1 + (p ? wave * Math.sin(3 * t) : 0)
  }
  return x
}
function metric(v: number, flat: boolean) {
  return flat ? R : R + r * Math.cos(v)
}
export function length(x: Loop, [p, q]: Winding, flat: boolean) {
  let total = 0
  for (let i = 0; i < x.length; i += 2) {
    const j = (i + 2) % x.length
    const du = x[j]! - x[i]! + (j ? 0 : p * tau)
    const dv = x[j + 1]! - x[i + 1]! + (j ? 0 : q * tau)
    total += Math.hypot(metric(x[i + 1]! + dv / 2, flat) * du, r * dv)
  }
  return total
}

// Covariant acceleration divided by squared speed. Only the second
// differences are implicit. Connection terms use centered tangents.
export function intrinsicStep(x: Loop, [p, q]: Winding, flat: boolean, dt: number) {
  if (!(dt > 0 && Number.isFinite(dt))) throw Error('Invalid step')
  const d = new Float64Array(x.length / 2),
    rhs = new Float64Array(x.length)
  for (let i = 0; i < x.length; i += 2) {
    const a = (i + x.length - 2) % x.length,
      b = (i + 2) % x.length
    const v = x[i + 1]!,
      radius = metric(v, flat),
      sn = flat ? 0 : Math.sin(v)
    const u0 = x[i]! - x[a]! + (i ? 0 : p * tau),
      u1 = x[b]! - x[i]! + (b ? 0 : p * tau)
    const v0 = v - x[a + 1]! + (i ? 0 : q * tau),
      v1 = x[b + 1]! - v + (b ? 0 : q * tau)
    const du = (u0 + u1) / 2,
      dv = (v0 + v1) / 2
    const m = (radius ** 2 * (u0 * u0 + u1 * u1) + r * r * (v0 * v0 + v1 * v1)) / 2
    if (!(m > 0)) throw Error('Degenerate tangent')
    d[i / 2] = m + 2 * dt
    rhs[i] = dt * (u1 - u0 - (2 * r * sn * du * dv) / radius)
    rhs[i + 1] = dt * (v1 - v0 + (radius * sn * du * du) / r)
  }
  const delta = solveCycle(d, rhs, dt)
  return x.map((v, i) => v + delta[i]!)
}
export function shorten(w: Winding, flat: boolean, wave = 0.68, n = 256, steps = 360) {
  let x = loop(w, n, wave),
    time = 0
  const frames = []
  const duration = 2.5 * Math.max(1, w[0] ** 2)
  for (let i = 0; i <= steps; i++) {
    const t = duration * (i / steps) ** 2
    if (i) {
      const dt = t - time
      const full = intrinsicStep(x, w, flat, dt)
      const twice = intrinsicStep(intrinsicStep(x, w, flat, dt / 2), w, flat, dt / 2)
      x = twice.map((v, k) => 2 * v - full[k]!)
    }
    time = t
    frames.push({ x, time, length: length(x, w, flat) })
  }
  return frames
}

// Independent closed geodesic with monotone meridional angle.
// Unit speed and Clairaut's constant c = radius² du/ds determine
// both du/dv and ds/dv. Shoot for the required longitude per turn.
export function geodesicLength([p, q]: Winding, flat: boolean) {
  if (flat) return tau * Math.hypot(p * R, q * r)
  if (!q) return tau * Math.abs(p) * (R - r)
  if (!p) return tau * Math.abs(q) * r
  const n = 1024
  const radii = Float64Array.from({ length: n }, (_, i) => metric((tau * (i + 0.5)) / n, false))
  let lo = 0,
    hi = R - r,
    total = 0
  for (let iter = 0; iter < 52; iter++) {
    const c = (lo + hi) / 2
    total = 0
    let angle = 0
    for (const a of radii) {
      const ds = (r * a) / Math.sqrt(a * a - c * c)
      total += ds
      angle += (c * ds) / (a * a)
    }
    if (angle / n < Math.abs(p / q)) lo = c
    else hi = c
  }
  return (tau * Math.abs(q) * total) / n
}
