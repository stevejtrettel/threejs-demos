// Float64 study of the symmetric marked chart in the sibling stable-norm
// project. Finite values and path derivatives only. No certified endpoints.
import { space, formula, scalar, prepare, taylor, compose, type Expr } from 'kit/math/functions'
import { implicitPath } from './implicit.ts'

import { levelSet } from 'kit/math/continuation'

const chart = space('s,a,b', 3)
const equation = scalar(chart, (s, a, b) => {
  const rho = a.square().add(b.square())
  return s
    .mul(s.add(3).square())
    .sub(s.add(5).mul(rho).mul(0.5))
    .add(b.mul(a.square().mul(3).sub(b.square())).div(3 * Math.sqrt(6)))
})
const lengthEquation = scalar(space('length and trace', 2), (l, t) =>
  l.mul(0.5).exp().add(l.mul(-0.5).exp()).sub(t),
)
const contribution = scalar(space('neighboring lengths', 2), (x, y) => x.mul(y).reciprocal())
const residual = prepare(equation)

export function chartRoot(a: number, b: number) {
  if (!(Math.abs(a) <= 0.25 && Math.abs(b) <= 0.25)) throw new RangeError('Outside local chart')
  const x = Float64Array.of(0, a, b),
    out = new Float64Array(1)
  // F_s is positive throughout this interval. Choose the root near hex.
  let lo = -0.25,
    hi = 0.25
  for (let i = 0; i < 60; i++) {
    const s = (lo + hi) / 2
    x[0] = s
    residual(x, out)
    if (out[0] === 0) return s
    if (out[0]! < 0) lo = s
    else hi = s
  }
  return (lo + hi) / 2
}

type Slope = [number, number]
export function fan(n: number) {
  if (!Number.isInteger(n) || n < 1 || n > 8) throw new RangeError('Study cutoffs are 1 through 8')
  // Traverse one half-circle. The opposite slope carries the same trace.
  const gaps: { u: Slope; v: Slope; mediant: Slope }[] = []
  type Node = { u: Slope; v: Slope; left?: Node; right?: Node }
  function build(u: Slope, v: Slope): Node {
    const p = u[0] + v[0],
      q = u[1] + v[1],
      m: Slope = [p, q]
    if (p * p - p * q + q * q <= n * n) return { u, v, left: build(u, m), right: build(m, v) }
    gaps.push({ u, v, mediant: m })
    return { u, v }
  }
  const roots = [build([1, 0], [1, 1]), build([1, 1], [0, 1]), build([0, 1], [-1, 0])]
  // Opposite traces encode the marking even when the mediant is the smaller root.
  function traces(x: Expr, y: Expr, z: Expr) {
    const values: Expr[] = []
    function visit(node: Node, a: Expr, b: Expr, c: Expr) {
      const m = a.mul(b).sub(c)
      if (node.left && node.right) {
        visit(node.left, a, m, b)
        visit(node.right, m, b, a)
      } else values.push(a, b, m)
    }
    visit(roots[0]!, x, z, y)
    visit(roots[1]!, z, y, x)
    visit(roots[2]!, y, x, z)
    return values
  }
  const target = space('gap traces', 3 * gaps.length)
  const marked = formula(space('marked trace triple', 3), target, traces)
  const local = formula(chart, target, (s, a, b) => {
    const h = s.add(3),
      u = a.div(Math.sqrt(2)),
      v = b.div(Math.sqrt(6))
    return traces(h.add(u).add(v), h.sub(u).add(v), h.sub(v.mul(2)))
  })
  return { marked, local, gaps }
}

// This is a geometric estimate. Ill-resolved caps are reported, never dropped.
export function polygon(n: number) {
  const { marked, local, gaps } = fan(n)
  const run = prepare(local),
    table = new Float64Array(3 * gaps.length)
  function areas(a: number, b: number) {
    run(Float64Array.of(chartRoot(a, b), a, b), table)
    let inner = 0,
      caps = 0,
      unresolved = 0
    for (let i = 0; i < gaps.length; i++) {
      const x = table[3 * i]!,
        y = table[3 * i + 1]!,
        z = table[3 * i + 2]!
      const l = 2 * Math.acosh(x / 2),
        r = 2 * Math.acosh(y / 2)
      const sx = Math.sqrt(x * x - 4),
        sy = Math.sqrt(y * y - 4)
      const dl = r - 2 * Math.log((z - (2 * y) / (x + sx)) / sx)
      const dr = l - 2 * Math.log((z - (2 * x) / (y + sy)) / sy)
      const det = l * dl + r * dr - dl * dr
      // Each term includes its antipode.
      inner += 1 / (l * r)
      if (!(dl > 0 && dr > 0 && det > 0)) unresolved++
      else caps += (dl * dr) / (l * r * det)
    }
    return {
      inner,
      outer: unresolved ? undefined : inner + caps,
      unresolved,
      cutoff: n,
      certified: false as const,
    }
  }
  function prepareInnerSeries(k: number) {
    const s = implicitPath(equation, k),
      length = implicitPath(lengthEquation, k)
    const trace = taylor(local, k, 'path'),
      term = taylor(contribution, k, 'path')
    const stride = k + 1
    const params = new Float64Array(2 * stride),
      inputs = new Float64Array(3 * stride)
    const values = new Float64Array(trace.outputSize),
      pair = new Float64Array(2 * stride)
    const output = new Float64Array(stride)
    return (a: number, b: number, da: number, db: number) => {
      params[0] = a
      params[stride] = b
      if (k) {
        params[1] = da
        params[stride + 1] = db
      }
      const root = s(chartRoot(a, b), params)
      inputs.set(root.coefficients)
      inputs.set(params, stride)
      trace.run(inputs, values)
      const coefficients = new Float64Array(stride)
      for (let i = 0; i < gaps.length; i++) {
        // Share length series across adjacent gaps. Right endpoint is the
        // next left endpoint, including cyclic wrap at the antipode.
        const start = 3 * i * stride
        const t = values.subarray(start, start + stride)
        const result = length(2 * Math.acosh(t[0]! / 2), t)
        values.set(result.coefficients, start)
      }
      for (let i = 0; i < gaps.length; i++) {
        const a = 3 * i * stride,
          b = 3 * ((i + 1) % gaps.length) * stride
        pair.set(values.subarray(a, a + stride))
        pair.set(values.subarray(b, b + stride), stride)
        term.run(pair, output)
        for (let j = 0; j < stride; j++) coefficients[j] = coefficients[j]! + output[j]!
      }
      return { coefficients, root }
    }
  }
  return { areas, prepareInnerSeries, marked, gaps }
}

// Freeze the cutoff. The root selects the sheet. Subsequent measurements
// are ordinary formulas on the same (s,a,b) space as the residual.
export function innerArea(n: number, a = 0, b = 0) {
  const { local, gaps } = fan(n)
  const parameters = formula(chart, space('marked deformation', 2), (_s, x, y) => [x, y])
  const origin = Float64Array.of(chartRoot(a, b), a, b)
  const branch = levelSet(equation).chart(origin, { drivers: parameters })
  const area = scalar(local.target, (...table) => {
    const lengths = gaps.map((_, i) => {
      const t = table[3 * i]!
      return t.add(t.square().sub(4).sqrt()).mul(0.5).log().mul(2)
    })
    return lengths
      .map((l, i) => l.mul(lengths[(i + 1) % lengths.length]!).reciprocal())
      .reduce((x, y) => x.add(y))
  })
  return compose(compose(area, local), branch.lift)
}
