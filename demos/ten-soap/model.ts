import { matrix, type Triple } from 'kit/math'

/** Two rings of radius 1, facing each other on the x-axis at ±distance/2. A film of
 * revolution between them is given by its right half: points [x, radius] from the
 * middle, or from the axis if the film is broken, out to the ring. */
export type Point = readonly [x: number, radius: number]
export type Profile = readonly Point[]

const cells = 64

/** The zero of an increasing function between two numbers. */
function zero(f: (t: number) => number, low: number, high: number) {
  for (let i = 0; i < 60; i++) {
    const middle = (low + high) / 2
    if (f(middle) < 0) low = middle
    else high = middle
  }
  return (low + high) / 2
}

// The catenoid radius = a cosh(x/a) meets the rings at x = ±as when a = 1/cosh s.
// So s names a catenoid, and every catenoid between the rings has exactly one s > 0.
export const distanceOf = (s: number) => (2 * s) / Math.cosh(s)
export const areaOf = (s: number) => 2 * Math.PI * (Math.tanh(s) + s / Math.cosh(s) ** 2)
export const neckOf = (s: number) => 1 / Math.cosh(s)

export const diskArea = 2 * Math.PI
/** Where the distance is greatest, s tanh s = 1. */
export const lastS = zero(s => s * Math.tanh(s) - 1, 1, 2)
export const lastDistance = distanceOf(lastS)
/** Where the stable catenoid has the area of the two disks. */
export const equalS = zero(s => areaOf(s) - diskArea, 0, lastS)

/** The thick catenoid, which is stable, and the thin one, which is not. */
export function catenoids(distance: number) {
  if (distance > lastDistance) return null
  return {
    stable: zero(s => distanceOf(s) - distance, 0, lastS),
    unstable: zero(s => distance - distanceOf(s), lastS, 20),
  }
}

const steps = Array.from({ length: cells + 1 }, (_, i) => i / cells)

export const catenoid = (s: number): Profile =>
  steps.map(t => [neckOf(s) * s * t, neckOf(s) * Math.cosh(s * t)])

export const disk = (distance: number): Profile => steps.map(t => [distance / 2, t])

export const stretch = (profile: Profile, by: number): Profile =>
  profile.map(([x, r]) => [x * by, r])

export const isOpen = (profile: Profile) => profile[0]![1] > 0

/** The area of both halves, each made of bands of cones. */
export function area(profile: Profile) {
  let sum = 0
  for (let i = 1; i < profile.length; i++) {
    const [x, r] = profile[i]!
    const [x0, r0] = profile[i - 1]!
    sum += (r + r0) * Math.hypot(x - x0, r - r0)
  }
  return 2 * Math.PI * sum
}

/** One step of mean curvature flow, the steepest descent of area. It is implicit, with
 * the lengths of the bands taken from before the step, and so stays stable. */
function descend(profile: Profile, time: number): Profile {
  const n = profile.length
  const rows = profile.map(() => new Array<number>(n).fill(0))
  const right = profile.map(() => [0, 0] as [number, number])
  for (let i = 1; i < n; i++) {
    const [x, r] = profile[i]!
    const [x0, r0] = profile[i - 1]!
    const length = Math.hypot(x - x0, r - r0)
    const pull = (r + r0) / 2 / length
    const mass = ((r + r0) / 2) * (length / 2 / time)
    for (const [here, there] of [
      [i, i - 1],
      [i - 1, i],
    ] as const) {
      rows[here]![here]! += pull + mass
      rows[here]![there]! -= pull
      right[here]![0] += mass * profile[here]![0]
      right[here]![1] += mass * profile[here]![1] - length / 2
    }
  }
  const solve = (k: 0 | 1, fixed: readonly number[]) => {
    const system = rows.map((row, i) => (fixed.includes(i) ? row.map((_, j) => +(i === j)) : row))
    const values = right.map((b, i) => (fixed.includes(i) ? profile[i]![k] : b[k]))
    return matrix(system).solve(values)
  }
  // The middle stays in the plane of symmetry. Once broken, it stays on the axis.
  const open = isOpen(profile)
  const xs = solve(0, open ? [0, n - 1] : [n - 1])
  const radii = solve(1, open ? [n - 1] : [0, n - 1])
  return profile.map((_, i) => [xs.get(i), radii.get(i)])
}

/** The same shape with its points evenly spaced. */
function even(profile: Profile): Profile {
  const along = [0]
  for (let i = 1; i < profile.length; i++) {
    const [x, r] = profile[i]!
    const [x0, r0] = profile[i - 1]!
    along.push(along[i - 1]! + Math.hypot(x - x0, r - r0))
  }
  let i = 1
  return steps.map(t => {
    const target = t * along.at(-1)!
    while (i < cells && along[i]! < target) i++
    const part = (target - along[i - 1]!) / (along[i]! - along[i - 1]!)
    const [x, r] = profile[i]!
    const [x0, r0] = profile[i - 1]!
    return [x0 + part * (x - x0), r0 + part * (r - r0)]
  })
}

const farthest = (a: Profile, b: Profile) =>
  Math.max(...a.map(([x, r], i) => Math.hypot(x - b[i]![0], r - b[i]![1])))

const neckBreaks = 0.02

/** Moves a film down in area until its fastest point has gone about `step`. The clock of
 * the flow is no use for a picture: it hangs near the last catenoid and then races. */
export function relax(profile: Profile, step: number): Profile {
  const start = even(profile)
  let time = 1
  let next = descend(start, time)
  while (farthest(next, start) > step) {
    time /= 2
    next = descend(start, time)
  }
  if (isOpen(start) && next[0]![1] < neckBreaks) return [[next[0]![0], 0], ...next.slice(1)]
  return next
}

/** The film as a surface: the point at t along the profile, turned by an angle, on the
 * right (side = 1) or the left. An open film is one surface, with t from -1 to 1. */
export function revolve(profile: Profile, side: 1 | -1 = 1) {
  const n = profile.length - 1
  const at = (t: number): Point => {
    const place = Math.min(Math.abs(t), 1) * n
    const i = Math.min(Math.floor(place), n - 1)
    const [x0, r0] = profile[i]!
    const [x1, r1] = profile[i + 1]!
    const part = place - i
    return [Math.sign(t || 1) * side * (x0 + part * (x1 - x0)), r0 + part * (r1 - r0)]
  }
  return (t: number, angle: number): Triple => {
    const [x, r] = at(t)
    return [x, r * Math.cos(angle), r * Math.sin(angle)]
  }
}

export interface Film {
  readonly form: 'catenoid' | 'moving' | 'disks'
  readonly profile: Profile
}

/** A new film. There must be a catenoid at this distance. */
export const dip = (distance: number): Film => ({
  form: 'catenoid',
  profile: catenoid(catenoids(distance)!.stable),
})

/** What becomes of a film when the rings are moved. Broken films do not heal. */
export function pull(film: Film, distance: number, before: number): Film {
  if (film.form === 'disks') return { form: 'disks', profile: disk(distance) }
  if (film.form === 'moving') return { ...film, profile: stretch(film.profile, distance / before) }
  if (distance <= lastDistance) return dip(distance)
  return { form: 'moving', profile: stretch(catenoid(lastS), distance / lastDistance) }
}

/** Lets a film that has lost its balance move, until it comes to rest. */
export function settle(film: Film, distance: number, step: number): Film {
  if (film.form !== 'moving') return film
  const profile = relax(film.profile, step)
  const rest = isOpen(profile)
    ? distance <= lastDistance && dip(distance)
    : { form: 'disks' as const, profile: disk(distance) }
  if (rest && farthest(profile, even(rest.profile)) < step) return rest
  return { form: 'moving', profile }
}
