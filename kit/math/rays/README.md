# Light paths

Straight rays that meet balls, walls, boxes and implicit surfaces, and are reflected, refracted, scattered or absorbed there. Points and directions are plain arrays `[x, y, z]`. It runs in Node and in the browser. It draws paths and is not a renderer.

```ts
import { absorb, ball, box, glass, ray, seeded, trace } from 'kit/math/rays'
import { rods } from 'kit/three'

const scene = [
  { shape: box([-5, -5, -5], [5, 5, 5]), surface: absorb }, // a room, seen from inside
  { shape: ball([0, 0, 0], 2), surface: glass(1.5) },
]
const aim = ray([4, 1, 0], [-1, 0, 0]) // from a point, in a direction of any length
const paths = Array.from({ length: 200 }, (_, k) =>
  trace(scene, aim, { bounces: 50, random: seeded(k) }),
)

paths[0]!.points // the start, then every point where the light met something
paths[0]!.end // 'absorbed', 'left' or 'bounces'
threeScene.add(
  rods(
    paths.map(path => path.points),
    { radius: 0.02 },
  ),
) // see kit/three/rods.md
```

## A path

`trace(scene, ray, { bounces, random })` follows one ray and returns

| Field        | Meaning                                                                                                                                                                 |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `points`     | The start, then every point where the light met a surface or scattered, including the one where it was absorbed.                                                        |
| `end`        | `'absorbed'` by a surface, `'left'` because nothing more was in the way, or `'bounces'` because it has `bounces` points after the start.                                |
| `absorbedBy` | The entry of `scene` that absorbed it.                                                                                                                                  |
| `direction`  | The direction of travel at the end. If the light left, `points` stops at the last thing it met. Draw the rest with `pointAt({ point: points.at(-1)!, direction }, 10)`. |

`bounces` counts every point after the start, including those where light passes through a surface or scatters inside a medium. A generous number costs nothing, since a path stops when it is absorbed or leaves.

To draw paths growing from the start, use `showFirst` from [rods](../../three/rods.md), as in [two rays among mirrors](../../../demos/ray-chaos/main.ts).

**Randomness.** `seeded(k)` is a stream of random numbers fixed by the integer k. Give each path its own seed. The picture is then the same every time, and paths move smoothly when you change the scene. If nothing in the scene is random you can leave `random` out. If something is, leaving it out throws.

## Bodies

A body is `{ shape, surface }`, with an optional `medium`. Add any other fields you like, such as a name or a color, and read them from `absorbedBy`.

| Shape                                |                                                                                 |
| ------------------------------------ | ------------------------------------------------------------------------------- |
| `ball(center, radius)`               |                                                                                 |
| `wall(point, normal)`                | A plane. The normal points to the open side, and everything behind it is solid. |
| `box(low, high)`                     | Between two opposite corners.                                                   |
| `implicitSolid(F, { within, step })` | Where a kit [formula](../functions/README.md) is negative. See below.           |

| Surface                       | What light does there                                                                                                                                                       |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mirror(roughness = 0)`       | Is reflected.                                                                                                                                                               |
| `glass(index, roughness = 0)` | Is reflected or refracted by chance. The index is relative to the surroundings, so a bubble in water is `glass(1 / 1.33)`. Where two bodies overlap their indices multiply. |
| `matte`                       | Leaves in a random direction by Lambert's cosine law.                                                                                                                       |
| `clear`                       | Goes straight through.                                                                                                                                                      |
| `absorb`                      | Stops.                                                                                                                                                                      |

**Roughness** is the median slope of the tiny facets that make up a surface. At 0.1, half of them are tilted by less than 5.7°. Reflection and refraction are exact at each facet. When a facet would send light the wrong way through the surface, another is drawn in its place. This keeps all the light, but it only approximates light bouncing between facets, and it is not reversible: too much light leaves at grazing angles. A mirror in even light should look evenly bright. In the most grazing fifth of directions, by projected area, it is 1% too bright at roughness 0.1, 20% at 0.3 and more than twice too bright at 1.

A surface is a function, so you can write your own. It returns the new direction, or `undefined` to absorb. The `normal` is on the side the light came from, so a direction with a negative component along it goes through. Here a painted ball is shiny one time in ten and otherwise matte:

```ts
import { matte, mirror, type SurfaceLaw } from 'kit/math/rays'

const paint: SurfaceLaw = (arrival, random) =>
  (random() < 0.1 ? mirror(0.05) : matte)(arrival, random)

const grey: SurfaceLaw = (arrival, random) => (random() < 0.1 ? undefined : matte(arrival, random)) // absorbs a tenth
```

An `arrival` has `point`, `direction`, `normal` and `entering`, which says whether the light comes from outside the body. The law is called once for each arrival, in order, so it may count them. To follow one chosen path through a raindrop, refract on the first arrival, reflect on the second and refract on the third, with the functions [below](#one-ray-at-a-time).

**A cloudy medium** scatters light inside a body:

```ts
import { clear } from 'kit/math/rays'

const wax = {
  shape: ball([0, 0, 0], 2),
  surface: clear,
  medium: { meanFreePath: 0.2, forward: 0.8 },
}
```

`meanFreePath` is the average distance between scatterings, with exponential steps. `forward` is the average cosine of the angle turned: 0 is the same in all directions, and 0.9 barely turns. Without a `medium` the inside is empty. Where media overlap, light scatters in both, so the rates 1/`meanFreePath` add.

## Surfaces given by a formula

```ts
import { scalar, space } from 'kit/math/functions'
import { implicitSolid } from 'kit/math/rays'

const xyz = space('position', 3)
const F = scalar(xyz, (x, y, z) => x.div(2).square().add(y.square()).add(z.square()).sub(1))
const ellipsoid = implicitSolid(F, { within: ball([0, 0, 0], 3), step: 0.5 })
```

`within` is a ball or box to search in. The surface is cut off outside it. If the solid reaches the edge of the region it has no surface there, and light passes unnoticed. That suits an open mirror. **Glass and cloudy bodies must lie wholly within the region**, or light leaves without being refracted and a medium goes on for ever.

**A first crossing is not always promised.** The search samples F and its derivative every `step` along the ray. It is right if F turns, from rising to falling or back, at most once between neighboring samples. Two crossings closer than that can be missed. A polynomial of degree n turns at most n − 1 times along a line, so for a quadric any step will do. For anything else, halve the step and compare. F must be continuous, since a jump through a pole looks like a crossing. A crossing where the gradient is zero has no normal and throws. Rounding can hide this, so do not aim at a singular point.

## One ray at a time

`shape.meet(ray)` gives the first crossing as `{ distance, normal, entering }`, or `undefined`. The normal points out of the solid. A ray that only touches a surface does not cross it. A ray that starts on a surface does not meet it there. On means within about 10⁻¹² of the size of the coordinates, so a point found from very far away may count as just inside.

`firstHit(bodies, ray)` finds the first of several and adds `body` and `point`. A lamp at q lights the point p if nothing is met before q:

```ts
import { firstHit, ray, type Body } from 'kit/math/rays'
import type { Triple } from 'kit/math'

function lit(bodies: Body[], p: Triple, q: Triple) {
  const toLamp: Triple = [q[0] - p[0], q[1] - p[1], q[2] - p[2]]
  const hit = firstHit(bodies, ray(p, toLamp))
  return !hit || hit.distance > Math.hypot(...toLamp)
}
```

Leave the lamp itself out of `bodies`.

The laws are also functions of unit vectors, and throw for any other length. The normal may point either way.

- `reflect(d, n)` is d − 2(d·n)n.
- `refract(d, n, from, to)` is Snell's law between two refractive indices, or `undefined` when all the light is reflected.
- `fresnel(d, n, from, to)` is the reflected share for unpolarized light, exact and not Schlick's approximation.

`diffuse(n, random)`, `facet(d, n, roughness, random)` and `scatter(d, forward, random)` are the random choices behind the surfaces and media. For these, n is on the side the light comes from.

## Marching by a distance

A ray may always advance by its distance to the nearest object. `march` does this and keeps every step, for pictures of the idea.

```ts
import { march } from 'kit/math/rays'

const planet = ball([0, 0, 0], 1),
  moon = ball([3, 0, 0], 0.3)
const { steps, end } = march(
  p => Math.min(planet.distance(p), moon.distance(p)),
  ray([-5, 0.9, 0], [1, 0, 0]),
  { reach: 20 },
)
steps[0] // { point, radius }, an empty ball about each point visited
end // 'met', 'left' or 'tooManySteps'
```

Balls, walls and boxes have a `distance(p)`, negative inside. From inside a room use `-room.distance(p)`. A ray that skims a surface can run out of steps, which is why `trace` does not march.

## How a path stays on the right side

After a bounce, rounding leaves the point slightly inside or outside the surface. The usual cure is to move it off by a small amount, and that fails at grazing angles and in corners. Here `trace` remembers which bodies the ray is inside and asks each shape for its next crossing from that side. No distance needs tuning, and light does not leak out through the corner of a room.

If two surfaces coincide, the one listed first acts first.

## Accuracy

A billiard in an ellipse has a caustic, and the quantity that fixes it changed by less than 10⁻¹⁰ in ten thousand bounces. Paths among curved mirrors are chaotic. Each ball multiplies rounding errors, so after a few dozen of them a path is typical but not the true one from that start.

## See it working

[Two rays among mirrors](../../../demos/ray-chaos/model.ts) · [Rough glass](../../../demos/rough-glass/model.ts) · [A cloudy ball](../../../demos/cloudy-ball/model.ts) · [tests](../../../test/kit/rays.test.mjs) · [drawing the rods](../../three/rods.md)
