import { chart, type Surface } from 'kit/math'
import {
  type Formula,
  type NumericalMap,
  type Local,
  space,
  real,
  formula,
  scalar,
  differential,
  compose,
  surfaceFromFormula,
  jet,
  linearize,
} from 'kit/math/functions'

const plane = space('plane', 2)
const ambient = space('ambient', 3)
const X = formula(plane, ambient, (u, v) => [u, v, u.mul(v)])
const height = scalar(ambient, (_x, _y, z) => z)
const path = formula(real, plane, (t) => [t, t.square()])
export const patch: Surface = surfaceFromFormula(chart([-1, 1], [-1, 1]), X)
export const h: Formula = compose(height, compose(X, path))
export const L: Local = linearize(h, [0])
export const df: Float64Array = jet(differential(h), [0], 2).partial(1)

const valueOnly: NumericalMap = {
  source: real,
  target: real,
  run(x, out) {
    out[0] = Math.abs(x[0]!)
  },
}
export const composed: NumericalMap = compose(valueOnly, h)
// A numerical map can supply a Taylor rule. Its supported order is checked at runtime.
export const customJet = (f: NumericalMap) => jet(f, [1], 2)
// @ts-expect-error A numerical map has no formula graph for symbolic differentiation.
differential(composed)
// @ts-expect-error JavaScript multiplication cannot propagate a symbolic scalar.
scalar(real, (t) => t * t)
// @ts-expect-error A scalar builder returns one expression.
scalar(real, (t) => [t, t])
// @ts-expect-error A one-dimensional source cannot supply two arguments.
formula(real, plane, (s, t) => [s, t])
// @ts-expect-error A position needs three coordinates.
formula(plane, ambient, (u, v) => [u, v])
