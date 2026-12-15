import type { LiftSample } from 'kit/math/continuation'
import type { Degree } from './polynomial.ts'
type Vector = Float64Array

// Gaussian integers in units of 1/D. Only the proposed disk centers are
// rounded. Control vertices and subdivisions must be represented exactly.
type Z = readonly [bigint, bigint]
const D = 2n ** 30n,
  R = D / 128n
const abs = (a: bigint) => (a < 0n ? -a : a)
const max = (a: bigint, b: bigint) => (a > b ? a : b)
const plus = ([x, y]: Z, [a, b]: Z): Z => [x + a, y + b]
const sub = ([x, y]: Z, [a, b]: Z): Z => [x - a, y - b]
const times = ([x, y]: Z, [a, b]: Z): Z => [x * a - y * b, x * b + y * a]
const scale = ([x, y]: Z, k: bigint): Z => [x * k, y * k]
const lower = ([x, y]: Z) => max(abs(x), abs(y))
// max + min/2 bounds Euclidean norm from above. Round outwards.
const upper = ([x, y]: Z) => (abs(x) + abs(y) + lower([x, y]) + 1n) / 2n
function pair(p: Vector, exact = false): Z {
  if (p.length !== 2) throw new RangeError('Expected complex coordinates')
  function part(x: number) {
    const y = x * Number(D)
    if (!Number.isSafeInteger(exact ? y : Math.round(y))) throw new RangeError('Invalid grid coordinate')
    return BigInt(Math.round(y))
  }
  return [part(p[0]!), part(p[1]!)]
}

// On |u|=r compare f(c+t h+u)-w(t) with f'(c)u for all 0<=t<=1.
// All terms of this strict Rouché inequality are scaled by D^n.
function segment(n: Degree, c: Z, h: Z, a: Z, b: Z) {
  const unit = D ** BigInt(n - 1)
  let power: Z = [1n, 0n]
  for (let k = 1; k < n; k++) power = times(power, c)
  const derivative = scale(sub(power, [unit, 0n]), BigInt(n))
  const value = sub(times(power, c), scale(c, BigInt(n) * unit))
  const start = sub(value, scale(a, unit))
  const end = sub(plus(value, times(derivative, h)), scale(b, unit))
  let error = max(upper(start), upper(end))
  let binomial = 1n
  for (let k = 1; k <= n; k++) {
    binomial = (binomial * BigInt(n - k + 1)) / BigInt(k)
    if (k >= 2) error += binomial * upper(c) ** BigInt(n - k) * (upper(h) + R) ** BigInt(k)
  }
  return error < lower(derivative) * R
}

interface Generator {
  vertices: readonly Vector[]
  lifts: readonly { samples: readonly LiftSample[] }[]
  permutation: readonly number[]
}
export function certifyGenerator(n: Degree, roots: readonly Vector[], g: Generator) {
  const { lifts, vertices, permutation } = g
  const fail = { valid: false, segments: 0 }
  if (
    (n !== 3 && n !== 5) ||
    roots.length !== n ||
    lifts.length !== n ||
    vertices.length !== 5 ||
    permutation.length !== n ||
    new Set(permutation).size !== n ||
    permutation.some((i) => !Number.isInteger(i) || i < 0 || i >= n)
  )
    return fail
  const base = roots.map((z) => pair(z)),
    path = vertices.map((z) => pair(z, true))
  if (lower(path[0]!) !== 0n || lower(path[4]!) !== 0n) return fail
  const count = lifts[0]!.samples.length - 1
  if (count < 4 || count % 4 !== 0 || lifts.some((l) => l.samples.length !== count + 1)) return fail
  const steps = count / 4
  for (const l of lifts) {
    if (lower(pair(l.samples[0]!.input, true)) !== 0n) return fail
  }
  let c = base,
    w = path[0]!
  for (let i = 1; i <= count; i++) {
    const edge = Math.floor((i - 1) / steps),
      k = i - edge * steps
    const target = plus(scale(path[edge]!, BigInt(steps - k)), scale(path[edge + 1]!, BigInt(k)))
    const b = pair(lifts[0]!.samples[i]!.input, true)
    if (lifts.some((l) => lower(sub(pair(l.samples[i]!.input, true), b)) !== 0n)) return fail
    if (lower(sub(scale(b, BigInt(steps)), target)) !== 0n) return fail
    // The exact same catalog disks occur on either side of a loop join.
    const next = lifts.map((l, j) => (i === count ? base[permutation[j]!]! : pair(l.samples[i]!.point)))
    const h = next.map((z, j) => sub(z, c[j]!))
    for (let j = 0; j < n; j++) {
      if (!segment(n, c[j]!, h[j]!, w, b)) return fail
      for (let l = 0; l < j; l++) {
        if (lower(sub(c[j]!, c[l]!)) <= 2n * R + upper(sub(h[j]!, h[l]!))) return fail
      }
    }
    c = next
    w = b
  }
  return { valid: true, segments: count * n }
}
