import assert from 'node:assert/strict'
import { assemble } from '../../../demos/ddg/mesh.ts'
import { emit } from 'kit/math/functions'

// Apply a smooth shear and nonuniform scaling. Avoid radial symmetry.
export function deform({ x, faces }) {
  const y = new Float64Array(x.length)
  for (let i = 0; i < x.length; i += 3) {
    const a = x[i],
      b = x[i + 1],
      c = x[i + 2]
    y[i] = 1.2 * a + 0.12 * b * c
    y[i + 1] = 0.9 * b + 0.17 * a
    y[i + 2] = 0.8 * c + 0.09 * a * a
  }
  return { x: y, faces }
}

export async function compileJS(f) {
  return (await import('data:text/javascript,' + encodeURIComponent(emit(f)))).default
}

// For positions X, d area = K(X) X, using the symmetric cotangent
// stiffness at these positions, without any division by vertex masses.
export function cotangent({ x, faces }) {
  const { area, stiffness, n } = assemble({ x, faces })
  const gradient = new Float64Array(x.length),
    input = new Float64Array(n),
    output = new Float64Array(n)
  for (let j = 0; j < 3; j++) {
    for (let i = 0; i < n; i++) input[i] = x[3 * i + j]
    stiffness(input, output)
    for (let i = 0; i < n; i++) gradient[3 * i + j] = output[i]
  }
  return { area, gradient }
}

// Direct cross-product derivative as a one-pass handwritten timing baseline.
// For an oriented face (a,b,c), grad_b = (c-a) cross (normal/2).
export function handwritten(faces) {
  return (x, g) => {
    g.fill(0)
    let total = 0
    for (let t = 0; t < faces.length; t += 3) {
      const a = 3 * faces[t],
        b = 3 * faces[t + 1],
        c = 3 * faces[t + 2]
      const ux = x[b] - x[a],
        uy = x[b + 1] - x[a + 1],
        uz = x[b + 2] - x[a + 2]
      const vx = x[c] - x[a],
        vy = x[c + 1] - x[a + 1],
        vz = x[c + 2] - x[a + 2]
      const X = uy * vz - uz * vy,
        Y = uz * vx - ux * vz,
        Z = ux * vy - uy * vx
      const length = Math.sqrt(X * X + Y * Y + Z * Z)
      if (!(length > 0 && Number.isFinite(length))) throw new RangeError('Degenerate triangle')
      total += 0.5 * length
      const s = 0.5 / length,
        nx = X * s,
        ny = Y * s,
        nz = Z * s
      const bx = vy * nz - vz * ny,
        by = vz * nx - vx * nz,
        bz = vx * ny - vy * nx
      const cx = ny * uz - nz * uy,
        cy = nz * ux - nx * uz,
        cz = nx * uy - ny * ux
      g[b] += bx
      g[b + 1] += by
      g[b + 2] += bz
      g[c] += cx
      g[c + 1] += cy
      g[c + 2] += cz
      g[a] -= bx + cx
      g[a + 1] -= by + cy
      g[a + 2] -= bz + cz
    }
    return total
  }
}

export function check(run, x, reference) {
  const g = new Float64Array(x.length).fill(NaN)
  const area = run(x, g)
  assert.ok(Math.abs(area - reference.area) < 2e-12 * reference.area)
  let error = 0,
    magnitude = 0,
    scaling = 0
  const translation = [0, 0, 0]
  for (let i = 0; i < g.length; i++) {
    error = Math.max(error, Math.abs(g[i] - reference.gradient[i]))
    magnitude = Math.max(magnitude, Math.abs(reference.gradient[i]))
    scaling += x[i] * g[i]
    translation[i % 3] += g[i]
  }
  const relative = error / magnitude
  assert.ok(relative < 1e-10, 'gradient relative infinity error ' + relative)
  assert.ok(translation.every((t) => Math.abs(t) < 1e-11))
  assert.ok(Math.abs(scaling - 2 * area) < 1e-10)
  return relative
}
