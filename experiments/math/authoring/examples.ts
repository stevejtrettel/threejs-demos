// The definition changes. The same questions apply to every scalar map.
import {
  compose,
  elementEnergy,
  formula,
  jet,
  linearize,
  partial,
  pushJet,
  real,
  scalar,
  series,
  space,
  type MathMap,
} from 'kit/math/functions'
import { orbit, threeBody } from '../autodiff/examples.ts'
import { triangleArea } from '../autodiff/mesh-energy.ts'
import { sphere as meshSphere } from '../../../demos/ddg/mesh.ts'
import { fifthMaximum } from '../operators/maximum.ts'
import { experiment } from '../operators/author.ts'
import { innerArea } from '../operators/stable.ts'
import { sphere } from '../spaces/examples.ts'
import { platformLoop } from '../linkages/platform.ts'
import { cover } from '../monodromy/cover.ts'

// Follow the curve of (stop time, peak height) as launch speed varies.
// Differentiate both outputs together, then form dH/dT along that curve.
export function peakSensitivity() {
  const { peak, integrations } = fifthMaximum()
  const rates = partial(peak, 0)
  const slope = compose(scalar(rates.target, (dt, dh) => dh!.div(dt!)), rates)
  return { slope, change: partial(slope, 0), integrations }
}

export function inspect(f: MathMap, x: ArrayLike<number>, v: ArrayLike<number>) {
  const L = linearize(f, x)
  const J = series(f, x, v, 4)
  return {
    value: L.value[0]!,
    slope: L.push(v)[0]!,
    covector: L.pull([1]),
    second: J.partial(2)[0]!,
    quadratic: J.coefficient(2)[0]!,
    prediction: J.atOffset([0.001])[0]!,
  }
}

export function examples() {
  const uv = space('u,v', 2)
  const path = formula(real, uv, (t) => [t, t.square()])
  const height = scalar(uv, (u, v) => u.mul(v))
  const cubic = compose(height, path)

  const xPosition = compose(
    scalar(orbit.target, (x) => x!),
    orbit,
  )
  const gravity = threeBody([1, 1, 1])
  const acceleration = compose(
    scalar(gravity.target, (...rate) => rate[6]!),
    gravity,
  )

  const { peak } = fifthMaximum()
  const stopTime = compose(
    scalar(peak.target, (t) => t!),
    peak,
  )
  const { reading } = experiment(16)
  const area = innerArea(8)

  const P = platformLoop()
  const joint = (i: number) => compose(P.height, P.matches[i]!.branch.lift)
  const leg5 = [0, 0, 0, 0, 1, 0]

  const C = cover(3)
  const realPart = scalar(C.map.source, (x) => x!)
  const root = (word: number[]) => compose(realPart, C.route(word).arrival(0).lift)

  const { x, faces } = meshSphere(4)
  const meshArea = elementEnergy(triangleArea(), 3, space('vertex positions', x.length), faces)
  const scale = x // X(t) = X + tX

  return [
    ['Saddle height', cubic, [2], [1]],
    ['Kepler x', xPosition, [0.5, 0.2], [1, 0]],
    [
      'Three-body acceleration',
      acceleration,
      [-1, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0],
      [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    ],
    ['Fifth maximum time', stopTime, [1.1], [1]],
    ['PDE sensor', reading, [0.4], [1]],
    ['Inner polygon N=8', area, [0, 0], [1, 0]],
    ['Joint height A', joint(0), P.lengths, leg5],
    ['Joint height C', joint(2), P.lengths, leg5],
    ['Cubic root L then R', root([0, 1]), [0, 0], [1, 0]],
    ['Cubic root R then L', root([1, 0]), [0, 0], [1, 0]],
    ['Mesh area under scaling', meshArea, x, scale],
  ] as const
}

export function curvedPaths() {
  const S = sphere()
  const p = S.W.point(0, Math.PI / 6)
  const v = p.tangent(1, 1)
  const coordinateLine = series(S.bentHeight, p.xy, v.xy, 6)
  const geodesic = S.bentRound.series(6)(v).path
  const intrinsic = pushJet(S.bentHeight, geodesic)
  return { coordinateLine, intrinsic }
}

export function mixedPartials() {
  const plane = space('parameters', 2)
  const f = scalar(plane, (a, b) => a.mul(b).exp())
  const J = jet(f, [0, 0], 4)
  return { derivative: J.partial(2, 2)[0], coefficient: J.coefficient(2, 2)[0] }
}
