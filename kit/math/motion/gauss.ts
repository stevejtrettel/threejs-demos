import type { OdeSystem } from '../integrate/types.ts'
import { fixedStepper, type Advance, type FixedStepOptions } from './fixed-step.ts'

// Gauss collocation methods. With s stages the order is 2s. They are symplectic
// for every Hamiltonian, separable or not, and conserve quadratic invariants.
// Hairer, Lubich and Wanner, Geometric Numerical Integration, II.1.3 and IV.2.

interface Tableau {
  /** Times of the stages, as fractions of a step. */
  nodes: readonly number[]
  /** Stage i sits at y + h Σⱼ matrix[i][j] kⱼ, where kⱼ is the slope at stage j. */
  matrix: readonly (readonly number[])[]
  weights: readonly number[]
}

const oneStage: Tableau = { nodes: [1 / 2], matrix: [[1 / 2]], weights: [1] }

const r = Math.sqrt(3) / 6
const twoStage: Tableau = {
  nodes: [1 / 2 - r, 1 / 2 + r],
  matrix: [
    [1 / 4, 1 / 4 - r],
    [1 / 4 + r, 1 / 4],
  ],
  weights: [1 / 2, 1 / 2],
}

/** The implicit midpoint rule, y₁ = y + h f((y + y₁)/2). Second order. */
export function midpoint(system: OdeSystem, options: FixedStepOptions) {
  return fixedStepper(system, options, rhs => collocation(system.dimension, rhs, oneStage))
}

/** The Gauss method with two stages. Fourth order, and about twice the work
 * per step of midpoint(). */
export function gauss4(system: OdeSystem, options: FixedStepOptions) {
  return fixedStepper(system, options, rhs => collocation(system.dimension, rhs, twoStage))
}

const maxIterations = 100

function collocation(
  n: number,
  rhs: OdeSystem['rhs'],
  { nodes, matrix, weights }: Tableau,
): Advance {
  const stages = nodes.map(() => new Float64Array(n))
  const next = new Float64Array(n)
  const point = new Float64Array(n)

  function combine(y: Float64Array, h: number, coefficients: readonly number[], out: Float64Array) {
    for (let i = 0; i < n; i++) {
      let sum = 0
      for (const [j, a] of coefficients.entries()) sum += a * stages[j]![i]!
      out[i] = y[i]! + h * sum
    }
  }

  // Replace each stage slope by the slope at the point it predicts. Return the
  // largest change this makes to the state.
  function iterate(t: number, y: Float64Array, h: number) {
    let change = 0
    for (const [j, k] of stages.entries()) {
      combine(y, h, matrix[j]!, point)
      rhs(t + nodes[j]! * h, point, next)
      for (let i = 0; i < n; i++) change = Math.max(change, Math.abs(h * (next[i]! - k[i]!)))
      k.set(next)
    }
    return change
  }

  // Iterate until rounding stops the changes from shrinking. Stopping earlier,
  // at a tolerance, leaves a bias in each step that makes the energy drift.
  // Hairer, McLachlan and Razakarivony, Achieving Brouwer's law with implicit
  // Runge–Kutta methods, BIT 48 (2008).
  //
  // Compare with the change two iterations ago. Corrections pass between q and p,
  // so with different scales every other change can be the larger one.
  return (t, y, slope, h, out) => {
    for (const k of stages) k.set(slope)
    const size = y.reduce((max, x, i) => Math.max(max, Math.abs(x), Math.abs(h * slope[i]!)), 0)
    // Growing changes mean divergence, unless they are as small as rounding. The
    // second bound is for rounding in equations with constants of size about 1.
    const rounding = Math.max(1e-10 * size, 1e-14)
    let previous = Infinity
    let beforePrevious = Infinity
    for (let count = 0; count < maxIterations; count++) {
      const change = iterate(t, y, h)
      if (!Number.isFinite(change)) return false
      if (change === 0 || (change >= beforePrevious && change < rounding)) {
        combine(y, h, weights, out)
        return true
      }
      beforePrevious = previous
      previous = change
    }
    return false
  }
}
