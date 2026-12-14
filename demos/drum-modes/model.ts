export const n = 56,
  count = 12
export function shape(kind: number) {
  return Uint8Array.from({ length: n * n }, (_, i) => {
    const x = ((i % n) + 0.5) / n - 0.5,
      y = (Math.floor(i / n) + 0.5) / n - 0.5
    return Number(
      kind === 0
        ? Math.hypot(x, y) < 0.5
        : kind === 1
          ? true
          : kind === 2
            ? x < 0 || y > 0
            : Math.hypot(x, y) < 0.5 && Math.hypot(x - 0.13, y + 0.08) > 0.18,
    )
  })
}
type Vector = Float64Array
function dot(a: Vector, b: Vector) {
  let s = 0
  for (let i = 0; i < a.length; i++) s += a[i]! * b[i]!
  return s
}
// Compact active sites in row order. The half bandwidth is at most n.
// Store L(i,j) at i*(n+1)+i-j so each triangular solve stays local.
function factor(mask: Uint8Array, sites: number[]) {
  const b = n + 1,
    N = sites.length,
    L = new Float64Array(b * N)
  const index = new Int32Array(mask.length).fill(-1)
  sites.forEach((site, i) => (index[site] = i))
  for (let i = 0; i < N; i++) {
    const s = sites[i]!,
      row = i * b
    L[row] = 4
    for (const t of [s % n ? s - 1 : -1, s - n]) {
      if (t >= 0 && mask[t]) L[row + i - index[t]!] = -1
    }
    const lo = Math.max(0, i - n)
    for (let j = lo; j <= i; j++) {
      let v = L[row + i - j]!
      for (let k = lo; k < j; k++) v -= L[row + i - k]! * L[j * b + j - k]!
      L[row + i - j] = i === j ? Math.sqrt(v) : v / L[j * b]!
    }
  }
  return (v: Vector) => {
    for (let i = 0; i < N; i++) {
      let x = v[i]!
      for (let d = 1; d <= Math.min(n, i); d++) x -= L[i * b + d]! * v[i - d]!
      v[i] = x / L[i * b]!
    }
    for (let i = N - 1; i >= 0; i--) {
      let x = v[i]!
      for (let d = 1; d <= Math.min(n, N - 1 - i); d++) x -= L[(i + d) * b + d]! * v[i + d]!
      v[i] = x / L[i * b]!
    }
  }
}
function orthogonalize(Q: Vector[]) {
  for (let i = 0; i < Q.length; i++) {
    const v = Q[i]!
    for (let j = 0; j < i; j++) {
      const w = Q[j]!,
        c = dot(v, w)
      for (let k = 0; k < v.length; k++) v[k] = v[k]! - c * w[k]!
    }
    const len = Math.sqrt(dot(v, v))
    for (let k = 0; k < v.length; k++) v[k] = v[k]! / len
  }
}
function rotate(a: Vector, b: Vector, c: number, s: number) {
  for (let k = 0; k < a.length; k++) {
    const x = a[k]!,
      y = b[k]!
    a[k] = c * x - s * y
    b[k] = s * x + c * y
  }
}
// Rayleigh–Ritz on the inverse. Rotate the basis alongside the small matrix.
function ritz(Q: Vector[], solve: (v: Vector) => void) {
  const A = Q.map((v) => {
    const w = v.slice()
    solve(w)
    return Float64Array.from(Q, (u) => dot(u, w))
  })
  for (let sweep = 0; sweep < 16; sweep++) {
    let changed = false
    for (let i = 0; i < Q.length; i++)
      for (let j = 0; j < i; j++) {
        const off = A[i]![j]!
        if (Math.abs(off) < 1e-12) continue
        const theta = 0.5 * Math.atan2(2 * off, A[j]![j]! - A[i]![i]!)
        const c = Math.cos(theta),
          s = Math.sin(theta)
        rotate(Q[i]!, Q[j]!, c, s)
        rotate(A[i]!, A[j]!, c, s)
        for (const row of A) {
          const x = row[i]!,
            y = row[j]!
          row[i] = c * x - s * y
          row[j] = s * x + c * y
        }
        changed = true
      }
    if (!changed) break
  }
  return Q.map((v, i) => ({ v, mu: 1 / A[i]![i]! })).sort((a, b) => a.mu - b.mu)
}
export function modes(mask: Uint8Array) {
  const sites = Array.from(mask.keys()).filter((i) => mask[i])
  if (!sites.length) return []
  const solve = factor(mask, sites)
  let seed = 73
  const Q = Array.from({ length: Math.min(22, sites.length) }, () =>
    Float64Array.from(
      sites,
      () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32 - 0.5,
    ),
  )
  for (let iter = 0; iter < 22; iter++) {
    Q.forEach(solve)
    orthogonalize(Q)
  }
  return ritz(Q, solve)
    .slice(0, count)
    .map(({ v, mu }) => {
      const field = new Float64Array(mask.length)
      sites.forEach((s, i) => (field[s] = v[i]!))
      let residual = 0
      for (const i of sites) {
        const value =
          (4 - mu) * field[i]! -
          (i % n ? field[i - 1]! : 0) -
          ((i + 1) % n ? field[i + 1]! : 0) -
          (field[i - n] ?? 0) -
          (field[i + n] ?? 0)
        residual += value * value
      }
      return { field, lambda: mu * (n + 1) ** 2, error: Math.sqrt(residual) / mu }
    })
}
export type Spectrum = ReturnType<typeof modes>
export function pluck(basis: Spectrum, x: number, y: number) {
  const bump = Float64Array.from({ length: n * n }, (_, i) =>
    Math.exp(-(((i % n) - x) ** 2 + (Math.floor(i / n) - y) ** 2) / 28),
  )
  return basis.map((mode) => dot(bump, mode.field))
}
