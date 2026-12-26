// Common boundary for an ordinary numerical kernel, a model with a custom
// differential, and a formula. All buffers use Float64 chart coordinates.
import { compose as composeFormula, type Formula, type Space } from './formula.ts'
import type { Jet } from './jet.ts'
import { pushJet } from './push-jet.ts'
import { compile, compileLinearization, type Kernel } from './execute.ts'

export interface Local {
  readonly value: Float64Array
  readonly push: Kernel
  readonly pull: Kernel
}
export interface NumericalMap {
  readonly source: Space
  readonly target: Space
  readonly run: Kernel
  readonly pushJet?: (input: Jet) => Jet
  readonly linearize?: (point: Float64Array) => Local
}
export function numerical(f: Formula): NumericalMap {
  let at: ReturnType<typeof compileLinearization> | undefined
  return {
    source: f.source,
    target: f.target,
    run: compile(f),
    pushJet: input => pushJet(f, input),
    linearize(x) {
      at ??= compileLinearization(f)
      return at(x)
    },
  }
}

export type MathMap = Formula | NumericalMap

/** Compose in mathematical order. Keep a formula when both inputs are formulas. */
export function compose(g: Formula, f: Formula): Formula
export function compose(g: NumericalMap, f: MathMap): NumericalMap
export function compose(g: MathMap, f: NumericalMap): NumericalMap
export function compose(g: MathMap, f: MathMap): MathMap
export function compose(g: MathMap, f: MathMap): MathMap {
  if ('nodes' in f && 'nodes' in g) return composeFormula(g, f)
  return chain('nodes' in g ? numerical(g) : g, 'nodes' in f ? numerical(f) : f)
}

// Borrow scratch privately. Neither the value nor the actions retain a
// caller's mutable point. Each call to linearize owns its intermediate buffer.
function chain(g: NumericalMap, f: NumericalMap): NumericalMap {
  if (f.target !== g.source) throw new TypeError('Intermediate spaces differ')
  const y = new Float64Array(f.target.size)
  const run: Kernel = (x, out) => {
    f.run(x, y)
    g.run(y, out)
  }
  const map = {
    source: f.source,
    target: g.target,
    run,
    ...(f.pushJet && g.pushJet ? { pushJet: (input: Jet) => pushJet(g, pushJet(f, input)) } : {}),
  }
  const inner = f.linearize?.bind(f),
    outer = g.linearize?.bind(g)
  if (!inner || !outer) return map
  return {
    ...map,
    linearize(x): Local {
      const a = inner(x),
        b = outer(a.value)
      const tmp = new Float64Array(f.target.size)
      return {
        value: b.value,
        push(v, out) {
          a.push(v, tmp)
          b.push(tmp, out)
        },
        pull(w, out) {
          b.pull(w, tmp)
          a.pull(tmp, out)
        },
      }
    },
  }
}

/** Convenience operations allocate owned results. Prefer prepared kernels in loops. */
export function evaluate(f: MathMap, point: ArrayLike<number>) {
  if (point.length !== f.source.size) throw new RangeError('Wrong input dimension')
  const out = new Float64Array(f.target.size)
  const x = Float64Array.from(point)
  if ('nodes' in f) compile(f)(x, out)
  else f.run(x, out)
  return out
}

export interface Differential extends Local {
  readonly push: (v: ArrayLike<number>, out?: Float64Array) => Float64Array
  readonly pull: (w: ArrayLike<number>, out?: Float64Array) => Float64Array
}

/** Checked actions use disjoint seed and output ranges, even when a
 * particular implementation happens to support an in-place operation. */
export function linearize(f: MathMap, point: ArrayLike<number>): Differential {
  if (point.length !== f.source.size) throw new RangeError('Wrong input dimension')
  const x = Float64Array.from(point)
  const local = 'nodes' in f ? compileLinearization(f)(x) : f.linearize?.(x)
  if (!local) throw new TypeError('Differential unavailable')
  return checkedDifferential(local, f.source.size, f.target.size)
}

export function checkedDifferential(local: Local, inputs: number, outputs: number): Differential {
  function action(run: Kernel, n: number, m: number) {
    return (seed: ArrayLike<number>, out: Float64Array = new Float64Array(m)) => {
      if (seed.length !== n || out.length !== m)
        throw new RangeError('Wrong differential dimensions')
      if (
        ArrayBuffer.isView(seed) &&
        seed.buffer === out.buffer &&
        seed.byteOffset < out.byteOffset + out.byteLength &&
        out.byteOffset < seed.byteOffset + seed.byteLength
      ) {
        throw new RangeError('Differential seed and output must not overlap')
      }
      run(seed instanceof Float64Array ? seed : Float64Array.from(seed), out)
      return out
    }
  }
  return {
    value: local.value,
    push: action(local.push.bind(local), inputs, outputs),
    pull: action(local.pull.bind(local), outputs, inputs),
  }
}
