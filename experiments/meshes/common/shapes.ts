import type { kernels } from 'kit/math/discrete'

type Triple = [number, number, number]

function unit([x, y, z]: Triple): Triple {
  const r = Math.hypot(x, y, z)
  return [x / r, y / r, z / r]
}

function determinant(a: Triple, b: Triple, c: Triple) {
  return a[0] * (b[1] * c[2] - b[2] * c[1])
    + a[1] * (b[2] * c[0] - b[0] * c[2])
    + a[2] * (b[0] * c[1] - b[1] * c[0])
}

/** The twelve vertices lie on three golden rectangles. Neighbors are the
 * pairs with positive inner product, so a face is a triple of neighbors. */
function icosahedron() {
  const golden = (1 + Math.sqrt(5)) / 2
  const points: Triple[] = []
  for (const a of [-1, 1]) {
    for (const b of [-golden, golden]) {
      points.push(unit([0, a, b]), unit([a, b, 0]), unit([b, 0, a]))
    }
  }
  const adjacent = (i: number, j: number) => {
    const p = points[i]!, q = points[j]!
    return p[0] * q[0] + p[1] * q[1] + p[2] * q[2] > 0
  }
  const faces: Triple[] = []
  for (let i = 0; i < 12; i++) {
    for (let j = 0; j < i; j++) {
      for (let k = 0; k < j; k++) {
        if (!adjacent(i, j) || !adjacent(j, k) || !adjacent(k, i)) continue
        const outward = determinant(points[i]!, points[j]!, points[k]!) > 0
        faces.push(outward ? [i, j, k] : [i, k, j])
      }
    }
  }
  return { points, faces }
}

/** An icosahedron subdivided `level` times on the unit sphere.
 * It has 10·4^level + 2 vertices. */
export function sphere(level: number): kernels.Mesh {
  if (!Number.isInteger(level) || level < 0 || level > 8) throw new RangeError('Expected sphere level 0–8')
  const { points, faces: coarsest } = icosahedron()
  let faces = coarsest
  for (let step = 0; step < level; step++) {
    const midpoints = new Map<string, number>()
    function midpoint(i: number, j: number) {
      const key = Math.min(i, j) + ',' + Math.max(i, j)
      const known = midpoints.get(key)
      if (known !== undefined) return known
      const p = points[i]!, q = points[j]!
      const id = points.push(unit([p[0] + q[0], p[1] + q[1], p[2] + q[2]])) - 1
      midpoints.set(key, id)
      return id
    }
    faces = faces.flatMap(([i, j, k]): Triple[] => {
      const a = midpoint(i, j)
      const b = midpoint(j, k)
      const c = midpoint(k, i)
      return [[i, a, c], [a, j, b], [c, b, k], [a, b, c]]
    })
  }
  return { x: Float64Array.from(points.flat()), faces: Uint32Array.from(faces.flat()) }
}

/** A torus of revolution about the z axis, with radii 0.9 and 0.38,
 * on a 2n by n grid. */
export function torus(n: number): kernels.Mesh {
  if (!Number.isInteger(n) || n < 3) throw new RangeError('Expected at least 3 rows')
  const x: number[] = []
  const faces: number[] = []
  const id = (i: number, j: number) => (j % n) * 2 * n + (i % (2 * n))
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < 2 * n; i++) {
      const u = (Math.PI * i) / n
      const v = (2 * Math.PI * j) / n
      const r = 0.9 + 0.38 * Math.cos(v)
      x.push(r * Math.cos(u), r * Math.sin(u), 0.38 * Math.sin(v))
      const a = id(i, j), b = id(i + 1, j), c = id(i + 1, j + 1), d = id(i, j + 1)
      faces.push(a, b, c, a, c, d)
    }
  }
  return { x: Float64Array.from(x), faces: Uint32Array.from(faces) }
}

/** Six triangular sectors of n rings, drawn on a unit hemisphere.
 * Ring k has 6k vertices, so the rim is the last 6n vertices. */
export function hemisphere(n: number): kernels.Mesh {
  if (!Number.isInteger(n) || n < 1) throw new RangeError('Expected a positive ring count')
  const x = [0, 0, 1]
  const faces: number[] = []
  const id = (k: number, j: number) => (k === 0 ? 0 : 1 + 3 * k * (k - 1) + (j % (6 * k)))
  for (let k = 1; k <= n; k++) {
    const polar = (Math.PI / 2) * (k / n)
    for (let j = 0; j < 6 * k; j++) {
      const angle = (2 * Math.PI * j) / (6 * k)
      x.push(Math.sin(polar) * Math.cos(angle), Math.sin(polar) * Math.sin(angle), Math.cos(polar))
      const inner = j - Math.floor(j / k)
      faces.push(id(k - 1, inner), id(k, j), id(k, j + 1))
      if (j % k < k - 1) faces.push(id(k - 1, inner), id(k, j + 1), id(k - 1, inner + 1))
    }
  }
  return { x: Float64Array.from(x), faces: Uint32Array.from(faces) }
}
