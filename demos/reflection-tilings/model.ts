// Three mirrors that meet at angles π/a, π/b and π/c, the tiles they make, and the
// mirror images of one point.
import { circle, type Pair, type Triple } from 'kit/math'
import {
  conformal,
  embedded,
  halfSpace,
  poincare,
  projective,
  reflectionPolygon,
  type GroupElement,
  type Model,
  type Motion,
  type Plane,
  type ReflectionPolygon,
} from 'kit/math/spaces'

export interface Pattern {
  group: ReflectionPolygon
  elements: GroupElement<2>[]
  /** The outline of the first tile, and one with fewer points for tiles drawn small. */
  outline: Triple[]
  rough: Triple[]
}

export function pattern(orders: readonly number[]): Pattern {
  const group = reflectionPolygon(orders)
  const { curvature } = group.space
  const elements = group.elements(curvature > 0 ? {} : { within: curvature < 0 ? 4.6 : 13 })
  return { group, elements, outline: group.outline(0.06), rough: group.outline(0.4) }
}

/** How the plane lies under the picture, and whether the dark tiles are now the light ones. */
export interface View {
  motion: Motion<2>
  flipped: boolean
}

/** The same view of the pattern, with the tile of the identity in the middle again.
 * So the pattern can be dragged any distance, and rounding errors do not build up. */
export function settle({ group }: Pattern, { motion, flipped }: View): View {
  const { space, center, fold } = group
  const back = fold(space.act(space.inverse(motion), center))
  return {
    motion: space.tidy(space.mul(motion, back.motion)),
    flipped: flipped !== (back.word.length % 2 === 1),
  }
}

export interface Tile {
  /** Takes the first tile to this one, as it now lies. */
  motion: Motion<2>
  dark: boolean
}

export function tiles({ group, elements }: Pattern, { motion, flipped }: View): Tile[] {
  return elements.map(element => ({
    motion: group.space.mul(motion, element.motion),
    dark: (element.word.length % 2 === 1) !== flipped,
  }))
}

/** The tile that holds a point. */
export function tileAt({ group }: Pattern, tiles: Tile[], p: Triple): Tile | null {
  const { space, mirrors } = group
  const holds = ({ motion }: Tile) => {
    const point = space.act(space.inverse(motion), p)
    return mirrors.every(mirror => space.distanceTo(mirror, point) < 1e-9)
  }
  return tiles.find(holds) ?? null
}

/** The images of the point, and the segments that join images in neighboring tiles. */
export function images({ group }: Pattern, tiles: Tile[], point: Triple) {
  const { space, mirrors } = group
  const neighbors = mirrors
    .map(mirror => space.reflect(mirror, point))
    .filter(p => space.distance(p, point) > 1e-6)
  return {
    points: tiles.map(({ motion }) => space.act(motion, point)),
    // Every segment joins a dark tile and a light one, so the dark ones have them all.
    segments: tiles
      .filter(tile => tile.dark)
      .flatMap(({ motion }) =>
        neighbors.map(q => [space.act(motion, point), space.act(motion, q)] as const),
      ),
  }
}

/** Points along a segment, at most a step apart. */
export function trace(space: Plane, [p, q]: readonly [Triple, Triple], step: number): Triple[] {
  const segment = space.segment(p, q)
  const count = Math.ceil(segment.domain.b / step)
  return Array.from({ length: count + 1 }, (_, i) =>
    segment.evaluate((i * segment.domain.b) / count),
  )
}

export type PictureName = 'True angles' | 'Straight lines' | 'Half-plane'

export interface Picture {
  model: Model<2>
  name: string
  window: { x: Pair; y: Pair }
  /** The size of a unit length at a point, compared with the largest in view. */
  size(p: Triple): number
  /** Only points with p₀ above this are drawn. */
  least: number
}

export function picture(space: Plane, choice: PictureName): Picture {
  const around = (r: number) => ({ x: [-r, r] as Pair, y: [-r, r] as Pair })
  const { curvature } = space
  if (choice === 'Half-plane' && curvature < 0) {
    const model = halfSpace(space)
    const window = { x: [-2.6, 2.6] as Pair, y: [-0.02, 5.18] as Pair }
    return { model, name: 'The upper half-plane', window, size: model.scale, least: 0 }
  }
  if (choice === 'Straight lines') {
    const model = projective(space)
    const [name, r] =
      curvature < 0
        ? ['Klein’s disk', 1.02]
        : curvature > 0
          ? ['Seen from the center of the sphere', 2.6]
          : ['The flat plane', 7]
    const size = (p: Triple) => (curvature < 0 ? p[0] ** -1.5 : 1)
    return { model, name, window: around(r), size, least: 0.02 }
  }
  if (curvature < 0) {
    const model = poincare(space)
    const size = (p: Triple) => 2 * model.scale(p)
    return { model, name: 'Poincaré’s disk', window: around(1.02), size, least: 0 }
  }
  const [name, r] = curvature > 0 ? ['Stereographic projection', 4.5] : ['The flat plane', 7]
  return { model: conformal(space), name, window: around(r), size: () => 1, least: -1 + 1e-6 }
}

/** The outline of the whole plane in a picture, or a rectangle well beyond its window. */
export function outside(space: Plane, { x, y }: Picture['window']): Pair[] {
  if (space.curvature < 0 && y[0] < -1) {
    const rim = circle([0, 0], 1)
    return Array.from({ length: 240 }, (_, i) => rim.evaluate((i * Math.PI) / 120))
  }
  const [left, right, low, high] = [2 * x[0], 2 * x[1], y[0] < -1 ? 2 * y[0] : 0, 2 * y[1]]
  return [
    [left, low],
    [right, low],
    [right, high],
    [left, high],
  ]
}

/** The part of a convex polygon where p₀ ≥ least. */
export function clip(loop: Triple[], least: number): Triple[] {
  if (loop.every(p => p[0] >= least)) return loop
  return loop.flatMap((p, i) => {
    const q = loop[(i + 1) % loop.length]!
    const inside = p[0] >= least
    if (inside === q[0] >= least) return inside ? [p] : []
    const t = (least - p[0]) / (q[0] - p[0])
    const crossing = p.map((x, j) => x + t * (q[j]! - x)) as unknown as Triple
    return inside ? [p, crossing] : [crossing]
  })
}

/** The surface in space: a sphere, a flat disk, or a cup of the hyperboloid. */
export function stand(space: Plane) {
  const { to } = embedded(space)
  const { curvature } = space
  const reach = curvature > 0 ? Math.PI : curvature < 0 ? 2 : 6.5
  const size = curvature > 0 ? 1.6 : curvature < 0 ? 0.48 : 0.29
  const lift = curvature < 0 ? -3.2 : 0
  return {
    reach,
    size,
    lift,
    place(p: Triple): Triple {
      const [x, y, z] = to(p)
      return [size * x, size * y, size * (z + lift)]
    },
  }
}
