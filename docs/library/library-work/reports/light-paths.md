# Light paths: report

`kit/math/rays` follows straight rays among balls, walls, boxes and implicit surfaces. `rods` in `kit/three` draws the paths. Together they are about 840 lines, with a [README](../../../../kit/math/rays/README.md), a [guide to rods](../../../../kit/three/rods.md) and three rebuilt World scenes: [two rays among mirrors](../../../../demos/ray-chaos/main.ts), [rough glass](../../../../demos/rough-glass/main.ts) and [a cloudy ball](../../../../demos/cloudy-ball/main.ts).

```ts
const scene = [
  { shape: box([-5, -5, -5], [5, 5, 5]), surface: absorb },
  { shape: ball([0, 0, 0], 2), surface: glass(1.5) },
]
const paths = Array.from({ length: 200 }, (_, k) =>
  trace(scene, ray([4, 1, 0], [-1, 0, 0]), { bounces: 50, random: seeded(k) }))
view.add(rods(paths.map(path => path.points)))
```

## Design

**No step off the surface.** World marches by safe distances, which suits scenes that explain marching and needs only a distance for each object. The price is a small push after every bounce, and rays that skim a wall run out of steps. Here `trace` remembers which bodies the ray is inside, and each shape solves for the next crossing from that side. Marching is kept as its own function, `march`.

**A surface is a function** from an arriving direction to a leaving one. I first considered data such as `{ kind: 'glass', index }`, which can be saved and sent to a worker. It becomes a materials system as soon as someone wants a surface I did not think of. With functions, a painted or partly absorbing surface is two lines.

**Physical meanings.** Index is relative to the surroundings. Roughness is the median slope of the facets (the GGX model, made for rough glass). `forward` is the mean cosine of the scattering angle (Henyey–Greenstein). World's "isotropy" had no such meaning.

**Seeds.** Path k has seed k, so paths glide when a slider moves instead of flickering.

## World's errors

Errors 11 to 17 and 20 in the [notes](../../world-worklist-notes.md) cannot occur in this design. I traced 300 paths near World's aim: 299 reached a lamp and one was still going after 500 bounces. World lost 71 of 300. The two rays separate as the worklist measured, 0.04 at the first hit and 2.1 at the fourth.

## How I know it works

| Check | Result |
| --- | --- |
| Billiard in an ellipse, 10,000 bounces, three caustics | invariant within 5 × 10⁻¹³ |
| Implicit sphere against the exact ball, 3,000 rays | 10⁻⁹ or better |
| Torus against marching by its exact distance | 10⁻⁸ or better |
| Snell both ways, 30° in glass leaves at 48.59° | 10⁻⁹ or better |
| Fresnel at 0°, at Brewster's angle, and the diffuse average 0.0918 | agree |
| Reflected share of 12 million rays at normal incidence | 3.999%, exact 4% |
| Mean length of a walk through a cloudy ball, for three media | 4V/S, within the 4% tested (Blanco and Fournier's theorem) |
| Mean free path, mean cosine, cosine law, median facet slope | within sampling error |
| Ball lens, height 10⁻⁴ | focal length within 10⁻⁶, error second order in height |
| Mirrored room with rays into its corners, 20,000 bounces | nothing leaves |

I broke the code in 20 ways. Fourteen breaks failed a test at once. Five led to new tests that catch them. The last showed that a function did nothing, so I deleted it.

A fresh subagent with only the README solved four new problems at the first attempt: the rainbow angle (42.03°), a grey integrating sphere (9.94 ± 0.13 landings, exact 10), four crossings of a torus, and a frosted slab. It found no errors. I filled the gaps it named.

I looked at all three demos on port 5225 and used their controls. That found one error, in the cloudy ball demo when its slider moved while paused. It is fixed.

All 778 kit tests pass: the 743 existing ones, unchanged, and 35 new ones. `npm run check:kit` passes.

## Left out, and limits

- Medium absorption, colored light, polarization and images.
- **A first crossing of a general formula is not promised.** Two crossings closer than `step` can be missed. For polynomials it could be guaranteed by isolating roots exactly.
- Rough surfaces redraw a facet when light would go the wrong way. This keeps all the light but is not exactly reversible.
- Growing rods to a fraction rewrites the whole instance buffer each frame. That was smooth for the few thousand rods here. I did not test more.
- The glass and cloudy scenes send the ray across the room, not away from the viewer as World does. Otherwise the ball hides the light that leaves it.
- The other six ray scenes are not rebuilt. `firstHit` covers the two phong scenes and `march` the marching one.

## What surprised me

With even scattering, nearly all the light leaves a cloudy ball close to where it entered. Light that comes out all over needs strong forward scattering, which real skin and milk have.

## Changes wanted elsewhere

- `kit/README.md` should list light paths, and `kit/three/README.md` should link to `rods.md`.
- `kit/math/lie/triple.ts` holds small vector functions that this module also uses. It belongs one folder up.

## For Steve

1. Surfaces as functions cannot be saved in an undo history. Is that acceptable?
2. Is the median slope the meaning of roughness you want on a slider?
