import { space } from 'kit/math/functions'
import { complexFormula, type ComplexExpr } from 'kit/math/complex'
import { complexFamily } from 'kit/math/continuation'

export type Degree = 3 | 5

export function polynomial(n: Degree) {
  if (n !== 3 && n !== 5) throw new RangeError('Expected degree 3 or 5')
  const root = space('z', 2),
    parameter = space('w', 2)
  const f = (z: ComplexExpr) => z.pow(n).sub(z.mul(n))
  const map = complexFormula(root, parameter, f)
  const family = complexFamily(root, parameter, (z, w) => f(z).sub(w))
  return { map, branch: family.branch }
}

// Resolve the double root at z=1 by w=1-n+s² and z=1+s v.
// Divide by s² before evaluating at s=0.
export function ramifiedBranch(n: Degree, sign: 1 | -1) {
  if ((n !== 3 && n !== 5) || (sign !== 1 && sign !== -1)) throw new RangeError('Unknown ramification')
  const chart = complexFamily(space('v', 2), space('s', 2), (v, s) => {
    const h = s.mul(v)
    const p = n === 3 ? h.add(3) : h.add(5).mul(h).add(10).mul(h).add(10)
    return v.pow(2).mul(p).sub(1)
  })
  return chart.branch([sign * Math.sqrt(2 / (n * (n - 1))), 0], [0, 0])
}
