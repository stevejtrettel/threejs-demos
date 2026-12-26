import { dynamics, mechanism } from 'kit/math/mechanisms'
import { octa } from '../../experiments/math/linkages/examples.ts'

// Two octahedra with the same 12 bars joined in the same way. Joints 0, 1 and 2
// are fixed. In Bricard's, a half turn about a line exchanges opposite corners.

export const kinds = ['bricard', 'locked'] as const

export function octahedron(kind: (typeof kinds)[number]) {
  const graph = octa(kind)
  const body = mechanism(graph)
  const law = dynamics(body, { step: 0.01 })
  const found = body.inspect(body.start)
  // Launch along the one motion that keeps every bar to first order.
  const first = law.launch(body.start, found.motions[0], 1)
  return { bars: graph.bars, body, law, kind: found.kind, first }
}

/** Corners i and i + 3 are opposite, so a face takes one from each pair. */
export const faces = Array.from(
  { length: 8 },
  (_, n) => [n & 1 ? 3 : 0, n & 2 ? 4 : 1, n & 4 ? 5 : 2] as const,
)
/** Faces that share an edge have different colors. */
export const faceColor = (n: number) => ((n & 1) + ((n >> 1) & 1) + (n >> 2)) % 2
