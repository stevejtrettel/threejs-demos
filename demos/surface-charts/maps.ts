import { type Mesh, point } from '../ddg/mesh.ts'
import { cg } from '../ddg/fields.ts'
import { Topology } from '../half-edge/topology.ts'
import { frame, type Chart } from '../harmonic-map/model.ts'
import { type Surface, shape, sub, dot, cross, distance } from '../surface-paths/geometry.ts'
import { shooter } from '../surface-paths/maxwell.ts'

// Least-squares conformal map. Each face supplies the two Cauchy–Riemann
// residuals in its own orthonormal frame. Eliminate two pinned vertices.
export function conformal(mesh: Mesh) {
  const top = new Topology(mesh.x.length / 3, mesh.faces)
  if (top.chi !== 1 || top.boundary.length !== 1) throw Error('Expected a disk')
  const rim: number[] = []
  let e = top.boundary[0]!
  do {
    rim.push(top.tail[e]!)
    e = top.next[e]!
  } while (e !== top.boundary[0])
  const a = rim[0]!,
    b = rim[Math.floor(rim.length / 2)]!
  const n = top.V,
    diag = new Float64Array(2 * n),
    rhs = diag.slice()
  const indices: number[] = [],
    coeff: number[] = []
  for (let f = 0; f < top.F; f++) {
    const t = frame(mesh, f),
      scale = Math.sqrt((t.l * t.h) / 2)
    const x = [-1 / t.l, 1 / t.l, 0],
      y = [(t.d / t.l - 1) / t.h, -t.d / t.l / t.h, 1 / t.h]
    for (const row of [
      [...x, ...y.map((v) => -v)],
      [...y, ...x],
    ]) {
      const start = indices.length
      let constant = 0
      for (let k = 0; k < 6; k++) {
        const i = mesh.faces[3 * f + (k % 3)]!,
          j = i + (k >= 3 ? n : 0),
          w = scale * row[k]!
        indices.push(j)
        if (i === a || i === b) {
          if (k < 3) constant += w * (i === a ? -1 : 1)
          coeff.push(0)
        } else {
          coeff.push(w)
          diag[j]! += w * w
        }
      }
      for (let k = start; k < start + 6; k++) rhs[indices[k]!]! -= coeff[k]! * constant
    }
  }
  for (const i of [a, b, a + n, b + n]) diag[i] = 1
  const apply = (x: Float64Array, out: Float64Array) => {
    out.fill(0)
    for (let j = 0; j < indices.length; j += 6) {
      let d = 0
      for (let k = j; k < j + 6; k++) d += coeff[k]! * x[indices[k]!]!
      for (let k = j; k < j + 6; k++) out[indices[k]!]! += coeff[k]! * d
    }
    for (const i of [a, b, a + n, b + n]) out[i] = x[i]!
  }
  const solve = cg(apply, diag, rhs, 1e-10, 2500)
  if (!(solve.error < 1e-8)) throw Error('Conformal solve stalled. Try a smaller patch.')
  const u = solve.x.slice(0, n),
    v = solve.x.slice(n)
  u[a] = -1
  u[b] = 1
  return { u, v, pins: [a, b], residual: solve.error }
}
function basis(mesh: Mesh, s: Surface) {
  const p = point(mesh.x, 0),
    q = shape(s, p)
  const [a, b, c] = [0, 1, 2].map((i) => point(mesh.x, mesh.faces[i]!))
  const sign = dot(q.n, cross(sub(b!, a!), sub(c!, a!))) < 0 ? -1 : 1
  return { p, q, sign }
}
export function tangent(mesh: Mesh, s: Surface) {
  const { p, q, sign } = basis(mesh, s)
  const u = new Float64Array(mesh.x.length / 3),
    v = u.slice()
  for (let i = 0; i < u.length; i++) {
    const r = sub(point(mesh.x, i), p)
    u[i] = dot(q.e, r)
    v[i] = sign * dot(q.f, r)
  }
  return { u, v }
}

// Invert exp by shooting, seeding each solve from already reached neighbors.
// The angular Jacobi derivative and terminal velocity are orthogonal.
export function logarithm(mesh: Mesh, s: Surface, radius: number) {
  const { p, q, sign } = basis(mesh, s),
    shoot = shooter(s, p)
  const n = mesh.x.length / 3,
    top = new Topology(n, mesh.faces)
  const u = new Float64Array(n),
    v = u.slice(),
    valid = new Uint8Array(n)
  valid[0] = 1
  let gap = 0
  for (let i = 1; i < n; i++) {
    const target = point(mesh.x, i),
      r = sub(target, p)
    const seeds: [number, number][] = []
    let h = top.outgoing[i]!
    do {
      const j = top.head(h)
      if (j && valid[j]) seeds.push([Math.atan2(sign * v[j]!, u[j]!), Math.hypot(u[j]!, v[j]!)])
      h = top.rotate(h)
    } while (h !== top.outgoing[i])
    seeds.push([Math.atan2(dot(q.f, r), dot(q.e, r)), distance(p, target)])
    for (let [a, t] of seeds) {
      for (let k = 0; k < 10; k++) {
        if (!(t > 0 && t < radius * 1.1)) break
        const z = shoot(a, t)
        if (!z || z.focus !== null) break
        const d = sub(target, z.p),
          err = distance(target, z.p)
        if (err < 2e-7) {
          u[i] = t * Math.cos(a)
          v[i] = sign * t * Math.sin(a)
          valid[i] = 1
          gap = Math.max(gap, err)
          break
        }
        const scale = dot(z.angular, z.angular)
        if (scale < 1e-14) break
        a += Math.max(-0.65, Math.min(0.65, dot(d, z.angular) / scale))
        t += dot(d, z.v)
      }
      if (valid[i]) break
    }
  }
  return { u, v, valid, gap }
}
export function normalize({ u, v }: Chart) {
  const x = (Math.max(...u) + Math.min(...u)) / 2,
    y = (Math.max(...v) + Math.min(...v)) / 2
  let r = 0
  for (let i = 0; i < u.length; i++) r = Math.max(r, Math.abs(u[i]! - x), Math.abs(v[i]! - y))
  if (!(r > 0)) throw Error('Collapsed chart')
  return { u: u.map((a) => (a - x) / r), v: v.map((b) => (b - y) / r) }
}

// Strict crossings of nonadjacent rim edges. Tangencies and coincidences
// need separate predicates, so zero crossings is only a diagnostic.
export function rimCrossings(mesh: Mesh, { u, v }: Chart) {
  const top = new Topology(u.length, mesh.faces)
  const edges: number[] = []
  for (let h = 0; h < top.H; h++) if (top.exterior(h)) edges.push(h)
  const side = (a: number, b: number, c: number) =>
    (u[b]! - u[a]!) * (v[c]! - v[a]!) - (v[b]! - v[a]!) * (u[c]! - u[a]!)
  let count = 0
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i]!,
      a = top.tail[e]!,
      b = top.head(e)
    for (let j = 0; j < i; j++) {
      const h = edges[j]!,
        c = top.tail[h]!,
        d = top.head(h)
      if (a === c || a === d || b === c || b === d) continue
      if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) count++
    }
  }
  return count
}
