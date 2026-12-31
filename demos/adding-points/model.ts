// Points of an elliptic curve, added in two ways: as vectors on its flat torus, and with a straight
// line through the cubic.
import { add, cross, norm, normalize, scale, type Pair, type Triple } from 'kit/math'
import { complex, type Complex } from 'kit/math/complex'
import { flatTorus } from 'kit/math/lie'
import { lattice, weierstrass } from 'kit/math/lattices'

export const shapes = {
  Square: [0, 1],
  Rectangle: [0, 1.2],
  Hexagonal: [0.5, Math.sqrt(3) / 2],
} as const satisfies Record<string, Pair>
export type ShapeName = keyof typeof shapes

/** The first period. With it the numbers on the cubic are of a size to draw. */
const PERIOD = 2.6

/** A point of the torus is given by its coordinates (s, t) in the periods, and may lie in any copy
 * of the cell. */
export function curveOf(name: ShapeName) {
  const [x, y] = shapes[name]
  const L = lattice(PERIOD, complex(x, y).mul(PERIOD))
  const E = weierstrass(L)
  const g2 = E.g2.re

  const atOrigin = ([s, t]: Pair) => L.shortest(L.at(s, t)).abs() < 1e-6
  /** The point of y² = 4x³ − g₂x − g₃, or null for the one at infinity, which is zero. */
  function onCubic(p: Pair): readonly [x: Complex, y: Complex] | null {
    if (atOrigin(p)) return null
    const z = L.at(...p)
    return [E.wp(z), E.wpPrime(z)]
  }

  /** The sum by the rule for cubics: the line through P and Q meets the curve once more, and the sum
   * is the mirror image of that point. */
  function chordRule(p: Pair, q: Pair): readonly [Complex, Complex] | null {
    const [P, Q] = [onCubic(p), onCubic(q)]
    if (!P || !Q) return P ?? Q
    const [[x1, y1], [x2, y2]] = [P, Q]
    // The slope is (y₂ − y₁)/(x₂ − x₁). This form of it is also right for the tangent.
    const above = x1.mul(x1).add(x1.mul(x2)).add(x2.mul(x2)).mul(4).sub(g2)
    const below = y1.add(y2)
    const [dx, dy] = [x2.sub(x1), y2.sub(y1)]
    const small = 1e-9 * (1 + y1.abs())
    if (below.abs() < small && dx.abs() < small) return null
    const slope = dx.abs() > 1e-3 * (1 + x1.abs()) ? dy.div(dx) : above.div(below)
    const x3 = slope.mul(slope).mul(0.25).sub(x1).sub(x2)
    return [x3, slope.mul(x3.sub(x1)).add(y1).neg()]
  }

  /** The heights t, up to whole numbers, at which the points are real. */
  const rows = x === 0 ? [0, 0.5] : [0]
  const step = 1 / rows.length
  const toReal = ([s, t]: Pair): Pair => [s, Math.round(t / step) * step]

  /** The pieces of the real curve inside a window, as points to join. */
  function realPieces(largest: number): (Pair | null)[][] {
    return rows.map(t =>
      Array.from({ length: 601 }, (_, i) => {
        const point = onCubic([i / 600, t])
        return point && Math.abs(point[1].re) < largest ? [point[0].re, point[1].re] : null
      }),
    )
  }

  /** The real point nearest to a place in the plane, where a unit of x looks like `stretch` of y. */
  function nearestReal([x, y]: Pair, stretch: number): Pair {
    const distance = (p: Pair) => {
      const point = onCubic(p)
      return point ? Math.hypot(point[0].re - x, (point[1].re - y) / stretch) : Infinity
    }
    let best: Pair = [0.5, 0]
    for (const t of rows)
      for (let i = 1; i < 400; i++) {
        const here: Pair = [i / 400, t]
        if (distance(here) < distance(best)) best = here
      }
    for (let h = 1 / 400; h > 1e-7; h /= 2)
      for (const here of [
        [best[0] - h, best[1]],
        [best[0] + h, best[1]],
      ] as const)
        if (distance(here) < distance(best)) best = here
    return best
  }

  /** Coordinates of a place in the plane of the lattice, and back. */
  const place = (p: Pair): Pair => {
    const z = L.at(...p)
    return [z.re, z.im]
  }
  const coordinates = ([x, y]: Pair): Pair => {
    const [s, t] = L.coordinates(complex(x, y))
    return [s, t]
  }

  return {
    g2,
    g3: E.g3.re,
    rows,
    onCubic,
    chordRule,
    toReal,
    realPieces,
    nearestReal,
    place,
    coordinates,
  }
}
export type Curve = ReturnType<typeof curveOf>

export const sumOf = (p: Pair, q: Pair) => add(p, q)

/** The copy of a point that lies in the cell. */
export const inCell = ([s, t]: Pair): Pair => {
  // Rounding must not send a point on an edge to the opposite one.
  const part = (x: number) => x - Math.floor(x + 1e-9)
  return [part(s), part(t)]
}

/** The copy of a point nearest to another point. */
export const copyNear = ([s, t]: Pair, [a, b]: Pair): Pair => [
  s + Math.round(a - s),
  t + Math.round(b - t),
]

/** What to turn toward the reader, in the coordinates of the cell. */
const FRONT: Pair = [0.29, 0.27]

/** The torus in space, by the same coordinates, inside the unit ball. */
export function torusOf(name: ShapeName) {
  const { seen, sides } = flatTorus(shapes[name], { waves: 5 })
  const [a, b] = sides
  const vector = ([s, t]: Pair): Pair => [s * a[0] + t * b[0], s * a[1] + t * b[1]]
  const outward = (x: number, y: number) => {
    const { along, across } = seen(x, y)
    return normalize(cross(along, across))
  }
  // Along one fiber, find a place on the outside that looks up more than out.
  const steps = Array.from({ length: 720 }, (_, i) => (Math.PI * i) / 360)
  const highest = steps.reduce((x, y) => (seen(y, 0).point[2] > seen(x, 0).point[2] ? y : x))
  const side = Math.sign(outward(highest, 0)[2])
  const score = (x: number) => {
    const { point } = seen(x, 0)
    const normal = scale(side, outward(x, 0))
    const facesOut = normal[0] * point[0] + normal[1] * point[1] > 0
    return Math.abs(normal[2] - 0.82) + (facesOut ? 0 : 1)
  }
  const front = steps.reduce((x, y) => (score(y) < score(x) ? y : x))
  const [shiftX, shiftY] = vector(FRONT)
  const origin: Pair = [front - shiftX, -shiftY]

  // Turn it about its axis so that this place faces the reader.
  const [nx, ny] = scale(side, outward(front, 0))
  const angle = -Math.PI / 2 - Math.atan2(ny, nx)
  const [c, d] = [Math.cos(angle), Math.sin(angle)]
  const grid = Array.from({ length: 1600 }, (_, i) =>
    vector([(i % 40) / 40, Math.floor(i / 40) / 40]),
  )
  const size = 1 / Math.max(...grid.map(([x, y]) => norm(seen(x, y).point)))
  const turned = ([x, y, z]: Triple): Triple => scale(size, [c * x - d * y, d * x + c * y, z])

  return {
    at(p: Pair) {
      const [x, y] = add(origin, vector(p))
      const { point, along, across } = seen(x, y)
      const tangent = ([x, y]: Pair) => turned(add(scale(x, along), scale(y, across)))
      return { point: turned(point), u: tangent(a), v: tangent(b) }
    },
  }
}
export type Torus = ReturnType<typeof torusOf>
