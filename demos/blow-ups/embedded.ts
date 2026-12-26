import { nodes, transverse, type Node } from './tree.ts'
import type { Poly } from './polynomial.ts'

export type Divisor = {
  center: Node
  id: number
  weight: number
  total: number
  neighbors: Set<Divisor>
}
export function graph(tree: Node[]) {
  const all = nodes(tree)
  const divisors = new Map<Node, Divisor>()
  const branches = all.filter(n => transverse(n))
  for (const n of all) {
    if (!n.charts) continue
    const d: Divisor = {
      center: n,
      id: divisors.size + 1,
      weight: -1,
      total: n.m,
      neighbors: new Set(),
    }
    divisors.set(n, d)
    // Blowing up a crossing subdivides the edge. Both old curves lose one
    // unit of self-intersection and contribute to the total pullback.
    for (const owner of [n.parent, n.older]) {
      if (!owner) continue
      const old = divisors.get(owner)!
      old.weight--
      d.total += old.total
      for (const prior of d.neighbors) {
        prior.neighbors.delete(old)
        old.neighbors.delete(prior)
      }
      old.neighbors.add(d)
      d.neighbors.add(old)
    }
  }
  return { divisors, branches }
}

// Multiplicity of one branch at each center, from the proximity relations.
// Its strict transform has intersection one with its terminal divisor.
export function multiplicities(leaf: Node) {
  if (!transverse(leaf)) throw Error('Expected a transverse branch')
  const mult = new Map<Node, number>([[leaf, 1]])
  for (let q: Node | undefined = leaf; q; q = q.parent) {
    for (const owner of [q.parent, q.older])
      if (owner) mult.set(owner, (mult.get(owner) ?? 0) + mult.get(q)!)
  }
  mult.delete(leaf)
  return mult
}
export function intersection(a: Node, b: Node) {
  if (a === b) throw Error('Select distinct branches')
  const other = multiplicities(b)
  let count = 0
  for (const [p, m] of multiplicities(a)) count += m * (other.get(p) ?? 0)
  return count
}

// Local univariate series, ascending coefficients. Kept private to this
// experiment so the future differentiation API can be tested independently.
type Series = number[]
const zero = (n: number): Series => Array(n + 1).fill(0)
function mul(a: Series, b: Series, n: number) {
  const r = zero(n)
  for (let i = 0; i <= n; i++)
    if (a[i]) for (let j = 0; j <= n - i; j++) if (b[j]) r[i + j]! += a[i]! * b[j]!
  return r
}
function compose(a: Series, b: Series, n: number) {
  let r = zero(n)
  for (let i = Math.min(a.length - 1, n); i >= 0; i--) {
    r = mul(r, b, n)
    r[0]! += a[i]!
  }
  return r
}
export function substitute(p: Poly, x: Series, y: Series, n: number) {
  const r = zero(n)
  const powers = (v: Series) => {
    const one = zero(n)
    one[0] = 1
    const list = [one]
    return (i: number) => {
      while (list.length <= i) list.push(mul(list.at(-1)!, v, n))
      return list[i]!
    }
  }
  const X = powers(x),
    Y = powers(y)
  for (const [i, j, c] of p) {
    const term = mul(X(i), Y(j), n)
    for (let k = 0; k <= n; k++) r[k]! += term[k]! * c
  }
  return r
}
export function series(leaf: Node, degree = 12) {
  if (!transverse(leaf)) throw Error('Expected a transverse branch')
  // The newest divisor is s=0. Transversality gives F_v ≠ 0, so solve
  // one linear equation per power of s for the strict transform v(s).
  const slope = leaf.local.find(([i, j]) => i === 0 && j === 1)![2]
  const mult = multiplicities(leaf)
  const m = Math.max(...mult.values())
  const n = degree + m - 1
  let x = zero(n),
    y = zero(n)
  x[1] = 1
  for (let k = 1; k <= n; k++) y[k] = -substitute(leaf.local, x, y, k)[k]! / slope
  let q = leaf
  while (q.parent) {
    x[0]! += q.center.x
    y[0]! += q.center.y
    const product = mul(x, y, n)
    if (q.axis === 'x') y = product
    else {
      y = x
      x = product
    }
    q = q.parent
  }
  // x,y are now offsets from the original singularity. Revert the
  // coordinate with larger leading coefficient to ±t^m.
  const primary = Math.abs(x[m]!) >= Math.abs(y[m]!) ? 'x' : 'y'
  const a = primary === 'x' ? x : y
  const lead = a[m]!
  if (!Number.isFinite(lead) || Math.abs(lead) < 1e-13) throw Error('Unstable leading term')
  for (let i = 0; i < m; i++) x[i] = y[i] = 0
  const s = zero(n)
  s[1] = Math.abs(lead) ** (-1 / m)
  for (let k = 2; k <= degree; k++) {
    s[k] = -compose(a, s, k + m - 1)[k + m - 1]! / (m * lead * s[1] ** (m - 1))
  }
  const pure = zero(degree)
  pure[m] = Math.sign(lead)
  const other = compose(primary === 'x' ? y : x, s, degree)
  if (!other.every(Number.isFinite)) throw Error('Series overflow')
  return {
    center: q.center,
    m,
    primary,
    x: primary === 'x' ? pure : other,
    y: primary === 'y' ? pure : other,
  }
}
