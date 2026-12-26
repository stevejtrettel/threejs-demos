import { complete, failed } from 'kit/math'
import { reaches } from './halfedges.ts'
import { assembly, type MeshMetric } from './metric.ts'
import { solveUpToConstant } from './poisson.ts'

/** The weight of each edge e in the energy ∫|∇u|² = Σ wₑ(difference of u)²,
 * for edges numbered as in `connectivity(g.mesh)`. It is half the sum of the
 * cotangents of the angles across from the edge, and may be negative. */
export function edgeWeights(g: MeshMetric) {
  return assembly(g).weights.slice()
}

/** The harmonic form with the same periods as a closed form.
 *
 * A form gives each edge e a number, its integral along halfedge 2e. It is
 * closed if the numbers around every triangle add to zero. Adding the
 * differences of a function f keeps every period, the sum around any loop. The
 * harmonic form is the one of least energy Σ wₑzₑ². At a boundary its normal
 * part vanishes. Returns that form and the `potential` f. */
export function harmonicForm(g: MeshMetric, form: Float64Array) {
  const S = assembly(g)
  const { connectivity: H, weights } = S
  if (form.length !== H.edges || !form.every(Number.isFinite))
    throw new RangeError('Expected one number per edge')
  if (!reaches(H, [0])) throw new RangeError('The surface is not connected')
  checkClosed(S, form)
  const load = new Float64Array(H.vertices)
  for (let e = 0; e < H.edges; e++) {
    const flow = weights[e]! * form[e]!
    load[H.tail[2 * e]!]! += flow
    load[H.tail[2 * e + 1]!]! -= flow
  }
  const run = solveUpToConstant(S, load, 1e-11)
  const { x: f, residual, iterations } = run
  const report = { residual, iterations }
  if (run.kind === 'failed') return { ...failed(run.reason), report }
  const harmonic = form.map((z, e) => z + f[H.tail[2 * e + 1]!]! - f[H.tail[2 * e]!]!)
  return {
    ...complete,
    solution: { form: harmonic, potential: g.mesh.field(f) },
    report,
  }
}

function checkClosed({ connectivity: H }: ReturnType<typeof assembly>, form: Float64Array) {
  const along = (h: number) => (h & 1 ? -1 : 1) * form[h >> 1]!
  for (let f = 0; f < H.triangles; f++) {
    const h = H.first[f]!
    const sides = [along(h), along(H.next[h]!), along(H.previous[h]!)]
    const sum = sides[0]! + sides[1]! + sides[2]!
    if (Math.abs(sum) > 1e-9 * Math.max(...sides.map(Math.abs)))
      throw new RangeError('The form is not closed on triangle ' + f)
  }
}
