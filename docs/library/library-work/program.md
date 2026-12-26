# The program and its merge rules

Kept by the coordinating chat. Started 25 December 2026.

## Branches

`library-next` holds reviewed work. `codex/rebuild` does not move until Steve has looked. Nothing is pushed. The integration folder is `.claude/worktrees/library-next`.

**A module is merged only when all of this is true:**

1. A fresh chat that did not write it has tried to break it, reviewed its code against the [shared standard](README.md), and fixed or reported what it found.
2. Its own tests pass, the original 490 kit tests pass unchanged, and `check:kit` passes, after merging and on `library-next` itself.
3. It changes no existing file except its export line. Repairs are the exception.
4. The coordinating chat has read the code and rerun one central check by its own route.

## Rounds

| Round | Chats | State |
| --- | --- | --- |
| 1 · Build | Motion, meshes (two designs), implicit surfaces, special functions, Lie groups, World worklist, stable norms, repairs | Done |
| 2 · Break | [A fresh chat](breaking.md) for motion, special functions, Lie groups, implicit surfaces and stable norms | Done, all five merged |
| 3 · Build | [The moving sheet](moving-sheet.md), [figures](figures.md), [mechanisms](mechanisms.md) | Done, all three merged |
| 4 · Build and use | [The demo page](demo-page.md), [light paths](light-paths.md), [World scenes](world-scenes.md), batch one | World batch one and light paths merged. The page goes on in round 5 |
| 5 · Rebuild and extend | The demo page with the five World scenes on it. Older mesh demos on `kit/mesh`, with eigenfunctions. Bars, slices and arrows. Lattices and elliptic functions. A reading survey of the linkage, black hole and oscillator demos | Done, all merged |
| 6 · One system | [A proposal](one-system.md) for making the parts one library, then ten new graphics made from its guide alone | Steve agreed on 26 December. Done, and tested with [ten new graphics](reports/ten-graphics.md) |

**What the program is for.** Steve, 26 December: a beautiful engine that can make all his graphics, easy for him and for agents, guided by the mathematics he uses. Old demos are evidence of what it must do. They are not a list to rebuild.

The worklist changed the order. World is held back mostly by drawing: a sheet that cannot move, graphs, and bars and slices.

**Meshes.** Steve chose the combination: one mesh that never changes for solving, saving and drawing, and edits in place on a private copy when there are many.

The app runs at most five chats at once. At eleven the Mac reached a load of 141 on ten cores, mostly from parallel test suites.

## Decided

Steve approved these on 25 December: fix the stable norm bound. Stop at a crossing of motions. Require a key to zoom a figure in an article. Simple text labels for now, TeX later. Add arctangent to the formula language with its branch cut stated. When part of a page fails, the whole page stays at its last good inputs.

A page changes as a whole: no part runs ahead of a slow calculation. Choosing among the eight looks waits for later. Undo covers sliders. The demo page already does this by default, and one line in its `history.ts` decides it. The kit has one complex number, always finite. ∞ is a separate point of the sphere.

## Merged

- `693ffb3` The corrected outer stable norm polygon and note, checked against inner areas computed from explicit matrices.
- `760d98e` Repairs to four demos and the angle operation. Read in full. The metric rechecked against differences at 4,000 points, half of them at or beside t = ±π/2, and the tiles recounted.
- `52e4f6c` The World worklist. Documents only.
- **Motion, Lie groups, complex and special functions, stable norms.** Each was attacked by a fresh chat, which fixed what it broke, and then read in full. All 648 kit tests pass together, and the nine new demos load and draw. Rechecked by other methods:
  - Motion: Carter's constant in the Kerr spacetime, conserved to 1e-8 along an orbit and a light ray. The module knows nothing of it.
  - Lie groups: every exponential against its Taylor series, to 1e-13, and the rigid body against Euler's equations, second order.
  - Special functions: Bessel functions against their integral, sums of inverse squares of zeros, and harmonics by Gauss quadrature.
  - Stable norms: traces of 348 words multiplied out in real matrices, to 1e-14, and polygons that bracket a finer one at every cutoff tried.
- **Implicit surfaces.** Reviewed and read in full. Volumes of a quartic and a torus converge to the exact values at second order. A thin genus-two surface has total curvature −4π to 0.4%, comes out clean with χ = −2 when the finest spacing allows it, and reports 21 holes when it does not. The Barth sextic demo finds all 50 finite double points.
- **The moving sheet.** `sheet` gained `update`, with exact normals for surfaces that have derivatives, from the first drawing on. Reviewed and read in full. Rechecked against the gradient of 40 random ellipsoids, and against a direct count of cells for holes that open and close.
- **Figures.** `kit/figure`. Reviewed and read in full. Rechecked against exact areas, against functions with known poles and jumps, where no line crosses a break, and for zooming that keeps the point under the pointer. With both merged, all 743 kit tests pass and the six new demos load, move and drag.
- **Mechanisms.** `kit/math/mechanisms`. Reviewed and read in full. A double pendulum of two bars was compared with the same one in angle coordinates from `kit/math/motion`: positions agree at second and fourth order, and Gaussian curvature agrees with the formula by hand to 1e-15 at 377 poses. All 200 random drags ended at the nearest reachable point. With it merged, all 787 kit tests pass.
- **World scenes, batch one.** `choreographies`, `projective-plane`, `curvature-torsion`, `torus-matrices`, `complex-exponential`. Read, run and used by the coordinating chat, which did not write them. The orbits were also checked where their pieces join: velocities agree to about 5e-6 for every orbit but 251, where they differ by 6e-4. Their [report](reports/world-one.md) ranks what the kit lacks. Its first three items are one problem, a page that holds a stage and some figures.
- **Light paths.** `kit/math/rays`, and `rods` in `kit/three`. Reviewed and read in full. For light entering a cloudy body evenly from all sides, the mean path inside must be 4V/S whatever the cloud: ten averages, in a ball and a box, for free paths from 0.1 to 100, agree within sampling error. A glass ball and the same ball as an equation send 4,000 rays the same way to 1e-14. With it merged, all 831 kit tests pass.
- **One complex number.** `kit/math/complex` now serves numbers, formulas, Möbius maps and SL(2,ℂ). [Review](reports/one-complex-review.md). The new Lie code agrees with the old to about 15 digits on 20,000 random cases, and jets of z² + i/z = w agree with Cauchy's integral.
- **Triangle meshes.** `kit/mesh`, and `meshDrawing` in `kit/three`. `ClosedSurface` is gone. [Report](reports/mesh-kit.md) · [Review](reports/mesh-kit-review.md). Rechecked on a flat disk: the decay of a Bessel mode and a harmonic function from its edge values converge at second order, and thousands of random edits keep the integral to rounding. With both merged, all 872 kit tests pass.

- **Bars, slices and arrows.** `boxes`, `disks` and `arrows`, and sums over a partition. [Review](reports/bars-and-arrows-review.md). In 3,000 directions, half of them nearly vertical, every arrow meets its tip and its head meets its shaft to rounding.
- **Lattices.** `kit/math/lattices`. [Review](reports/lattices-review.md), which repaired Abel's map. Three collinear points add to zero on 400 random curves to 15 digits, and a real period agrees with quadrature to 14.
- **The demo page.** `demos/_shared/page`, with five World scenes. [Review](reports/page-review.md). 24,000 random changes, drags, undos and impossible settings agree with a separate record of what the page should show.
- **Modes, forms and flow on meshes.** `eigenfunctions`, `harmonicForm`, `meanCurvatureStep`, and contracting and moving in `meshEdits`. [Review](reports/mesh-demos-review.md). Modes of a torus of revolution agree with a one-dimensional problem solved separately, at second order. With all four merged, 932 kit tests and 49 page tests pass.

## The cleanup

Done on `library-next` in the order of [the proposal](one-system.md). Each step passed every test, and all 105 demos that use the kit were opened in a browser and compared with pictures taken before.

- **Points.** The proposal kept `Vec3` views inside sampling for speed. Measured side by side, plain lists sample a sheet about twice as fast, so the views are gone altogether, and with them the second meaning of `Space`.
- **Results.** A run that stops at an event the author asked for is complete, because it did what was asked. `endedBy` holds the event. A geodesic problem that leaves its `bounds` is still partial, because its requested time was not reached.
- **Type checks** now find the demos that use the kit from their imports. The list kept by hand had missed eleven.
- **Figures** still do not import the mathematics, which a test forbids on purpose. They know its “no value here” error by a tag.

## After the cleanup

- **Curves and roots.** `circle`, `through`, `atUnitSpeed`, `revolve` and `root` in `kit/math`, which the ten newcomers had each written by hand.
- **Spaces, mirrors and tilings.** `kit/math/spaces`, the first of the three gaps in the proposal. [Report](reports/spaces.md). The number of tiles of each word length agrees with Steinberg's formula for nine polygons and a hyperbolic honeycomb.

## Open questions about merged code

- **Undo on the page** has two small gaps. Setting −0 where there was 0 makes an undo that shows nothing. If the reader gives a state exactly the value that a slider then resets it to, undoing the slider brings back the state's first value and not the reader's.
- **Small pieces of a mesh.** Heat and harmonic functions are solved to a tolerance relative to the whole mesh, so a piece a million times smaller than the rest can be wrong with no warning.
- **Mesh shapes.** Several demos still take their sphere and torus from `demos/ddg/mesh.ts`. The kit has no function that makes one.
- **Real spherical harmonics** leave out the Condon–Shortley sign, so degree 1 is x, y, z. The complex ones keep it.
- **The stable norm cutoff** counts from the shortest curves, so areas do not depend on the marking, but the polygon's vertices jump when the shortest curves change.
- **A solid cut off by its search region** has no far side in `implicitSolid`, so glass and clouds must lie wholly inside the region. Closing it there would fix them and also close open mirrors.
- **Rough surfaces** are not reversible and are too bright at grazing angles. Fine for drawing paths, not for measuring brightness.
