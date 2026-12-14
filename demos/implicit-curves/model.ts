import { roots } from '../_shared/equations/roots.ts'
export type Term = [number, number, number] // coefficient, x degree, y degree
export const names = ['Caustic', 'Cassini', 'Cubic']
export const radii = [3.5, 1.95, 1.65]
export const equations = [
  '(x² + y²)² − 8b(x³ − 3xy²) + 18b²(x² + y²) − 27b⁴ = 0,  b = a²',
  '((x − 1)² + y²)((x + 1)² + y²) = a⁴',
  'y² = x³ + 2(1 − a)x²',
]
export function polynomial(kind: number, a: number): Term[] {
  const radial: Term[] = [
    [1, 4, 0],
    [2, 2, 2],
    [1, 0, 4],
  ]
  const b = a * a
  if (kind === 0)
    return [
      ...radial,
      [-8 * b, 3, 0],
      [24 * b, 1, 2],
      [18 * b * b, 2, 0],
      [18 * b * b, 0, 2],
      [-27 * b ** 4, 0, 0],
    ]
  if (kind === 1) return [...radial, [-2, 2, 0], [2, 0, 2], [1 - a ** 4, 0, 0]]
  return [
    [1, 0, 2],
    [-1, 3, 0],
    [2 * (a - 1), 2, 0],
  ]
}
export function evaluate(terms: Term[], x: number, y: number) {
  return terms.reduce((s, [c, i, j]) => s + c * x ** i * y ** j, 0)
}
export function slice(terms: Term[], v: number, vertical: boolean, bound: number) {
  const coeff = [0, 0, 0, 0, 0]
  for (const [c, i, j] of terms) {
    const k = 4 - (vertical ? j : i)
    coeff[k] = coeff[k]! + c * v ** (vertical ? i : j)
  }
  return roots(coeff, bound)
}
// Translate in double precision before passing the local coefficients
// to the shader. This avoids cancellation when zoomed into a regular point.
export function local(terms: Term[], cx: number, cy: number, r: number) {
  const binomial = [[1], [1, 1], [1, 2, 1], [1, 3, 3, 1], [1, 4, 6, 4, 1]]
  const c = new Float64Array(25)
  for (const [k, m, n] of terms) {
    for (let i = 0; i <= m; i++)
      for (let j = 0; j <= n; j++) {
        const idx = i * 5 + j
        c[idx] =
          c[idx]! +
          k * binomial[m]![i]! * binomial[n]![j]! * cx ** (m - i) * cy ** (n - j) * r ** (i + j)
      }
  }
  return c
}

// Two rows of RGBA texels. At most four real roots on any line of either
// orientation. Store coordinates in the local viewport before rounding.
export function intersections(terms: Term[], cx: number, cy: number, r: number, n: number) {
  const data = new Float32Array(8 * (n + 1)).fill(100)
  for (let j = 0; j <= n; j++) {
    const h = ((2 * j) / n - 1) * r
    const xs = slice(terms, cy + h, false, Math.abs(cx) + r * 1.1)
    const ys = slice(terms, cx + h, true, Math.abs(cy) + r * 1.1)
    xs.forEach((x, i) => (data[4 * j + i] = (x - cx) / r))
    ys.forEach((y, i) => (data[4 * (n + 1 + j) + i] = (y - cy) / r))
  }
  return data
}
