import { partial, prepare, taylor, type Formula } from 'kit/math/functions'

// R(s,p)=0. The caller supplies a selected root at the base point.
// At degree j, the unknown s_j enters with coefficient R_s(s0,p0).
// Use ordinary coefficients, not derivatives. This simple version replays
// the series for every degree and is intended as a low-order reference.
export function implicitPath(R: Formula, k: number) {
  if (R.target.size !== 1 || R.source.size < 2) throw new TypeError('Expected a scalar residual R(s,p)')
  const d = prepare(partial(R, 0)),
    series = taylor(R, k, 'path')
  const step = k + 1,
    point = new Float64Array(R.source.size)
  const terms = new Float64Array(series.inputSize),
    residual = new Float64Array(step)
  const slope = new Float64Array(1)
  return (s0: number, parameters: Float64Array) => {
    if (parameters.length !== terms.length - step) throw new RangeError('Wrong parameter series size')
    terms.fill(0)
    terms[0] = s0
    terms.set(parameters, step)
    for (let i = 0; i < point.length; i++) point[i] = terms[step * i]!
    d(point, slope)
    if (Math.abs(slope[0]!) < 1e-12) throw new RangeError('Ill-conditioned implicit branch')
    for (let j = 1; j <= k; j++) {
      series.run(terms, residual)
      terms[j] = -residual[j]! / slope[0]!
    }
    series.run(terms, residual)
    if (Math.abs(residual[0]!) > 1e-11 * Math.max(1, ...point.map(Math.abs)))
      throw new RangeError('Base point does not solve the equation')
    return { coefficients: terms.slice(0, step), residual: residual.slice() }
  }
}
