import { formula, jacobian, apply, space, type Expr, type Formula, type Space } from '../functions/formula.ts'
import { prepare } from '../functions/execute.ts'
import { Matrix } from '../linear/matrix.ts'

// A metric is stored as the formula q ↦ (gᵢⱼ), all n² entries row by row.

export type Rows = readonly (readonly (Expr | number)[])[]

/** The target of the component formula. It checks the shape of what an author wrote. */
export function components(source: Space, rows: (q: Expr[]) => Rows) {
  const n = source.size
  return formula(source as Space<number>, space('metric components', n*n), (...q) => {
    const g = rows(q)
    if (g.length !== n || g.some(row => row.length !== n)) {
      throw new RangeError(`Expected a ${n} × ${n} metric on ${source.name}`)
    }
    return g.flat()
  })
}

// Most entries of a typical metric vanish identically. Leaving those terms
// out keeps the formulas, and everything differentiated from them, short.
function isZero(x: Expr | number) {
  if (typeof x === 'number') return x === 0
  const { op, a } = x.graph.nodes[x.id]!
  return op === 'constant' && a === 0
}

/** Σᵢⱼ gᵢⱼ uⁱ vʲ, for a matrix listed row by row. */
export function bilinear(g: readonly (Expr | number)[], u: Expr[], v: Expr[]) {
  let sum: Expr | undefined
  for (const [i, a] of u.entries()) {
    for (const [j, b] of v.entries()) {
      const entry = g[i*v.length + j]!
      if (isZero(entry) || isZero(a) || isZero(b)) continue
      const term = a.mul(entry).mul(b)
      sum = sum?.add(term) ?? term
    }
  }
  return sum ?? u[0]!.constant(0)
}

/** X*h, with components Σ hₐᵦ ∂ᵢXᵃ ∂ⱼXᵇ. Without h, the target is Euclidean. */
export function pullbackComponents(X: Formula, h?: Formula) {
  const n = X.source.size
  const DX = jacobian(X)
  return components(X.source, q => {
    const ambient = h ? apply(h, ...apply(X, ...q)) : identity(X.target.size)
    const J = apply(DX, ...q)
    const column = (i: number) => J.filter((_, k) => k % n === i)
    return q.map((_, i) => q.map((_, j) => bilinear(ambient, column(i), column(j))))
  })
}

function identity(n: number) {
  return Array.from({ length: n*n }, (_, k) => k % (n + 1) === 0 ? 1 : 0)
}

/** Evaluate the matrix at a point. Each result owns its storage. */
export function matrixReader(g: Formula) {
  const n = g.source.size
  const run = prepare(g)
  return (q: Float64Array) => {
    const G = new Matrix(n, n)
    run(q, G.data)
    checkSymmetric(G)
    return G
  }
}

function checkSymmetric({ rows: n, data }: Matrix) {
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < i; j++) {
      const a = data[i*n + j]!
      const b = data[j*n + i]!
      // Allow for the two entries having been summed in different orders.
      if (Math.abs(a - b) > 1e-10*(Math.abs(a) + Math.abs(b))) {
        throw new TypeError(`Metric is not symmetric: entries (${i}, ${j}) and (${j}, ${i}) differ`)
      }
    }
  }
}
