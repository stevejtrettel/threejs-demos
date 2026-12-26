import { kernels } from 'kit/math/discrete'
import { connectivity } from 'kit/mesh'
import type { TriangleMesh } from 'kit/mesh-fields'
import { length } from '../ddg/mesh.ts'

// Scale sinh(l/2) on a fixed triangulation. The input Euclidean lengths
// are the limiting small-scale data. The target angles live in H².
export function uniformize(mesh: TriangleMesh) {
  const t = connectivity(mesh)
  const { x: xyz } = mesh.geometry()
  if (t.loops().length || t.euler >= 0)
    throw Error('Expected a closed negative Euler characteristic mesh')
  const base = Float64Array.from(
    { length: t.edges },
    (_, e) => length(xyz, t.tail(2 * e), t.head(2 * e)) / 2,
  )
  const u = new Float64Array(t.vertices),
    angle = new Float64Array(2 * t.edges),
    L = new Float64Array(t.edges)
  const K = new Float64Array(t.vertices),
    diag = new Float64Array(t.vertices),
    off = new Float64Array(2 * t.edges)
  function evaluate() {
    K.fill(2 * Math.PI)
    diag.fill(0)
    for (let e = 0; e < t.edges; e++)
      L[e] = 2 * Math.asinh(base[e]! * Math.exp(0.5 * (u[t.tail(2 * e)]! + u[t.head(2 * e)]!)))
    for (let h = 0; h < 2 * t.edges; h++) {
      const i = t.tail(h),
        a = L[t.next(h) >> 1]!,
        b = L[t.previous(h) >> 1]!,
        c = L[h >> 1]!,
        s = (a + b + c) / 2
      if (!(s > Math.max(a, b, c))) return Infinity
      const cot = (x: number) => 1 / Math.tanh(x)
      const A = (angle[h] =
        2 *
        Math.atan(
          Math.sqrt((Math.sinh(s - b) * Math.sinh(s - c)) / (Math.sinh(s) * Math.sinh(s - a))),
        ))
      K[i]! -= A
      // Differentiate log tan(A/2), with dl_ij/du_i = tanh(l_ij/2).
      const q = Math.sin(A) / 4,
        B = cot(s - b),
        C = cot(s - c),
        D = cot(s),
        E = cot(s - a)
      const da = q * (B + C - D + E) * Math.tanh(a / 2),
        db = q * (-B + C - D - E) * Math.tanh(b / 2),
        dc = q * (B - C - D - E) * Math.tanh(c / 2)
      diag[i]! -= db + dc
      off[h] = -da - dc
    }
    // Each face contributes a symmetric derivative across each edge.
    let sum = 0
    for (const k of K) sum += k * k
    return Math.sqrt(sum)
  }
  let norm = evaluate(),
    steps = 0
  if (!Number.isFinite(norm)) throw Error('Invalid starting lengths')
  while (norm > 1e-9 && steps < 20) {
    const newton = kernels.jacobi((v, out) => {
      for (let i = 0; i < t.vertices; i++) out[i] = diag[i]! * v[i]!
      for (let h = 0; h < 2 * t.edges; h += 2) {
        const a = t.tail(h),
          b = t.head(h),
          w = off[h]! + off[h + 1]!
        out[a]! += w * v[b]!
        out[b]! += w * v[a]!
      }
    }, diag)
    const { x, status } = newton.solve(K, 1e-9, 2000)
    if (status !== 'converged') throw Error('Newton system failed')
    const old = u.slice()
    let ok = false
    for (let alpha = 1; alpha > 1e-7; alpha /= 2) {
      u.forEach((_, i) => (u[i] = old[i]! - alpha * x[i]!))
      const next = evaluate()
      if (next < norm) {
        norm = next
        ok = true
        break
      }
    }
    if (!ok) throw Error('Fixed triangulation stalled. Try a finer mesh.')
    steps++
  }
  if (!(norm <= 1e-9)) throw Error('Unresolved angle defects')
  const area = Math.PI * t.triangles - angle.reduce((a, b) => a + b, 0)
  return { u, L, angle, norm, steps, area }
}
export type P = [number, number]
export const add = ([x, y]: P, [a, b]: P): P => [x + a, y + b]
export const neg = ([x, y]: P): P => [-x, -y]
export const mul = ([x, y]: P, [a, b]: P): P => [x * a - y * b, x * b + y * a]
export const abs = (p: P) => Math.hypot(...p)
export const scale = ([x, y]: P, k: number): P => [x * k, y * k]
const conj = ([x, y]: P): P => [x, -y]
export const div = (a: P, b: P) => scale(mul(a, conj(b)), 1 / abs(b) ** 2)
const unit = (a: P) => scale(a, 1 / abs(a))
const shift = (a: P, z: P) => div(add(a, z), add([1, 0], mul(conj(a), z)))
export type Motion = { a: P; b: P; r: P }
export const apply = (g: Motion, z: P) => shift(g.b, mul(g.r, shift(neg(g.a), z)))
const origin: P = [0, 0]
export const identity: Motion = { a: origin, b: origin, r: [1, 0] }
export function compose(g: Motion, f: Motion): Motion {
  const b = apply(g, apply(f, origin))
  const r = unit(shift(neg(b), apply(g, apply(f, [0.5, 0]))))
  return { a: origin, b, r }
}
export function develop(mesh: TriangleMesh, { angle, L }: ReturnType<typeof uniformize>) {
  const t = connectivity(mesh)
  const z: P[] = [],
    queue = [t.side(0, 0)],
    seen = new Set([0])
  z[queue[0]!] = origin
  z[t.next(queue[0]!)] = [Math.tanh(L[queue[0]! >> 1]! / 2), 0]
  for (const h of queue) {
    const a = z[h]!,
      b = z[t.next(h)]!,
      k = t.previous(h)
    const r = unit(shift(neg(a), b))
    z[k] = shift(
      a,
      mul(r, scale([Math.cos(angle[h]!), Math.sin(angle[h]!)], Math.tanh(L[k >> 1]! / 2))),
    )
    for (const e of [h, t.next(h), k]) {
      const twin = e ^ 1,
        f = t.face(twin)!
      if (seen.has(f)) continue
      seen.add(f)
      queue.push(twin)
      z[twin] = z[t.next(e)]!
      z[t.next(twin)] = z[e]!
    }
  }
  const generators: Motion[] = []
  for (let h = 0; h < 2 * t.edges; h++) {
    const a = z[h]!,
      b = z[t.next(h ^ 1)]!
    if (abs(add(a, neg(b))) < 1e-8) continue
    const r = unit(div(shift(neg(b), z[h ^ 1]!), shift(neg(a), z[t.next(h)]!)))
    const g = { a, b, r },
      p = apply(g, origin)
    if (!generators.some(m => abs(add(apply(m, origin), neg(p))) < 1e-7)) generators.push(g)
  }
  // In Klein coordinates the bisector of 0 and a Poincare point p is x·p=|p|².
  let poly: P[] = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]
  function clip(p: P) {
    const side = ([x, y]: P) => p[0] * (x - p[0]) + p[1] * (y - p[1])
    const next: P[] = []
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i]!,
        b = poly[(i + 1) % poly.length]!,
        u = side(a),
        v = side(b)
      if (u <= 0) next.push(a)
      if (u > 0 !== v > 0) next.push(add(a, scale(add(b, neg(a)), u / (u - v))))
    }
    poly = next
  }
  let orbit = [identity]
  const candidates: Motion[] = []
  const known = new Set(['0,0'])
  let polygon: P[] = [],
    area = 0
  for (let depth = 1; depth <= 4; depth++) {
    const layer: Motion[] = []
    for (const a of orbit)
      for (const g of generators) {
        const motion = compose(g, a),
          p = motion.b,
          key = p.map(x => Math.round(1e8 * x)).join(',')
        if (known.has(key) || abs(p) < 1e-7) continue
        known.add(key)
        layer.push(motion)
        candidates.push(motion)
        clip(p)
      }
    orbit = layer
    if (poly.some(p => abs(p) >= 1)) continue
    polygon = poly.map(p => scale(p, 1 / (1 + Math.sqrt(1 - abs(p) ** 2))))
    const n = polygon.length
    area = (n - 2) * Math.PI
    polygon.forEach((p, i) => {
      const ray = (k: number) => unit(shift(neg(p), polygon[(i + k + n) % n]!))
      area -= Math.acos(Math.min(1, Math.max(-1, mul(ray(-1), conj(ray(1)))[0])))
    })
    if (Math.abs(area - 4 * Math.PI) < 1e-6) break
  }
  if (Math.abs(area - 4 * Math.PI) > 1e-6) throw Error('Unresolved Dirichlet polygon')
  const neighbors = poly.map((v, i) => {
    const w = poly[(i + 1) % poly.length]!
    let best = Infinity,
      match: Motion | undefined
    for (const m of candidates) {
      const [x, y] = m.b
      const gap = ([a, b]: P) => Math.abs((a - x) * x + (b - y) * y)
      const err = gap(v) + gap(w)
      if (err < best) {
        best = err
        match = m
      }
    }
    if (!match || best > 1e-7) throw Error('Missing side pairing')
    return match
  })
  return { polygon, area, generators, neighbors, z }
}
