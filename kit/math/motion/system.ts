import { EvaluationError } from '../domain.ts'
import { compile, type Kernel } from '../functions/execute.ts'
import { apply, differential, formula, type Formula, type Space } from '../functions/formula.ts'
import type { MathMap } from '../functions/maps.ts'
import type { OdeSystem } from '../integrate/types.ts'

/** Hamilton's equations. The state lists positions, then momenta: [q¹ … qⁿ, p₁ … pₙ].
 * Any solver in the kit accepts this directly, since it is an OdeSystem. */
export interface HamiltonianSystem extends OdeSystem {
  readonly phase: Space
  /** The value of H, constant along exact solutions. */
  energy(state: ArrayLike<number>): number
  /** (q, p) ↦ (∂H/∂p, −∂H/∂q), differentiable, so it can be passed to flow(). */
  readonly field: MathMap
  /** Whether ∂H/∂p depends on p alone and ∂H/∂q on q alone, as verlet() requires. */
  readonly separable: boolean
}

/** The system with Hamiltonian H, a scalar formula on phase space. */
export function hamiltonianSystem(H: Formula): HamiltonianSystem {
  const phase = H.source
  if (H.target.size !== 1) throw new TypeError('Expected a scalar Hamiltonian')
  if (phase.size % 2 !== 0) throw new TypeError('Expected as many momenta as positions')
  const n = phase.size / 2
  const dH = differential(H)
  const field = formula(phase as Space<number>, phase as Space<number>, (...state) => {
    const d = apply(dH, ...state)
    return [...d.slice(n), ...d.slice(0, n).map(force => force.mul(-1))]
  })
  const value = compile(H)
  return {
    ...odeSystem(phase, compile(field)),
    phase,
    field,
    separable: isSeparable(field),
    energy(state) {
      const out = new Float64Array(1)
      value(Float64Array.from(state), out)
      return out[0]!
    },
  }
}

/** Where the equations cannot be evaluated, answer NaN. The steppers then reject
 * the step, so a run into a singularity ends with a status and keeps its path. */
export function odeSystem(phase: Space, run: Kernel): OdeSystem {
  return {
    dimension: phase.size,
    rhs(_t, state, out) {
      try {
        run(state, out)
      } catch (error) {
        if (!(error instanceof EvaluationError)) throw error
        out.fill(NaN)
      }
    },
  }
}

function isSeparable(field: Formula) {
  const n = field.source.size / 2
  const velocity = inputsOf(field, field.outputs.slice(0, n))
  const force = inputsOf(field, field.outputs.slice(n))
  return velocity.every(i => i >= n) && force.every(i => i < n)
}

/** The coordinates that some nodes of a formula are computed from. */
export function inputsOf(f: Formula, outputs: readonly number[]) {
  const inputs = new Set<number>()
  const seen = new Set<number>()
  const stack = [...outputs]
  while (stack.length > 0) {
    const id = stack.pop()!
    if (seen.has(id)) continue
    seen.add(id)
    const { op, a, b } = f.nodes[id]!
    if (op === 'input') inputs.add(a)
    else if (op !== 'constant') stack.push(...(b < 0 ? [a] : [a, b]))
  }
  return [...inputs]
}
