// Independent of the expression graph and the implicit differentiation.
// Bisect the original cubic, enumerate a Euclidean superset of slopes,
// filter it with the marked quadratic form and take the shoelace area.
import { generateCurves } from '../_shared/markoff.ts'

export function referenceArea(n, [a, b]) {
  function triple(s) {
    const h = 3 + s,
      u = a / Math.sqrt(2),
      v = b / Math.sqrt(6)
    return { x: h + u + v, y: h - u + v, z: h - 2 * v }
  }
  let lo = -0.25,
    hi = 0.25
  for (let i = 0; i < 55; i++) {
    const m = (lo + hi) / 2,
      { x, y, z } = triple(m)
    if (x * x + y * y + z * z > x * y * z) lo = m
    else hi = m
  }
  const half = generateCurves(triple((lo + hi) / 2), Math.ceil(Math.SQRT2 * n))
    .filter(({ slope: { p, q } }) => p * p - p * q + q * q <= n * n)
    .map(({ slope: { p, q }, length }) => [p / length, q / length])
    .sort(([x, y], [u, v]) => Math.atan2(y, x) - Math.atan2(v, u))
  const all = half.concat(half.map(([x, y]) => [-x, -y]))
  return all.reduce((area, [x, y], i) => {
    const [u, v] = all[(i + 1) % all.length]
    return area + (x * v - y * u) / 2
  }, 0)
}

export function secondDifference(n, [a, b], h) {
  const f = j => referenceArea(n, [a + j * h, b])
  return (16 * (f(1) + f(-1)) - 30 * f(0) - f(2) - f(-2)) / (12 * h * h)
}
