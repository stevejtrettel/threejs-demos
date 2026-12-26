import { type V, sub, shift, dot, cross, norm, unit } from './geometry.ts'
import { type Ray, at } from './flow.ts'
import type { MeshConnectivity } from 'kit/mesh'
import { point } from '../ddg/mesh.ts'

// Intersect ray i with the moving strip between rays j and j+1 at equal
// time. Solve for the time and angular fractions by local least squares.
// These are sampled Maxwell candidates, not a certificate of minimality.
export function crossings(rays: Ray[], tolerance = 0.002) {
  const n = rays.length
  const foci = rays.map((r) => r.focus ?? Infinity)
  const times = foci.slice()
  const partners = new Float64Array(n).fill(NaN)
  for (let i = 0; i < n; i++) {
    const a = rays[i]!
    for (let offset = 3; offset < n - 3; offset++) {
      const b = rays[(i + offset) % n]!,
        c = rays[(i + offset + 1) % n]!
      const limit = Math.min(a.states.length, b.states.length, c.states.length)
      for (let k = 1; k < limit - 1 && k * a.dt < times[i]!; k++) {
        const x = a.states[k]!,
          y = b.states[k]!,
          z = c.states[k]!
        if (y.j <= 0 || z.j <= 0 || x.j <= 0) break
        const width = (Math.abs(y.j) * 6.5) / n + 2 * a.dt
        if (
          Math.abs(x.p[0]! - y.p[0]!) > width ||
          Math.abs(x.p[1]! - y.p[1]!) > width ||
          Math.abs(x.p[2]! - y.p[2]!) > width
        )
          continue
        const u = sub(y.p, x.p),
          v = sub(z.p, y.p)
        const denom = dot(v, v)
        if (denom < 1e-15) continue
        const f = -dot(u, v) / denom
        if (norm(shift(u, v, Math.min(1, Math.max(0, f)))) > 2.1 * a.dt) continue
        const a1 = a.states[k + 1]!.p,
          b1 = b.states[k + 1]!.p,
          c1 = c.states[k + 1]!.p
        const du = sub(sub(b1, a1), u),
          dv = sub(sub(c1, b1), v)
        let time = 0.5,
          angle = f
        for (let l = 0; l < 5; l++) {
          const col = shift(v, dv, time),
            row = shift(du, dv, angle)
          const r = shift(shift(u, du, time), col, angle)
          const aa = dot(col, col),
            bb = dot(row, row),
            ab = dot(col, row),
            d = aa * bb - ab * ab
          if (d < 1e-18) {
            time = -1
            break
          }
          angle += (ab * dot(row, r) - bb * dot(col, r)) / d
          time += (ab * dot(col, r) - aa * dot(row, r)) / d
        }
        if (!(time >= 0 && time <= 1 && angle >= 0 && angle <= 1)) continue
        const t = (k + time) * a.dt
        const error = norm(shift(shift(u, du, time), shift(v, dv, time), angle))
        if (
          error < tolerance &&
          t < foci[(i + offset) % n]! + a.dt &&
          t < foci[(i + offset + 1) % n]! + a.dt
        )
          if (t < times[i]!) {
            times[i] = t
            partners[i] = i + offset + angle
          }
      }
    }
  }
  return times.map((t, i) =>
    Number.isFinite(t)
      ? { time: t, partner: partners[i]!, p: at(rays[i]!, t), focus: t === rays[i]!.focus }
      : null,
  )
}

// Unfold adjacent faces about each crossed edge. At a vertex the straight
// continuation is ambiguous. Stop rather than choosing a face arbitrarily.
export function unfold(C: MeshConnectivity, face: number, v: V, length: number) {
  const { x: xyz } = C.mesh.geometry()
  const pos = (h: number) => point(xyz, C.tail(h))
  let h = C.side(face, 0)
  const a = pos(h),
    b = pos(C.next(h)),
    c = pos(C.previous(h))
  let p = a.map((x, i) => (x + b[i]! + c[i]!) / 3)
  const path: V[] = [p]
  let entry = -1
  for (let it = 0; it < 5000; it++) {
    const p0 = pos(h),
      p1 = pos(C.next(h)),
      p2 = pos(C.previous(h))
    const n = unit(cross(sub(p1, p0), sub(p2, p0)))
    v = unit(shift(v, n, -dot(n, v)))
    let best = Infinity,
      exit = -1,
      other = Infinity
    for (const k of [h, C.next(h), C.previous(h)]) {
      if (k === entry) continue
      const inward = cross(n, sub(pos(C.twin(k)), pos(k)))
      const rate = dot(inward, v)
      if (rate >= -1e-13) continue
      const t = dot(inward, sub(pos(k), p)) / rate
      if (t < best) {
        other = best
        best = t
        exit = k
      } else other = Math.min(other, t)
    }
    if (best >= length) {
      path.push(shift(p, v, length))
      return { path, reason: 'length' }
    }
    if (best < 0 || exit < 0) return { path, reason: 'degenerate' }
    p = shift(p, v, best)
    path.push(p)
    if (other - best < 1e-9) return { path, reason: 'vertex' }
    length -= best
    h = entry = C.twin(exit)
    if (C.face(h) === undefined) return { path, reason: 'rim' }
    const edge = unit(sub(pos(exit), pos(h)))
    const nextNormal = unit(cross(edge, sub(pos(C.previous(h)), pos(h))))
    const along = dot(edge, v)
    v = shift(
      edge.map((x) => x * along),
      cross(nextNormal, edge),
      Math.sqrt(Math.max(0, 1 - along * along)),
    )
  }
  return { path, reason: 'budget' }
}
