import { components, holomorphicVariable, type ComplexExpr } from '../complex/formula.ts'
import { formula, space, type Space, type Jet } from '../functions/index.ts'
import { family, type Branch, type BranchOptions, type Coordinates } from './family.ts'
import type { Vector } from './rows.ts'

type Plane = Space<2>

export interface ComplexBranch extends Branch {
  jet(order: number): Jet
}

export function complexFamily(
  rootSpace: Plane,
  parameterSpace: Plane,
  build: (z: ComplexExpr, w: ComplexExpr) => ComplexExpr,
) {
  const coords = space('root and parameter', 4)
  const equations = formula(coords, space('complex residual', 2), (x, y, u, v) =>
    components(build(holomorphicVariable(x, y), holomorphicVariable(u, v))),
  )
  const compiled = family(rootSpace, parameterSpace, equations, local => {
    const jet = (k: number) =>
      complexJet(parameterSpace, rootSpace, local.base, local.series([1, 0], k))
    return Object.assign(local, { jet })
  })
  const branch = (z: Coordinates, w: Coordinates, options?: BranchOptions): ComplexBranch =>
    compiled.branch(z, w, options)
  return { ...compiled, branch }
}

// A holomorphic germ is determined by a single directional series.
// Present the usual real two-input Jet so mixed partials and composeJets work.
function complexJet(source: Space, target: Space, origin: Vector, series: Jet): Jet {
  const order = series.order,
    coeff = Array.from({ length: order + 1 }, (_, i) => series.coefficient(i))
  function read(derivative: boolean, alpha: number[]) {
    const a = alpha[0]!,
      b = alpha[1]!
    if (
      alpha.length !== 2 ||
      !Number.isInteger(a) ||
      !Number.isInteger(b) ||
      a < 0 ||
      b < 0 ||
      a + b > order
    )
      throw new RangeError('Expected two powers within the jet order')
    const k = a + b
    let x = coeff[k]![0]!,
      y = coeff[k]![1]!
    for (let j = 0; j < b % 4; j++) [x, y] = [-y, x]
    let scale = 1
    if (derivative) {
      for (let j = 2; j <= k; j++) scale *= j
    } else {
      for (let j = 1; j <= Math.min(a, b); j++) scale = (scale * (k - j + 1)) / j
    }
    if (!Number.isFinite(scale * x) || !Number.isFinite(scale * y))
      throw new RangeError('Jet overflow')
    return Float64Array.of(scale * x, scale * y)
  }
  return {
    source,
    target,
    order,
    point: Object.freeze(Array.from(origin)),
    get value() {
      return coeff[0]!.slice()
    },
    coefficient: (...alpha) => read(false, alpha),
    partial: (...alpha) => read(true, alpha),
    atOffset(h) {
      if (h.length !== 2) throw new RangeError('Expected a complex offset')
      let x = 0,
        y = 0
      for (let j = order; j >= 0; j--) {
        const c = coeff[j]!
        ;[x, y] = [c[0]! + h[0]! * x - h[1]! * y, c[1]! + h[0]! * y + h[1]! * x]
      }
      if (!Number.isFinite(x) || !Number.isFinite(y)) throw new RangeError('Jet overflow')
      return Float64Array.of(x, y)
    },
  }
}
