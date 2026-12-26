# Spaces, mirrors and tilings: report

26 December 2026. [`kit/math/spaces`](../../../../kit/math/spaces/README.md) has the sphere, flat space and hyperbolic space in dimensions 2 and 3, for any curvature, with mirrors, motions, five pictures and reflection groups. The demo is [Three mirrors](../../../../demos/reflection-tilings/main.ts).

## Where the design comes from

Steve had built this three times, and each version settled something.

- **`homogeneous-spaces`**: one formula for every curvature, p₀² + k|x|² = 1, so that a picture can pass from sphere to plane to hyperbolic plane. A model is separate from the geometry.
- **`coxeter-viz`**: a mirror is a covector. Its normal vector alone loses the position of a line in the flat plane. A polygon is a list of its angles in order, and is built around its inscribed circle. A pattern can be cut off by true distance instead of by word length.
- **World's collision code**: an ambient space, a model and a size at each point.

The mirror now has one formula for every curvature too. Its first number is found without dividing by k, because that division lost half the digits at k = 10⁻⁹. A test caught it.

## One thing done differently

The earlier versions found the tiles by a search that compares rounded matrices. `coxeter-viz` records this as a limitation, since rounding can split or merge tiles far out. The old `triangle-tiling` demo needed a repair for −0.

Here nothing is compared. Suppose a wall of a tile has the first tile on its far side. The neighbor across that wall is the mirror image of the tile in a mirror between the two, so its center is strictly nearer. Every tile but the first has such a wall. Let its parent be the neighbor across the first one in the list. Then visiting each tile from its parent alone finds each exactly once. Parents are nearer, so stopping at a distance loses nothing, and the margin that `coxeter-viz` needed is gone. The only question asked is on which side of a mirror a center lies, and centers are never close to one.

## Checks

| Check | Result |
| --- | --- |
| Orders of finite groups on the sphere | 24, 48, 120, 36, 800 |
| Orders of the groups of the regular solids in four dimensions | 120, 384, 1152, 14400 |
| Elements of each word length, against Steinberg's formula | Equal, for nine polygons and the honeycomb of dodecahedra with five around an edge |
| Cubes in flat space within a distance | Equal to a direct count |
| Law of cosines, inverses, reflections, at seven curvatures | 10⁻¹⁰ |
| Distances against `kit/math/lie`, and geodesics against the solver of `kit/math/motion` | 10⁻¹⁰ and 10⁻⁸ |

## Left out

- Honeycombs from their angles in dimension 3. `reflectionGroup` takes any mirrors, but the walls have to be found. `hyperbolic-polytopes` has solvers for this.
- Subgroups, cosets and convex hulls, which `coxeter-viz` has.
- Lorentzian spaces and products, which `homogeneous-spaces` has.
- The old demos `triangle-tiling` and `poincare-disk` are untouched. The new demo does what they do.
