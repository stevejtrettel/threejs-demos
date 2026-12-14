export type V = number[]
export type System = (p: V) => [number, V][]
export type Frame = [V, V]
export const dot = (a: V, b: V) => a.reduce((sum, x, i) => sum + x * b[i]!, 0)
export const shift = (a: V, b: V, h = 1) => a.map((x, i) => x + h * b[i]!)
const unit = (a: V) => {
  const n = Math.sqrt(dot(a, a))
  return a.map((x) => x / n)
}
export function dist2(a: V, b: V) {
  let r = 0
  for (let i = 0; i < a.length; i++) r += (a[i]! - b[i]!) ** 2
  return r
}
// Orthogonalize equations and their right hand sides together.
function orthogonal(rows: [number, V][]) {
  const basis: [number, V][] = []
  for (let [f, v] of rows) {
    const scale = Math.sqrt(dot(v, v))
    for (const [g, w] of basis) {
      const d = dot(v, w)
      v = shift(v, w, -d)
      f -= d * g
    }
    const n = Math.sqrt(dot(v, v))
    if (!(n > 1e-9 * scale)) return null
    basis.push([f / n, v.map((x) => x / n)])
  }
  return basis
}
export function tangent(system: System, p: V, previous?: Frame): Frame | null {
  const rows = system(p)
  if (rows.length !== p.length - 2) throw Error('Expected two free dimensions')
  const normals = orthogonal(rows)
  if (!normals) return null
  const axes = p.map((_, i) => p.map((_, j) => Number(i === j)))
  const frame: V[] = []
  for (let i = 0; i < 2; i++) {
    const project = (a: V) => normals.reduce((v, [, w]) => shift(v, w, -dot(v, w)), a)
    let v = previous
      ? project(previous[i]!)
      : axes.map(project).reduce((a, b) => (dot(a, a) > dot(b, b) ? a : b))
    if (dot(v, v) < 0.04) return null
    v = unit(v)
    frame.push(v)
    normals.push([0, v])
  }
  return frame as Frame
}
// The two additional rows freeze tangent coordinates. For the dual mesh
// they instead constrain a point to a pair of perpendicular bisectors.
export function correct(system: System, prediction: V, planes: Frame) {
  let p = prediction
  for (let i = 0; i < 10; i++) {
    const d = shift(p, prediction, -1)
    const rows = system(p)
    for (const a of planes) rows.push([dot(d, a), a])
    const basis = orthogonal(rows)
    if (!basis) return null
    if (basis.every(([f]) => Math.abs(f) < 1e-11)) return p
    for (const [f, v] of basis) p = shift(p, v, -f)
  }
  return null
}
export type Chart = { p: V; frame: Frame; parent: number }
// Bucket the first three coordinates, then test actual distance in all
// dimensions. Hash collisions can add candidates but cannot discard sites.
export function buckets(width: number) {
  const cells = new Map<number, number[]>()
  const key = (x: number, y: number, z: number) => x + 4096 * y + 16777216 * z
  const cell = (p: V, i: number) => Math.floor((p[i] ?? 0) / width)
  function insert(p: V, i: number) {
    const id = key(cell(p, 0), cell(p, 1), cell(p, 2))
    const list = cells.get(id)
    if (list) list.push(i)
    else cells.set(id, [i])
  }
  function visit(p: V, test: (i: number) => boolean) {
    const x = cell(p, 0),
      y = cell(p, 1),
      z = cell(p, 2)
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        for (let k = -1; k <= 1; k++) {
          const list = cells.get(key(x + i, y + j, z + k))
          if (list?.some(test)) return true
        }
    return false
  }
  return { insert, visit }
}
export function grow(system: System, seed: V, h: number, limit = 12000) {
  if (!(h > 0)) throw Error('Invalid spacing')
  const initial = tangent(system, seed)
  const base = initial && correct(system, seed, initial)
  const frame = base && tangent(system, base)
  if (!base || !frame) throw Error('Choose a regular seed')
  const charts: Chart[] = [{ p: base, frame, parent: -1 }]
  const grid = buckets(h)
  grid.insert(base, 0)
  let rejected = 0
  for (let i = 0; i < charts.length; i++) {
    const { p, frame } = charts[i]!
    for (let j = 0; j < 12; j++) {
      // Rotate successive fans slightly to break symmetric four-way ties.
      const a = (Math.PI * (j % 6)) / 3 + (j >= 6 ? Math.PI / 6 : 0) + 0.09 * Math.sin(7 * i)
      const guess = shift(shift(p, frame[0], h * Math.cos(a)), frame[1], h * Math.sin(a))
      if (grid.visit(guess, (l) => dist2(charts[l]!.p, guess) < 0.4 * h * h)) continue
      const q = correct(system, guess, frame)
      if (!q || dist2(q, guess) > 0.16 * h * h) {
        rejected++
        continue
      }
      if (grid.visit(q, (l) => dist2(charts[l]!.p, q) < 0.75 * h * h)) continue
      const next = tangent(system, q, frame)
      if (!next) {
        rejected++
        continue
      }
      if (charts.length >= limit) return { charts, rejected, limited: true }
      grid.insert(q, charts.length)
      charts.push({ p: q, frame: next, parent: i })
    }
  }
  return { charts, rejected, limited: false }
}
