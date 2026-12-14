import { roots } from '../_shared/equations/roots.ts'
import { trace } from '../find-curve/search.ts'
import type { Point } from '../find-curve/field.ts'
import { translate, transform, order, down, field, type Poly, type Axis } from './polynomial.ts'
import { singularities } from './eliminate.ts'

export const examples = [
  ['Tacnode', 'y^2-x^4'],
  ['Nodal cubic', 'y^2-x^2*(1+x)'],
  ['Cusp', 'y^2-x^3'],
  ['Triple point', 'x*y*(y-x)'],
  ['Vertical cusp', '(x-.5)^2-(y+.25)^3'],
  ['Cubic contact', '(y-x)^2-x^6'],
  ['Two nodes', 'y^2-(x^2-1)^2'],
  ['Nested cusps', '(y^2-x^3)^2-x^7'],
  ['Isolated point', 'x^2+y^2'],
  ['Cuspidal pair', '(y^2-x^3)*(y^2-2*x^3)'],
  ['Ramified branch', 'y^3-x^5'],
] as const
export type Node = {
  p: Poly
  center: Point
  local: Poly
  m: number
  depth: number
  parent?: Node
  axis?: Axis
  charts?: Record<Axis, Poly>
  children: Node[]
  limited: boolean
  // At this point the latest exceptional curve is x=0. A surviving
  // older component through the same point is y=0.
  older?: Node
}
export function inherited(parent: Node, axis: Axis) {
  return axis === 'y' ? parent.parent : parent.older
}
export function transverse(n: Node) {
  return n.m === 1 && !n.older && n.local.some(([i, j]) => i === 0 && j === 1)
}
export function resolve(p: Poly, maxDepth = 10, embedded = false) {
  let work = 0
  function visit(p: Poly, center: Point, parent?: Node, axis?: Axis): Node {
    const local = translate(p, center)
    const m = order(local)
    const depth = parent ? parent.depth + 1 : 0
    const node: Node = { p, center, local, m, depth, children: [], limited: false }
    if (parent && axis) {
      node.parent = parent
      node.axis = axis
      const other = inherited(parent, axis)
      if (other && center.y === 0) node.older = other
    }
    if (!local.length || m === 0) throw Error('Uncertain multiplicity at this scale.')
    if (m === 1 && (!embedded || transverse(node))) return node
    if (depth >= maxDepth || ++work > 80) {
      node.limited = true
      return node
    }
    node.charts = { x: transform(local, 'x'), y: transform(local, 'y') }
    for (const dir of ['x', 'y'] as const) {
      const chart = node.charts[dir]
      // Restrict to s=0. Use the chart with bounded slope, with diagonal
      // directions assigned to x, so the overlap produces no duplicate tree.
      const c = Array<number>(m + 1).fill(0)
      for (const [i, j, a] of chart) if (!i) c[m - j] = a
      for (const v of roots(c, 2)) {
        if (Math.abs(v) > 1 + 1e-10 || (dir === 'y' && Math.abs(v) >= 1 - 1e-10)) continue
        node.children.push(visit(chart, { x: 0, y: v }, node, dir))
      }
    }
    return node
  }
  return singularities(p).map((q) => visit(p, q))
}
export function nodes(tree: Node[]): Node[] {
  return tree.flatMap((n) => [n, ...nodes(n.children)])
}
export function project(p: Point, from: Node, to?: Node) {
  let n = from
  while (n.parent && n !== to) {
    p = down(p, n.parent.center, n.axis!)
    n = n.parent
  }
  return p
}
export function branch(n: Node) {
  if (n.m !== 1) return null
  const path = trace(field(n.p), n.center, { ...n.center, h: 1.6 }, 0.012, 640)
  if (!path) return null
  return { before: path.left.steps.map((s) => s.p).reverse(), after: path.right.steps.map((s) => s.p) }
}
