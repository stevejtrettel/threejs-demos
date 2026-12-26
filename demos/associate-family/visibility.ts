import { blend, extent, limit, normal, point } from './model.ts'

// Approximate how much of the sky each side of this thin sheet can see.
// Use a coarse grid of oriented area elements in chart space. We know
// dA = cosh²(v) du dv and the normals stay fixed, so only the positions
// move. This is a soft visibility estimate, with no ray tracing or readback.
export function visibilitySamples() {
  const w = 41,
    h = 21,
    size = w * h
  const area = new Float32Array(size)
  const c = new Float32Array(3 * size),
    d = c.slice(),
    n = c.slice(),
    p = c.slice()
  const stepU = (2 * Math.PI) / (w - 1),
    stepV = (2 * extent) / (h - 1)
  for (let i = 0; i < size; i++) {
    const x = i % w,
      y = Math.floor(i / w)
    const u = x * stepU - Math.PI,
      v = y * stepV - extent
    c.set(point(u, v, 0), 3 * i)
    d.set(point(u, v, limit), 3 * i)
    n.set(normal(u, v), 3 * i)
    area[i] =
      ((Math.cosh(v) ** 2 * stepU * stepV) / Math.PI) *
      (x === 0 || x === w - 1 ? 0.5 : 1) *
      (y === 0 || y === h - 1 ? 0.5 : 1)
  }
  const values = new Uint8Array(size * 2)
  const sum = new Float32Array(size * 2)
  function update(angle: number) {
    blend(p, c, d, angle)
    sum.fill(0)
    // Evaluate both directions for each pair. Projected solid angle
    // falls off as 1/r². Regularize near contact by the patch radius.
    for (let i = 0; i < size; i++) {
      const a = 3 * i
      for (let j = 0; j < i; j++) {
        const b = 3 * j
        const x = p[b]! - p[a]!,
          y = p[b + 1]! - p[a + 1]!,
          z = p[b + 2]! - p[a + 2]!
        const r2 = x * x + y * y + z * z + area[i]! + area[j]!
        const ci = x * n[a]! + y * n[a + 1]! + z * n[a + 2]!
        const cj = x * n[b]! + y * n[b + 1]! + z * n[b + 2]!
        const weight = Math.abs(ci * cj) / (r2 * r2)
        sum[2 * i + (ci < 0 ? 1 : 0)]! += area[j]! * weight
        sum[2 * j + (cj > 0 ? 1 : 0)]! += area[i]! * weight
      }
    }
    for (let i = 0; i < values.length; i++) values[i] = Math.round(255 * Math.exp(-2.4 * sum[i]!))
  }
  return { values, w, h, update }
}
