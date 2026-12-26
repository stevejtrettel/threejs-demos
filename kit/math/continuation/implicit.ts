// Local maps on F(q)=0. No bar-specific knowledge in this file.
import { EvaluationError } from '../domain.ts'
import {
  formula,
  makeJet,
  pushJet,
  series as along,
  compile,
  compileLinearization,
  space,
  stack,
  taylor,
  type Formula,
  type Local,
  type NumericalMap,
} from '../functions/index.ts'
import { seededTaylor } from '../functions/taylor.ts'
import { check, dot, factor, max, type Vector } from './rows.ts'

export function evaluator(f: Formula) {
  const n = f.source.size,
    m = f.target.size
  const run = compile(f),
    at = compileLinearization(f)
  const seed = new Float64Array(m)
  function value(x: Vector) {
    const out = new Float64Array(m)
    run(check(x, n), out)
    return out
  }
  function jacobian(x: Vector) {
    const L = at(check(x, n))
    const rows = Array.from({ length: m }, (_, i) => {
      const row = new Float64Array(n)
      seed[i] = 1
      try {
        L.pull(seed, row)
      } finally {
        seed[i] = 0
      }
      return row
    })
    return { value: L.value, rows }
  }
  return { value, jacobian }
}

function tangentCoordinates(F: Formula, x: Vector, basis: Vector[]) {
  return formula(F.source, space('local tangent coordinates', basis.length), (...q) =>
    basis.map(v => q.map((qi, i) => qi.sub(x[i]!).mul(v[i]!)).reduce((a, b) => a.add(b))),
  )
}

type Options = {
  // Author-supplied local coordinates, e.g. six leg lengths.
  drivers?: Formula
  // Permit an exploratory chart only with explicit acknowledgement.
  probeDependencies?: boolean
  /** Caller-supplied restrictions on driver coordinates and recovered points. */
  domain?: (u: Vector) => boolean
  accepts?: (point: Vector, u: Vector) => boolean
}

export function levelSet(F: Formula, rtol = 1e-10, tol = 1e-11) {
  if (!(tol > 0 && Number.isFinite(tol))) throw new RangeError('Expected a positive tolerance')
  const n = F.source.size,
    m = F.target.size
  const f = evaluator(F)
  const path2 = taylor(F, 2, 'path')
  function inspect(point: Vector) {
    const x = check(point, n).slice()
    const { rows, value } = f.jacobian(x)
    if (max(value) > tol) throw new RangeError('Point is off the constraint set')
    const A = factor(rows, rtol)
    const basis = A.kernel()
    function second(v: Vector) {
      check(v, n)
      const data = new Float64Array(3 * n)
      for (let i = 0; i < n; i++) {
        data[3 * i] = x[i]!
        data[3 * i + 1] = v[i]!
      }
      const j = path2.at(data)
      if (max(j.partial(1)) > tol * 10 * (1 + max(v)))
        throw new RangeError('Expected a linearized motion')
      const rhs = j.partial(2).map(a => -a)
      const acceleration = A.solve(rhs)
      const gap = rhs.map((b, i) => dot(rows[i]!, acceleration) - b)
      // e_i - solve^T(row_i) is a left null vector. Nonzero work on
      // the quadratic term obstructs every possible acceleration.
      let i = 0
      for (let k = 1; k < m; k++) if (Math.abs(gap[k]!) > Math.abs(gap[i]!)) i = k
      const stress = A.transpose(rows[i]!).map(z => -z)
      stress[i] = stress[i]! + 1
      return { acceleration, gap: max(gap), stress, work: dot(stress, rhs) }
    }
    return { rank: A.rank, active: A.active, basis, second }
  }
  function chart(point: Vector, options: Options = {}) {
    const center = check(point, n).slice()
    const { rank, active, basis, second } = inspect(center)
    const d = n - rank
    if (!d) throw new RangeError('No infinitesimal freedom')
    if (rank < m && !options.probeDependencies)
      throw new RangeError('Dependent equations require a separate branch study')
    if (rank < m) {
      // A smooth chart would admit a second derivative for every direction.
      // Check a basis and pair sums to include all quadratic cross terms.
      for (let i = 0; i < d; i++)
        for (let j = 0; j <= i; j++) {
          const v = i === j ? basis[i]! : basis[i]!.map((z, k) => z + basis[j]![k]!)
          if (second(v).gap > 50 * tol)
            throw new RangeError('Second-order obstruction to a smooth chart')
        }
    }
    const G = options.drivers ?? tangentCoordinates(F, center, basis)
    if (G.source !== F.source || G.target.size !== d) throw new TypeError('Wrong driver spaces')
    const g = evaluator(G),
      origin = g.value(center)
    function local(x: Vector) {
      const a = f.jacobian(x),
        b = g.jacobian(x)
      const B = factor([...active.map(i => a.rows[i]!), ...b.rows], rtol)
      if (B.rank !== n) {
        if (factor(a.rows, rtol).rank !== rank) throw new RangeError('Constraint rank changed')
        throw new RangeError('Singular local coordinates, try different drivers or recenter')
      }
      function solve(rhs: Vector) {
        check(rhs, m + d)
        const selected = new Float64Array(n)
        active.forEach((i, j) => (selected[j] = rhs[i]!))
        selected.set(rhs.subarray(m), rank)
        const z = B.solve(selected)
        const limit = 50 * tol * (1 + max(rhs))
        for (let i = 0; i < m; i++)
          if (Math.abs(dot(a.rows[i]!, z) - rhs[i]!) > limit)
            throw new RangeError('Incompatible differentiated constraints')
        for (let i = 0; i < d; i++)
          if (Math.abs(dot(b.rows[i]!, z) - rhs[m + i]!) > limit)
            throw new RangeError('Inaccurate driver derivative')
        return z
      }
      return {
        rows: a.rows,
        a: a.value,
        b: b.value,
        solve,
        transpose: B.transpose,
        correction: B.solve,
      }
    }
    const start = local(center)
    const { domain, accepts } = options
    function recover(u: Vector) {
      check(u, d)
      if (domain && !domain(u.slice()))
        throw new EvaluationError('outside', 'local parameter domain', ...u)
      let x: Vector = center.slice(),
        L = start
      for (let step = 0; step <= 16; step++) {
        const error = L.b.map((z, i) => u[i]! - z)
        const residual = Math.max(max(L.a), max(error))
        const b = new Float64Array(n)
        active.forEach((i, j) => (b[j] = -L.a[i]!))
        b.set(error, rank)
        const dx = L.correction(b)
        // A small residual can hide a large displacement near a fold.
        // Test the full Newton correction, never a damped step.
        const correction = max(dx)
        if (residual <= tol && correction <= tol) {
          // Newton iterates generally leave the variety and can have higher rank.
          if (rank < m && factor(L.rows, rtol).rank !== rank)
            throw new RangeError('Constraint rank changed')
          if (accepts && !accepts(x.slice(), u.slice()))
            throw new EvaluationError('outside', 'requested branch', ...u)
          return { x, L, step, correction, residual }
        }
        if (step === 16) break
        let accepted = false
        for (let h = 1; h >= 1 / 128; h /= 2) {
          const y = x.map((v, j) => v + h * dx[j]!)
          const next = Math.max(max(f.value(y)), max(g.value(y).map((z, i) => u[i]! - z)))
          if (next < residual) {
            x = y
            L = local(y)
            accepted = true
            break
          }
        }
        if (!accepted) break
      }
      throw new RangeError('Unresolved chart solve')
    }
    // A degree-j unknown only enters through the same bordered Jacobian.
    // Evaluate the known terms once per total degree, solve each monomial,
    // then expose the completed degree to the next pass.
    let system: Formula | undefined
    function correct(u: Vector) {
      const { x, L, step, correction, residual } = recover(u)
      const differential: Local = {
        value: x,
        push(seed, out) {
          if (out.length !== n) throw new RangeError('Wrong output size')
          const rhs = new Float64Array(m + d)
          rhs.set(check(seed, d), m)
          out.set(L.solve(rhs))
        },
        pull(seed, out) {
          if (out.length !== d) throw new RangeError('Wrong output size')
          out.set(L.transpose(seed).subarray(rank))
        },
      }
      return {
        differential,
        iterations: step,
        residual,
        correction,
        tolerance: tol,
        rankTolerance: rtol,
      }
    }
    const lift: NumericalMap = {
      pushJet(input) {
        const { x, L } = recover(input.value)
        const plan = seededTaylor((system ??= stack(F, G)), input)
        const data = new Float64Array(plan.inputSize),
          residual = new Float64Array(plan.outputSize)
        const rhs = new Float64Array(m + d)
        x.forEach((v, i) => (data[i * plan.size] = v))
        let j = 1
        for (let k = 1; k <= input.order; k++) {
          plan.run(data, residual)
          for (; j < plan.size && plan.degree[j] === k; j++) {
            const incoming = input.coefficient(...plan.alpha[j]!)
            for (let i = 0; i < m + d; i++)
              rhs[i] = (i < m ? 0 : incoming[i - m]!) - residual[i * plan.size + j]!
            const q = L.solve(rhs)
            for (let i = 0; i < n; i++) data[i * plan.size + j] = q[i]!
          }
        }
        return makeJet(input.source, F.source, input.point, input.order, (...alpha) => {
          const index = plan.slot(...alpha)
          return x.map((_, i) => data[i * plan.size + index]!)
        })
      },
      source: G.target,
      target: F.source,
      run(u, out) {
        if (out.length !== n) throw new RangeError('Wrong output size')
        out.set(recover(u).x)
      },
      linearize(u) {
        return correct(u).differential
      },
    }
    function series(direction: Vector, k: number) {
      const result = along(lift, origin, direction, k)
      return {
        coefficients: Array.from({ length: k + 1 }, (_, i) => result.coefficient(i)),
        observe(h: Formula) {
          if (h.source !== F.source) throw new TypeError('Wrong observation space')
          return pushJet(h, result)
        },
      }
    }
    return { origin: origin.slice(), lift, correct, series, drivers: G, dependent: m - rank }
  }
  return { inspect, chart, residual: f.value }
}
