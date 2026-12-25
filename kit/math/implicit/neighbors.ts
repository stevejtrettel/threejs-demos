import type { Vector } from '../continuation/rows.ts'

/** Find points within `width` of a query, by sorting them into cubes of that
 * size. The cubes use the first three coordinates. Distant points can turn up
 * in higher dimensions or when two cubes share a key, but none is left out. */
export function neighbors(width: number) {
  const cells = new Map<number, number[]>()
  const cell = (p: Vector, axis: number) => Math.floor((p[axis] ?? 0) / width)
  const key = (a: number, b: number, c: number) => a + 2 ** 12 * b + 2 ** 24 * c

  function insert(p: Vector, index: number) {
    const id = key(cell(p, 0), cell(p, 1), cell(p, 2))
    const list = cells.get(id)
    if (list) list.push(index)
    else cells.set(id, [index])
  }

  /** Every index inserted within `width` of p, and some farther ones. */
  function near(p: Vector) {
    const found: number[] = []
    const [a, b, c] = [cell(p, 0), cell(p, 1), cell(p, 2)]
    for (let i = a - 1; i <= a + 1; i++) {
      for (let j = b - 1; j <= b + 1; j++) {
        for (let k = c - 1; k <= c + 1; k++) {
          for (const index of cells.get(key(i, j, k)) ?? []) found.push(index)
        }
      }
    }
    return found
  }

  return { insert, near }
}
