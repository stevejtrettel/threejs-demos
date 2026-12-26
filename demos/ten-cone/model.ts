import { add, scale, type Triple } from 'kit/math'

// The unit sphere, a circle of latitude, and the cone touching the sphere along it.
//
// A place on the cone is (rho, longitude), with rho the distance from the tip. Cut along longitude
// 0 and laid flat, the cone is a sector, and longitude becomes the angle longitude * sin(latitude).

const TURN = 2 * Math.PI

/** Distance along the cone from its tip to the circle. */
export const slant = (latitude: number) => 1 / Math.tan(latitude)

/** Angle of the flat sector. */
export const sectorAngle = (latitude: number) => TURN * Math.sin(latitude)

/** What the sector lacks of a full disk. The vector comes back turned by this, to the left. */
export const gapAngle = (latitude: number) => TURN - sectorAngle(latitude)

/** A point of the sphere or the cone, with unit vectors to the east and north. */
export interface Place {
  readonly point: Triple
  readonly east: Triple
  readonly north: Triple
}

export function onSphere(latitude: number, longitude: number): Place {
  const [c, s] = [Math.cos(latitude), Math.sin(latitude)]
  const [x, y] = [Math.cos(longitude), Math.sin(longitude)]
  return { point: [c * x, c * y, s], east: [-y, x, 0], north: [-s * x, -s * y, c] }
}

/** The vector that starts due north at longitude 0, carried east to this longitude. */
export function carried({ east, north }: Place, latitude: number, longitude: number): Triple {
  const angle = longitude * Math.sin(latitude)
  return add(scale(Math.cos(angle), north), scale(Math.sin(angle), east))
}

/** Where the flat sheet ends up: how far it is tilted toward the reader, and where its tip lies. */
export interface Rest {
  readonly tilt: number
  readonly tip: Triple
}

/**
 * The cut cone on its way to the plane. Every stage is itself part of a cone, only a wider one, so
 * no length or angle on the sheet changes. It opens first and leaves in an arc, to clear the sphere.
 */
export function sheetAt(latitude: number, unroll: number, rest: Rest) {
  const closed = Math.sin(latitude)
  const sine = closed + (1 - closed) * ease(unroll / 0.6)
  const cosine = Math.sqrt(Math.max(0, 1 - sine * sine))
  const travel = ease((unroll - 0.35) / 0.65)
  const tilt = travel * rest.tilt
  const start: Triple = [0, 0, 1 / closed]
  const lift: Triple = [0, 0, closed * closed * Math.sin(Math.PI * travel)]
  const tip = add(lift, add(scale(1 - travel, start), scale(travel, rest.tip)))

  const turned = ([x, y, z]: Triple): Triple => [
    x * Math.cos(tilt) + z * Math.sin(tilt),
    y,
    z * Math.cos(tilt) - x * Math.sin(tilt),
  ]

  /** East and north are the images of those directions on the sphere. */
  const at = (rho: number, longitude: number): Place => {
    // The middle of the sheet stays at the back, so that the cut opens toward the reader.
    const around = Math.PI + ((longitude - Math.PI) * closed) / sine
    const [x, y] = [Math.cos(around), Math.sin(around)]
    const north = turned([-sine * x, -sine * y, cosine])
    return { point: add(tip, scale(-rho, north)), east: turned([-y, x, 0]), north }
  }
  /** The longitude at which the wider cone would close. The gap runs from a full turn to here. */
  const end = (TURN * sine) / closed
  return { at, end }
}

function ease(t: number) {
  const x = Math.min(1, Math.max(0, t))
  return x * x * (3 - 2 * x)
}
