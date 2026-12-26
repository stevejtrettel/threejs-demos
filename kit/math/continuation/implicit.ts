import { formula, space, taylor, type Formula } from '../functions/index.ts'
import { localChart, type Conditions } from './chart.ts'
import { equations } from './jacobian.ts'
import { check, dot, factor, max, type Factorization, type Vector } from './rows.ts'

export interface ChartOptions extends Conditions {
  /** The coordinates to use, such as the lengths of six legs. By default,
   * orthogonal projection to the tangent space. */
  drivers?: Formula
  /** Allow equations that depend on each other at the center. The chart then
   * assumes that the rank stays the same nearby, which a derivative at one point
   * cannot show. Asking for it says that you know this. */
  probeDependencies?: boolean
}

/** The solutions of F(x) = 0: the directions of motion at a point, and
 * coordinates near it. */
export function levelSet(F: Formula, rankTolerance = 1e-10, tolerance = 1e-11) {
  if (!(tolerance > 0 && Number.isFinite(tolerance)))
    throw new RangeError('Expected a positive tolerance')
  const n = F.source.size
  const m = F.target.size
  const { value: residual, jacobian } = equations(F)
  const alongPath = taylor(F, 2, 'path')

  /** The kernel of the derivative at a point, and which equations are independent. */
  function inspect(point: Vector) {
    const x = check(point, n).slice()
    const { rows, value } = jacobian(x)
    if (max(value) > tolerance) throw new RangeError('Point is off the constraint set')
    const A = factor(rows, rankTolerance)
    return {
      rank: A.rank,
      active: A.active,
      basis: A.kernel(),
      /** The acceleration of a motion with velocity v, or why there is none. */
      second: (v: Vector) => secondOrder(rows, A, curvature(x, v)),
    }
  }

  /** D²F(v, v) at x, for a velocity with DF(v) = 0. */
  function curvature(x: Vector, v: Vector) {
    check(v, n)
    const line = new Float64Array(3 * n)
    for (let i = 0; i < n; i++) {
      line[3 * i] = x[i]!
      line[3 * i + 1] = v[i]!
    }
    const image = alongPath.at(line)
    if (max(image.partial(1)) > tolerance * 10 * (1 + max(v)))
      throw new RangeError('Expected a linearized motion')
    return image.partial(2)
  }

  /** Coordinates on the level set near a point. */
  function chart(point: Vector, options: ChartOptions = {}) {
    const center = check(point, n).slice()
    const { rank, active, basis, second } = inspect(center)
    if (rank === n) throw new RangeError('No infinitesimal freedom')
    if (rank < m) {
      if (!options.probeDependencies)
        throw new RangeError('Dependent equations require a separate branch study')
      for (const v of quadraticTests(basis))
        if (second(v).gap > 50 * tolerance)
          throw new RangeError('Second-order obstruction to a smooth chart')
    }
    const drivers = options.drivers ?? tangentCoordinates(F, center, basis)
    if (drivers.source !== F.source || drivers.target.size !== basis.length)
      throw new TypeError('Wrong driver spaces')
    const local = localChart(F, drivers, center, active, { tolerance, rankTolerance }, options)
    return { ...local, drivers, dependent: m - rank }
  }

  return { inspect, chart, residual }
}

/**
 * Differentiating F(x(t)) = 0 twice gives DF(x″) = −D²F(x′, x′). The acceleration
 * here solves the independent equations, and `gap` is the largest error in the
 * dependent ones.
 *
 * The `stress` λ belongs to the equation with that error. It subtracts from its
 * row the same combination of independent rows, so that λᵀDF = 0. Then if its
 * `work` −λᵀD²F(x′, x′) is not zero, no acceleration solves them all.
 */
function secondOrder(rows: readonly Vector[], A: Factorization, curvature: Vector) {
  const rhs = curvature.map(y => -y)
  const acceleration = A.solve(rhs)
  const errors = rhs.map((b, i) => dot(rows[i]!, acceleration) - b)
  let worst = 0
  errors.forEach((error, i) => {
    if (Math.abs(error) > Math.abs(errors[worst]!)) worst = i
  })
  const stress = A.transpose(rows[worst]!).map(y => -y)
  stress[worst]! += 1
  return { acceleration, gap: max(errors), stress, work: dot(stress, rhs) }
}

/** In a smooth chart every velocity has an acceleration. The condition is
 * quadratic in the velocity, so the basis and the sums of pairs decide it. */
function quadraticTests(basis: readonly Vector[]) {
  return basis.flatMap((v, i) => [...basis.slice(0, i).map(w => v.map((x, k) => x + w[k]!)), v])
}

/** The coordinates ⟨q − x, v⟩, one for each v in the basis. */
function tangentCoordinates(F: Formula, x: Vector, basis: readonly Vector[]) {
  return formula(F.source, space('local tangent coordinates', basis.length), (...q) =>
    basis.map(v => q.map((t, i) => t.sub(x[i]!).mul(v[i]!)).reduce((a, b) => a.add(b))),
  )
}
