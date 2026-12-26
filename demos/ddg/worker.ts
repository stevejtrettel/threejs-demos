import { assemble, torus, sphere, type Surface } from './mesh.ts'
import { harmonics, distance, impulse, diffuse } from './fields.ts'
import { fit, staged, lengths, target, chordErrors } from './embedding.ts'
import { flow } from './flow.ts'

type Request = {
  shape: number
  level: number
  view: string
  source: number
  amount: number
  full: boolean
  id: number
}
export type Data = {
  modes?: ReturnType<typeof harmonics>
  evolution?: ReturnType<typeof flow>
  field?: { u: Float64Array; error: number; integral?: number }
  frames?: Array<{ x: Float64Array; error: number; strain: Float64Array; chord: Float64Array }>
}

function solve(s: Surface, { shape, view, source, amount, full }: Request): Data {
  if (view === 'Distance') return { field: distance(s, source, amount) }
  if (view === 'Heat')
    return { field: diffuse(s, impulse(s, source), 0.004 * 2 ** (amount / 8), 8, full) }
  if (view === 'Mean curvature flow') return { evolution: flow(s.mesh, shape ? 0.045 : 0.16) }
  if (view === 'Modes' || view === 'Reconstruction') return { modes: harmonics(s) }
  const ref = target(s),
    goal = lengths(s, ref)
  const path = view === 'Direct fit' ? fit(s, goal) : staged(s, goal)
  return {
    frames: path.map(({ x, error, strain }) => ({
      x,
      error,
      strain,
      chord: chordErrors(s, x, ref),
    })),
  }
}

// Each worker lives for one mesh. Reuse assembly across source/time changes.
let surface: Surface | undefined
self.onmessage = ({ data }: MessageEvent<Request>) => {
  surface ??= assemble(data.shape ? torus(2 ** (data.level + 1)) : sphere(data.level))
  self.postMessage({ id: data.id, ...solve(surface, data) })
}
