import type { Triple } from 'kit/math'
import { triangleMesh } from 'kit/mesh-fields'

// The dumbbell is a surface of revolution about the x axis, symmetric in x = 0.
// Its bells are unit spheres and its neck is a cylinder. Turning the profile
// separates the variables, so every eigenfunction is f(s) cos(mθ), with s the
// arc length from a pole, and f is even or odd across the middle of the neck.

/** Half the distance between the centers of the bells. */
export const reach = 1.55
const cells = 160

/** The function f(s) cos(mθ) whose nodal lines are m planes through the axis and this many circles. */
export type Mode = { planes: number; circles: number }

/** One half of the profile, from the pole at `x[0]` to the middle, at equal steps of arc length. */
export type Profile = { step: number; x: Float64Array; r: Float64Array }

/** A maximum of a and b with continuous second derivatives, equal to it when |a − b| > width. */
function smoothMax(a: number, b: number, width: number) {
  const overlap = Math.max(width - Math.abs(a - b), 0) / width
  return Math.max(a, b) + (width * overlap ** 3) / 6
}

/**
 * The radius of the dumbbell at distance x from its middle. The blend between bell and
 * neck shrinks with the neck, so that the limit is two whole spheres and a segment.
 */
function radius(neck: number, x: number) {
  const sphere = 1 - (x - reach) ** 2
  if (x > reach) return Math.sqrt(Math.max(sphere, 0))
  return Math.sqrt(smoothMax(sphere, neck ** 2, 1.2 * neck * (1 - neck)))
}

/** The arc length from the pole is known on the bell. From there on it is added up. */
export function profile(neck: number, count = cells): Profile {
  const pieces = 20 * count
  const length = new Float64Array(pieces + 1)
  length[0] = Math.PI / 2
  for (let i = 0; i < pieces; i++) {
    const from = radius(neck, reach * (1 - i / pieces))
    const to = radius(neck, reach * (1 - (i + 1) / pieces))
    length[i + 1] = length[i]! + Math.hypot(reach / pieces, to - from)
  }

  // Even entries are the walls between cells and odd entries their centers.
  const step = length[pieces]! / count
  const x = new Float64Array(2 * count + 1)
  const r = new Float64Array(2 * count + 1)
  let i = 0
  for (let k = 0; k <= 2 * count; k++) {
    const s = (k * step) / 2
    if (s <= Math.PI / 2) {
      x[k] = reach + Math.cos(s)
      r[k] = Math.sin(s)
      continue
    }
    while (i < pieces - 1 && length[i + 1]! < s) i++
    const part = Math.min((s - length[i]!) / (length[i + 1]! - length[i]!), 1)
    x[k] = reach * (1 - (i + part) / pieces)
    r[k] = radius(neck, x[k]!)
  }
  return { step, x, r }
}

/** A symmetric tridiagonal matrix. `off[i]` joins rows i − 1 and i. */
type Tridiagonal = { diagonal: Float64Array; off: Float64Array }

/**
 * The operator −(r f′)′/r + m²f/r² on cells of equal length. No condition is needed
 * at the pole, where the wall has radius zero. The unknowns are √r f, which makes
 * the matrix symmetric.
 */
function operator({ step, r }: Profile, { planes: m, circles }: Mode): Tridiagonal {
  const middle = isOdd(circles) ? 2 * r.at(-1)! : 0 // f = 0 there, or f′ = 0
  const count = (r.length - 1) / 2
  const diagonal = new Float64Array(count)
  const off = new Float64Array(count)
  for (let i = 0; i < count; i++) {
    const center = r[2 * i + 1]!
    const before = r[2 * i]!
    const after = i < count - 1 ? r[2 * i + 2]! : middle
    diagonal[i] = (before + after) / (center * step * step) + (m / center) ** 2
    if (i > 0) off[i] = -before / (step * step * Math.sqrt(center * r[2 * i - 1]!))
  }
  return { diagonal, off }
}

/** The number of eigenvalues below λ is the number of negative pivots of A − λ. */
function countBelow({ diagonal, off }: Tridiagonal, lambda: number) {
  let below = 0
  let pivot = 1
  for (let i = 0; i < diagonal.length; i++) {
    pivot = diagonal[i]! - lambda - off[i]! ** 2 / pivot
    if (pivot === 0) pivot = 1e-300
    if (pivot < 0) below++
  }
  return below
}

function eigenvalueOf(matrix: Tridiagonal, index: number) {
  let low = -1e-9
  let high = 1
  while (countBelow(matrix, high) <= index) high *= 2
  while (high - low > 1e-11 * (1 + high)) {
    const middle = (low + high) / 2
    if (countBelow(matrix, middle) <= index) low = middle
    else high = middle
  }
  return (low + high) / 2
}

/**
 * The eigenvector, from pivots taken from both ends. They meet at the row where the
 * equation is nearest to singular, which keeps the vector accurate.
 */
function eigenvectorOf({ diagonal, off }: Tridiagonal, lambda: number) {
  const count = diagonal.length
  const down = new Float64Array(count)
  const up = new Float64Array(count)
  for (let i = 0; i < count; i++) {
    down[i] = diagonal[i]! - lambda - (i > 0 ? off[i]! ** 2 / down[i - 1]! : 0)
  }
  for (let i = count - 1; i >= 0; i--) {
    up[i] = diagonal[i]! - lambda - (i < count - 1 ? off[i + 1]! ** 2 / up[i + 1]! : 0)
  }
  const gap = (i: number) => Math.abs(down[i]! + up[i]! - diagonal[i]! + lambda)
  let meet = 0
  for (let i = 1; i < count; i++) if (gap(i) < gap(meet)) meet = i

  const vector = new Float64Array(count)
  vector[meet] = 1
  for (let i = meet; i > 0; i--) vector[i - 1] = (-off[i]! * vector[i]!) / down[i - 1]!
  for (let i = meet; i < count - 1; i++) vector[i + 1] = (-off[i + 1]! * vector[i]!) / up[i + 1]!
  return vector
}

/** A number of circles is odd when f is odd, and one of them is then the middle of the neck. */
const isOdd = (circles: number) => circles % 2 === 1
const zerosInHalf = (circles: number) => Math.floor(circles / 2)

export function eigenvalue(half: Profile, mode: Mode) {
  return eigenvalueOf(operator(half, mode), zerosInHalf(mode.circles))
}

/** f at the centers of the cells, from the pole to the middle, with greatest size 1. */
export function eigenfunction(half: Profile, mode: Mode) {
  const matrix = operator(half, mode)
  const vector = eigenvectorOf(matrix, eigenvalueOf(matrix, zerosInHalf(mode.circles)))
  const f = vector.map((y, i) => y / Math.sqrt(half.r[2 * i + 1]!))
  const largest = f.reduce((most, y) => (Math.abs(y) > Math.abs(most) ? y : most), 0)
  return f.map(y => y / largest)
}

/** The point of the surface at distance r from the axis, and at angle θ from the top. */
const around = (x: number, r: number, theta: number): Triple => [
  x,
  r * Math.sin(theta),
  r * Math.cos(theta),
]

/** The whole profile from pole to pole, through the centers of the cells. */
function outline({ x, r }: Profile): [x: number, r: number][] {
  const half = Array.from({ length: (x.length - 1) / 2 }, (_, i) => 2 * i + 1)
  const right = half.map((k): [number, number] => [x[k]!, r[k]!])
  return [...right, ...right.map(([x, r]): [number, number] => [-x, r]).reverse()]
}

/** The surface as triangles: one ring of vertices for each cell, then the two poles. */
export function dumbbell(half: Profile, sides = 96) {
  const rings = outline(half)
  const position = rings.flatMap(([x, r]) =>
    Array.from({ length: sides }, (_, j) => around(x, r, (2 * Math.PI * j) / sides)),
  )
  const right = position.push([half.x[0]!, 0, 0]) - 1
  const left = position.push([-half.x[0]!, 0, 0]) - 1

  const faces: number[] = []
  for (let j = 0; j < sides; j++) {
    const next = (j + 1) % sides
    const last = (rings.length - 1) * sides
    faces.push(right, next, j, left, last + j, last + next)
    for (let i = 0; i < last; i += sides) {
      faces.push(i + j, i + next, i + sides + j, i + next, i + sides + next, i + sides + j)
    }
  }
  return triangleMesh({ x: Float64Array.from(position.flat()), faces: Uint32Array.from(faces) })
}

/** The values of f(s) cos(mθ) at the vertices of `dumbbell`. */
export function onVertices(f: Float64Array, { planes, circles }: Mode, sides = 96) {
  const sign = isOdd(circles) ? -1 : 1
  const along = [...f, ...[...f].reverse().map(y => sign * y)]
  const values = along.flatMap(y =>
    Array.from({ length: sides }, (_, j) => y * Math.cos((2 * Math.PI * planes * j) / sides)),
  )
  const pole = planes === 0 ? f[0]! : 0
  return Float64Array.from([...values, pole, sign * pole])
}

/** Where f(s) cos(mθ) vanishes: closed circles around the axis, and meridians from pole to pole. */
export function nodalLines(half: Profile, f: Float64Array, { planes, circles }: Mode) {
  const places: [x: number, r: number][] = isOdd(circles) ? [[0, half.r.at(-1)!]] : []
  for (let i = 1; i < f.length; i++) {
    if (f[i - 1]! * f[i]! >= 0) continue
    const part = f[i - 1]! / (f[i - 1]! - f[i]!)
    const between = (y: Float64Array) => y[2 * i - 1]! + part * (y[2 * i + 1]! - y[2 * i - 1]!)
    places.push([between(half.x), between(half.r)], [-between(half.x), between(half.r)])
  }
  const pole = half.x[0]!
  const meridian: [number, number][] = [[pole, 0], ...outline(half), [-pole, 0]]
  return {
    circles: places.map(
      ([x, r]) =>
        (theta: number) =>
          around(x, r, theta),
    ),
    meridians: Array.from({ length: 2 * planes }, (_, j) =>
      meridian.map(([x, r]) => around(x, r, ((j + 0.5) * Math.PI) / planes)),
    ),
  }
}

export type Branch = Mode & { points: [neck: number, eigenvalue: number][] }

/** Every eigenvalue that is below `top` for some neck in the list, as a curve over the neck. */
export function spectrum(necks: readonly number[], top: number): Branch[] {
  const halves = necks.map(neck => profile(neck, 100))
  const branches: Branch[] = []
  for (let planes = 0; ; planes++) {
    for (let circles = 0; ; circles++) {
      const mode = { planes, circles }
      const points = halves.map((half, i): [number, number] => [necks[i]!, eigenvalue(half, mode)])
      if (points.every(([, value]) => value > top)) {
        if (circles === 0) return branches
        break
      }
      branches.push({ ...mode, points })
    }
  }
}
