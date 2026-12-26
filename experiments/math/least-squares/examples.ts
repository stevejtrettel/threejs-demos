import { Vector, type Triple } from 'kit/math'
import { systemFromFormula, series } from 'kit/math/functions'
import { octa, platform } from '../linkages/examples.ts'
import { linkage, type Edge } from '../linkages/graph.ts'

// For a unit infinitesimal flex w, can we solve J a = −D²F[w,w]?
// The least-squares residual measures the component outside the image of J.
export function flex(kind: 'bricard' | 'locked' | 'generic') {
  const { constraints, seed } = linkage(octa(kind))
  const { jacobian: J } = systemFromFormula(constraints)(seed)
  const F = J.qr({ rtol: 1e-10 })
  const modes = F.kernel().map(w => {
    const d2 = series(constraints, seed, w.data, 2).partial(2)
    const fit = F.leastSquares(d2.map(x => -x))
    return {
      w, acceleration: fit.x, obstruction: fit.residualNorm,
      tangency: J.mul(w).norm(),
      stationarity: J.transpose().mul(fit.residual).norm(),
    }
  })
  return { rank: F.rank, modes }
}

// Six simulated ranges from the existing platform's ground anchors to ONE
// moving joint. The anchors are coplanar, so choose the upper solution by
// starting above the ground. Noise is in distances, not squared distances.
export function ranging() {
  const { graph } = platform()
  const anchors = graph.points.slice(6)
  const bars: Edge[] = anchors.map((_, i) => [0, i+1])
  const model = linkage({ points: [graph.points[0]!, ...anchors], pins: bars.map(e => e[1]), bars })
  const evaluate = systemFromFormula(model.distances(bars))
  const truth = model.seed
  const noise = [0.003, -0.005, 0.007, 0.001, -0.004, 0.002]
  const observed = evaluate(truth).residual.map((d, i) => d + noise[i]!)

  function system(p: Float64Array) {
    const { residual: predicted, jacobian } = evaluate(p)
    return { jacobian, mismatch: Vector.from(observed).sub(predicted) }
  }

  // Full-step Gauss–Newton for this well-localized starting guess.
  function locate(start: Triple) {
    let point = Vector.from(start)
    for (let i = 0; i < 16; i++) {
      const { jacobian, mismatch } = system(point.data)
      const { rank, x: step } = jacobian.leastSquares(mismatch)
      if (rank < 3) throw new Error('Unobservable direction at this iterate')
      if (step.norm() < 1e-12) {
        return { point, iterations: i, residual: mismatch.norm(),
          stationarity: jacobian.transpose().mul(mismatch).norm() }
      }
      point = point.add(step)
    }
    throw new Error('Range fit failed to settle')
  }
  return { truth, system, locate }
}
