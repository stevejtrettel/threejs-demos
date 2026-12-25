import { EvaluationError } from '../domain.ts'
import { jacobian, prepare, stack, type Formula } from '../functions/index.ts'
import { dot, type Vector } from '../continuation/rows.ts'

/** One equation at one point: the linear condition value + gradient · step = 0. */
export interface Row {
  readonly value: number
  readonly gradient: Vector
}

export type Equations = (p: Vector) => Row[]

/** p + t v */
export function along(p: Vector, v: Vector, t: number): Vector {
  const q = new Float64Array(p.length)
  for (let i = 0; i < q.length; i++) q[i] = p[i]! + t * v[i]!
  return q
}

export function distance(p: Vector, q: Vector) {
  let sum = 0
  for (let i = 0; i < p.length; i++) sum += (p[i]! - q[i]!) ** 2
  return Math.sqrt(sum)
}

/** The equations F = 0, with exact derivatives. */
export function equations(F: Formula): Equations {
  const n = F.source.size
  const m = F.target.size
  const run = prepare(stack(F, jacobian(F, 'pull')))
  const out = new Float64Array(m * (n + 1))
  return (p) => {
    run(p, out)
    return Array.from({ length: m }, (_, i) => ({
      value: out[i]!,
      gradient: out.slice(m + i * n, m + (i + 1) * n),
    }))
  }
}

/** The plane through p perpendicular to v. */
export function plane(p: Vector, v: Vector): Equations {
  return (q) => [{ value: dot(q, v) - dot(p, v), gradient: v }]
}

/** Gram–Schmidt on the gradients, carrying the values along, so the new rows
 * have the same solutions. Undefined when the gradients are dependent. */
export function orthonormal(rows: readonly Row[]): Row[] | undefined {
  const basis: Row[] = []
  for (const row of rows) {
    let { value, gradient } = row
    for (const b of basis) {
      const c = dot(gradient, b.gradient)
      value -= c * b.value
      gradient = along(gradient, b.gradient, -c)
    }
    const length = Math.sqrt(dot(gradient, gradient))
    const original = Math.sqrt(dot(row.gradient, row.gradient))
    if (!(length > 1e-9 * original)) return undefined
    basis.push({ value: value / length, gradient: gradient.map((x) => x / length) })
  }
  return basis
}

/** The shortest step satisfying every row, or undefined when they are dependent. */
export function shortestStep(rows: readonly Row[]): Vector | undefined {
  const basis = orthonormal(rows)
  if (!basis) return undefined
  const step = new Float64Array(basis[0]!.gradient.length)
  for (const { value, gradient } of basis) {
    for (let i = 0; i < step.length; i++) step[i]! -= value * gradient[i]!
  }
  return step
}

/** The result of a calculation, or undefined where a formula has no finite value. */
export function whereDefined<T>(calculate: () => T): T | undefined {
  try {
    return calculate()
  } catch (error) {
    if (error instanceof EvaluationError) return undefined
    throw error
  }
}

/** Newton's method with shortest steps. `scale` is the length that matters to
 * the caller: the last step is below 10⁻¹⁰ of it. Undefined on failure, which
 * includes leaving the domain of the formula. */
export function correct(guess: Vector, scale: number, ...systems: Equations[]): Vector | undefined {
  let p = guess
  for (let i = 0; i < 12; i++) {
    const rows = whereDefined(() => systems.flatMap((system) => system(p)))
    const step = rows && shortestStep(rows)
    if (!step) return undefined
    p = along(p, step, 1)
    if (Math.sqrt(dot(step, step)) <= 1e-10 * scale) return p
  }
  return undefined
}
