// Scalar expressions for fixed-size smooth maps. Build a straight-line
// graph once. No probing a numeric callback and no object arithmetic at run time.
export interface Space<N extends number = number> {
  readonly name: string
  readonly size: N
}
export function space<N extends number>(name: string, size: N): Space<N> {
  if (!Number.isSafeInteger(size) || size < 1) throw new RangeError('Invalid dimension')
  return Object.freeze({ name, size })
}

type Tuple<N extends number, T, A extends T[] = []> = A['length'] extends 32
  ? T[]
  : number extends N
    ? T[]
    : A['length'] extends N
      ? A
      : Tuple<N, T, [...A, T]>
type Op =
  | 'input'
  | 'constant'
  | 'add'
  | 'sub'
  | 'mul'
  | 'div'
  | 'sqrt'
  | 'sin'
  | 'cos'
  | 'exp'
  | 'log'
  | 'atan2'
type Arg = Expr | number
export class Expr {
  readonly graph: Graph
  readonly id: number
  constructor(graph: Graph, id: number) {
    this.graph = graph
    this.id = id
  }
  [Symbol.toPrimitive](): never {
    throw new TypeError('Use formula operations on expressions')
  }
  add(b: Arg) {
    return this.graph.node('add', this.id, this.graph.expr(b).id)
  }
  sub(b: Arg) {
    return this.graph.node('sub', this.id, this.graph.expr(b).id)
  }
  mul(b: Arg) {
    return this.graph.node('mul', this.id, this.graph.expr(b).id)
  }
  div(b: Arg) {
    return this.graph.node('div', this.id, this.graph.expr(b).id)
  }
  constant(x: number) {
    return this.graph.expr(x)
  }
  reciprocal() {
    return this.constant(1).div(this)
  }
  square() {
    return this.mul(this)
  }
  sqrt() {
    return this.graph.node('sqrt', this.id)
  }
  sin() {
    return this.graph.node('sin', this.id)
  }
  cos() {
    return this.graph.node('cos', this.id)
  }
  log() {
    return this.graph.node('log', this.id)
  }
  exp() {
    return this.graph.node('exp', this.id)
  }
  /** The angle of the point (x, this), in the order of Math.atan2. */
  atan2(x: Arg) {
    return this.graph.node('atan2', this.id, this.graph.expr(x).id)
  }
  atan() {
    return this.atan2(1)
  }
}

interface Node {
  readonly op: Op
  readonly a: number
  readonly b: number
}
class Graph {
  readonly nodes: Node[] = []
  readonly required = new Set<number>()
  private readonly intern = new Map<string, Expr>()
  node(op: Op, a: number, b = -1): Expr {
    const key = op + ':' + (Object.is(a, -0) ? '-0' : a) + ':' + b
    const previous = this.intern.get(key)
    if (previous) return previous
    if (this.nodes.length >= 50000) throw new RangeError('Expression budget exceeded')
    const result = new Expr(this, this.nodes.length)
    this.nodes.push({ op, a, b })
    this.intern.set(key, result)
    return result
  }
  expr(x: Arg): Expr {
    if (typeof x === 'number' && Number.isFinite(x)) return this.node('constant', x)
    if (x instanceof Expr && x.graph === this) return x
    throw new TypeError('Expected a finite constant or a local expression')
  }
}

export interface Formula {
  readonly source: Space
  readonly target: Space
  readonly nodes: readonly Node[]
  readonly outputs: readonly number[]
}
/** A formula builder runs once with symbolic inputs, never with sample points. */
export function formula<N extends number, M extends number>(
  source: Space<N>,
  target: Space<M>,
  build: (...args: Tuple<N, Expr>) => readonly [...Tuple<NoInfer<M>, Arg>],
): Formula {
  if (
    !Number.isSafeInteger(source.size) ||
    source.size < 1 ||
    !Number.isSafeInteger(target.size) ||
    target.size < 1
  )
    throw new RangeError('Invalid coordinate space')
  if (source.size > 50000) throw new RangeError('Expression budget exceeded')
  const g = new Graph()
  const args = Array.from({ length: source.size }, (_, i) => g.node('input', i))
  const result = build(...(args as Tuple<N, Expr>))
  if (!Array.isArray(result)) throw new TypeError('Expected a coordinate array')
  if (result.length !== target.size) throw new RangeError('Wrong number of outputs')
  const outputs = Array.from(result, x => g.expr(x).id)
  // Drop unused author temporaries. Retain the declared inputs in order.
  const live = new Set([...outputs, ...g.required])
  for (let i = g.nodes.length - 1; i >= 0; i--) {
    const { op, a, b } = g.nodes[i]!
    if (op === 'input') live.add(i)
    else if (live.has(i) && op !== 'constant') {
      live.add(a)
      if (b >= 0) live.add(b)
    }
  }
  const nodes: Node[] = [],
    ids: number[] = []
  g.nodes.forEach(({ op, a, b }, i) => {
    if (!live.has(i)) return
    ids[i] = nodes.length
    nodes.push(
      Object.freeze({
        op,
        a: op === 'input' || op === 'constant' ? a : ids[a]!,
        b: b < 0 ? -1 : ids[b]!,
      }),
    )
  })
  return Object.freeze({
    source,
    target,
    nodes: Object.freeze(nodes),
    outputs: Object.freeze(outputs.map(i => ids[i]!)),
  })
}

// Inline a formula in another graph. Identical operations share a node.
function inline(f: Formula, x: Expr[]): Expr[] {
  if (x.length !== f.source.size) throw new RangeError('Wrong number of arguments')
  const g = x[0]!.graph
  const v: Expr[] = []
  for (const { op, a, b } of f.nodes) {
    v.push(
      op === 'input'
        ? g.expr(x[a]!)
        : op === 'constant'
          ? g.expr(a)
          : g.node(op, v[a]!.id, b < 0 ? -1 : v[b]!.id),
    )
  }
  // Keep the domain of each constituent even if a later projection or
  // derivative discards some outputs. All nodes of f were live at build time.
  for (const e of v) g.required.add(e.id)
  return v
}
export function apply(f: Formula, ...x: Expr[]) {
  const v = inline(f, x)
  return f.outputs.map(i => v[i]!)
}
export const real = space('real', 1)

export function scalar<N extends number>(
  source: Space<N>,
  build: (...args: Tuple<N, Expr>) => Arg,
) {
  return formula(source, real, (...x) => [build(...x)])
}

/** Concatenate maps with a common source, preserving shared intermediate expressions. */
export function stack(first: Formula, ...rest: Formula[]) {
  const maps = [first, ...rest]
  if (maps.some(f => f.source !== first.source))
    throw new TypeError('Stack requires a common source')
  const target = space(
    'stack',
    maps.reduce((size, f) => size + f.target.size, 0),
  )
  return formula(first.source, target, (...x) => maps.flatMap(f => apply(f, ...x)))
}

export function compose(g: Formula, f: Formula) {
  if (f.target !== g.source) throw new TypeError('Intermediate spaces differ')
  return formula(f.source, g.target, (...x) => apply(g, ...apply(f, ...x)))
}

// Local differential weights shared by forward and reverse transformations.
function edges(f: Formula, v: Expr[], i: number): [number, Expr][] {
  const { op, a, b } = f.nodes[i]!
  const one = v[0]!.graph.expr(1)
  const x = v[a]!,
    y = v[b]!
  switch (op) {
    case 'input':
    case 'constant':
      return []
    case 'add':
      return [
        [a, one],
        [b, one],
      ]
    case 'sub':
      return [
        [a, one],
        [b, one.graph.expr(-1)],
      ]
    case 'mul':
      return [
        [a, y],
        [b, x],
      ]
    case 'div':
      return [
        [a, one.div(y)],
        [b, v[i]!.mul(-1).div(y)],
      ]
    case 'sqrt':
      return [[a, one.graph.expr(0.5).div(v[i]!)]]
    case 'sin':
      return [[a, x.cos()]]
    case 'cos':
      return [[a, x.sin().mul(-1)]]
    case 'log':
      return [[a, x.reciprocal()]]
    case 'exp':
      return [[a, v[i]!]]
    case 'atan2': {
      // Here x is the height and y the abscissa: d angle = (y dx - x dy) / (x² + y²).
      const r2 = x.square().add(y.square())
      return [
        [a, y.div(r2)],
        [b, x.mul(-1).div(r2)],
      ]
    }
  }
}

// Absent entries mean structural zeros, independent of the evaluation point.
function propagate(f: Formula, v: Expr[], seed: (Expr | undefined)[], reverse: boolean) {
  const d: (Expr | undefined)[] = []
  function accumulate(i: number, t: Expr | undefined) {
    if (t) d[i] = d[i]?.add(t) ?? t
  }
  const inputs = Array.from({ length: f.source.size }, (_, i) => i)
  const from = reverse ? f.outputs : inputs,
    to = reverse ? inputs : f.outputs
  from.forEach((id, i) => accumulate(id, seed[i]))
  for (let j = 0; j < v.length; j++) {
    const i = reverse ? v.length - 1 - j : j
    for (const [a, w] of edges(f, v, i)) {
      const t = d[reverse ? i : a]
      if (t) {
        const factor = w.graph.nodes[w.id]!,
          term = t.graph.nodes[t.id]!
        const contribution =
          factor.op === 'constant' && factor.a === 1
            ? t
            : term.op === 'constant' && term.a === 1
              ? w
              : t.mul(w)
        accumulate(reverse ? a : i, contribution)
      }
    }
  }
  return to.map(i => d[i] ?? v[0]!.graph.expr(0))
}

export function partial(f: Formula, axis: number) {
  if (!Number.isInteger(axis) || axis < 0 || axis >= f.source.size)
    throw new RangeError('Invalid axis')
  return formula(f.source, f.target, (...x) => {
    const seed: Expr[] = []
    seed[axis] = x[0]!.graph.expr(1)
    return propagate(f, inline(f, x), seed, false)
  })
}

// Derivatives are themselves composable formulas. The seed follows the point.
export function action(f: Formula, mode: 'push' | 'pull', withValue = false) {
  if (mode !== 'push' && mode !== 'pull') throw new TypeError('Unknown derivative action')
  const reverse = mode === 'pull',
    n = f.source.size
  const source = space('point and seed', n + (reverse ? f.target : f.source).size)
  const result = reverse ? f.source : f.target
  // The result is a list of coefficients. Treating it as a point in the
  // original coordinates would silently identify distinct mathematical roles.
  const target = withValue
    ? space('value and action', f.target.size + result.size)
    : space(reverse ? 'covector components' : 'tangent components', result.size)
  return formula(source, target, (...x) => {
    const v = inline(f, x.slice(0, n))
    const d = propagate(f, v, x.slice(n), reverse)
    return withValue ? [...f.outputs.map(i => v[i]!), ...d] : d
  })
}

export function jacobian(
  f: Formula,
  mode: 'push' | 'pull' = f.source.size <= f.target.size ? 'push' : 'pull',
) {
  if (mode !== 'push' && mode !== 'pull') throw new TypeError('Unknown Jacobian mode')
  const n = f.source.size,
    m = f.target.size
  if (m * n > 50000) throw new RangeError('Use a directional action')
  return formula(f.source, space('row-major Jacobian', n * m), (...x) => {
    const v = inline(f, x),
      out: Expr[] = []
    for (let k = 0; k < (mode === 'push' ? n : m); k++) {
      const seed: Expr[] = []
      seed[k] = x[0]!.graph.expr(1)
      propagate(f, v, seed, mode === 'pull').forEach((e, i) => {
        out[mode === 'push' ? i * n + k : k * n + i] = e
      })
    }
    return out
  })
}

// Reusable linearization for many directions at one point. Only the weights
// depend on x. Build a single edge schedule that can run in either direction.
export function weights(f: Formula) {
  const from: number[] = [],
    to: number[] = []
  const count = f.nodes.reduce(
    (n, node) => n + (node.op === 'input' || node.op === 'constant' ? 0 : node.b < 0 ? 1 : 2),
    0,
  )
  const values = formula(
    f.source,
    space('values and weights', f.outputs.length + count),
    (...x) => {
      const v = inline(f, x)
      const result = f.outputs.map(i => v[i]!)
      for (let i = 0; i < v.length; i++)
        for (const [a, w] of edges(f, v, i)) {
          from.push(a)
          to.push(i)
          result.push(w)
        }
      return result
    },
  )
  return { values, from: Int32Array.from(from), to: Int32Array.from(to) }
}

// Pull back 1 to get coordinate covector components. No metric is assumed.
function scalarPull(f: Formula, withValue: boolean) {
  if (f.target.size !== 1) throw new TypeError('Expected a scalar field')
  const reverse = action(f, 'pull', withValue)
  const target = withValue ? reverse.target : space('covector components', f.source.size)
  return formula(f.source, target, (...x) => apply(reverse, ...x, x[0]!.constant(1)))
}
export function differential(f: Formula) {
  return scalarPull(f, false)
}
export function valueAndGradient(f: Formula) {
  return scalarPull(f, true)
}
export function hessianAction(f: Formula) {
  return action(differential(f), 'push')
}
