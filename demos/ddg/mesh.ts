import { kernels } from 'kit/math/discrete'
export type Mesh = kernels.Mesh
export type Surface = kernels.Surface
export const { point, length, assemble } = kernels

type V = [number, number, number]
const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const inner = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const unit = (a: V): V => {
  const l = Math.hypot(...a)
  return [a[0] / l, a[1] / l, a[2] / l]
}
export function sphere(level: number): Mesh {
  const p: V[] = [],
    phi = (1 + Math.sqrt(5)) / 2
  for (const a of [-1, 1])
    for (const b of [-phi, phi]) p.push(unit([0, a, b]), unit([a, b, 0]), unit([b, 0, a]))
  let f: V[] = []
  for (let i = 0; i < 12; i++)
    for (let j = 0; j < i; j++)
      for (let k = 0; k < j; k++) {
        const a = p[i]!,
          b = p[j]!,
          c = p[k]!
        if (Math.min(inner(a, b), inner(b, c), inner(c, a)) > 0)
          f.push(inner(a, cross(b, c)) > 0 ? [i, j, k] : [i, k, j])
      }
  for (let l = 0; l < level; l++) {
    const mids = new Map<string, number>()
    function mid(i: number, j: number) {
      const key = i < j ? i + ',' + j : j + ',' + i
      if (!mids.has(key)) {
        const a = p[i]!,
          b = p[j]!
        mids.set(key, p.length)
        p.push(unit([a[0] + b[0], a[1] + b[1], a[2] + b[2]]))
      }
      return mids.get(key)!
    }
    const next: V[] = []
    for (const [i, j, k] of f) {
      const a = mid(i, j),
        b = mid(j, k),
        c = mid(k, i)
      next.push([i, a, c], [a, j, b], [c, b, k], [a, b, c])
    }
    f = next
  }
  return { x: Float64Array.from(p.flat()), faces: Uint32Array.from(f.flat()) }
}
export function torus(n: number): Mesh {
  const points: number[] = [],
    faces: number[] = []
  const id = (i: number, j: number) => (j % n) * 2 * n + (i % (2 * n))
  for (let j = 0; j < n; j++)
    for (let i = 0; i < 2 * n; i++) {
      const u = (Math.PI * i) / n,
        v = (2 * Math.PI * j) / n,
        r = 0.9 + 0.38 * Math.cos(v)
      points.push(r * Math.cos(u), r * Math.sin(u), 0.38 * Math.sin(v))
      const a = id(i, j),
        b = id(i + 1, j),
        c = id(i + 1, j + 1),
        d = id(i, j + 1)
      faces.push(a, b, c, a, c, d)
    }
  return { x: Float64Array.from(points), faces: Uint32Array.from(faces) }
}
export function curvature(s: Surface, area = s.mass) {
  const mean = new Float64Array(s.n),
    v = new Float64Array(s.n)
  for (let j = 0; j < 3; j++) {
    s.stiffness(
      v.map((_, i) => s.mesh.x[3 * i + j]!),
      v,
    )
    for (let i = 0; i < v.length; i++) mean[i] = mean[i]! + v[i]! ** 2
  }
  return {
    gaussian: s.defect.map((d, i) => d / area[i]!),
    mean: mean.map((d, i) => Math.sqrt(d) / (2 * area[i]!)),
  }
}
