import { partial as symbolicPartial, space, type Formula } from './formula.ts'
import type { Local, MathMap, NumericalMap } from './maps.ts'
import { composeJets } from './compose-jets.ts'
import { makeJet, type Jet } from './jet.ts'
import { maxJetVariables } from './monomials.ts'
import { jet, pushJet, series } from './push-jet.ts'

/** Coordinate derivative as a map, preserving the symbolic path for formulas. */
export function partial(f: Formula, axis: number): Formula
export function partial(f: NumericalMap, axis: number): NumericalMap
export function partial(f: MathMap, axis: number): MathMap
export function partial(f: MathMap, axis: number): MathMap {
  if ('nodes' in f) return symbolicPartial(f, axis)
  const { source, target } = f
  if (!Number.isInteger(axis) || axis < 0 || axis >= source.size)
    throw new RangeError('Invalid axis')
  if (!f.linearize && !f.pushJet) throw new TypeError('Differential unavailable')
  const unit = new Float64Array(source.size)
  unit[axis] = 1
  const map: NumericalMap = {
    source,
    target,
    run(x, out) {
      if (x.length !== source.size || out.length !== target.size)
        throw new RangeError('Wrong buffer size')
      if (f.linearize) f.linearize(x).push(unit, out)
      else out.set(series(f, x, unit, 1).partial(1))
    },
  }
  if (!f.pushJet) return map

  function propagate(input: Jet) {
    const { point, order } = input
    if (source.size === 1) {
      // Shift the univariate coefficients before substituting the incoming
      // path. This also works at a stationary point of that path.
      const x = input.value
      const J = jet(f, x, order + 1)
      const derivative = makeJet(source, target, x, order, i =>
        J.coefficient(i + 1).map(c => (i + 1) * c),
      )
      return composeJets(derivative, input)
    }
    // [t] f(X(u) + t e_axis) = (partial_axis f)(X(u)). Only one extra
    // variable, regardless of the dimension of the intermediate space.
    const extended = space('input and partial direction', input.source.size + 1)
    const zero = new Float64Array(source.size)
    const seed = makeJet(extended, source, [...point, 0], order + 1, (...alpha) => {
      const t = alpha.pop()!
      const degree = alpha.reduce((a, b) => a + b, 0)
      if (t === 0 && degree <= order) return input.coefficient(...alpha)
      return t === 1 && degree === 0 ? unit : zero
    })
    const result = pushJet(f, seed)
    return makeJet(input.source, target, point, order, (...alpha) =>
      result.coefficient(...alpha, 1),
    )
  }

  // For small charts, share one second jet across all pushes and pulls.
  // Above the full-jet dimension limit keep directional propagation available.
  if (source.size > maxJetVariables) return { ...map, pushJet: propagate }
  return {
    ...map,
    pushJet: propagate,
    linearize(x): Local {
      const J = jet(f, x, 2)
      const powers = Array.from(unit)
      const columns = Array.from(unit, (_, j) => {
        powers[j] = powers[j]! + 1
        const column = J.partial(...powers)
        powers[j] = powers[j]! - 1
        return column
      })
      return {
        value: J.partial(...unit),
        push(v, out) {
          out.fill(0)
          for (let j = 0; j < columns.length; j++)
            for (let i = 0; i < target.size; i++) out[i] = out[i]! + columns[j]![i]! * v[j]!
        },
        pull(w, out) {
          out.fill(0)
          for (let j = 0; j < columns.length; j++)
            for (let i = 0; i < target.size; i++) out[j] = out[j]! + columns[j]![i]! * w[i]!
        },
      }
    },
  }
}
