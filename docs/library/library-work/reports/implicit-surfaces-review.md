# Implicit surfaces: review

**Merge.** The method is sound and the module is honest. I found two ways to get `clean: true` for a mesh that was missing something, both now fixed, and one limit of resolution that the README now states.

[Module](../../../../kit/math/implicit/README.md) · [First report](implicit-surfaces.md) · [Tests](../../../../test/kit/implicit.test.mjs)

## Attacks that worked

| Attack | What happened | Now |
| --- | --- | --- |
| Seeds on two concentric spheres 0.1 apart, spacing 0.3 | The second seed counted as covered by the first sheet and was dropped without a word. One sphere, `clean` true | The normals are compared. The seed is reported as `crowded` |
| `missed` after growing one of two close spheres | 1 of 72 points on the other sphere was called missed | All 72 are |
| One side of the cone z² = 0.0025 (x² + y²) | The normal turns by under 6° across the apex, so growth stepped over it. 1 of 13 random positions came out `clean` | The distance to a double point also limits the spacing, so growth always stops there |
| A pinhole in the region, a sixth of the spacing or smaller | Meshed shut, `clean` true. A third of the time at 0.15 spacings, almost always at 0.05, never in 19 tries at 0.25 and 0.4 | Not fixed. This is resolution, as for a tiny handle. Stated in the README |
| `project` on a sphere of radius 10⁻¹² | 4% off, because the last step is measured in absolute units | Stated in the README |

## Attacks that failed

In each case the answer was right, or wrong and reported.

- **Nearly touching sheets:** nested spheres from sin(k(r − 1)) = 0 closer than the spacing. Garbage, never clean.
- **Thin necks:** dumbbells and hyperboloids with necks down to a fortieth of the spacing. **Thin shapes:** ellipsoids flattened up to 100 times or stretched 20 times.
- **Singular sets:** steep and shallow cones at many positions, crossing planes, a flattened Whitney umbrella, a squared equation.
- **Region edge:** a sphere tangent to it, or crossing it by 0.0001 to 0.05. Rings narrower than the spacing.
- **Scaling:** equations multiplied by 10⁻¹⁶⁰ to 10¹⁰⁰ give the same mesh, and 10^±200 is refused. Coordinates scaled by 10^±8 also work.
- **Ridges:** a bend sharper than `turn` is reported. A gentler one is cut across, and `error` gives the depth.
- **Orientation:** a regular surface F = 0 is always orientable. A Möbius band made with a square root that changes branch is reported as `turned` along the branch.
- **Two problems from the README alone.** The shapes of an equilateral pentagon linkage, four equations in six unknowns, came out as a closed surface of genus 4, the known answer. The cubic x² + y² + z² − xyz = k gave a sphere and four disks at k = 3, its four nodes at k = 4, and a sphere with four holes at k = 5.

## What I changed

- The two fixes above, each with a test that failed before. The search for double points moved to `singular.ts`, because growth and the report now share it.
- On the Barth sextic at spacing 0.12 the charts, holes and counts did not change. Processor time rose by about 10%.
- I broke the code in small ways and ran twelve quick tests of the eighteen there were then. Five breakages of five passed unnoticed. One was a guard I had added myself, so I removed it. Three now fail new tests: the reach of a chart, poles in a scan, and an edge loop that no triangle shows. The fifth is listed under weaknesses. Four more, in the checks for pinched vertices, bad edges, reversed faces and untraced edges, also fail tests now. The flags behind `clean` are tested on small hand-made meshes with one defect each.
- The pentagon is now a test. The only earlier one with several equations was the flat Clifford torus.

## Does it repeat `continuation`?

Not more than it should. Both correct points with exact derivatives, but `continuation` returns a map that can be differentiated and costs several times more per point. Meshing needs about a million corrections. This module imports `dot` and `Vector` and nothing else.

## What remains weak

- `clean` cannot see features much smaller than the spacing, and nothing checks whether separate parts of a mesh cross.
- The double point search needs a single equation and an isolated nondegenerate point. Flat singular points of higher order, or with several equations, could still be stepped over.
- Around a very flat cone the finest triangles can close over the apex. `clean` is false and `atlas.stops` gives the place, but no hole lists it.
- Two close sheets with the same orientation, possible with several equations, are told apart only by steepness, as before.
- A ring of the region narrower than the spacing leaves every chart `unused` with no reason given.
- The report names a hole's double point only if the straight path to it does not cross the surface. Removing that check changes no test and none of the Barth counts, so I could not show it is needed. It is harmless, and I left it.
- A surface far from the origin fails slowly. A unit sphere a million units away took almost a minute to report `lost` everywhere.

## Final checks

All 512 tests pass in one run of the full kit suite, and `npm run check:kit` passes. No existing kit file was changed. I did not look at the two demos in a browser again, and only the Barth sextic was rerun outside the tests, for its counts.
