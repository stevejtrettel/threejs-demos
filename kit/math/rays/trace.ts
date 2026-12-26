import type { Triple } from '../domain.ts'
import { dot, scale } from '../lie/triple.ts'
import { scatter } from './optics.ts'
import type { Random } from './random.ts'
import { pointAt, ray as makeRay, type Ray } from './ray.ts'
import type { Meeting, Shape } from './solids.ts'
import type { SurfaceLaw } from './surfaces.ts'

/** A cloudy material. Light flies straight for a random distance, scatters, and
 * flies on. */
export interface Medium {
  /** Average distance between scatterings. The distances are exponential. */
  readonly meanFreePath: number
  /** Mean cosine of the angle turned, between -1 and 1. */
  readonly forward: number
}

export interface Body {
  readonly shape: Shape
  readonly surface: SurfaceLaw
  readonly medium?: Medium
}

export interface Hit<B> extends Meeting {
  readonly body: B
  readonly point: Triple
}

/** The first body a ray meets. If inside is given, it lists the bodies that
 * contain the start of the ray. */
export function firstHit<B extends { readonly shape: Shape }>(
  bodies: readonly B[],
  ray: Ray,
  inside?: ReadonlySet<B>,
): Hit<B> | undefined {
  let first: (Meeting & { body: B }) | undefined
  for (const body of bodies) {
    const meeting = body.shape.meet(ray, inside?.has(body))
    if (meeting && !(first && first.distance <= meeting.distance)) first = { ...meeting, body }
  }
  return first && { ...first, point: pointAt(ray, first.distance) }
}

export interface LightPath<B = Body> {
  /** The start, then every point where the light met a surface or scattered. */
  readonly points: readonly Triple[]
  /** Why the path ends: it met nothing more, was absorbed, or used all its bounces. */
  readonly end: 'left' | 'absorbed' | 'bounces'
  /** The body that absorbed the light. */
  readonly absorbedBy?: B
  /** The direction of travel at the end. A path that left goes on this way for ever. */
  readonly direction: Triple
}

export interface TraceOptions {
  /** Stop after this many points beyond the start. Scatterings count too. */
  bounces: number
  /** Needed by rough, matte and glass surfaces and by media. */
  random?: Random
}

function noRandom(): never {
  throw new TypeError('This scene makes random choices. Pass random: seeded(1)')
}

/** Follow light through a scene. */
export function trace<B extends Body>(
  bodies: readonly B[],
  start: Ray,
  { bounces, random = noRandom }: TraceOptions,
): LightPath<B> {
  if (!Number.isSafeInteger(bounces) || bounces < 0)
    throw new RangeError('Expected a whole number of bounces')
  let ray = makeRay(start.point, start.direction)
  const inside = new Set(bodies.filter(body => body.shape.startsInside(ray)))
  const points = [ray.point]

  function finish(end: LightPath['end']) {
    return { points, end, direction: ray.direction }
  }

  while (points.length <= bounces) {
    const hit = firstHit(bodies, ray, inside)
    const scattering = nextScattering(inside, random)
    if (scattering && !(hit && hit.distance <= scattering.distance)) {
      const point = pointAt(ray, scattering.distance)
      points.push(point)
      ray = { point, direction: scatter(ray.direction, scattering.medium.forward, random) }
      continue
    }
    if (!hit) return finish('left')

    const { body, point, entering } = hit
    const normal = entering ? hit.normal : scale(-1, hit.normal)
    points.push(point)
    const direction = body.surface({ point, direction: ray.direction, normal, entering }, random)
    if (!direction) return { ...finish('absorbed'), absorbedBy: body }
    ray = makeRay(point, direction)
    const crosses = dot(ray.direction, normal) < 0
    if (entering === crosses) inside.add(body)
    else inside.delete(body)
  }
  return finish('bounces')
}

/** Where light would next scatter, with nothing in the way. In overlapping media
 * whichever acts first wins, which is how independent rates add. */
function nextScattering(inside: Iterable<Body>, random: Random) {
  let next: { distance: number; medium: Medium } | undefined
  for (const { medium } of inside) {
    if (!medium) continue
    if (!(medium.meanFreePath > 0 && Number.isFinite(medium.meanFreePath))) {
      throw new RangeError(
        'The mean free path must be positive and finite. Leave out the medium for empty space',
      )
    }
    const distance = -medium.meanFreePath * Math.log(1 - random())
    if (!next || distance < next.distance) next = { distance, medium }
  }
  return next
}
