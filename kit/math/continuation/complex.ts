import { formula, space, type Expr, type Space, type Jet } from '../functions/index.ts'
import { family, type Branch, type BranchOptions, type Coordinates } from './family.ts'
import type { Vector } from './rows.ts'

type Plane = Space<2>
type Arg = ComplexExpr | number | readonly [number, number]
// Restrict symbolic authoring to holomorphic operations. The two real
// components are exposed only to the adapter that emits ordinary formulas.
export interface ComplexExpr {
  add(other: Arg): ComplexExpr
  sub(other: Arg): ComplexExpr
  mul(other: Arg): ComplexExpr
  pow(degree: number): ComplexExpr
}
class Symbolic implements ComplexExpr {
  readonly parts: readonly [Expr, Expr]
  constructor(x: Expr, y: Expr) {
    this.parts = [x, y]
  }
  [Symbol.toPrimitive](): never {
    throw new TypeError('Use complex expression methods')
  }
  pair(other: Arg): readonly [Expr, Expr] {
    if (other instanceof Symbolic) return other.parts
    const [x] = this.parts
    if (typeof other === 'number') return [x.constant(other), x.constant(0)] as const
    if (!Array.isArray(other) || other.length !== 2) throw new TypeError('Expected a complex scalar')
    return [x.constant(other[0]), x.constant(other[1])] as const
  }
  add(other: Arg) {
    const [x, y] = this.parts,
      [a, b] = this.pair(other)
    return new Symbolic(x.add(a), y.add(b))
  }
  sub(other: Arg) {
    const [x, y] = this.parts,
      [a, b] = this.pair(other)
    return new Symbolic(x.sub(a), y.sub(b))
  }
  mul(other: Arg) {
    const [x, y] = this.parts,
      [a, b] = this.pair(other)
    return new Symbolic(x.mul(a).sub(y.mul(b)), x.mul(b).add(y.mul(a)))
  }
  pow(degree: number): Symbolic {
    if (!Number.isSafeInteger(degree) || degree < 0) throw new RangeError('Expected a nonnegative power')
    if (degree === 0) return new Symbolic(this.parts[0].constant(1), this.parts[0].constant(0))
    if (degree === 1) return this
    const half = this.pow(Math.floor(degree / 2)),
      square = half.mul(half)
    return degree % 2 ? this.mul(square) : square
  }
}
function parts(result: ComplexExpr) {
  if (!(result instanceof Symbolic)) throw new TypeError('Expected a complex expression')
  return result.parts
}
export function complexFormula(source: Plane, target: Plane, build: (z: ComplexExpr) => ComplexExpr) {
  return formula(source, target, (x, y) => parts(build(new Symbolic(x, y))))
}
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
    parts(build(new Symbolic(x, y), new Symbolic(u, v))),
  )
  const compiled = family(rootSpace, parameterSpace, equations, (local) => {
    const jet = (k: number) => complexJet(parameterSpace, rootSpace, local.base, local.series([1, 0], k))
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
    if (alpha.length !== 2 || !Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0 || a + b > order)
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
    if (!Number.isFinite(scale * x) || !Number.isFinite(scale * y)) throw new RangeError('Jet overflow')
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
