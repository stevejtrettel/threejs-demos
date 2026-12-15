// n intervals, (n-1)^2 interior sites. Padded vectors include a zero rim.
// A = h²(-Δ_h). Missing sites impose zero Dirichlet data.
export type Vector = Float64Array
export type Apply = (x: Vector, out: Vector) => void
export function grid(n: number, hole: boolean | ((i: number, j: number) => boolean) = false) {
  if (!Number.isInteger(n) || n < 2 || n > 2048 || n & (n - 1))
    throw Error('Use 2 to 2048 intervals, a power of two.')
  const w = n + 1,
    length = w * w
  const indices: number[] = []
  if (hole)
    for (let j = 1; j < n; j++)
      for (let i = 1; i < n; i++) {
        const x = i / n - 0.5,
          y = j / n - 0.5
        if (
          typeof hole === 'function'
            ? hole(i, j)
            : x * x + y * y >= 0.25 || (x - 0.13) ** 2 + (y + 0.08) ** 2 <= 0.18 ** 2
        )
          indices.push(j * w + i)
      }
  const excluded = Int32Array.from(indices)
  function project(x: Vector) {
    for (let i = 0; i < excluded.length; i++) x[excluded[i]!] = 0
  }
  const apply: Apply = (x, out) => {
    for (let j = 1; j < n; j++) {
      const end = j * w + n
      for (let k = j * w + 1; k < end; k++)
        out[k] = 4 * x[k]! - x[k - 1]! - x[k + 1]! - x[k - w]! - x[k + w]!
    }
    project(out)
  }
  return { n, w, length, project, apply, excluded, active: (n - 1) ** 2 - excluded.length }
}
export type Grid = ReturnType<typeof grid>

// Same padded layout as the stencil so both backends use identical CG operations.
export function sparse(g: Grid) {
  const { length, w, n } = g
  const live = new Float64Array(length)
  for (let j = 1; j < n; j++) live.fill(1, j * w + 1, j * w + n)
  g.project(live)
  const rows = new Int32Array(length + 1)
  for (let i = 0; i < length; i++)
    rows[i + 1] =
      rows[i]! + (live[i] ? 1 + live[i - 1]! + live[i + 1]! + live[i - w]! + live[i + w]! : 0)
  const cols = new Int32Array(rows[length]!),
    values = new Float64Array(cols.length)
  for (let i = 0; i < length; i++)
    if (live[i]) {
      let k = rows[i]!
      for (const c of [i - w, i - 1, i, i + 1, i + w])
        if (live[c]) {
          cols[k] = c
          values[k++] = i === c ? 4 : -1
        }
    }
  const apply: Apply = (x, y) => {
    for (let i = 0; i < length; i++) {
      let s = 0
      for (let j = rows[i]!; j < rows[i + 1]!; j++) s += values[j]! * x[cols[j]!]!
      y[i] = s
    }
  }
  return { apply, bytes: rows.byteLength + cols.byteLength + values.byteLength }
}
export function problem(g: Grid, source: 'manufactured' | 'point' | 'uniform') {
  const { w, n, length } = g,
    b = new Float64Array(length),
    exact = new Float64Array(length)
  for (let j = 1; j < n; j++)
    for (let i = 1; i < n; i++) {
      const x = i / n,
        y = j / n,
        k = j * w + i
      exact[k] =
        x * (1 - x) * y * (1 - y) * (1 + 0.4 * Math.cos(13 * x * y) + 0.15 * Math.sin(23 * x + 17 * y))
      b[k] =
        source === 'uniform'
          ? 1 / (n * n)
          : Number(i === Math.max(1, Math.round(n * 0.25)) && j === n / 2)
    }
  g.project(exact)
  g.project(b)
  if (source === 'manufactured') g.apply(exact, b)
  return { b, exact: source === 'manufactured' ? exact : null }
}
