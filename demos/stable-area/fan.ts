// Marked once-punctured torus. Keep the fan fixed as the chart varies.
import { space, formula, scalar, compose, type Expr, type NumericalMap } from 'kit/math/functions'

export const chart = space('s,a,b', 3)
export const equation = scalar(chart, (s, a, b) => {
  const rho = a.square().add(b.square())
  return s
    .mul(s.add(3).square())
    .sub(s.add(5).mul(rho).mul(0.5))
    .add(b.mul(a.square().mul(3).sub(b.square())).div(3 * Math.sqrt(6)))
})

type Slope = [number, number]
export function fan(n: number) {
  if (!Number.isInteger(n) || n < 1 || n > 10)
    throw new RangeError('Study cutoffs are 1 through 10')
  // Traverse one half-circle. The opposite slope carries the same trace.
  const gaps: { u: Slope; v: Slope; mediant: Slope }[] = []
  type Node = { u: Slope; v: Slope; left?: Node; right?: Node }
  function build(u: Slope, v: Slope): Node {
    const p = u[0] + v[0],
      q = u[1] + v[1],
      m: Slope = [p, q]
    if (p * p - p * q + q * q <= n * n) return { u, v, left: build(u, m), right: build(m, v) }
    gaps.push({ u, v, mediant: m })
    return { u, v }
  }
  const roots = [build([1, 0], [1, 1]), build([1, 1], [0, 1]), build([0, 1], [-1, 0])]
  // Opposite traces encode the marking even when the mediant is the smaller root.
  function traces(x: Expr, y: Expr, z: Expr) {
    const values: Expr[] = []
    function visit(node: Node, a: Expr, b: Expr, c: Expr) {
      const m = a.mul(b).sub(c)
      if (node.left && node.right) {
        visit(node.left, a, m, b)
        visit(node.right, m, b, a)
      } else values.push(a, b, m)
    }
    visit(roots[0]!, x, z, y)
    visit(roots[1]!, z, y, x)
    visit(roots[2]!, y, x, z)
    return values
  }
  const target = space('gap traces', 3 * gaps.length)
  const marked = formula(space('marked trace triple', 3), target, traces)
  const local = formula(chart, target, (s, a, b) => {
    const h = s.add(3),
      u = a.div(Math.sqrt(2)),
      v = b.div(Math.sqrt(6))
    return traces(h.add(u).add(v), h.sub(u).add(v), h.sub(v.mul(2)))
  })
  return { marked, local, gaps }
}

export function fixedInner({ local, gaps }: ReturnType<typeof fan>, lift: NumericalMap) {
  const area = scalar(local.target, (...table) => {
    const lengths = gaps.map((_, i) => {
      const t = table[3 * i]!
      return t.add(t.square().sub(4).sqrt()).mul(0.5).log().mul(2)
    })
    return lengths
      .map((l, i) => l.mul(lengths[(i + 1) % lengths.length]!).reciprocal())
      .reduce((x, y) => x.add(y))
  })
  return compose(compose(area, local), lift)
}
