import { kernels, type Stencil as Grid, type Apply, type Vector } from 'kit/math/discrete'
export type { Grid, Apply, Vector }

export function grid(n: number, hole: boolean | ((i: number, j: number) => boolean) = false) {
  if (typeof hole === 'function') return kernels.grid(n, hole)
  if (!hole) return kernels.grid(n)
  return kernels.grid(n, (i, j) => {
    const x = i / n - 0.5,
      y = j / n - 0.5
    return x * x + y * y >= 0.25 || (x - 0.13) ** 2 + (y + 0.08) ** 2 <= 0.18 ** 2
  })
}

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
        x *
        (1 - x) *
        y *
        (1 - y) *
        (1 + 0.4 * Math.cos(13 * x * y) + 0.15 * Math.sin(23 * x + 17 * y))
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
