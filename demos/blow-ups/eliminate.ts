import { roots } from '../_shared/equations/roots.ts'
import { integers, restrict, resultant } from '../_shared/equations/resultant.ts'
import { derivative, value, type Poly } from './polynomial.ts'
import type { Point } from '../find-curve/field.ts'

// Ascending integer coefficients. Keep the discriminant calculation exact
// until the final real-root search, especially for repeated factors.
type Z = bigint[]
const abs = (n: bigint) => (n < 0n ? -n : n)
function gcd(a: bigint, b: bigint) {
  while (b) [a, b] = [b, a % b]
  return abs(a)
}
function primitive(p: Z) {
  while (p.at(-1) === 0n) p.pop()
  const g = p.reduce(gcd, 0n)
  return p.map((x) => x / g)
}
function divide(a: Z, b: Z) {
  const q: Z = Array(Math.max(0, a.length - b.length + 1)).fill(0n)
  let r = a.slice()
  while (r.length >= b.length) {
    const k = r.length - b.length,
      c = r.at(-1)!,
      d = b.at(-1)!
    if (c % d !== 0n) {
      r = r.map((v) => v * d)
      for (let i = 0; i < q.length; i++) q[i] = q[i]! * d
    }
    const f = r.at(-1)! / d
    q[k] = f
    for (let i = 0; i < b.length; i++) r[k + i] = r[k + i]! - f * b[i]!
    while (r.at(-1) === 0n) r.pop()
  }
  return { r: primitive(r), q: primitive(q) }
}
function squareFree(p: Z) {
  let a = p,
    b = primitive(p.slice(1).map((c, i) => c * BigInt(i + 1)))
  while (b.length) {
    const next = divide(a, b).r
    a = b
    b = next
  }
  return divide(p, a).q
}
// Specialize F(x,y) along (x,y)=(z,tz+w), giving a polynomial in z.
// The projection w=y−tx has a critical value at every singular point.
// Interpolate its resultant at consecutive integers in the Newton basis.
function projection(p: Poly, coeff: Z, n: number, t: number) {
  const degree = n * (n - 1)
  const differences = Array.from({ length: degree + 1 }, (_, i) => {
    const w = BigInt(i - Math.floor(degree / 2))
    const f = restrict(p, coeff, n, t, w)
    return resultant(f)
  })
  let factorial = 1n,
    basis = [1n]
  const out: Z = Array(degree + 1).fill(0n)
  for (let i = 0; i <= degree; i++) {
    const c = differences[0]! / factorial
    for (let j = 0; j < basis.length; j++) out[j] = out[j]! + c * basis[j]!
    const shift = BigInt(Math.floor(degree / 2) - i)
    basis = Array.from({ length: i + 2 }, (_, j) => (basis[j - 1] ?? 0n) + shift * (basis[j] ?? 0n))
    factorial *= BigInt(i + 1)
    for (let j = 0; j < degree - i; j++) differences[j] = differences[j + 1]! - differences[j]!
  }
  const disc = primitive(out)
  if (!disc.length) throw Error('Repeated polynomial factor. Remove multiplicities first.')
  const simple = squareFree(disc)
  const nums = simple.reverse().map(Number)
  if (!nums.every(Number.isFinite)) throw Error('Projection coefficients are too large.')
  return roots(nums, 2 * (1 + Math.abs(t)))
}
export function singularities(p: Poly) {
  const n = Math.max(...p.map(([i, j]) => i + j))
  const coeff = integers(p)
  const dirs = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5].filter(
    (t) =>
      p.reduce((s, [i, j], l) => (i + j === n ? s + coeff[l]! * BigInt(t) ** BigInt(j) : s), 0n) !== 0n,
  )
  const a = dirs[0]!,
    b = dirs[1]!
  const first = projection(p, coeff, n, a),
    second = projection(p, coeff, n, b)
  const hits: Point[] = []
  const equations = [p, derivative(p, 0), derivative(p, 1)]
  // Scale by the terms at the candidate. A coefficient norm alone accepts
  // spurious crossings of projection fibers near a high-order singularity.
  function vanishes(f: Poly, q: Point) {
    const magnitude = f.reduce(
      (s, [i, j, c]) => s + Math.abs(c) * Math.abs(q.x) ** i * Math.abs(q.y) ** j,
      0,
    )
    return Math.abs(value(f, q)) <= 1e-9 * magnitude
  }
  const snap = (x: number) => (Math.abs(x) < 1e-12 ? 0 : x)
  for (const u of first)
    for (const v of second) {
      const x = snap((u - v) / (b - a)),
        y = snap(u + a * x),
        q = { x, y }
      if (Math.max(Math.abs(x), Math.abs(y)) > 2 + 1e-10) continue
      if (
        equations.every((f) => vanishes(f, q)) &&
        !hits.some((h) => Math.hypot(x - h.x, y - h.y) < 1e-6)
      )
        hits.push(q)
    }
  return hits.sort((u, v) => u.x - v.x || u.y - v.y)
}
