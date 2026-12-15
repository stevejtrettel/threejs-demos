// Study only. A point, its tangent and a covector can have different types.
// The pairing fixes what the pullback must preserve, without choosing a metric.
export interface Space<X, V, C> {
  readonly name: string
  readonly pair: (c: C, v: V) => number
  readonly check: (x: X) => void
}

export function space<X, V, C>(
  name: string,
  pair: (c: C, v: V) => number,
  check: (x: X) => void = () => {},
): Space<X, V, C> {
  return Object.freeze({ name, pair, check })
}

export const scalar = space<number, number, number>(
  'real',
  (a, b) => a * b,
  (x) => {
    if (!Number.isFinite(x)) throw new RangeError('Expected a finite scalar')
  },
)

export interface Local<Y, V, W, C, D> {
  readonly value: Y
  readonly push: (v: V) => W
  readonly pull: (d: D) => C
}

export interface Operator<X, Y, V, W, C, D> {
  (x: X): Y
  readonly source: Space<X, V, C>
  readonly target: Space<Y, W, D>
  readonly linearize: (x: X) => Local<Y, V, W, C, D>
}

export function operator<X, Y, V, W, C, D>(
  source: Space<X, V, C>,
  target: Space<Y, W, D>,
  evaluate: (x: X) => Y,
  linearize: (x: X) => Local<Y, V, W, C, D>,
): Operator<X, Y, V, W, C, D> {
  function run(x: X) {
    source.check(x)
    const y = evaluate(x)
    target.check(y)
    return y
  }
  function at(x: X) {
    source.check(x)
    const L = linearize(x)
    target.check(L.value)
    return L
  }
  return Object.freeze(Object.assign(run, { source, target, linearize: at }))
}

export function compose<X, Y, Z, U, V, W, A, B, C>(
  g: Operator<Y, Z, V, W, B, C>,
  f: Operator<X, Y, U, V, A, B>,
): Operator<X, Z, U, W, A, C> {
  if (f.target !== g.source) throw new TypeError('Intermediate spaces differ')
  return operator(
    f.source,
    g.target,
    (x) => g(f(x)),
    (x) => {
      const a = f.linearize(x),
        b = g.linearize(a.value)
      return { value: b.value, push: (u) => b.push(a.push(u)), pull: (c) => a.pull(b.pull(c)) }
    },
  )
}
