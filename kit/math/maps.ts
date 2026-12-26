import { asInterval, chart, checkCoordinates, EvaluationError } from './domain.ts'
import type { Chart, ChartCoordinates, Interval, Pair, Range, Triple } from './domain.ts'
import { R2, R3, Vec2, Vec3 } from './values.ts'
import type { Space, View } from './values.ts'

/** Common to recorded solutions and parameterized maps in any representation. */
export interface Path<P> {
  readonly domain: Interval
  evaluate(t: number): P
}

export interface Curve<V extends View> extends Path<V>, ChartCoordinates {
  readonly chart?: Chart
  readonly codomain?: Space<V>
  evaluateInto(out: V, t: number): void
}

export interface Patch<V extends View> extends ChartCoordinates {
  readonly domain: Chart
  readonly codomain: Space<V>
  evaluate(u: number, v: number): V
  evaluateInto(out: V, u: number, v: number): void
}

export type Surface = Patch<Vec3>
type Coordinates = Pair | Triple
type FromTuple<T extends Coordinates> = T extends Pair ? Vec2 : Vec3

// A free curve's arity is erased by TypeScript. Discover it on the first
// evaluation, so constructing a curve never calls a user's function.
function coordinates(domain: Interval, rule: (t: number) => Pair, bound: Chart): Curve<Vec2>
function coordinates(domain: Interval, rule: (t: number) => Coordinates): Curve<Vec2 | Vec3>
function coordinates(
  domain: Interval,
  rule: (t: number) => Coordinates,
  bound?: Chart,
): Curve<Vec2 | Vec3> {
  let size = bound ? 2 : undefined

  function read(t: number): Coordinates {
    if (!domain.contains(t)) throw new EvaluationError('outside', 'curve', t)
    const p = rule(t)
    if (
      !Array.isArray(p) ||
      (p.length !== 2 && p.length !== 3) ||
      (size !== undefined && p.length !== size)
    ) {
      throw new TypeError('Curve must return tuples of one fixed length, 2 or 3')
    }
    size = p.length
    if (
      !Number.isFinite(p[0]) ||
      !Number.isFinite(p[1]) ||
      (p.length === 3 && !Number.isFinite(p[2]))
    ) {
      throw new EvaluationError('nonfinite', 'curve', t)
    }
    if (bound && !bound.contains(p[0], p[1])) {
      throw new EvaluationError('outside', 'chartCurve', p[0], p[1])
    }
    return p
  }

  return {
    domain,
    ...(bound ? { chart: bound, codomain: R2, coordinateSpace: bound.coordinateSpace } : {}),
    evaluate(t) {
      const p = read(t)
      return p.length === 2 ? new Vec2(p[0], p[1]) : new Vec3(p[0], p[1], p[2])
    },
    evaluateInto(out, t) {
      const p = read(t)
      if (out.dimension !== p.length) throw new RangeError('Wrong curve output dimension')
      out.buffer.set(p, out.offset)
    },
  }
}

export function curve<const T extends Coordinates>(
  range: Range,
  rule: (t: number) => T,
): Curve<FromTuple<T>>
export function curve(range: Range, rule: (t: number) => Coordinates): Curve<Vec2 | Vec3> {
  return coordinates(asInterval(range), rule)
}

export function chartCurve(range: Range, domain: Chart, rule: (t: number) => Pair): Curve<Vec2> {
  return coordinates(asInterval(range), rule, domain)
}

export function patchInto<V extends View>(
  domain: Chart,
  codomain: Space<V>,
  write: (out: NoInfer<V>, u: number, v: number) => void,
): Patch<V> {
  function evaluateInto(out: V, u: number, v: number): void {
    if (out.dimension !== codomain.dimension) throw new RangeError('Wrong patch output dimension')
    if (!domain.contains(u, v)) throw new EvaluationError('outside', 'patch', u, v)
    const end = out.offset + out.dimension
    // A partially written sample must never inherit the previous point's z.
    out.buffer.fill(NaN, out.offset, end)
    write(out, u, v)
    for (let k = out.offset; k < end; k++) {
      if (!Number.isFinite(out.buffer[k])) throw new EvaluationError('nonfinite', 'patch', u, v)
    }
  }

  return {
    domain,
    codomain,
    coordinateSpace: domain.coordinateSpace,
    evaluateInto,
    evaluate(u, v) {
      const out = codomain.create()
      evaluateInto(out, u, v)
      return out
    },
  }
}

type SurfaceRule = (u: number, v: number) => Triple | Vec3

export function surface(domain: Chart, rule: SurfaceRule): Surface
export function surface(u: Range, v: Range, rule: SurfaceRule): Surface
export function surface(...args: [Chart, SurfaceRule] | [Range, Range, SurfaceRule]): Surface {
  if (args.length === 3 && !('u' in args[0])) {
    return surface(chart(args[0], args[1]), args[2])
  }
  if (args.length !== 2 || !('u' in args[0]) || typeof args[1] !== 'function') {
    throw new TypeError('Expected surface(chart, equation) or surface(U, V, equation)')
  }
  const [domain, rule] = args
  return patchInto(domain, R3, (out, u, v) => {
    const p = rule(u, v)
    if (p instanceof Vec3) {
      out.x = p.x
      out.y = p.y
      out.z = p.z
    } else {
      if (!Array.isArray(p) || p.length !== 3) throw new TypeError('Expected three coordinates')
      out.buffer.set(p, out.offset)
    }
  })
}

export function lift<V extends View>(
  X: Patch<V>,
  path: Path<Vec2> & ChartCoordinates & { readonly chart?: Chart },
): Curve<V> {
  if (path.chart && path.chart !== X.domain)
    throw new RangeError('Cannot lift across different charts')
  checkCoordinates(X, path)

  function evaluateInto(out: V, t: number): void {
    const q = path.evaluate(t)
    if (q.dimension !== 2) throw new TypeError('A chart path needs two coordinates')
    X.evaluateInto(out, q.x, q.y)
  }

  return {
    domain: path.domain,
    codomain: X.codomain,
    evaluateInto,
    evaluate(t) {
      const out = X.codomain.create()
      evaluateInto(out, t)
      return out
    },
  }
}
