import { parse, compile, type Point } from '../find-curve/field.ts'
export type Term = [number, number, number]
export type Poly = Term[]
function collect(terms: Poly, trim = 0) {
  const map = new Map<number, Term>()
  for (const [i, j, c] of terms) {
    if (i + j > 64 || !Number.isFinite(c)) throw Error('Polynomial exceeds the arithmetic budget.')
    const key = 128 * i + j
    map.set(key, [i, j, c + (map.get(key)?.[2] ?? 0)])
  }
  return [...map.values()]
    .filter((t) => Math.abs(t[2]) > trim)
    .sort(([i, j], [u, v]) => i + j - u - v || u - i)
}
function product(a: Poly, b: Poly) {
  const out: Poly = []
  for (const [i, j, c] of a)
    for (const [u, v, d] of b) {
      if (i + j + u + v > 9) throw Error('Use total degree at most nine.')
      out.push([i + u, j + v, c * d])
    }
  return collect(out)
}
export function polynomial(text: string): Poly {
  if (/a/.test(text)) throw Error('Use x, y and numeric coefficients.')
  const trig = (): never => {
    throw Error('Only polynomials are supported.')
  }
  const p = compile<Poly>(parse(text), {
    x: [[1, 0, 1]],
    y: [[0, 1, 1]],
    a: [],
    num: (c) => [[0, 0, c]],
    sin: trig,
    cos: trig,
    sq: (a) => product(a, a),
    '*': product,
    '+': (a, b) => collect([...a, ...b]),
    '-': (a, b) => collect([...a, ...b.map(([i, j, c]): Term => [i, j, -c])]),
  })
  if (!p.some(([i, j]) => i + j > 0)) throw Error('Enter a nonconstant polynomial.')
  return p
}
export function value(p: Poly, { x, y }: Point) {
  let v = 0
  for (const [i, j, c] of p) v += c * x ** i * y ** j
  return v
}
export function derivative(p: Poly, k: 0 | 1): Poly {
  return p
    .filter((t) => t[k] > 0)
    .map((t) => [t[0] - (k === 0 ? 1 : 0), t[1] - (k === 1 ? 1 : 0), t[2] * t[k]])
}
export function field(p: Poly) {
  const dx = derivative(p, 0),
    dy = derivative(p, 1)
  return {
    at: (q: Point) => value(p, q),
    gradient: (q: Point) => ({ x: value(dx, q), y: value(dy, q) }),
  }
}
export function choose(n: number, k: number) {
  let v = 1
  for (let i = 1; i <= k; i++) v = (v * (n - i + 1)) / i
  return v
}
export function translate(p: Poly, { x, y }: Point) {
  const terms: Poly = []
  for (const [i, j, c] of p)
    for (let a = 0; a <= i; a++)
      for (let b = 0; b <= j; b++) {
        const d = c * choose(i, a) * choose(j, b) * x ** (i - a) * y ** (j - b)
        if (d) terms.push([a, b, d])
      }
  const scale = Math.max(...p.map((t) => Math.abs(t[2])))
  return collect(terms, 1e-9 * scale)
}
export function order(p: Poly) {
  return Math.min(...p.map(([i, j]) => i + j))
}
export type Axis = 'x' | 'y'
export function transform(centered: Poly, axis: Axis) {
  const m = order(centered)
  return collect(centered.map(([i, j, c]) => [i + j - m, axis === 'x' ? j : i, c]))
}
export function down(p: Point, center: Point, axis: Axis): Point {
  const d = p.x * p.y
  return { x: center.x + (axis === 'x' ? p.x : d), y: center.y + (axis === 'x' ? d : p.x) }
}
export const number = (x: number) => String(+x.toPrecision(5))
export function format(p: Poly, x = 'x', y = 'y') {
  const power = (s: string, n: number) =>
    n
      ? s +
        (n === 1
          ? ''
          : String(n)
              .split('')
              .map((i) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[+i])
              .join(''))
      : ''
  return (
    p
      .map(
        ([i, j, c], k) =>
          (c < 0 ? ' − ' : k ? ' + ' : '') +
          (Math.abs(c) === 1 && i + j ? '' : number(Math.abs(c))) +
          power(x, i) +
          power(y, j),
      )
      .join('')
      .trim() || '0'
  )
}
