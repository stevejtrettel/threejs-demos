import { type Surface, type V } from '../intersection/trace.ts'
export const quartic: Surface = ([x, y, z]) => [
  (x * x - 1) ** 2 + (y * y - 1) ** 2 + (z * z - 1) ** 2,
  [4 * x * (x * x - 1), 4 * y * (y * y - 1), 4 * z * (z * z - 1)],
]
export function critical(index: number) {
  const points: V[] = []
  for (const x of [-1, 0, 1])
    for (const y of [-1, 0, 1])
      for (const z of [-1, 0, 1]) {
        const p: V = [x, y, z]
        if (p.filter((v) => v === 0).length === index) points.push(p)
      }
  return points
}
export function description(a: number) {
  if (a === 0) return 'Eight isolated minima'
  if (a < 1) return 'Eight disjoint spheres'
  if (a === 1) return 'Twelve cone points join the eight lobes'
  if (a < 2) return 'One connected surface of genus 5'
  if (a === 2) return 'Six cone points between two shells'
  if (a < 3) return 'Two nested spheres'
  if (a === 3) return 'An outer sphere and an isolated maximum'
  return 'One sphere'
}
