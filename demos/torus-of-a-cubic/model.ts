// The complex points of y² = x³ + ax + b in ℂP², drawn as the torus ℂ/Λ.
import { chart, surface, type Triple } from 'kit/math'
import { complex, type Complex } from 'kit/math/complex'
import { SO3 } from 'kit/math/lie'
import {
  lattice,
  periodLattice,
  weierstrass,
  type CurvePoint,
  type Lattice,
  type Weierstrass,
} from 'kit/math/lattices'

type Vector = readonly [Complex, Complex, Complex]

/** The curve in Weierstrass's form is Y² = 4x³ + 4ax + 4b with Y = 2y. Keep the
 * basis of the last lattice while it still is one, so the torus moves smoothly. */
export function curveOf(a: number, b: number, last?: Lattice): Weierstrass {
  const L = periodLattice(-4 * a, -4 * b)
  return weierstrass(last ? follow(last, L) : L)
}

function follow(last: Lattice, L: Lattice) {
  const [w1, w2] = last.periods.map(w => w.sub(L.shortest(w))) as [Complex, Complex]
  // Two periods are a basis when their parallelogram has the area of the torus.
  const area = w1.conj().mul(w2).im
  return Math.abs(area / L.area - 1) < 1e-6 ? lattice(w1, w2) : L
}

/** The velocity of the point as z moves at speed 1, up to a multiple of the point
 * itself. In the affine plane it is (℘′, ℘″). Beside infinity use X = x/Y and
 * W = 1/Y, and the equation of the curve to avoid 0/0. */
export function velocity({ g2, g3 }: Weierstrass, [X, Y, W]: CurvePoint): Vector {
  const zero = complex(0)
  if (X.abs() * 0.1 < W.abs()) {
    const x = X.div(W)
    return [Y, x.mul(X).mul(6).sub(g2.mul(W).mul(0.5)), zero]
  }
  const [x, w] = [X.div(Y), W.div(Y)]
  const first = g2.mul(x).mul(w).add(g3.mul(w).mul(w).mul(1.5)).add(0.5).neg()
  const last = g2.mul(w).mul(w).mul(0.5).sub(x.mul(x).mul(6))
  return [first.mul(Y), zero, last.mul(Y)]
}

/** Homogeneous coordinates for y² = x³ + ax + b. */
export function halveY([X, Y, W]: Vector): Vector {
  return [X, Y.mul(0.5), W]
}

/**
 * A picture of ℂP² in space. For a unit vector v, the matrix v v* depends only on
 * the point [v], and it determines the point. Its three diagonal entries |vᵢ|²
 * are weights on the corners of a triangle. For the height take the imaginary
 * parts beside the diagonal, Im(v₁v̄₀ + v₂v̄₁ + v₀v̄₂), which is 0 on real points.
 * The rotation moves ℂP² first. All distances have the scale of v v*.
 */
export function picture(R: SO3) {
  const SIZE = 3.2
  // Orthonormal directions among the Hermitian matrices of trace 0.
  const project = (weights: Triple, twist: number): Triple => [
    (SIZE * (weights[2] - weights[1])) / Math.SQRT2,
    SIZE * twist * Math.sqrt(2 / 3),
    (SIZE * (2 * weights[0] - weights[1] - weights[2])) / Math.sqrt(6),
  ]
  const turn = (v: Vector) =>
    R.map(([a, b, c]) => v[0].mul(a).add(v[1].mul(b)).add(v[2].mul(c))) as unknown as Vector
  /** The entries of v w* that the picture uses. */
  const entries = (v: Vector, w: Vector) => ({
    weights: [inner(v[0], w[0]).re, inner(v[1], w[1]).re, inner(v[2], w[2]).re] as Triple,
    twist: inner(v[1], w[0]).im + inner(v[2], w[1]).im + inner(v[0], w[2]).im,
  })

  function place(p: Vector): Triple {
    const v = scaled(turn(p), 1 / length(p))
    const { weights, twist } = entries(v, v)
    return project(weights, twist)
  }
  /** The derivative of `place` at p in the direction q. */
  function push(p: Vector, q: Vector): Triple {
    const size = 1 / length(p)
    const v = scaled(turn(p), size)
    const along = scaled(turn(q), size)
    // The part of q along p does not move the point.
    const extra = hermitian(along, v)
    const w = along.map((c, k) => c.sub(v[k]!.mul(extra))) as unknown as Vector
    const [first, second] = [entries(v, w), entries(w, v)]
    return project(
      first.weights.map((x, k) => x + second.weights[k]!) as unknown as Triple,
      first.twist + second.twist,
    )
  }
  return { place, push }
}

const inner = (v: Complex, w: Complex) => v.mul(w.conj())
const hermitian = (v: Vector, w: Vector) =>
  v.reduce((sum, c, k) => sum.add(inner(c, w[k]!)), complex(0))
const length = (v: Vector) => Math.hypot(v[0].abs(), v[1].abs(), v[2].abs())
const scaled = (v: Vector, s: number) => v.map(c => c.mul(s)) as unknown as Vector

const unitSquare = chart([0, 1], [0, 1])
/** Samples along each side of the parallelogram. */
export const SIDE = 72

/** The torus as a surface over the unit square, (s, t) ↦ the point of sω₁ + tω₂.
 * The curve is evaluated once, on the grid that is drawn, and turned many times. */
export function torus(E: Weierstrass) {
  const [w1, w2] = E.lattice.periods
  const nodes = Array.from({ length: (SIDE + 1) ** 2 }, (_, k) => {
    const p = E.point(E.lattice.at((k % (SIDE + 1)) / SIDE, Math.floor(k / (SIDE + 1)) / SIDE))
    const q = halveY(velocity(E, p))
    return { p: halveY(p), along1: times(q, w1), along2: times(q, w2) }
  })
  const node = (s: number, t: number) =>
    nodes[Math.round(s * SIDE) + (SIDE + 1) * Math.round(t * SIDE)]!

  return (R: SO3) => {
    const { place, push } = picture(R)
    return {
      ...surface(unitSquare, (s, t) => place(node(s, t).p)),
      partials(s: number, t: number) {
        const { p, along1, along2 } = node(s, t)
        return { u: push(p, along1), v: push(p, along2) }
      },
    }
  }
}

const times = (v: Vector, z: Complex) => v.map(c => c.mul(z)) as unknown as Vector

/** The points with parameters z, w and −z − w lie on one line. */
export function threePoints(E: Weierstrass, z: Complex, w: Complex) {
  return [z, w, z.add(w).neg()].map(v => halveY(E.point(v))) as unknown as readonly [
    Vector,
    Vector,
    Vector,
  ]
}

/** The complex line through the points of z and w, or the tangent if they agree.
 * It is a sphere, and the picture makes it an ellipsoid. */
export function line(E: Weierstrass, z: Complex, w: Complex) {
  const p = halveY(E.point(z))
  const first = scaled(p, 1 / length(p))
  const same = E.lattice.shortest(z.sub(w)).abs() < 1e-6 * Math.sqrt(E.lattice.area)
  const other = same ? halveY(velocity(E, E.point(z))) : halveY(E.point(w))
  const along = hermitian(other, first)
  const across = other.map((c, k) => c.sub(first[k]!.mul(along))) as unknown as Vector
  const second = scaled(across, 1 / length(across))

  return (R: SO3) => {
    const { place } = picture(R)
    return surface([0, Math.PI], [0, 2 * Math.PI], (latitude, longitude) => {
      const phase = complex(Math.cos(longitude), Math.sin(longitude))
      const [c, s] = [Math.cos(latitude / 2), phase.mul(Math.sin(latitude / 2))]
      return place(first.map((v, k) => v.mul(c).add(second[k]!.mul(s))) as unknown as Vector)
    })
  }
}

/** How far three points are from lying on a line: the volume of their unit vectors. */
export function volume([p, q, r]: readonly [Vector, Vector, Vector]) {
  const [u, v, w] = [p, q, r].map(x => scaled(x, 1 / length(x))) as [Vector, Vector, Vector]
  const minor = (i: number, j: number) => v[i]!.mul(w[j]!).sub(v[j]!.mul(w[i]!))
  return u[0]
    .mul(minor(1, 2))
    .add(u[1].mul(minor(2, 0)))
    .add(u[2].mul(minor(0, 1)))
    .abs()
}

/** A turn of ℂP² that carries the corners of the triangle to each other. */
export const cycle = (angle: number) =>
  SO3.exp([1, 1, 1].map(x => (x * angle) / Math.sqrt(3)) as unknown as Triple)
