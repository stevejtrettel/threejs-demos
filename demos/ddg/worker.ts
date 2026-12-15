import { assemble, torus, sphere, type Surface } from './mesh.ts'
import { harmonics } from './fields.ts'
import { fit, staged, lengths, target, chordErrors } from './embedding.ts'
export function surface(shape: number, level: number) {
  return assemble(shape ? torus(2 ** (level + 1)) : sphere(level))
}
function solve(s: Surface, view: string) {
  if (view === 'Modes' || view === 'Reconstruction') return { modes: harmonics(s) }
  const ref = target(s),
    goal = lengths(s, ref)
  const path = view === 'Direct fit' ? fit(s, goal) : staged(s, goal)
  return {
    frames: path.map(({ x, error, strain }) => ({ x, error, strain, chord: chordErrors(s, x, ref) })),
  }
}
export type Data = {
  modes?: ReturnType<typeof harmonics>
  frames?: Array<{ x: Float64Array; error: number; strain: Float64Array; chord: Float64Array }>
}
self.onmessage = ({
  data: { shape, level, view },
}: MessageEvent<{ shape: number; level: number; view: string }>) => {
  self.postMessage(solve(surface(shape, level), view))
}
