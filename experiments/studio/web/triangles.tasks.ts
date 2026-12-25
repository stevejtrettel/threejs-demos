// Everything Falling Triangles computes away from the page.
import { serve } from '../core/tasks.ts'
import { integrate, simulate } from '../../../demos/falling-triangles/compute.ts'
import { archive, type Point } from '../../../demos/falling-triangles/map.ts'
import { generate, type RasterRequest } from '../../../demos/falling-triangles/raster.ts'
import { cell, level, outside, pending, side } from '../../../demos/falling-triangles/survey.ts'

export const tasks = serve({
  orbit: (p: Point) => integrate(p),
  atlas: (bin: ArrayBuffer, r: Omit<RasterRequest, 'revision'>) => generate(archive(bin), { ...r, revision: 0 }),
  *survey(center: Point | null) {
    const codes = new Uint8Array(side*side).fill(pending)
    for (const step of [4, 2, 1]) for (const { i } of level(codes, step)) {
      const p = cell(center!, i%side, Math.floor(i/side))
      codes[i] = p.u*p.u + p.v*p.v >= 1 ? outside : simulate(p, false).body
      yield codes
    }
  },
})
