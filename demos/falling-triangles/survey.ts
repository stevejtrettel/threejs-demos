import type { Point } from './map.ts'
export const side = 33
export const pitch = 1 / 4096
export const outside = 255,
  pending = 254

export function cell(p: Point, col: number, row: number) {
  const r = (side - 1) / 2
  return { u: p.u + (col - r) * pitch, v: p.v + (r - row) * pitch }
}

// Nested grids. Evaluate every start once. Prioritize interfaces at
// each finer level, including interfaces with an undecided neighbor.
export function level(codes: Uint8Array, step: number) {
  const jobs: { i: number; score: number }[] = []
  for (let y = 0; y < side; y += step)
    for (let x = 0; x < side; x += step) {
      const i = y * side + x
      if (codes[i] !== pending) continue
      const neighbors = new Set<number>()
      for (const a of [x - step, x, x + step])
        for (const b of [y - step, y, y + step]) {
          if (a >= 0 && b >= 0 && a < side && b < side) {
            const code = codes[b * side + a]!
            if (code < pending) neighbors.add(code)
          }
        }
      jobs.push({ i, score: neighbors.size * side - Math.hypot(x - 16, y - 16) })
    }
  return jobs.sort((a, b) => b.score - a.score)
}
