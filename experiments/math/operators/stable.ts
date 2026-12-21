// Float64 study of the symmetric marked chart in the sibling stable-norm
// project. Finite values and path derivatives only. No certified endpoints.
import { space, formula, scalar, prepare, taylor } from 'kit/math/functions'
import { levelSet } from 'kit/math/continuation'
import { chart, equation, fan as buildFan, fixedInner } from '../../../demos/stable-area/fan.ts'
import { implicitPath } from './implicit.ts'

// Keep the original range for the historical cap calculation. Only the
// new study has the subtraction guard for the higher cutoff stress tests.
export function fan(n: number) {
  if (n>8) throw new RangeError('Study cutoffs are 1 through 8')
  return buildFan(n)
}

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
  const plan = fan(n)
  const parameters = formula(chart, space('marked deformation', 2), (_s, x, y) => [x, y])
  const origin = Float64Array.of(chartRoot(a, b), a, b)
  const branch = levelSet(equation).chart(origin, { drivers: parameters })
  return fixedInner(plan,branch.lift)
}
