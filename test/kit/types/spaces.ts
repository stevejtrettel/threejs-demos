import type { Pair, Triple } from 'kit/math'
import { embedded, hyperbolic, poincare, reflectionPolygon, spherical } from 'kit/math/spaces'

// The dimension of a space decides the size of its points and of its pictures.
const plane = hyperbolic(2)
const p: Triple = plane.point([1, 2])
const flat: Pair = poincare(plane).to(p)
const globe: Triple = embedded(spherical(2)).to(p)
const turned: Triple = plane.act(plane.rotation(p, 1), p)

const space = hyperbolic(3)
const q: readonly [number, number, number, number] = space.point([1, 2, 3])
const ball: Triple = poincare(space).to(q)

// @ts-expect-error A point of the plane is not a point of space.
space.distance(p, q)
// @ts-expect-error Circles are for the plane.
void space.circle
// @ts-expect-error A point of the plane needs two numbers.
plane.point([1, 2, 3])

const { space: tiled, corners } = reflectionPolygon([2, 3, Infinity])
const corner: Triple | null = corners[0]!
tiled.circle(p, 1)

void [flat, globe, turned, ball, corner]
