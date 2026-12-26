import { Matrix, matrix } from 'kit/math'
import { systemFromFormula, series } from 'kit/math/functions'
import { octa, platform } from '../linkages/examples.ts'
import { linkage } from '../linkages/graph.ts'
import { ranging } from '../least-squares/examples.ts'

// A right null vector is a first-order motion. A left null vector is a
// self-stress on the active bars. Its pairing with D²F[w,w] must vanish
// for the motion w to extend to second order.
export function stress(kind: 'bricard' | 'locked' | 'generic') {
  const { constraints, seed } = linkage(octa(kind))
  const J = systemFromFormula(constraints)(seed).jacobian
  const F = J.svd({ rtol: 1e-10 })
  const stresses = F.leftKernel()
  const modes = F.kernel().map(w => {
    const d2 = series(constraints, seed, w.data, 2).partial(2)
    const work = stresses.map(s => s.dot(d2))
    return { w, work, obstruction: Math.hypot(...work) }
  })
  return { J, values: F.values, rank: F.rank, stresses, modes }
}

// Six simulated distances to coplanar anchors. A unit perturbation in the
// least observable direction changes the ranges at rate sigma_min.
export function observability(height: number) {
  const { jacobian: J } = ranging().system(Float64Array.of(1, 0, height))
  const F = J.svd()
  const weak = F.right(2)
  return {
    J, weak, sigma: F.values[2]!,
    ranks: [1e-8, 1e-12].map(rtol => F.atTolerance({ rtol }).rank),
  }
}

// Best proper rotation carrying centered source points to targets.
// Each point is a row. XᵀY = U S Vᵀ and the row action is U diag(1,1,±1) Vᵀ.
export function rigidRotation(X: Matrix, Y: Matrix) {
  if (X.rows !== Y.rows || X.cols !== 3 || Y.cols !== 3) throw new RangeError('Expected matching 3D clouds')
  const F = X.transpose().mul(Y).svd()
  const U = F.U(), Vt = F.V().transpose()
  const D = Matrix.identity(3)
  if (U.mul(Vt).det() < 0) D.set(2, 2, -1)
  return U.mul(D).mul(Vt)
}

export function registration() {
  const source = matrix(platform().graph.points.slice(0, 6).map(([x,y,z]) => [x!, y!, z!-2]))
  const theta = 0.7, c = Math.cos(theta), s = Math.sin(theta)
  const exact = matrix([[c, s, 0], [-s, c, 0], [0, 0, 1]])
  const measured = source.mul(exact)
  // Paired synthetic errors keep the centroid fixed.
  measured.set(0,2,0.004).set(3,2,-0.004)
  measured.set(1,0,-s+0.006).set(4,0,s-0.006)
  const rotation = rigidRotation(source, measured)
  return { source, measured, exact, rotation }
}
