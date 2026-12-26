import type { Kernel } from './execute.ts'
import { real, type Formula, type Space } from './formula.ts'
import { maxCoefficients, ownedJet, type Jet } from './jet.ts'
import { maxJetVariables, monomials } from './monomials.ts'
import * as recurrence from './recurrences.ts'

/** Prepare the Taylor expansion of a formula to order k, for use at many points.
 *
 * In 'full' mode the input is a point, and the variables are its displacement.
 * In 'path' mode the input is a path [point, velocity, acceleration / 2, ...],
 * one block of k + 1 numbers for each coordinate, and the one variable is time.
 * That costs k + 1 coefficients for each node, whatever the dimension.
 *
 * `run` reuses one workspace, so a plan can do only one evaluation at a time. */
export function taylor(f: Formula, k: number, mode: 'full' | 'path' = 'full') {
  if (mode !== 'full' && mode !== 'path') throw new TypeError('Unknown Taylor mode')
  const variables = mode === 'path' ? real : undefined
  const { alpha, degree, ...prepared } = plan(f, k, variables)
  const { run, slot, outputSize } = prepared

  function at(x: ArrayLike<number>) {
    const out = new Float64Array(outputSize)
    run(x instanceof Float64Array ? x : Float64Array.from(x), out)
    const center = variables ? [0] : x
    return ownedJet(variables ?? f.source, f.target, center, k, out, { alpha, slot })
  }

  return { ...prepared, at }
}

/** The plan that pushes jets like this one through a formula. Also used by
 * numerical maps that solve for their coefficients, or sum many small jets. */
export function seededTaylor(f: Formula, input: Jet) {
  return plan(f, input.order, input.source)
}

/** Every node of the formula gets the series of its value. Given `variables`,
 * the inputs are series in those variables, and so is every node. A formula
 * that passes through a large space then needs no jet in all its coordinates. */
function plan(f: Formula, k: number, variables?: Space) {
  const dimension = (variables ?? f.source).size
  if (dimension > maxJetVariables) throw new RangeError('Use a path for large inputs')
  const terms = monomials(dimension, k)
  const size = terms.alpha.length
  const inputSize = f.source.size * (variables ? size : 1)
  const outputSize = f.target.size * size

  const length = (f.nodes.length + f.nodes.filter(hasPartner).length) * size
  if (length > maxCoefficients || outputSize > maxCoefficients)
    throw new RangeError('Jet workspace budget exceeded')
  const workspace = new Float64Array(length)
  let used = 0
  function block() {
    used += size
    return workspace.subarray(used - size, used)
  }
  const series = f.nodes.map(() => block())
  const partners = f.nodes.map(node => (hasPartner(node) ? block() : undefined))

  function expand(i: number, input: Float64Array) {
    const { op, a, b } = f.nodes[i]!
    const z = series[i]!
    switch (op) {
      // The coefficients that these two do not write are zero from the start.
      case 'constant':
        z[0] = a
        return
      case 'input':
        if (variables) {
          for (let j = 0; j < size; j++) z[j] = input[a * size + j]!
        } else {
          z[0] = input[a]!
          if (k > 0) z[1 + a] = 1
        }
        return
      case 'add':
        return recurrence.add(z, series[a]!, series[b]!)
      case 'sub':
        return recurrence.sub(z, series[a]!, series[b]!)
      case 'mul':
        return recurrence.mul(z, series[a]!, series[b]!, terms)
      case 'div':
        return recurrence.div(z, series[a]!, series[b]!, terms)
      case 'sqrt':
        return recurrence.sqrt(z, series[a]!, terms)
      case 'exp':
        return recurrence.exp(z, series[a]!, terms)
      case 'log':
        return recurrence.log(z, series[a]!, terms)
      case 'sin':
        return recurrence.sin(z, partners[i]!, series[a]!, terms)
      case 'cos':
        return recurrence.cos(z, partners[i]!, series[a]!, terms)
      case 'atan2':
        return recurrence.atan2(z, partners[i]!, series[a]!, series[b]!, terms)
    }
  }

  const run: Kernel = (x, out) => {
    if (x.length !== inputSize || out.length !== outputSize)
      throw new RangeError('Wrong buffer size')
    for (let i = 0; i < series.length; i++) {
      expand(i, x)
      // Check each node, since 1/∞ would hide an overflow behind a plausible zero.
      const z = series[i]!
      for (let j = 0; j < size; j++)
        if (!Number.isFinite(z[j])) throw new RangeError('Nonfinite Taylor coefficient')
    }
    f.outputs.forEach((node, i) => {
      for (let j = 0; j < size; j++) out[i * size + j] = series[node]![j]!
    })
  }

  const { alpha, degree, slot } = terms
  const scratchBytes = workspace.byteLength
  return { run, size, slot, inputSize, outputSize, scratchBytes, alpha, degree }
}

/** These recurrences need a second series: the other of sin and cos, or r². */
function hasPartner({ op }: Formula['nodes'][number]) {
  return op === 'sin' || op === 'cos' || op === 'atan2'
}
