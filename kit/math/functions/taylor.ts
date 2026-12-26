import { real, type Formula, type Space } from './formula.ts'
import type { MathMap } from './maps.ts'
import { angle, type Kernel } from './execute.ts'

export const maxJetVariables = 128

// Ordinary coefficients indexed by total degree, then decreasing first
// exponent. For two variables: 1, u, v, u², uv, v², ...
function layout(n: number, k: number) {
  if (!Number.isSafeInteger(k) || k < 0) throw new RangeError('Invalid order')
  // The convolution schedule has binomial(2n+k,k) entries.
  let pairs = 1
  for (let j = 1; j <= k; j++) {
    pairs *= (2 * n + j) / j
    if (pairs > 1e6)
      throw new RangeError('Convolution budget exceeded. Try a path or a lower order.')
  }
  const alpha: number[][] = [],
    degree: number[] = [],
    factorial: number[] = []
  const index = new Map<string, number>()
  const a = Array(n).fill(0) as number[]
  function visit(i: number, left: number, total: number, scale: number) {
    if (i === n) {
      index.set(a.join(), alpha.length)
      alpha.push(a.slice())
      degree.push(total)
      factorial.push(scale)
      return
    }
    for (let r = left; r >= (i === n - 1 ? left : 0); r--) {
      a[i] = r
      let next = scale
      for (let j = 2; j <= r; j++) next *= j
      visit(i + 1, left - r, total, next)
    }
  }
  for (let d = 0; d <= k; d++) visit(0, d, d, 1)
  // For each nonzero alpha list beta + gamma = alpha, beta nonzero.
  const left: number[] = [],
    right: number[] = [],
    offsets = [0, 0]
  function split(powers: number[], i: number) {
    if (i === n) {
      const b = index.get(a.join())!
      if (b !== 0) {
        left.push(b)
        right.push(index.get(powers.map((p, j) => p - a[j]!).join())!)
      }
      return
    }
    for (let j = 0; j <= powers[i]!; j++) {
      a[i] = j
      split(powers, i + 1)
    }
  }
  for (let i = 1; i < alpha.length; i++) {
    split(alpha[i]!, 0)
    offsets.push(left.length)
  }
  function slot(...powers: number[]) {
    if (powers.length !== n || powers.some(p => !Number.isSafeInteger(p) || p < 0))
      throw new RangeError('Invalid multi-index')
    const i = index.get(powers.join())
    if (i === undefined) throw new RangeError('Multi-index outside jet')
    return i
  }
  return { alpha, degree, factorial, slot, left, right, offsets }
}

// Each node owns one contiguous coefficient block. In path mode the input
// is n blocks of [point,velocity,acceleration/2,...]. No dense ambient jet.
export function taylor(f: Formula, k: number, mode: 'full' | 'path' = 'full') {
  if (mode !== 'full' && mode !== 'path') throw new TypeError('Unknown Taylor mode')
  const { run, at, size, slot, inputSize, outputSize, scratchBytes } = plan(
    f,
    k,
    mode === 'path' ? real : undefined,
  )
  return { run, at, size, slot, inputSize, outputSize, scratchBytes }
}

// When a seed is supplied, use its independent variables throughout the
// graph. Even a high-dimensional intermediate can have a one-variable jet.
function plan(f: Formula, k: number, seed?: Space) {
  const n = f.source.size,
    m = f.target.size
  const dim = seed?.size ?? n
  if (dim > maxJetVariables) throw new RangeError('Use a path for large inputs')
  const { alpha, degree, factorial, slot, left, right, offsets } = layout(dim, k)
  const size = alpha.length
  const auxiliary = f.nodes.filter(
    ({ op }) => op === 'sin' || op === 'cos' || op === 'atan2',
  ).length
  const length = (f.nodes.length + auxiliary) * size
  if (length > 4e6 || m * size > 4e6) throw new RangeError('Jet workspace budget exceeded')
  const v = new Float64Array(length)
  const inputSize = seed ? n * size : n
  const run: Kernel = (x, out) => {
    if (x.length !== inputSize || out.length !== m * size) throw new RangeError('Wrong buffer size')
    let next = f.nodes.length * size
    for (let i = 0; i < f.nodes.length; i++) {
      const { op, a, b } = f.nodes[i]!
      const z = i * size,
        u = a * size,
        w = b * size,
        aux = next
      switch (op) {
        case 'input': {
          if (seed) for (let j = 0; j < size; j++) v[z + j] = x[u + j]!
          else {
            v[z] = x[a]!
            if (k > 0) v[z + 1 + a] = 1
          }
          break
        }
        case 'constant':
          v[z] = a
          break
        case 'add':
          v[z] = v[u]! + v[w]!
          break
        case 'sub':
          v[z] = v[u]! - v[w]!
          break
        case 'mul':
          v[z] = v[u]! * v[w]!
          break
        case 'div':
          v[z] = v[u]! / v[w]!
          break
        case 'sqrt':
          v[z] = Math.sqrt(v[u]!)
          break
        case 'log':
          v[z] = Math.log(v[u]!)
          break
        case 'exp':
          v[z] = Math.exp(v[u]!)
          break
        case 'sin':
          v[z] = Math.sin(v[u]!)
          v[aux] = Math.cos(v[u]!)
          next += size
          break
        case 'cos':
          v[z] = Math.cos(v[u]!)
          v[aux] = -Math.sin(v[u]!)
          next += size
          break
        case 'atan2':
          v[z] = angle(v[u]!, v[w]!)
          v[aux] = v[u]! * v[u]! + v[w]! * v[w]!
          // An infinite radius would divide every coefficient to a false zero.
          if (size > 1 && v[aux] === Infinity) throw new RangeError('Nonfinite Taylor coefficient')
          next += size
          break
      }
      if (op !== 'input' && op !== 'constant')
        for (let j = 1; j < size; j++) {
          if (op === 'add' || op === 'sub') {
            v[z + j] = op === 'add' ? v[u + j]! + v[w + j]! : v[u + j]! - v[w + j]!
            continue
          }
          let sum = 0,
            other = 0
          for (let p = offsets[j]!; p < offsets[j + 1]!; p++) {
            const l = left[p]!,
              r = right[p]!
            if (op === 'mul') sum += v[u + l]! * v[w + r]!
            else if (op === 'div') sum += v[w + l]! * v[z + r]!
            // u E(log u) = E u. The known terms have positive input degree.
            else if (op === 'log') sum += v[u + l]! * degree[r]! * v[z + r]!
            else if (op === 'sqrt') {
              if (r !== 0) sum += v[z + l]! * v[z + r]!
            } else if (op === 'atan2') {
              // For the angle z of (w, u), r² E z = w E u - u E w. Here aux is r².
              sum += degree[l]! * (v[w + r]! * v[u + l]! - v[u + r]! * v[w + l]!)
              if (r !== 0) sum -= v[aux + r]! * degree[l]! * v[z + l]!
              other += v[u + l]! * v[u + r]! + v[w + l]! * v[w + r]!
            } else {
              // Euler derivative E multiplies a term by its total degree.
              // E exp(u) = exp(u) E u. For trig, aux is the derivative partner.
              const du = degree[l]! * v[u + l]!
              if (op === 'exp') sum += du * v[z + r]!
              else {
                sum += du * v[aux + r]!
                other -= du * v[z + r]!
              }
            }
          }
          if (op === 'mul') v[z + j] = sum + v[u]! * v[w + j]!
          else if (op === 'div') v[z + j] = (v[u + j]! - sum) / v[w]!
          else if (op === 'log') v[z + j] = (v[u + j]! - sum / degree[j]!) / v[u]!
          else if (op === 'sqrt') v[z + j] = (v[u + j]! - sum) / (2 * v[z]!)
          else if (op === 'atan2') {
            v[aux + j] = other + v[u]! * v[u + j]! + v[w]! * v[w + j]!
            v[z + j] = sum / (degree[j]! * v[aux]!)
          } else {
            v[z + j] = sum / degree[j]!
            if (op !== 'exp') v[aux + j] = other / degree[j]!
          }
        }
      for (let j = z; j < z + size; j++)
        if (!Number.isFinite(v[j])) throw new RangeError('Nonfinite Taylor coefficient')
    }
    for (let i = 0; i < m; i++) {
      const z = f.outputs[i]! * size
      for (let j = 0; j < size; j++) out[i * size + j] = v[z + j]!
    }
  }
  function at(x: ArrayLike<number>) {
    const out = new Float64Array(m * size)
    run(x instanceof Float64Array ? x : Float64Array.from(x), out)
    return ownedJet(seed ?? f.source, f.target, seed ? new Float64Array(dim) : x, k, out, {
      alpha,
      slot,
      factorial,
    })
  }
  return {
    run,
    at,
    size,
    slot,
    inputSize,
    outputSize: m * size,
    scratchBytes: v.byteLength,
    alpha,
    degree,
    factorial,
  }
}

// Internal kernel shared by formula substitution and implicit coefficient solves.
export function seededTaylor(f: Formula, input: Jet) {
  return plan(f, input.order, input.source)
}

/** One owned multivariate jet. Prepare taylor(f,k) once when sampling many points. */
export function jet(f: MathMap, point: ArrayLike<number>, k: number): Jet {
  if ('nodes' in f) return taylor(f, k).at(point)
  return pushJet(f, seedJet(f.source, point, k))
}

/** Taylor series of t ↦ f(point + t direction), centered at t=0. */
export function series(
  f: MathMap,
  point: ArrayLike<number>,
  direction: ArrayLike<number>,
  k: number,
): Jet {
  return pushJet(f, seedJet(f.source, point, k, direction))
}

function seedJet(
  target: Space,
  point: ArrayLike<number>,
  order: number,
  direction?: ArrayLike<number>,
) {
  if (point.length !== target.size || (direction && direction.length !== target.size))
    throw new RangeError('Wrong seed dimension')
  const source = direction ? real : target
  if (source.size > maxJetVariables) throw new RangeError('Use a path for large inputs')
  const info = layout(source.size, order),
    size = info.alpha.length
  if (size * target.size > 4e6) throw new RangeError('Jet workspace budget exceeded')
  const data = new Float64Array(size * target.size)
  for (let i = 0; i < target.size; i++) {
    data[i * size] = point[i]!
    if (order > 0) data[i * size + 1 + (direction ? 0 : i)] = direction ? direction[i]! : 1
  }
  if (!data.every(Number.isFinite)) throw new RangeError('Nonfinite seed')
  return ownedJet(source, target, direction ? [0] : point, order, data, info)
}

/** Construct an owned jet from ordinary Taylor coefficients. The zero
 * multi-index supplies the value. Copy each result before the next call. */
export function makeJet(
  source: Space,
  target: Space,
  point: ArrayLike<number>,
  order: number,
  coefficient: (...alpha: number[]) => ArrayLike<number>,
): Jet {
  if (
    point.length !== source.size ||
    source.size > maxJetVariables ||
    !Array.from(point).every(Number.isFinite)
  )
    throw new RangeError('Invalid jet center')
  const info = layout(source.size, order),
    size = info.alpha.length
  if (size * target.size > 4e6) throw new RangeError('Jet workspace budget exceeded')
  const data = new Float64Array(size * target.size)
  for (let j = 0; j < size; j++) {
    const c = coefficient(...info.alpha[j]!)
    if (c.length !== target.size) throw new RangeError('Wrong coefficient dimension')
    for (let i = 0; i < target.size; i++) data[i * size + j] = c[i]!
  }
  if (!data.every(Number.isFinite)) throw new RangeError('Nonfinite Taylor coefficient')
  return ownedJet(source, target, point, order, data, info)
}

/** Push an entire input germ through a map, retaining the independent
 * variables, center and order. A first differential can only supply order 1. */
export function pushJet(f: MathMap, input: Jet): Jet {
  if (input.target !== f.source) throw new TypeError('Intermediate spaces differ')
  const { source, point, order } = input
  if ('nodes' in f) {
    const p = seededTaylor(f, input)
    const data = new Float64Array(p.outputSize)
    const packed = new Float64Array(p.inputSize)
    for (let j = 0; j < p.size; j++) {
      const c = input.coefficient(...p.alpha[j]!)
      for (let i = 0; i < c.length; i++) packed[i * p.size + j] = c[i]!
    }
    p.run(packed, data)
    return ownedJet(source, f.target, point, order, data, p)
  }
  if (order === 0) {
    const out = new Float64Array(f.target.size)
    f.run(input.value, out)
    return makeJet(source, f.target, point, 0, () => out)
  }
  if (order === 1 && f.linearize) {
    const L = f.linearize(input.value),
      out = new Float64Array(f.target.size)
    return makeJet(source, f.target, point, 1, (...alpha) => {
      if (alpha.every(i => i === 0)) return L.value
      L.push(input.coefficient(...alpha), out)
      return out
    })
  }
  if (!f.pushJet) throw new TypeError('Taylor rule unavailable at order ' + order)
  const result = f.pushJet(input)
  if (
    result.source !== source ||
    result.target !== f.target ||
    result.order !== order ||
    result.point.length !== point.length ||
    point.some((v, i) => v !== result.point[i])
  )
    throw new TypeError('Taylor rule changed spaces, center or order')
  return result
}

export interface Jet {
  readonly source: Space
  readonly target: Space
  readonly point: readonly number[]
  readonly order: number
  readonly value: Float64Array
  coefficient(...alpha: number[]): Float64Array
  partial(...alpha: number[]): Float64Array
  /** Evaluate the truncated polynomial at point + h, with no remainder estimate. */
  atOffset(h: ArrayLike<number>): Float64Array
}

type Lookup = Pick<ReturnType<typeof layout>, 'alpha' | 'factorial' | 'slot'>

function ownedJet(
  source: Space,
  target: Space,
  point: ArrayLike<number>,
  order: number,
  data: Float64Array,
  { alpha, factorial, slot }: Lookup,
): Jet {
  const stride = alpha.length
  function read(j: number, derivative: boolean) {
    const result = new Float64Array(target.size)
    for (let i = 0; i < target.size; i++) {
      let a = data[i * stride + j]!
      if (derivative) {
        if (Number.isFinite(factorial[j])) a *= factorial[j]!
        else for (const r of alpha[j]!) for (let l = 2; l <= r; l++) a *= l
        if (!Number.isFinite(a)) throw new RangeError('Derivative overflow')
      }
      result[i] = a
    }
    return result
  }
  return {
    source,
    target,
    point: Object.freeze(Array.from(point)),
    order,
    get value() {
      return read(0, false)
    },
    coefficient: (...p) => read(slot(...p), false),
    partial: (...p) => read(slot(...p), true),
    atOffset(h) {
      if (h.length !== source.size) throw new RangeError('Wrong offset dimension')
      const result = read(0, false)
      for (let j = 1; j < stride; j++) {
        let monomial = 1
        for (let i = 0; i < source.size; i++) monomial *= h[i]! ** alpha[j]![i]!
        for (let i = 0; i < target.size; i++)
          result[i] = result[i]! + data[i * stride + j]! * monomial
      }
      if (!result.every(Number.isFinite)) throw new RangeError('Taylor evaluation overflow')
      return result
    },
  }
}

/** Substitute inner increments into an already computed outer jet. When both
 * definitions are available prefer jet(compose(g,f),x,k) for a single pass. */
export function composeJets(outer: Jet, inner: Jet): Jet {
  if (inner.target !== outer.source) throw new TypeError('Intermediate spaces differ')
  const center = inner.value
  if (outer.point.some((x, i) => x !== center[i])) throw new RangeError('Jet centers do not match')
  const order = Math.min(inner.order, outer.order)
  const input = layout(inner.source.size, order)
  const outerTerms = layout(outer.source.size, order).alpha
  const n = input.alpha.length,
    m = outer.target.size
  // Reuse lower-degree monomials. Each nonconstant term needs one convolution.
  if (n * (outerTerms.length + m) > 4e6 || input.left.length * outerTerms.length > 5e7)
    throw new RangeError('Jet composition budget exceeded')
  const terms = new Float64Array(n * outerTerms.length)
  const result = new Float64Array(n * m)
  const indices = new Map<string, number>()
  terms[0] = 1
  // The increments have zero constant term. Only positive degrees enter.
  const delta = input.alpha.map(a => inner.coefficient(...a))
  for (let j = 0; j < outerTerms.length; j++) {
    const a = outerTerms[j]!
    indices.set(a.join(), j)
    if (j > 0) {
      const axis = a.findIndex(p => p > 0)
      const parent = a.slice()
      parent[axis] = parent[axis]! - 1
      const base = indices.get(parent.join())! * n
      for (let i = 1; i < n; i++) {
        let sum = 0
        for (let p = input.offsets[i]!; p < input.offsets[i + 1]!; p++) {
          sum += delta[input.left[p]!]![axis]! * terms[base + input.right[p]!]!
        }
        terms[j * n + i] = sum
      }
    }
    const weights = outer.coefficient(...a)
    for (let row = 0; row < m; row++) {
      if (weights[row] === 0) continue
      for (let i = 0; i < n; i++)
        result[row * n + i] = result[row * n + i]! + weights[row]! * terms[j * n + i]!
    }
  }
  if (!result.every(Number.isFinite)) throw new RangeError('Jet composition overflow')
  return ownedJet(inner.source, outer.target, inner.point, order, result, input)
}
