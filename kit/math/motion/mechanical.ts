import { EvaluationError } from '../domain.ts'
import { compile, type Kernel } from '../functions/execute.ts'
import {
  apply,
  differential,
  hessianAction,
  scalar,
  space,
  type Formula,
  type Space,
} from '../functions/formula.ts'
import type { NumericalMap } from '../functions/maps.ts'
import { bilinear, matrixReader } from './components.ts'
import { checkInvertible, factorMetric } from '../linear/inverse.ts'
import type { MetricField } from './metric.ts'
import { inputsOf, odeSystem, type HamiltonianSystem } from './system.ts'

export interface MechanicalSystem extends HamiltonianSystem {
  /** The state at position q with velocity v. Its momenta are g(v, ·).
   * Throws where the metric is degenerate. */
  state(q: ArrayLike<number>, v: ArrayLike<number>): Float64Array
}

/** Motion with kinetic energy ½ g(v, v) and potential energy V, so that
 * H(q, p) = ½ g⁻¹(p, p) + V(q). Without a potential this is the geodesic flow.
 *
 * No formula for g⁻¹ is needed. Solve g v = p for the velocity at each state.
 * With L(q, v) = ½ g(v, v) − V(q), Hamilton's equations are q′ = v, p′ = ∂L/∂q.
 * Solving with pivots allows any signature, including null coordinates. */
export function mechanicalSystem(g: MetricField, V?: Formula): MechanicalSystem {
  const n = g.space.size
  if (V && (V.source !== g.space || V.target.size !== 1)) {
    throw new TypeError('Expected a scalar potential on the coordinates of the metric')
  }
  const phase = space(`${g.space.name} and momenta`, 2 * n)
  const L = scalar(space('positions and velocities', 2 * n) as Space<number>, (...x) => {
    const q = x.slice(0, n)
    const v = x.slice(n)
    const kinetic = bilinear(apply(g.components, ...q), v, v).mul(0.5)
    return V ? kinetic.sub(apply(V, ...q)[0]!) : kinetic
  })
  const lagrangian = compile(L)
  const dL = compile(differential(L))
  const matrix = matrixReader(g.components)

  // From (q, p) find (q, v), and keep the factors of g for further solves.
  function legendre(state: Float64Array) {
    if (!state.every(Number.isFinite)) throw new EvaluationError('nonfinite', 'state', ...state)
    const q = state.slice(0, n)
    const factors = factorMetric(matrix(q), q)
    const x = state.slice()
    factors.solveInto(x.subarray(n), state.subarray(n))
    return { x, factors }
  }

  const slope = new Float64Array(2 * n)
  const run: Kernel = (state, out) => {
    const { x } = legendre(state)
    dL(x, slope)
    out.set(x.subarray(n))
    out.set(slope.subarray(0, n), n)
  }

  return {
    ...odeSystem(phase, run),
    phase,
    field: { source: phase, target: phase, run, linearize: linearization(L, legendre, run) },
    separable: inputsOf(g.components, g.components.outputs).length === 0,
    state(q, v) {
      const { matrix, lower } = g.at(q)
      checkInvertible(matrix, q)
      return Float64Array.of(...Array.from(q), ...lower(v))
    },
    energy(state) {
      const y = Float64Array.from(state)
      if (y.length !== 2 * n) throw new RangeError('Expected positions and momenta')
      const { x } = legendre(y)
      const value = new Float64Array(1)
      lagrangian(x, value)
      let pv = 0
      for (let i = n; i < 2 * n; i++) pv += y[i]! * x[i]!
      return pv - value[0]!
    },
  }
}

type Legendre = (state: Float64Array) => {
  x: Float64Array
  factors: ReturnType<typeof factorMetric>
}

/** The derivative of (q, p) ↦ (v, ∂L/∂q), from the second derivatives of L.
 * Varying p = ∂L/∂v gives δp = L_vq δq + g δv, which determines δv. */
function linearization(
  L: Formula,
  legendre: Legendre,
  run: Kernel,
): NonNullable<NumericalMap['linearize']> {
  const n = L.source.size / 2
  let hessian: Kernel | undefined
  return state => {
    hessian ??= compile(hessianAction(L))
    const { x, factors } = legendre(state)
    const value = new Float64Array(2 * n)
    run(state, value)
    const input = new Float64Array(4 * n)
    input.set(x)
    const change = new Float64Array(2 * n)
    const dp = new Float64Array(n)

    const push: Kernel = (seed, out) => {
      const dv = input.subarray(3 * n)
      input.set(seed.subarray(0, n), 2 * n)
      dv.fill(0)
      hessian!(input, change)
      for (let i = 0; i < n; i++) dp[i] = seed[n + i]! - change[n + i]!
      factors.solveInto(dv, dp)
      hessian!(input, change)
      out.set(dv)
      out.set(change.subarray(0, n), n)
    }

    // The derivative is J S, where S is the Hessian of H and J(a, b) = (b, −a).
    // Since S is symmetric, its transpose is S Jᵀ = Jᵀ (J S) Jᵀ.
    const pull: Kernel = (seed, out) => {
      const turned = new Float64Array(2 * n)
      turnBack(seed, turned)
      const image = new Float64Array(2 * n)
      push(turned, image)
      turnBack(image, out)
    }
    return { value, push, pull }
  }
}

/** Jᵀ(a, b) = (−b, a). */
function turnBack(x: Float64Array, out: Float64Array) {
  const n = x.length / 2
  for (let i = 0; i < n; i++) {
    out[i] = -x[n + i]!
    out[n + i] = x[i]!
  }
}
