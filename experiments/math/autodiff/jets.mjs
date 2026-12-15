// Reference calculation for small Euclidean charts. Each scalar is a sparse
// polynomial in input increments. Keys are multi-indices, graded by total degree.
const index = (key) => key.split(',').map(Number)
const degree = (a) => a.reduce((s, x) => s + x, 0)
const basis = (n, i) => Array.from({ length: n }, (_, j) => Number(i === j))

function accumulate(p, key, c) {
  const value = (p.get(key) ?? 0) + c
  if (!Number.isFinite(value)) throw new RangeError('Nonfinite coefficient')
  if (value) p.set(key, value)
  else p.delete(key)
}

function algebra(n, k) {
  const zero = basis(n, -1).join()
  function constant(x) {
    const p = new Map()
    accumulate(p, zero, x)
    return p
  }
  const value = (p) => p.get(zero) ?? 0
  function increment(p) {
    const q = new Map(p)
    q.delete(zero)
    return q
  }
  function add(p, q) {
    const sum = new Map(p)
    for (const [a, c] of q) accumulate(sum, a, c)
    return sum
  }
  function mul(p, q) {
    const product = new Map()
    for (const [a, c] of p)
      for (const [b, d] of q) {
        const beta = index(b)
        const powers = index(a).map((x, i) => x + beta[i])
        if (degree(powers) <= k) accumulate(product, powers.join(), c * d)
      }
    return product
  }
  function exp(p) {
    let term = constant(Math.exp(value(p)))
    let sum = term
    const delta = increment(p)
    for (let j = 1; j <= k; j++) {
      term = mul(mul(term, delta), constant(1 / j))
      sum = add(sum, term)
    }
    return sum
  }
  return { constant, value, increment, add, mul, exp }
}

function result(point, k, rows) {
  const { value } = algebra(point.length, k)
  function coefficient(...alpha) {
    if (
      alpha.length !== point.length ||
      alpha.some((i) => !Number.isInteger(i) || i < 0) ||
      degree(alpha) > k
    )
      throw new RangeError('Multi-index outside jet')
    return rows.map((p) => p.get(alpha.join()) ?? 0)
  }
  function partial(...alpha) {
    const values = coefficient(...alpha)
    for (const a of alpha)
      for (let j = 2; j <= a; j++) for (let i = 0; i < values.length; i++) values[i] *= j
    return values
  }
  function action(input, transpose) {
    const n = point.length,
      m = rows.length
    if (input.length !== (transpose ? m : n)) throw new RangeError('Wrong dimension')
    const out = Array(transpose ? n : m).fill(0)
    for (let j = 0; j < n; j++) {
      const col = coefficient(...basis(n, j))
      for (let i = 0; i < m; i++) out[transpose ? j : i] += col[i] * input[transpose ? i : j]
    }
    return out
  }
  return {
    point: [...point],
    k,
    rows,
    value: rows.map(value),
    coefficient,
    partial,
    push: (v) => action(v, false),
    pull: (w) => action(w, true),
  }
}

export function jet(f, point, k) {
  if (!point.length || !Number.isSafeInteger(k) || k < 0) throw new RangeError('Invalid jet')
  const ops = algebra(point.length, k)
  const inputs = point.map((x, i) => {
    const p = ops.constant(x)
    if (k) p.set(basis(point.length, i).join(), 1)
    return p
  })
  return result(point, k, f(ops, inputs))
}

// Substitute inner increments into the outer expansion at the matching point.
export function composeJets(outer, inner) {
  if (outer.point.length !== inner.value.length || outer.point.some((x, i) => x !== inner.value[i]))
    throw new RangeError('Jet centers do not match')
  const k = Math.min(outer.k, inner.k)
  const { increment, constant, add, mul } = algebra(inner.point.length, k)
  const deltas = inner.rows.map(increment)
  const rows = outer.rows.map((p) => {
    let sum = constant(0)
    for (const [key, c] of p) {
      let term = constant(c)
      index(key).forEach((a, i) => {
        for (let j = 0; j < a; j++) term = mul(term, deltas[i])
      })
      sum = add(sum, term)
    }
    return sum
  })
  return result(inner.point, k, rows)
}
