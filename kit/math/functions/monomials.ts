/** A full jet in n variables grows like nᵏ. With more variables than this, ask
 * for the jet along a path. */
export const maxJetVariables = 128

/** Limits the size of the multiplication table below. */
const maxProducts = 1e6

export type Monomials = ReturnType<typeof monomials>

/**
 * The monomials of degree at most k in n variables, and how they multiply.
 *
 * They are ordered by degree, then by decreasing first exponent. For two
 * variables this is 1, u, v, u², uv, v², … The position of a monomial in this
 * list is its slot. A truncated power series is the list of its coefficients.
 */
export function monomials(n: number, k: number) {
  if (!Number.isSafeInteger(k) || k < 0) throw new RangeError('Invalid order')
  checkProducts(n, k)

  const alpha = exponents(n, k)
  const degree = alpha.map(powers => powers.reduce((sum, r) => sum + r, 0))
  const slots = new Map(alpha.map((powers, j) => [powers.join(), j]))

  function slot(...powers: number[]) {
    if (powers.length !== n || powers.some(r => !Number.isSafeInteger(r) || r < 0))
      throw new RangeError('Invalid multi-index')
    const j = slots.get(powers.join())
    if (j === undefined) throw new RangeError('Multi-index outside jet')
    return j
  }

  return { alpha, degree, slot, ...factorizations(alpha, slots) }
}

// There are binomial(2n + k, k) ways to write a monomial of degree at most k
// as an ordered product. Count them before listing them.
function checkProducts(n: number, k: number) {
  let count = 1
  for (let j = 1; j <= k; j++) {
    count *= (2 * n + j) / j
    if (count > maxProducts)
      throw new RangeError('Convolution budget exceeded. Try a path or a lower order.')
  }
}

/** The exponents of every monomial, in order. */
function exponents(n: number, k: number) {
  const list: number[][] = []
  const powers = Array<number>(n).fill(0)
  function visit(axis: number, left: number) {
    if (axis === n - 1) {
      powers[axis] = left
      list.push(powers.slice())
      return
    }
    for (let r = left; r >= 0; r--) {
      powers[axis] = r
      visit(axis + 1, left - r)
    }
  }
  for (let degree = 0; degree <= k; degree++) visit(0, degree)
  return list
}

/** The ways to write hᵅ = hᵝ hᵞ with β ≠ 0. Those of the monomial in slot j are
 * left[p] and right[p] for offsets[j] ≤ p < offsets[j + 1]. The omitted β = 0 is
 * the term that contains the coefficient a recurrence solves for. */
function factorizations(alpha: readonly number[][], slots: ReadonlyMap<string, number>) {
  const left: number[] = []
  const right: number[] = []
  const offsets = [0]
  for (const powers of alpha) {
    // As β runs through the divisors, γ = α − β runs through them backward.
    const divisors = divisorsOf(powers).map(beta => slots.get(beta)!)
    for (let i = 1; i < divisors.length; i++) {
      left.push(divisors[i]!)
      right.push(divisors[divisors.length - 1 - i]!)
    }
    offsets.push(left.length)
  }
  return { left, right, offsets }
}

/** The keys of the exponents β ≤ α, starting from 0, the first axis slowest. */
function divisorsOf(alpha: readonly number[]) {
  const keys: string[] = []
  const beta: number[] = []
  function visit(axis: number) {
    if (axis === alpha.length) {
      keys.push(beta.join())
      return
    }
    for (let r = 0; r <= alpha[axis]!; r++) {
      beta[axis] = r
      visit(axis + 1)
    }
  }
  visit(0)
  return keys
}
