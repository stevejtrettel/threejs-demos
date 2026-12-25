# Light paths: review

**Merge.** The physics is right and the design holds: a path remembers which bodies it is inside, so there is no step off the surface to tune. I found eight errors, mostly at grazing angles and in the implicit search. Each is fixed in the branch with a test that failed before.

## Attacks that worked

| Attack | What happened | Now |
| --- | --- | --- |
| Skim the inside of a mirrored sphere at 10⁻⁸ or less | Light leaked out: up to a quarter of rays through a ball, three quarters through an implicit sphere | Stays in, down to 10⁻¹⁴ |
| Fly 10⁶ or more to an implicit mirror | 5 of 300 rays entered it at 10⁶, and half at 10⁷ | None, tested to 10⁸ |
| Start at a maximum of F, with a dip before the next sample | The crossing was missed, although the guide promised it | Found |
| Run exactly along a face or edge of a box | Counted as crossing. The guide says touching is not crossing | Passes by |
| Leave a box at a tiny angle, right beside an edge | `meet` could report the edge's other face. I reached this only by calling `meet` directly | Box is behind |
| Pass `reflect`, `refract` or `fresnel` a normal of length 2 | A plausible wrong answer | Throws |
| An infinite mean free path in a half-space | Points at NaN | Throws |
| Frame a drawing of rods after `update` | Its bounding box stayed at the old paths | Follows |

## Attacks that failed

- **Fresnel and Snell.** The share agrees with the sine and tangent forms within 10⁻¹⁰, both ways, for five indices from 0° to 90°. Brewster's angle is exact. On either side of the critical angle the share runs smoothly to 1.
- **Closed forms.** I derived the turning angle of a ball, 2(i − r), and its axis crossing h / sin 2(i − r). Both agree within 2 × 10⁻¹⁵ at every height. Primary and secondary rainbows for two colors agree within 10⁻⁶ degrees.
- **Rough facets.** No direction points into a mirror at roughness 0.001 to 5. The median slope and the facets seen at a slant match direct integration.
- **Clouds.** Mean free path, exponential law, and the first two moments of the scattering angle for six values of `forward`.
- **Implicit search.** 3,893 random polynomials that meet the stated condition, against a dense scan: no crossing missed. Two crossings 10⁻⁷ apart are found.
- **Sides.** Nested, overlapping and coincident balls, 300 paths of 3,000 bounces among random overlapping glass and mirrors, wedges, and rays aimed exactly into corners.
- **Scale.** The ball lens is exact for radii from 10⁻¹⁰⁰ to 10¹⁰⁰. At 10⁻²⁰⁰ the ball is missed.
- **Seeds.** Neighboring seeds are uncorrelated over 20,000 pairs.
- **Rods.** Zero length, partial growth, one path of 200,000 points, and 5,000 paths (about 150,000 points: 0.12 s to update, 2 ms to grow a frame).

I broke the code in 13 more ways. Eleven failed a test. One was harmless rounding. The other dropped the high bits of a seed, and a new test catches it.

## Two problems from the guide alone

- **Corner reflector.** 20,000 random rays all return in three bounces, antiparallel and offset as the theorem says, within 10⁻¹¹.
- **The ridge from `demos/geodesic-boards`** as a mirror in a mirrored room, 12,000 segments. With `step` 2, 14 segments cut through a hill. With 0.5 or less, none do. This is the limit the guide states, and halving the step reveals it.

## Changed

Seven fixes, three tests of things that already worked (exact deflections, nesting, seeds), and a row in `kit/README.md`. The guide now also states the limits below, that overlapping indices multiply, and that F must be continuous.

## What remains weak

1. **Rough surfaces are not reversible.** The first report said so, but the guide did not, and the size matters. In even light a mirror should look evenly bright. In the most grazing fifth of directions it is 1% too bright at roughness 0.1, 20% at 0.3 and 2.2 times at 1. Pictures of paths are fine. Do not measure brightness with it. The cure is to follow light between facets (Heitz and others, 2016).
2. **A solid cut off by its region has no far side.** Glass there does not refract light on the way out, and a cloud goes on for ever: 72 of 200 walks never ended. The guide now says to keep such bodies wholly inside. The better meaning may be the intersection of the solid with its region, but that would close open mirrors, so I left the choice to Steve.
3. A ray that starts on a face of a box and runs along it counts as inside. For a ball or a wall it counts as outside.
4. A point found from more than about 10⁴ ball radii away can shadow itself in `firstHit`. `trace` is not affected.
5. Extreme roughness is slow: 60 ms a bounce at 300.
6. The module imports vector functions from `kit/math/lie`. They belong one folder up.

## Checks

All 787 kit tests pass, nine of them new, and `npm run check:kit` passes.

All three demos were opened in headless Chrome at 1440 × 900 and 390 × 844, with every slider moved. There were no errors from the pages.

I did not check Safari or Firefox, a real phone, the light theme, or frame rates.
