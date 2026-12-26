import type { Atlas, Report, SurfaceMesh } from 'kit/math/implicit'
import type { Drawing } from './view.ts'

export interface Result extends Drawing {
  report: Report
  missed: number
}

/** Collect what the page needs from a mesh. Normals come from the charts, so
 * shading is exact at the vertices. */
export function drawing(
  atlas: Atlas,
  { x, faces, report }: SurfaceMesh,
  tone: (index: number) => number,
  missed = 0,
): Result {
  const normals = new Float64Array(x.length)
  atlas.charts.forEach(({ frame: { e, f } }, i) => {
    const [a, b, c] = e as unknown as [number, number, number]
    const [p, q, r] = f as unknown as [number, number, number]
    normals.set([b * r - c * q, c * p - a * r, a * q - b * p], 3 * i)
  })
  return {
    x,
    faces,
    normals,
    tone: Float64Array.from(atlas.charts, (_, i) => Math.min(1, Math.max(0, tone(i)))),
    rims: report.rims,
    beads: distinct(report.holes.flatMap(({ singular }) => (singular ? [singular] : []))),
    report,
    missed,
  }
}

function distinct(points: Float64Array[]) {
  const found: Float64Array[] = []
  for (const p of points) {
    if (!found.some(q => q.every((v, i) => Math.abs(v - p[i]!) < 1e-6))) found.push(p)
  }
  return found
}
