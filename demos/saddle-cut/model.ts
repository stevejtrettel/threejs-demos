import { surface } from 'kit/math'
import { insideBall, cut, sections, triangulate } from 'kit/geometry'
import { samplePath } from 'kit/paths'
import { study } from '../saddle-geodesic/model.ts'

export const X = surface([-1.25, 1.25], [-1.25, 1.25], (u, v) => [u, v, u * v])
export const K = (u: number, v: number) => -1 / (1 + u * u + v * v) ** 2
export const levels = [-0.75, -0.5, -0.3] as const

export function smoothRim(radius: number) {
  return samplePath(
    [0, 2 * Math.PI],
    t => {
      const r = radius * Math.sqrt(2 / (1 + Math.hypot(1, radius * Math.sin(2 * t))))
      return [r * Math.cos(t), r * Math.sin(t)]
    },
    { segments: 512, closed: true },
  )
}

function grid(n: number) {
  const patch = triangulate(X, { samples: [n, n] })
  return { patch, curvature: patch.sampleField(K) }
}

export function experiment() {
  const ray = study(2, 'induced')
  // Along this launch u and v increase up to the crossing. Solve on the
  // recorded curve independently of the display triangles.
  function trace(radius: number) {
    let a = 0,
      b = 1
    const at = (t: number) => ray.curve.at(t).point
    for (let i = 0; i < 54; i++) {
      const mid = (a + b) / 2
      const [u, v] = at(mid)
      if (Math.hypot(u, v, u * v) < radius) a = mid
      else b = mid
    }
    return samplePath([0, b], at, { segments: 96 })
  }
  let surface: ReturnType<typeof grid> | undefined
  let previous = NaN,
    path: ReturnType<typeof trace>
  return function update(n: number, radius: number) {
    if (!(radius >= 0.65 && radius <= 1.15)) throw new RangeError('Outside the radius range')
    if (!surface || surface.patch.mesh.vertices !== n * n) surface = grid(n)
    if (previous !== radius) {
      path = trace(radius)
      previous = radius
    }
    const { patch, curvature } = surface
    const piece = cut(patch.mesh, insideBall(radius))
    const field = piece.restrict(curvature)
    const contours = sections(field, levels)
    const rim = piece.rim[0]!
    let error = 0
    for (const p of rim.path.points) error = Math.max(error, Math.abs(Math.hypot(...p!) - radius))
    return { patch, piece, field, contours, rim, error, path, radius }
  }
}
