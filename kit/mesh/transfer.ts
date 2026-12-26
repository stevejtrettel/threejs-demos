import type { Vector } from 'kit/math/discrete'
import { grow, type Corners, type Split } from './change.ts'
import { fan, head, opposite, outside, twin, type Halfedges } from './halfedges.ts'
import type { Triple } from 'kit/math'
import { area } from './triangle.ts'

/** Triangles taken out of a surface, by number, and those put in their place,
 * by their vertices. Vertices may also have moved to other positions. */
export interface Patch {
  readonly out: readonly number[]
  readonly in: readonly Triple[]
  readonly moved?: Vector
}

/** What a flip does. */
export const flipPatch = ({ a, b, c, d, faces }: Corners): Patch => ({
  out: faces,
  in: [
    [c, d, b],
    [d, c, a],
  ],
})

/** What contracting the edge h does, in the numbering from before. */
export function contractionPatch(H: Halfedges, h: number): Patch {
  const a = H.tail[h]!
  const b = head(H, h)
  const gone = [H.face[h]!, H.face[twin(h)]!]
  const out = [...new Set([...facesAt(H, a), ...facesAt(H, b)])]
  const kept = out.filter(f => !gone.includes(f))
  return { out, in: kept.map(f => corners(H, f).map(v => (v === a ? b : v)) as unknown as Triple) }
}

/** What moving a vertex to a position does. */
export function movePatch(H: Halfedges, x: Vector, v: number, position: Readonly<Triple>): Patch {
  const out = facesAt(H, v)
  const moved = x.slice()
  moved.set(position, 3 * v)
  return { out, in: out.map(f => corners(H, f)), moved }
}

/** How to change vertex values so that they keep their integral.
 *
 * The integral is Σ mᵢuᵢ, with mᵢ a third of the area around vertex i. New
 * triangles have other areas, hence other masses. Among corrections at the
 * vertices of the new triangles, the one with the smallest mass-weighted
 * square adds the same number to each. H is the connectivity before the edit.
 * Throws if the edit leaves no area there to hold the integral. */
export function keepIntegral(H: Halfedges, x: Vector, patch: Patch) {
  const before = patch.out.map(f => weighed(x, corners(H, f)))
  const after = patch.in.map(t => weighed(patch.moved ?? x, t))
  const vertices = new Set(patch.in.flat())
  // Each new triangle counts whole, since all three of its corners are here.
  let mass = after.reduce((sum, t) => sum + 3 * t.third, 0)
  let old = before.reduce((sum, t) => sum + 3 * t.third, 0)
  for (const v of vertices) {
    const around = massAt(H, x, v, patch.out)
    mass += around
    old += around
  }
  if (mass === 0 && old === 0) return () => {}
  // Triangles that fall flat may keep a trace of area from rounding.
  if (!(mass > 1e-12 * old && Number.isFinite(mass)))
    throw new RangeError('The edit leaves no area to hold the integral')
  return (u: Vector) => {
    const lost = integral(before, u) - integral(after, u)
    for (const v of vertices) u[v]! += lost / mass
  }
}

interface Weighed {
  corners: Triple
  third: number
}

const weighed = (x: Vector, corners: Triple): Weighed => ({
  corners,
  third: area(x, ...corners) / 3,
})

function integral(triangles: Weighed[], u: Vector) {
  let sum = 0
  for (const {
    corners: [i, j, k],
    third,
  } of triangles)
    sum += third * (u[i]! + u[j]! + u[k]!)
  return sum
}

function corners(H: Halfedges, f: number): Triple {
  const h = H.first[f]!
  return [H.tail[h]!, head(H, h), opposite(H, h)]
}

const facesAt = (H: Halfedges, v: number) =>
  Array.from(fan(H, v), h => H.face[h]!).filter(f => f >= 0)

/** A third of the area around v, leaving out some triangles. */
function massAt(H: Halfedges, x: Vector, v: number, without: readonly number[]) {
  let mass = 0
  for (const h of fan(H, v)) {
    if (!outside(H, h) && !without.includes(H.face[h]!))
      mass += area(x, v, head(H, h), opposite(H, h)) / 3
  }
  return mass
}

/** After a split, give the new vertex the average of the two ends. The surface
 * and the function on it are unchanged. Use a stride of 3 for positions.
 * The result may be the same array, or a longer one with room to spare. */
export function withMidpoint(values: Vector, { a, b, vertex }: Split, stride = 1) {
  const result = grow(values, stride * (vertex + 1))
  for (let k = 0; k < stride; k++) {
    result[stride * vertex + k] = (result[stride * a + k]! + result[stride * b + k]!) / 2
  }
  return result
}
