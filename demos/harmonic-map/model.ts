import { Topology } from '../half-edge/topology.ts'
import { length, type Mesh } from '../ddg/mesh.ts'
import { cg } from '../ddg/fields.ts'

export type Shape = 'cap' | 'saddle' | 'waves' | 'plane'
const tau = 2 * Math.PI
// Six triangular sectors with k intervals per sector on ring k.
export function disk(kind: Shape, n: number): Mesh {
  if (!Number.isInteger(n) || n < 1) throw Error('Expected a positive ring count')
  const x = [0, 0, kind === 'cap' ? 1 : 0],
    faces: number[] = []
  const id = (k: number, j: number) => (k ? 1 + 3 * k * (k - 1) + (j % (6 * k)) : 0)
  for (let k = 1; k <= n; k++)
    for (let j = 0; j < 6 * k; j++) {
      const r = k / n,
        a = (tau * j) / (6 * k),
        u = r * Math.cos(a),
        v = r * Math.sin(a)
      if (kind === 'cap') {
        const t = (r * Math.PI) / 2
        x.push(Math.sin(t) * Math.cos(a), Math.sin(t) * Math.sin(a), Math.cos(t))
      } else
        x.push(
          u,
          v,
          kind === 'plane'
            ? 0
            : kind === 'saddle'
              ? 0.64 * (u * u - v * v)
              : 0.38 * Math.sin(4 * u) * Math.cos(4 * v) + 0.27 * r ** 3 * Math.sin(3 * a),
        )
      const i = j - Math.floor(j / k)
      faces.push(id(k - 1, i), id(k, j), id(k, j + 1))
      if (j % k < k - 1) faces.push(id(k - 1, i), id(k, j + 1), id(k - 1, i + 1))
    }
  return { x: Float64Array.from(x), faces: Uint32Array.from(faces) }
}

// Coordinates of C in a positively oriented frame with A = 0 and B = (l,0).
export function frame(mesh: Mesh, f: number) {
  const { x, faces } = mesh
  const a = faces[3 * f]!,
    b = faces[3 * f + 1]!,
    c = faces[3 * f + 2]!
  const l = length(x, a, b),
    m = length(x, a, c),
    r = length(x, b, c)
  const d = (l * l + m * m - r * r) / (2 * l),
    h = Math.sqrt(m * m - d * d)
  if (!(l > 0 && h > 1e-12 * m)) throw Error('Degenerate source triangle')
  return { a, b, c, l, d, h }
}
export function circle(mesh: Mesh, top: Topology, warp = 0) {
  if (Math.abs(warp) >= 1) throw Error('Boundary speed must be positive')
  const rim: number[] = []
  let e = top.boundary[0]!
  do {
    rim.push(top.tail[e]!)
    e = top.prev[e]!
  } while (e !== top.boundary[0])
  const anchor = rim.indexOf(Math.min(...rim))
  const ids = rim.slice(anchor).concat(rim.slice(0, anchor))
  const ds = ids.map((i, j) => length(mesh.x, i, ids[(j + 1) % ids.length]!))
  const perimeter = ds.reduce((a, b) => a + b, 0)
  const u = new Float64Array(top.V),
    v = u.slice()
  let s = 0
  ids.forEach((i, j) => {
    const t = (tau * s) / perimeter,
      a = t + warp * Math.sin(t)
    u[i] = Math.cos(a)
    v[i] = Math.sin(a)
    s += ds[j]!
  })
  return { u, v }
}
export type Chart = { u: Float64Array; v: Float64Array }
export function harmonic(mesh: Mesh, uniform = false, warp = 0) {
  const top = new Topology(mesh.x.length / 3, mesh.faces)
  if (top.boundary.length !== 1 || top.chi !== 1) throw Error('Expected a disk with one rim')
  const weights = new Float64Array(top.E)
  if (uniform) weights.fill(1)
  else
    for (let f = 0; f < top.F; f++) {
      const { l, d, h } = frame(mesh, f)
      const e = top.first[f]!
      for (const [index, cot] of [
        [e, (h * h + d * (d - l)) / (l * h)],
        [top.next[e]!, d / h],
        [top.prev[e]!, (l - d) / h],
      ] as const)
        weights[index >> 1]! += cot / 2
    }
  const fixed = circle(mesh, top, warp)
  const free = new Int32Array(top.V).fill(-1)
  let n = 0
  for (let i = 0; i < top.V; i++) if (!top.onBoundary(i)) free[i] = n++
  const diag = new Float64Array(n),
    bu = diag.slice(),
    bv = diag.slice()
  const rows: number[] = [],
    cols: number[] = [],
    values: number[] = []
  // Eliminate the fixed degrees of freedom, preserving symmetry for CG.
  for (let e = 0; e < top.H; e++) {
    const i = free[top.tail[e]!]!,
      j = top.tail[e ^ 1]!,
      w = weights[e >> 1]!
    if (i < 0) continue
    diag[i]! += w
    if (free[j]! < 0) {
      bu[i]! += w * fixed.u[j]!
      bv[i]! += w * fixed.v[j]!
    } else {
      rows.push(i)
      cols.push(free[j]!)
      values.push(w)
    }
  }
  const apply = (x: Float64Array, y: Float64Array) => {
    for (let i = 0; i < n; i++) y[i] = diag[i]! * x[i]!
    for (let k = 0; k < rows.length; k++) y[rows[k]!]! -= values[k]! * x[cols[k]!]!
  }
  const a = cg(apply, diag, bu),
    b = cg(apply, diag, bv)
  const residual = Math.max(a.error, b.error)
  if (!(residual < 1e-9)) throw Error('Dirichlet solve did not converge')
  free.forEach((j, i) => {
    if (j >= 0) {
      fixed.u[i] = a.x[j]!
      fixed.v[i] = b.x[j]!
    }
  })
  return { ...fixed, residual, iterations: Math.max(a.steps, b.steps) }
}
export function distortion(mesh: Mesh, chart: Chart) {
  const count = mesh.faces.length / 3,
    ratio = new Float64Array(count),
    area = ratio.slice()
  let flips = 0,
    collapsed = 0,
    energy = 0,
    total = 0,
    mapped = 0,
    defect = 0
  for (let f = 0; f < count; f++) {
    const { a, b, c, l, d, h } = frame(mesh, f)
    function gradient(x: Float64Array) {
      const dx = (x[b]! - x[a]!) / l
      return [dx, (x[c]! - x[a]! - d * dx) / h] as const
    }
    const [ux, uy] = gradient(chart.u),
      [vx, vy] = gradient(chart.v)
    const det = ux * vy - uy * vx,
      tr = ux * ux + uy * uy + vx * vx + vy * vy
    // Compute σ_max directly to avoid cancellation near a conformal triangle.
    const big = (Math.hypot(ux + vy, vx - uy) + Math.hypot(ux - vy, vx + uy)) / 2
    const source = (l * h) / 2
    area[f] = det
    ratio[f] = det === 0 ? Infinity : (big * big) / Math.abs(det)
    if (det < 0) flips++
    if (Math.abs(det) <= 1e-12 * tr) collapsed++
    total += source
    mapped += source * det
    energy += (source * tr) / 2
    defect += source * Math.log(ratio[f]!) ** 2
  }
  return { ratio, area, flips, collapsed, energy, total, mapped, rms: Math.sqrt(defect / total) }
}
