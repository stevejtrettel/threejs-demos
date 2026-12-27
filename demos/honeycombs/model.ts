// A regular honeycomb {p, q, r}: cells {p, q}, with r of them around each edge. It is
// made by the mirrors of one tetrahedron, whose corners are a vertex and the middles of
// an edge, a face and a cell.
import { add, normalize, scale } from 'kit/math'
import {
  reflectionGroup,
  reflectionTetrahedron,
  type Motion,
  type ReflectionTetrahedron,
  type SpacePoint,
} from 'kit/math/spaces'

export type Point = SpacePoint<3>

/** The regular honeycombs of hyperbolic space with finite cells. In the last four the
 * vertices are at infinity. */
export const honeycombs = {
  '5 3 4': { orders: [5, 3, 4], cells: 'Dodecahedra, 4 around each edge' },
  '5 3 5': { orders: [5, 3, 5], cells: 'Dodecahedra, 5 around each edge' },
  '4 3 5': { orders: [4, 3, 5], cells: 'Cubes, 5 around each edge' },
  '3 5 3': { orders: [3, 5, 3], cells: 'Icosahedra, 3 around each edge' },
  '5 3 6': { orders: [5, 3, 6], cells: 'Dodecahedra, 6 around each edge' },
  '4 3 6': { orders: [4, 3, 6], cells: 'Cubes, 6 around each edge' },
  '3 3 6': { orders: [3, 3, 6], cells: 'Tetrahedra, 6 around each edge' },
  '3 4 4': { orders: [3, 4, 4], cells: 'Octahedra, 4 around each edge' },
} as const
export type Name = keyof typeof honeycombs

/** Points of a surface, each with the unit vector perpendicular to the surface there.
 * Both are lists of four numbers, so one motion moves both. */
export interface Skin {
  points: Point[]
  normals: Point[]
  /** Triples of numbers of points. */
  triangles: number[]
}

/** A surface, and the motions that take it to all its copies. */
export interface Copies {
  skin: Skin
  /** The middle of the first copy. */
  middle: Point
  motions: Motion<3>[]
}

export interface Honeycomb {
  name: Name
  group: ReflectionTetrahedron
  /** Near edges are drawn with more points than far ones. */
  near: Copies
  far: Copies
  /** Empty if the vertices are at infinity. */
  vertices: Copies | null
  /** The faces of the first cell. */
  cell: Copies
}

/** How far from the first cell edges are listed. */
export const REACH = 4.6
const EDGE = 0.045

export function honeycomb(name: Name): Honeycomb {
  const group = reflectionTetrahedron(honeycombs[name].orders)
  const { space, corners, mirrors, center } = group
  const [vertex, , , cellCenter] = corners as [Point | null, Point, Point, Point]

  const edges = group.orbit(corners[1]!, { within: REACH, limit: 60000 })
  const isNear = (p: Point) => space.distance(center, p) < 2.6
  const motions = (near: boolean) =>
    edges.filter(({ point }) => isNear(point) === near).map(({ motion }) => motion)

  // The motions that keep the first cell in place come from the walls through its middle.
  const cellGroup = reflectionGroup(space, mirrors.slice(0, 3), center)
  const twice = 2 * space.distance(center, cellCenter) + 0.01

  // An edge that reaches infinity needs more points.
  const more = vertex ? 1 : 3

  return {
    name,
    group,
    near: { skin: edgeSkin(group, 24 * more, 10), middle: corners[1]!, motions: motions(true) },
    far: { skin: edgeSkin(group, 6 * more, 5), middle: corners[1]!, motions: motions(false) },
    vertices: vertex && {
      middle: vertex,
      skin: ballSkin(group, vertex, 1.7 * EDGE),
      motions: group.orbit(vertex, { within: 4 }).map(({ motion }) => motion),
    },
    cell: {
      middle: cellCenter,
      skin: faceSkin(group),
      motions: cellGroup.elements({ within: twice }).map(({ motion }) => motion),
    },
  }
}

const sum = (p: Point, q: Point): Point => add(p, q)

/** The unit vector perpendicular to a mirror. It is the same list at every point of it. */
function poleOf({ space, mirrors }: ReflectionTetrahedron, wall: number): Point {
  const [first, x, y, z] = mirrors[wall]!
  return [space.curvature * first, x, y, z]
}

/** Two unit vectors that make a right angle with each other and with v at p. */
function across({ space }: ReflectionTetrahedron, p: Point, v: Point): [Point, Point] {
  const found: Point[] = [v]
  for (const axis of space.frame(p)) {
    let rest = axis
    for (const e of found) rest = sum(rest, scale(-space.inner(rest, e), e))
    const size = Math.sqrt(space.inner(rest, rest))
    if (size > 0.4 && found.length < 3) found.push(scale(1 / size, rest))
  }
  return [found[1]!, found[2]!]
}

/** The tube around the first edge, at a constant hyperbolic distance from it. */
function edgeSkin(group: ReflectionTetrahedron, along: number, around: number): Skin {
  const { space, corners } = group
  const [vertex, middle] = corners as [Point | null, Point]
  const direction = poleOf(group, 0) // mirror 0 cuts the edge in half
  const half = vertex ? space.distance(middle, vertex) : 6
  // Vectors perpendicular to a geodesic stay the same list all along it.
  const [u, v] = across(group, middle, direction)

  return strips(along, around, (s, t) => {
    const x = 2 * s - 1
    // Of an edge to infinity the pictures show mostly the middle, so put more points there.
    const place = vertex ? x : 0.3 * x + 0.7 * x ** 3
    const p = space.exp(middle, direction, place * half)
    const angle = 2 * Math.PI * t
    const out = sum(scale(Math.cos(angle), u), scale(Math.sin(angle), v))
    return outward(p, out, EDGE)
  })
}

/** The sphere of a radius around a point. */
function ballSkin(group: ReflectionTetrahedron, center: Point, radius: number): Skin {
  const [e1, e2, e3] = group.space.frame(center) as [Point, Point, Point]
  return strips(10, 16, (s, t) => {
    const [polar, angle] = [Math.PI * s, 2 * Math.PI * t]
    const flat = sum(scale(Math.cos(angle), e1), scale(Math.sin(angle), e2))
    const out = sum(scale(Math.sin(polar), flat), scale(Math.cos(polar), e3))
    return outward(center, out, radius)
  })
}

/** The point at a small distance from p in the direction of a unit vector, and the
 * direction in which it left when it arrives there. */
function outward(p: Point, out: Point, radius: number): [Point, Point] {
  const [c, s] = [Math.cosh(radius), Math.sinh(radius)]
  return [sum(scale(c, p), scale(s, out)), sum(scale(s, p), scale(c, out))]
}

function strips(rows: number, columns: number, at: (s: number, t: number) => [Point, Point]): Skin {
  const skin: Skin = { points: [], normals: [], triangles: [] }
  for (let i = 0; i <= rows; i++) {
    for (let j = 0; j <= columns; j++) {
      const [point, normal] = at(i / rows, j / columns)
      skin.points.push(point)
      skin.normals.push(normal)
      if (i === rows || j === columns) continue
      const a = i * (columns + 1) + j
      const b = a + columns + 1
      skin.triangles.push(a, b, a + 1, a + 1, b, b + 1)
    }
  }
  return skin
}

/** The piece of a face between its middle, the middle of an edge and a vertex. The
 * mirrors of the cell make all its faces from this one piece. */
function faceSkin(group: ReflectionTetrahedron, count = 14): Skin {
  const { space, corners } = group
  const [, edge, face] = corners as [Point | null, Point, Point]
  const tip = corners[0] ?? tipAtInfinity(group)
  const normal = poleOf(group, 3)
  const skin: Skin = { points: [], normals: [], triangles: [] }
  const index = (i: number, j: number) => (i * (i + 1)) / 2 + j
  for (let i = 0; i <= count; i++) {
    for (let j = 0; j <= i; j++) {
      // Weights of the face, the edge and the tip. A point at infinity gets less than 1.
      const [a, b, c] = [1 - i / count, (i - j) / count, (0.9999 * j) / count]
      const p = sum(sum(scale(a, face), scale(b + 1e-4 * (j / count), edge)), scale(c, tip))
      skin.points.push(space.normalize(p))
      skin.normals.push(normal)
      if (i === count) continue
      skin.triangles.push(index(i, j), index(i + 1, j), index(i + 1, j + 1))
      if (j < i) skin.triangles.push(index(i, j), index(i + 1, j + 1), index(i, j + 1))
    }
  }
  return skin
}

/** The direction of a vertex at infinity, as a list with p₀² = |x|². */
function tipAtInfinity(group: ReflectionTetrahedron): Point {
  const middle = group.corners[1]!
  // The vertex is on the inner side of mirror 0, against its perpendicular vector.
  return sum(middle, scale(-1, poleOf(group, 0)))
}

const ahead = normalize([0.55, -0.75, 0.37])

/** The view from the middle of the first cell, looking straight at one of its faces. The
 * way ahead then goes through opposite faces of one cell after another. A tetrahedron
 * has none, and behind a face is a vertex, so there the way goes through opposite edges. */
export function startingView({ name, group }: Honeycomb): Motion<3> {
  const { space, corners } = group
  const [, edge, face, cell] = corners as [Point | null, Point, Point, Point]
  const target = name.startsWith('3 3') ? edge : face
  const center = space.translation(cell, space.origin)
  const goal = space.point(scale(space.distance(cell, target), ahead))
  // Both are at the same distance from the origin, so this mirror passes through it.
  const turn = space.reflection(space.bisector(space.act(center, target), goal))
  return space.mul(turn, center)
}

/** The view after flying some way ahead. The first cell is always the one around us, so
 * the flight can go on for ever. */
export function fly({ group }: Honeycomb, view: Motion<3>, distance: number): Motion<3> {
  const { space, fold } = group
  const step = space.translation(space.point(scale(distance, ahead)), space.origin)
  const moved = space.mul(step, view)
  const { motion } = fold(space.act(space.inverse(moved), space.origin))
  return space.tidy(space.mul(moved, motion))
}
