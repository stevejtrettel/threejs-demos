# World worklist

**Draft for Steve, 25 December 2026.** [Notes for rebuilding each scene](world-worklist-notes.md) · [How this was checked](library-work/reports/world-worklist.md) · [What to pull into the kit next](next-extractions.md)

World has **146 scenes**. All were read. Forty-three are copies, variants of another scene, or already rebuilt on the kit. That leaves **103 to build**.

| Status | Scenes | Meaning |
| --- | ---: | --- |
| **Ready** | 44 | The kit can do it now |
| **Close** | 52 | One named piece is missing |
| **Later** | 7 | Two or more pieces are missing |
| **Skip** | 43 | A copy, a variant, an unfinished stub, or already on the kit |

**Build the moving sheet next.** It completes 17 scenes alone and is needed by 5 more. It belongs to nobody's current task. With graph figures, light paths, and bars and slices after it, 88 of the 103 can be built.

## The missing pieces, ranked

"Finishes" counts scenes where this is the only thing missing. "Also needed by" counts scenes that need something else too. "Would help" counts scenes it would improve but does not block.

### Drawing

| | Piece | Finishes | Also needed by | Would help | Who has it |
| ---: | --- | ---: | ---: | ---: | --- |
| 1 | **Moving sheet.** Give `sheet` an `update(surface)`, as `tube` has: same buffers and material, new positions and correct normals | 17 | 5 | 10 | Nobody |
| 2 | **Graph figure.** Axes, a graph with breaks, a filled area, points to drag, a line at the current x | 11 | 0 | 14 | The figures chat, next round. Started from the overnight flat figure study |
| 3 | **Bars and slices.** Boxes, disks or slabs standing on a partition, with the count changed by a slider, colored by sign | 6 | 1 | 5 | Nobody |
| 4 | **Arrow field.** Many arrows from one rule, in the plane or in space, with a choice of true or equal lengths | 5 | 0 | 4 | Nobody |
| 5 | **Lit field.** A lit surface colored by a computed number | 1 | 0 | 11 | Meshes, in both designs |
| 6 | **Point cloud.** Many points with size and color | 1 | 1 | 0 | Nobody |
| 7 | **Many curves.** Hundreds of trails updated together | 1 | 0 | 9 | Part is in `kit/three/trails.ts` |
| | **Typed formula.** The viewer types f(x, y) | 0 | 0 | 31 | Nobody |
| | **Labels** in space | 0 | 0 | 6 | Nobody |

### Mathematics

| | Piece | Finishes | Also needed by | Would help | Who has it |
| ---: | --- | ---: | ---: | ---: | --- |
| 1 | **Light paths.** A ray meets balls and walls, then reflects, refracts or scatters | 9 | 0 | 0 | Nobody |
| 2 | **Special functions.** Bessel functions and their zeros, spherical harmonics, hydrogen | 0 | 3 | 0 | Special functions |
| 3 | **Spring networks.** Masses joined by springs, with pinned points and damping | 1 | 2 | 2 | Nobody |
| 4 | **Simulation on the GPU** | 0 | 3 | 2 | Item 5 of [next extractions](next-extractions.md#5-fields-on-the-gpu) |
| | **Integrals** with a reported error | 0 | 0 | 14 | Nobody |
| | **Lie groups** | 0 | 0 | 7 | Lie groups |
| | **Complex numbers** | 0 | 0 | 6 | Special functions |
| | **Spacetimes, metrics and Hamiltonians** in any dimension | 0 | 0 | 7 | Motion |
| | **Eigenvalues**, 3 · **color science**, 4 · **implicit surfaces**, 1 | 0 | 0 | 8 | Implicit surfaces has the last |

### How to read the ranking

- **A moving sheet matters more than any new mathematics here.** World moved surfaces in the shader, so a drum, an unrolling cylinder, a map of the earth and a rotating torus in the 3-sphere were all easy. The kit's `sheet` samples once. Until it can move, a demo must build a new sheet every frame, or write the surface a second time as shader code.
- **The three special function scenes also need the moving sheet.** Special functions alone finish none of them.
- **Light paths finish nine scenes but only about four ideas:** marching by safe distances, mirrors, shadows, and scattering inside a ball. Bars and slices finish fewer scenes and more ideas.
- **Motion, Lie groups, complex numbers and implicit surfaces unlock no World scene by themselves.** A black hole ray is a few lines for `Dop853`, and it is already accurate. Those modules make scenes shorter and safer, and reach beyond World.
- **Integrals block nothing.** `record` on y′ = f gives the area function, to 7 × 10⁻¹² on World's own example. A short function for it would still help 14 scenes.
- **No scene needs a typed formula to make its point,** but it is the wish that comes up most often. It is what lets a student try their own example.

### What each step buys

| After building | New scenes | Total of 103 |
| --- | ---: | ---: |
| Nothing | | 44 |
| Moving sheet | 17 | 61 |
| Graph figure | 11 | 72 |
| Light paths | 9 | 81 |
| Bars and slices | 7 | 88 |
| Arrow field | 5 | 93 |
| Special functions | 3 | 96 |
| Spring networks, GPU simulation, points, lit field, many curves | 7 | 103 |

## The twenty to rebuild first

### Now

1. **`dynam-sys/choreography/example`.** 345 periodic orbits where three equal masses follow one curve. The kit's solver closes 334 of them to 10⁻⁴ at tolerance 10⁻¹³. The other eleven miss by up to 0.06. One picker gives a whole atlas.
2. **`topology/boysSurface`.** The projective plane in space, seen as a disk and a Möbius strip by one sliding cut.
3. **`geometry/curvature-torsion`.** Two functions of arc length determine a space curve. World reverses the torsion on half of it. The kit version matches an exact helix to 10⁻¹².
4. **`topology/morseFunctionPlotter`.** Raise a plane through a torus and the part below changes shape at four heights. It uses the kit's exact cuts and contours. Take in `vcalc/levelSetSlice`.
5. **`maps/torusMCG`.** Iterate a shear or a hyperbolic matrix. One stretches a pattern steadily and the other exponentially. Take in the free matrix from `torus-mcg-custom`.
6. **`blackhole/bh4`.** A cylinder of parallel light focused behind a black hole, or swallowed. Take in the sheet from `bh3` and the point source from `schwarzschild-geodesics`.
7. **`blackhole/mpbh-binary`.** One ray among several charged black holes in balance. With the holes as data, five World scenes become one.
8. **`topology/kleinBottle`.** Two Möbius strips glued along their edges. Draw it beside `kleinBottleFig8` with one shared slider.
9. **`woodcut-orig/waves`.** A corrugated sheet is flat, so parallel geodesics stay parallel. Set it against `eggcarton`, where they focus. World never says this.
10. **`dynam-sys/hyperbolic-spring`.** A spring moving through the hyperbolic plane is pulled apart, because its ends try to follow diverging geodesics.
11. **`complex/cExp`.** Multiplying by 1 + z/N again and again walks along a spiral to e^z. Put the partial sums from `powerSeries` on the same page.

### Once a sheet can move

12. **`topology/sudaneseMobius`.** A Möbius strip whose edge is a round circle. More half twists give edges that are torus knots.
13. **`topology/solitar`.** The surface at the heart of a torus knot complement, for any p and q.
14. **`pde/eigenfunctionsTorus`.** The vibrations of the flat torus, in the 3-sphere where it really is flat.
15. **`maps/mercatorMap`.** Unroll the earth onto a cylinder. One height function preserves angles, another preserves area. Take in `archimedesMap` and `equirectangularMap`.
16. **`pde/eigenfunctionsSphere`.** Spherical harmonics as vibrations and as shapes. Also needs special functions. `eigenfunctionsDisk` follows at once.
17. **`geometry/sphereAndCylinder2`.** Archimedes: close the hole in a cylinder ring by ring, keep every ring's area, and it becomes a sphere. Also needs bars and slices.

### Once one other piece exists

18. **`compute/surfaceCurvature`**, with a lit field. Color any surface by its curvature, from exact derivatives.
19. **`compute/pentagramMap`**, with a point cloud. A map of four-dimensional space keeps two quantities fixed, so an orbit fills a torus. **A question for Steve:** which polygons do the four coordinates describe? The code does not say.
20. **`raytrace/single-pixel-two-paths`**, with light paths. Two rays an eighth of a degree apart separate after a few bounces off curved mirrors.

## What World did well

**1. One number decides every way of cutting a surface.** The Klein bottle has four cuts. Each is a number at every point, compared with one slider. The dark edge comes from the same number. [`topology/kleinBottle/src/KleinBottle.js:57`]

```glsl
//slice by the mobius strip direction
if(sliceType==1 || sliceType==2){
    return 2.*abs(uv.x-0.5);
}
//by parameter (sweepout)
else if(sliceType==3){
    return mod(1.25-uv.y,1.);
}
```

**2. The theorem is in the picture.** In the Fubini scene each slab's height is divided by its thickness, so boxes, slabs and the final block have equal volumes. The viewer sees the volume being conserved. [`code/items/vector-calculus/IteratedIntegral.js:35`]

```js
//so its not as "tall"
return val/this.thickness;
```

**3. One surface, several laws of motion.** Geodesics, gravity, steepest descent and descent with momentum share a surface, a ball and a trail. The nine scenes in that folder are built from it. [`code/items/geodesic-program/surface/Surface.js:365`]

```js
this.integrator = [
    geodesicIntegrator,
    gravityIntegrator,
    gradientIntegrator,
    gradientMomentumIntegrator
];
```

The habit behind all three: **a scene is a short piece of mathematics handed to something that already knows how to draw it.** A new flow, surface or set of black holes was one small file. That is worth protecting in the kit.

## Errors to avoid copying

These matter most. The [notes](world-worklist-notes.md#errors-by-area) list the rest, with how each was found.

### Shared by many scenes

| Where | What is wrong |
| --- | --- |
| `code/compute/cpu/SymplecticIntegrator.js:34` | **Only first order.** The coefficients are third order, but velocity moves before position. Halving the step halves the error. The cube rosette was tuned to this and does not close under an accurate solver |
| `code/items/geodesic-program/surface/Surface.js:232` | **Normalizing gives the wrong length.** The vector is changed before the dot product. On the plane z = u a "unit" vector has speed 0.71 |
| `code/items/geodesic-program/surface/Surface.js:259` | **Reflection at the edge loses energy.** It divides by the squared length of the tangent, where it needs the length |
| `code/items/misc/BlackHole.js:31` | **Mass is ignored.** The factor 3/2 should be 3M. Every scene uses M = 1/2, where they agree |
| `code/shaders/geometry/projectR4.js:23` | **Not the inverse of stereographic projection.** A round trip gives p/∣p∣². The last coordinate should be 1 − r² |
| `code/compute/cpu/RungeKutta.js:47` | **Trails collapse to a point.** Each step returns the same object, so every point of the trail is the newest one |
| `code/compute/gpu/ComputeSystem.js:125` | **Spring simulations read old data.** They behave as if every mass were doubled. Found by copying the steps into Node, not on a GPU |
| `code/compute/parametric/ParametricCurve.js:9` | **The normal is not perpendicular to the curve** unless the speed is constant |

### In one scene

| Where | What is wrong |
| --- | --- |
| `worlds/geometry/curvature-torsion/src/SpaceCurve.js:120` | Torsion has the wrong sign on the backward half |
| `worlds/dynam-sys/hyperbolic-spring-damped/src/DampedSpring.js:60` | h′ appears where h′² belongs |
| `worlds/calculus/diskRiemannSumPlotter/src/DiskRiemannSumPlotter.js:45` | Disk area is (3.14/2)r², half of the truth |
| `code/items/calculus/Graph2DIntegral.js:75` | The running integral is one step ahead, so the secant slope in `ftcPlotter` tends to 0.461 and not f(5) = 0.476 |
| `code/shaders/math/bessel.js:28` | At least 16 of the 110 modes on the drum's sliders use a wrong zero, so the rim moves |
| `worlds/pde/eigenfunctionsTorus/src/torusSetup.js:103` | The frequency ignores the two radii. The cylinder and rectangle ignore their sizes too |
| `worlds/pde/hydrogen2DSlice/src/hydrogenSetup.js:75` | Energy is n, where it should be −1/(2n²) |
| `worlds/maps/torusMCG/src/TorusMCG.js:25` | The Dehn twist is two twists |
| `code/items/maps/Equirectangular.js:92` | The earth is drawn mirrored |
| `worlds/dynam-sys/2-body/coOrbit/params.js:17` | The two bodies move faster than escape speed and never orbit |

**Scenes that cannot load:** `topology/cuttingTorus` and `vcalc/iteratedIntegralPlotter` import things that are not there. The folders `cuttingTorus` and `cuttingCylinder` have each other's contents.

**Two warnings about the kit.** `geodesic` refuses a launch exactly along the edge of its rectangle, so space stripes between the corners. `tube` refuses repeated points, which occur in `cExp` and `powerSeries`.

## Every scene

"Skip" says what to use instead. A demo counts as a replacement only if it already imports the kit. Renderer, camera, sliders and clock are needed by all scenes and are not counted.

### blackhole (12): 4 ready, 8 skip

| Scene | Status | The point | Mathematics | Draws | Change or grab | Kit functions, or what is missing |
| --- | --- | --- | --- | --- | --- | --- |
| `bh2` | Skip | A flat sheet of parallel light rays passing just outside the critical distance bends almost once around a black hole and spreads out. | Null geodesics of the Schwarzschild metric, written in space as x'' = -3M L^2 x/r^5 | Black horizon sphere, glass photon sphere, 41 gold tubes | Two sliders: approach (distance from the hole) and spread | See blackhole/bh3 (same program, launch line shifted) |
| `bh3` | Ready | Parallel rays launched near the critical distance wind around the photon sphere, and tiny changes of launch decide between capture and escape. | Null geodesics of the Schwarzschild metric, written in space as x'' = -3M L^2 x/r^5 | Black horizon sphere, glass photon sphere at 3M, 21 tubes thinning away from the middle ray | Two sliders: approach (distance from the hole) and spread | `Dop853`, `record`, `curve`, `tube`, `solve` |
| `bh4` | Ready | A hollow cylinder of parallel light aimed at a black hole is focused to a point behind it, or swallowed if the cylinder is too narrow. | Null geodesics of the Schwarzschild metric, written in space as x'' = -3M L^2 x/r^5 | Black horizon sphere, glass photon sphere, 41 thin tubes arranged in a ring | One slider: radius of the cylinder, 0 to 5 (hole of mass 1/2) | `Dop853`, `record`, `curve`, `tube`, `solve` |
| `bh5` | Skip | Rays launched along one line from slightly different starting points, all near critical, separate after circling the hole. | Null geodesics of the Schwarzschild metric, written in space as x'' = -3M L^2 x/r^5 | Black horizon sphere, glass photon sphere, 21 tubes in one plane | Two sliders: approach and spread | See blackhole/bh3 (same program, other launch points) |
| `bh6` | Skip | A sheet of 41 rays passing a little outside the critical distance bends around the hole and fans out. | Null geodesics of the Schwarzschild metric, written in space as x'' = -3M L^2 x/r^5 | Black horizon sphere, glass photon sphere, 41 tubes | Two sliders appear but do nothing | See blackhole/bh3 (same program, fixed launch line) |
| `emdbh-planar` | Ready | A light ray near three charged black holes with a dilaton field, whose coupling can be varied from the Kaluza-Klein case. | Hamiltonian form of null geodesics: x'' = (1/2) grad U^alpha, ∣x'∣^2 = U^alpha, alpha = 4/(1+a^2) | Three small black spheres and one white tube | One slider: alpha from 1 to 2.5 | `Dop853`, `record`, `curve`, `tube`, `solve` |
| `mpbh-binary` | Ready | A light ray threads between two extremal charged black holes held in balance, and its path changes wildly as the launch direction turns. | Null geodesics of the Majumdar-Papapetrou metric, i.e. geodesics of U^4 times the Euclidean metric in space, U = 1 + sum m_i/r_i | A red and a green sphere at the holes, one long white tube recomputed as the direction oscillates | Sliders for starting point and two launch components, a switch for the animation | `Dop853`, `record`, `curve`, `tube`, `solve` |
| `mpbh-colinear` | Skip | Sixty-one small extremal holes in a row act like a charged rod and deflect or capture a light ray. | Null geodesics of the Majumdar-Papapetrou metric, i.e. geodesics of U^4 times the Euclidean metric in space, U = 1 + sum m_i/r_i | A row of 61 black beads and one white tube | Sliders for starting distance and three launch components (two of them miswired) | See blackhole/mpbh-binary with another list of holes |
| `mpbh-cube-rosette` | Skip | Among eight equal holes at the corners of a cube, a chosen light ray in the middle plane appears to close up into a rosette. | Null geodesics of the Majumdar-Papapetrou metric, i.e. geodesics of U^4 times the Euclidean metric in space, U = 1 + sum m_i/r_i | Eight black beads and one white tube | One slider: vertical launch component | See blackhole/mpbh-binary with another list of holes |
| `mpbh-octahedron` | Skip | A light ray wanders among six holes at the vertices of an octahedron and is extremely sensitive to its launch. | Null geodesics of the Majumdar-Papapetrou metric, i.e. geodesics of U^4 times the Euclidean metric in space, U = 1 + sum m_i/r_i | Six coloured beads and one white tube, camera circling | A slider that is overwritten on every frame, so in effect orbit camera only | See blackhole/mpbh-binary with another list of holes |
| `mpbh-planar` | Skip | A light ray in the plane of three extremal holes scatters or is captured according to its launch direction. | Null geodesics of the Majumdar-Papapetrou metric, i.e. geodesics of U^4 times the Euclidean metric in space, U = 1 + sum m_i/r_i | Three black beads and one white tube | One slider: vertical launch component | See blackhole/mpbh-binary with another list of holes |
| `schwarzschild-geodesics` | Skip | Light sent from one point in three cones around a black hole is bent back to the axis behind it. | Null geodesics of the Schwarzschild metric, written in space as x'' = -3M L^2 x/r^5 | Black horizon sphere, glass photon sphere, three rings of tubes | Orbit camera only | See blackhole/bh4 (same program; launch from a point instead of a parallel beam) |

### calculus (11): 10 close, 1 skip

| Scene | Status | The point | Mathematics | Draws | Change or grab | Kit functions, or what is missing |
| --- | --- | --- | --- | --- | --- | --- |
| `DiskAndWasherPlotter` | Close | The volume swept by turning the region between two graphs about a horizontal axis is the integral of washer areas, proportional to R(x)²−r(x)². | Surfaces of revolution; the integrand (f−a)²−(g−a)² | The region, two translucent surfaces of revolution, one washer, and behind them the filled graph of the integrand with a marker at the slice | Slice position; sweep angle 0 to 6.29; height of the axis; both formulas; domain; a, b, c; hide region or curves | **Needs graph figure.** Has `surface`, `sheet`, `curve`, `tube` |
| `areaFunctionPlotter` | Close | The signed area under a graph from a fixed left end to x is itself a function of x, whose graph is drawn in front. | The integral from xMin to x of f, by a running sum | Graph of f with 1000 thin bars from xMin to x; in front, the graph of the area function with a yellow bar of height equal to the area | x; formula; domain; a, b, c | **Needs graph figure.** Has `curve`, `tube`, `Dop853`, `record` |
| `cylinderShellPlotter` | Close | The volume swept by turning a region about a vertical axis is the integral of shell areas, proportional to radius times height. | Surfaces of revolution; the integrand (x−a)(f(x)−g(x)) | The region, two translucent surfaces of revolution, one cylindrical shell, and behind them the filled graph of the integrand with a marker | Sweep angle; hide region or curves; domain; a, b, c. The slice, formula and axis controls exist but throw errors | **Needs graph figure.** Has `surface`, `sheet`, `curve`, `tube` |
| `diskRiemannSumPlotter` | Close | A solid of revolution is approximated by thin disks; each disk corresponds to one bar in a Riemann sum for the cross-sectional area. | Midpoint Riemann sum of πf(x)² | A row of disks along the axis with the curve; behind, bars and a graph for half the cross-sectional area | Number of disks, 1 to 500; formula; domain; a, b, c; hide curve, disks or bars | **Needs bars and slices.** Has `curve`, `tube` |
| `ftcPlotter` | Close | The secant slope of the area function over [x, x+h] is the strip of area divided by h, and tends to f(x) as h shrinks. | Area function by a running sum; difference quotient of it | Graph of f with the strip of area over [x, x+h]; in front, the graph of the area function with two vertical bars and the secant line through their tops | x; h from 0.001 to 5; formula; domain; a, b, c | **Needs graph figure.** Has `curve`, `tube`, `Dop853`, `record` |
| `monteCarloAnimation` | Close | Sample f at random points; the average height times the width of the interval estimates the integral. The code draws samples but never computes the estimate. | Uniform random sampling; sample mean and its error | Graph of f and one new random vertical rod per frame, green above the axis and red below | Reset button only | **Needs graph figure.** Has `curve`, `tube` |
| `newtonMethodPlotter` | Close | Newton's method follows the tangent line at the current guess to the axis and repeats; moving the first guess shows how sensitive the result is. | x − f(x)/f′(x), two steps | Graph of f on a board with axes; for each step a vertical rod to the curve and a rod along the tangent down to the axis | Starting point; formula; a, b, c; thickness of the curve | **Needs graph figure.** Has `jet`, `curve`, `tube` |
| `riemannSumAnimation` | Skip | The midpoint Riemann sum fills the region under a graph as the number of bars grows steadily. | Midpoint Riemann sum | Bars and the curve, with ten bars added per second | Reset; hide curve; formula; domain | See calculus/riemannSumPlotter: the same class with the bar count driven by the clock |
| `riemannSumPlotter` | Close | Signed area under a graph as a midpoint sum of bars; a running block shows the partial sum up to a chosen bar. | Midpoint Riemann sum and its partial sums | Bars, green above and red below, with the curve; optionally a block whose height is the partial sum | Number of bars, 1 to 1000; how far the running sum has gone; formula, which may depend on time; domain; a, b, c | **Needs bars and slices.** Has `curve`, `tube` |
| `riemannSumSequencePlotter` | Close | Riemann sums with more and more bars, standing one behind another, converge to the region under the graph. | Midpoint sums with bar counts growing geometrically from 1 to 1000 | 100 thin slabs of bars side by side, so the staircase smooths into a surface from one end to the other | Number of sums shown; formula, which may depend on time; a, b, c | **Needs bars and slices.**  |
| `secantLinePlotter` | Close | The secant line through two points of a graph turns into the tangent line as the points come together. | Difference quotient and derivative | Graph of cos 3x + cos x on a board with axes, secant with its rise and run, two balls, and the tangent line | x; h from 0.01 to 2; show or hide secant and tangent | **Needs graph figure.** Has `formula`, `jet`, `curve`, `tube` |

### colorvision (6): 1 ready, 3 close, 2 skip

| Scene | Status | The point | Mathematics | Draws | Change or grab | Kit functions, or what is missing |
| --- | --- | --- | --- | --- | --- | --- |
| `dichromat` | Skip | With two kinds of cone, a whole spectrum is reduced to two numbers. | Two integrals of spectrum times response | A spectrum as 1000 colored bars; for each cone a bar graph of its response, the product with the spectrum, and one box whose height is the integral | Orbit camera only | See colorvision/manvsdog, which shows the same two cones beside the three human ones |
| `lightWave` | Ready | A light wave is an electric and a magnetic wave at right angles, in step, moving along the third direction. | A sine wave with chosen frequency and amplitude | Two sine ribbons in perpendicular planes, colored by frequency | Orbit camera only (two sliders are shown but overwritten each frame) | `curve`, `tube` |
| `manvsdog` | Close | The eye turns a spectrum into a few integrals, so a dog with two cone types cannot tell apart some lights that we can. | Five integrals of spectrum times response; a linear map from functions to R3 or R2 | A spectrum as 1000 colored bars; for each cone a bar graph of its response, the product with the spectrum, and one box whose height is the integral; three human cones in front, two dog cones behind | Orbit camera only | **Needs bars and slices.** Has `samplePath`, `svgPath` |
| `monochromat` | Close | A single cone reports one number, the area under spectrum times response, however the light is made up. | One integral as a midpoint sum | The spectrum, the response curve, their product and one box for the total | Number of bars N from 1 to 1000 | **Needs bars and slices.** Has `samplePath`, `svgPath` |
| `spectrumDecomposition` | Close | Light is a mixture of pure waves, and its spectrum gives the strength of each one. | An amplitude for each frequency | One electromagnetic wave whose frequency sweeps back and forth, and a rod on two axes whose height is that amplitude | Nothing; it plays by itself | **Needs graph figure.** Has `curve`, `tube` |
| `trichromat` | Skip | With three kinds of cone, a pure color sweeping through the spectrum gives a moving point in three-dimensional space. | Three integrals of a narrow band times response | A spectrum as 1000 colored bars; for each cone a bar graph of its response, the product with the spectrum, and one box whose height is the integral | Orbit camera only | See colorvision/manvsdog, which has the same three cones; only the spectrum differs |

### complex (4): 4 ready

| Scene | Status | The point | Mathematics | Draws | Change or grab | Kit functions, or what is missing |
| --- | --- | --- | --- | --- | --- | --- |
| `cExp` | Ready | Multiplying by 1 + z/N again and again walks along a polygonal spiral that approaches e^z. | Powers of 1 + z/N, complex multiplication | A chain of 29 rods, 30 spokes to the origin and a green rod for z | z by two sliders, or let it run up and down the imaginary axis; N is fixed at 30 | `samplePath`, `svgPath` |
| `complexSpiral` | Ready | Along e^((a+bi)s) the velocity is the position times a + bi, and the height of the spiral is a growing or fading oscillation. | Complex exponential, its derivative, real and imaginary parts | A spiral with position and velocity arrows and components, and behind it the graph of the imaginary part with its tangent line | a, b, the point s, or let it move | `curve`, `tube`, `formula`, `linearize` |
| `modulusPlot` | Ready | The graph of ∣f(z)∣ over the complex plane shows zeros as pits and poles as spikes. | ∣sin z∣, ∣tan z∣, ∣e^z∣, ∣1/(z^2-1)∣ | A lit surface with grid lines, colored by height with level lines | Choose one of four functions | `surface`, `sheet`, `gridInk` |
| `powerSeries` | Ready | The partial sums of the series for e^(iy) make a polygonal path that curls up and lands on the unit circle. | Partial sums of z^n / n! | A chain of 29 rods and the unit circle | z by two sliders, or let it move along the imaginary axis from 0 to 2 pi | `samplePath`, `svgPath`, `curve`, `tube` |

### compute (7): 2 close, 3 later, 2 skip

| Scene | Status | The point | Mathematics | Draws | Change or grab | Kit functions, or what is missing |
| --- | --- | --- | --- | --- | --- | --- |
| `Attractors/lorenzAttractor` | Skip | A million points released near the origin are drawn onto the Lorenz attractor. | Lorenz equations, fixed-step fourth-order Runge-Kutta on the GPU | About a million faint additive points | Sigma, beta, rho, reset | See demos/lorenz, which imports the kit and has points, density, spheres and trails |
| `Attractors/sprottAttractor` | Later | Two million points are drawn onto a strange attractor of a quadratic flow found by Sprott. | x' = y + Axy + xz, y' = 1 - Bx^2 + yz, z' = x - x^2 - y^2, on the GPU | About two million faint additive points | A and B offsets, reset | **Needs GPU simulation and point cloud.**  |
| `pentagramMap` | Close | Iterating a birational map of four-dimensional space keeps two quantities fixed, so a tiny cloud spreads over a torus-like surface. | A map T of (a,b,c,d) with two commuting invariants F1, F2; the orbit in R^4 is rotated and projected to R^3 | About four million additive points, coloured by the fourth coordinate | Starting point (four sliders), three rotations of R^4, point size, reset | **Needs point cloud.**  |
| `springCube` | Later | A soft cube of 4096 masses joined by springs is thrown, hits the floor and wobbles. | Masses on a grid joined to near and second neighbours along edges and diagonals, with damping and gravity, bouncing on a plane | 4096 plain white balls and a plane | Reset button | **Needs spring networks and GPU simulation.**  |
| `springGrid` | Skip | A cloth of 8192 masses hangs from three points of one edge. | Masses on a grid joined to near and second neighbours along edges and diagonals, with damping and gravity | 8192 plain white balls | Orbit camera only | See compute/springSurface (same system, drawn as a surface; only stiffness, spacing, damping and time step differ) |
| `springSurface` | Later | A cloth held at three points of one edge falls and drapes, coloured by the force on each point. | Masses on a grid joined to near and second neighbours along edges and diagonals, with damping and gravity, 128 by 64 | A lit surface with colour and contour lines from the net force | Orbit camera only | **Needs spring networks and GPU simulation and moving sheet.**  |
| `surfaceCurvature` | Close | Any parametrized surface can be coloured by its Gaussian curvature, mean curvature or Gauss map. | First and second fundamental forms by finite differences | A lit surface in bands of colour, by default a torus that ripples in time | Three typed formulas, the domain, parameters a, b, c, choice of colouring, contour lines | **Needs lit field.** Has `surfaceFromFormula`, `surfaceGeometry`, `jet`, `sheet` |

### dynam-sys (16): 9 ready, 1 close, 6 skip

| Scene | Status | The point | Mathematics | Draws | Change or grab | Kit functions, or what is missing |
| --- | --- | --- | --- | --- | --- | --- |
| `2-body/coOrbit` | Ready | Two bodies attract each other and move about their common centre of mass. | Newtonian gravity for a few bodies, G = 1 | Two balls with tube trails | Two masses, speed, random reset | `Dop853`, `record`, `curve`, `tube` |
| `3-body/accelerator` | Ready | A light body falling along the axis of a heavy pair passes between them and is flung out faster than it came. | Newtonian gravity for a few bodies, G = 1 | Three balls with tube trails | Three masses, speed, random reset, replay | `Dop853`, `record`, `curve`, `tube` |
| `3-body/eject` | Skip | Three unequal bodies in space tangle for a while, then the lightest escapes and leaves a tight pair. | Newtonian gravity for a few bodies, G = 1 | Three balls with tube trails | Three masses, speed, random reset, replay | See dynam-sys/3-body/accelerator (same program, other starting data) |
| `3-body/fig8` | Skip | Three equal masses chase one another around a figure eight. | Newtonian gravity for a few bodies, G = 1; the Chenciner-Montgomery orbit | Three balls with tube trails | Three masses, speed, random reset, replay | See demos/figure-eight, which imports the kit |
| `3-body/oscillator` | Skip | A light body bounces up and down irregularly through the middle of a wide elliptical pair. | Newtonian gravity for a few bodies, G = 1 | Three balls with tube trails | Three masses, speed, random reset, replay | See dynam-sys/3-body/accelerator (same program with masses divided by 5) |
| `5-body/twoByTwo` | Ready | A light body is pulled about between two distant pairs of heavier bodies. | Newtonian gravity for a few bodies, G = 1 | Five balls with tube trails | Five masses, speed, random reset | `Dop853`, `record`, `curve`, `tube` |
| `OscillatorChain/Circle-Dynamics` | Ready | A kick to one bead on a ring of 300 beads joined by springs sends pulses both ways that spread, because short waves travel slower. | Linear chain u_i'' = u_{i-1} - 2u_i + u_{i+1}, periodic | 300 balls on a circle, each stretched vertically by the local compression | Orbit camera only | `Dop853`, `solve` |
| `OscillatorChain/Interval-Dynamics` | Skip | A kick in the middle of a chain of 75 beads between two walls travels out and reflects from the ends. | Linear chain u_i'' = u_{i-1} - 2u_i + u_{i+1}, fixed ends | 75 balls on a segment stretched by the local compression, two black end balls | Orbit camera only | See dynam-sys/OscillatorChain/Circle-Dynamics with a switch for the end conditions |
| `OscillatorGrid/RectangleDynamics` | Ready | A kick to one bead in a square net of springs with fixed edges spreads as a discrete wave and reflects from the sides. | Discrete wave equation on a 30 by 30 grid, applied to each displacement component separately | 900 balls in a plane, taller where the net is strained | Orbit camera only | `Dop853`, `solve` |
| `OscillatorGrid/Square3D` | Close | A net of springs held along its whole boundary falls under gravity and bounces, resisted only because the springs stretch. | 60 by 60 masses in space, springs with rest length, gravity, no damping | 3600 balls | Orbit camera only | **Needs spring networks.** Has `Dop853`, `solve` |
| `choreography/example` | Ready | Three equal masses follow one another along a single closed curve, one of 345 such orbits found by Simo. | Newtonian gravity for a few bodies, G = 1, periodic starting data from a table | The closed curve as a tube, three balls with short coloured trails | Orbit camera only; other orbits are chosen by editing the file | `planarThreeBody`, `Dop853`, `record`, `curve`, `tube` |
| `doublePendulum` | Skip | Two hundred double pendulums released almost together soon move quite differently. | Double pendulum, equal lengths and masses | 200 double pendulums, a glass torus of the two angles with 200 moving points | Two starting angles and the spread | See demos/double-pendulum, which imports the kit and has both the pendulums and the torus |
| `hyperbolic-spring-damped` | Skip | A spring moving through the hyperbolic plane with drag slows down and settles to its rest length. | The spring system below with drag | Two balls joined by a helix, moving in a straight line | Orbit camera only | See dynam-sys/hyperbolic-spring with a drag control |
| `hyperbolic-spring` | Ready | A spring moving through the hyperbolic plane is pulled apart, because its two ends try to follow diverging geodesics. | Two equal masses at (h, l) and (h, -l) with metric dl^2 + cosh^2(l) dh^2, conserved momentum cosh^2(l) h' | Two balls joined by a helix, moving in a straight line in (h, l) coordinates | Orbit camera only | `Dop853`, `record`, `curve`, `tube` |
| `inhomogeneous-spring` | Ready | A spring crossing a bump of curvature should be stretched and come out vibrating. | Intended: the spring system on a surface of varying curvature. Actual: no equation, a made-up formula for l(t) | Two balls joined by a helix | Orbit camera only | `metricFromFormula`, `jet`, `Dop853`, `record`, `curve`, `tube` |
| `pendulum` | Ready | Pendulums released at slightly different angles drift out of step, because the period grows with the swing. | Theta'' = -(g/L) sin(theta) | Ten pendulums from one pivot, rods and balls | Starting angle and spread | `Dop853`, `record` |

### geodesic-program (9): 3 ready, 1 close, 5 skip

| Scene | Status | The point | Mathematics | Draws | Change or grab | Kit functions, or what is missing |
| --- | --- | --- | --- | --- | --- | --- |
| `geodesic` | Skip | A path that goes straight ahead on a surface bends in space only because the surface does. | Geodesic equation on a graph | A graph with height lines and one geodesic to the edge | Start point and angle; a, b, c; type the height function | See demos/geodesic-boards, which imports the kit and draws a fan or stripes of geodesics on graphs with a movable start |
| `geodesicSpray` | Skip | Geodesics leaving one point in nearby directions are spread and gathered by curvature. | Geodesic equation on a graph | A graph with height lines and 10 geodesics from one point | Start point and central angle; a, b, c; type the height function | See demos/geodesic-boards (its Fan), which imports the kit, uses true angles and marks the focusing points |
| `geodesicStripes` | Skip | Geodesics that start parallel along an edge do not stay the same distance apart when the surface is curved. | Parallel transport along an edge, then the geodesic equation | A graph with height lines and 10 geodesics from the left edge | Position and angle of the stripes; a, b, c; type the height function | See demos/geodesic-boards (its Stripes), which imports the kit and also transports the direction along the edge |
| `gradientDescentComparison` | Ready | Descent with momentum and plain gradient descent run together from the same 2,500 points toward the low points of a bumpy bowl. | Gradient descent and the heavy ball rule as fixed steps | The graph above; below it a flat map with arrows and two colors of moving balls | a, b, c; type the height function | `formula`, `valueAndGradient`, `prepare`, `surface`, `sheet` |
| `gradientDescentGrid` | Ready | Balls following steepest descent sort themselves by which low point they reach. | x' = -grad f | 900 balls sliding on a graph with height lines | a, b, c; type the height function | `formula`, `valueAndGradient`, `prepare`, `Dop853`, `surface`, `sheet` |
| `gradientDescentSingle` | Close | The path of steepest descent follows the arrows of minus the gradient and crosses each height line at a right angle on the map. | x' = -grad f | A graph with height lines and one descent path, and below it a flat field of arrows | Start point; a, b, c; type the height function; the angle slider has no effect | **Needs arrow field.** Has `formula`, `valueAndGradient`, `Dop853`, `record`, `surface`, `lift`, `sheet`, `tube` |
| `gradientSurface` | Skip | The gradient of a function lives in the flat domain below its graph, not on the graph. | Gradient of a function of two variables | A graph with height lines and a flat field of arrows for minus the gradient | a, b, c; type the height function | See geodesic-program/gradientDescentSingle, the same scene with the descent path shown |
| `gravityDescentGrid` | Skip | Balls released from rest under gravity overshoot and settle later than balls that follow steepest descent. | Motion on a graph under gravity with drag, reflecting at the edge | 900 balls rolling on a graph with height lines | a, b, c; type the height function | See geodesic-program/gradientDescentGrid for the picture (one number differs, the choice of law of motion) and gravityDisk for the motion |
| `gravityDisk` | Ready | A thousand balls released almost together on a hilly surface soon spread everywhere: small differences at the start grow. | Motion on a graph under gravity with drag, reflecting at the edge; random starts in a small disk | 1,000 balls rolling on a graph with height lines, arrows on a flat map below | a, b, c; type the height function | `formula`, `linearize`, `hessianAction`, `Dop853`, `surface`, `sheet` |

### geometry (7): 4 ready, 2 close, 1 later

| Scene | Status | The point | Mathematics | Draws | Change or grab | Kit functions, or what is missing |
| --- | --- | --- | --- | --- | --- | --- |
| `ctc` | Ready | A curve that winds four times round a torus and once through it closes up; the name suggests a closed timelike curve. | One closed curve on a torus of elliptical section | Metal tube turning on a marble base | Nothing; orbit camera only | `curve`, `tube` |
| `curvature-torsion` | Ready | Curvature and torsion as functions of arc length determine a space curve completely, up to moving it rigidly. | Frenet-Serret equations, a linear system of twelve numbers | One white tube through the origin | Typed curvature and torsion, three parameters; orbit camera | `Dop853`, `record`, `curve`, `tube` |
| `frenetFrameField` | Close | At each point a space curve carries three perpendicular directions, tangent, normal and binormal, which turn as one moves along it. | Frenet frame from first and second derivatives | A tube with sixty moving triples of colored arrows | Typed curve, domain; sliders a, b, c; orbit camera | **Needs arrow field.** Has `curve`, `tube`, `formula`, `jet` |
| `pythagorean3D` | Ready | The diagonal of a box comes from using Pythagoras twice, first in the floor and then upright. | Length of (x, y, z) | Glass box with rods along three edges, the floor diagonal and the long diagonal | x, y, z, animate; orbit camera | `curve`, `tube` |
| `sphereAndCylinder` | Ready | At every height a slice of a sphere has the same area as a slice of the cylinder with its double cone removed. | Area of a disk and of a ring; equal slices give equal volume | Glass sphere and glass cylinder with cone, each with a matching slice | Slice height, animate; orbit camera | `curve`, `tube` |
| `sphereAndCylinder2` | Later | Close the cone hole ring by ring while keeping every ring area fixed, and the cylinder with cones removed turns into a sphere. | Rings of equal area; the family of outer radii | A glass body deforming between the two shapes, filled with colored rings | Number of slices, 0 to 25; it animates; orbit camera | **Needs moving sheet and bars and slices.** Has `curve`, `tube`, `surface`, `sheet` |
| `threeSphereMesh` | Close | Carry a sculpted head to the 3-sphere, rotate there and project back: the head distorts, but every small angle is kept. | Stereographic projection of R3 into the 3-sphere, rotation of R4 | A scanned head, bent by a conformal motion of space | Rotation angle; orbit camera | **Needs moving sheet.** Has `triangleMesh` |

### hyperbolic_soccer (1): 1 skip

| Scene | Status | The point | Mathematics | Draws | Change or grab | Kit functions, or what is missing |
| --- | --- | --- | --- | --- | --- | --- |
| `hyperbolic_soccer` | Skip | Intended as a hyperbolic soccer ball from the (2,3,7) triangle group, but the scene is unfinished and draws nothing. | Reflections for a bilinear form of signature (2,1) | Nothing except lights and background | Orbit camera only | See an unfinished stub that adds no object to the scene; no finished World scene or kit demo replaces it |

### maps (7): 1 ready, 5 close, 1 skip

| Scene | Status | The point | Mathematics | Draws | Change or grab | Kit functions, or what is missing |
| --- | --- | --- | --- | --- | --- | --- |
| `archimedesMap` | Close | Pushing the sphere straight out to its surrounding cylinder and unrolling gives a flat map that preserves area. | Lambert cylindrical equal-area projection | Textured earth moving between sphere, cylinder and flat map | Sphere to cylinder, cylinder to plane, spin, tumble; orbit camera | **Needs moving sheet.** Has `surface`, `sheet` |
| `equirectangularMap` | Close | Using longitude and latitude directly as flat coordinates keeps north-south distances but stretches east-west ones near the poles. | Plate carrée projection | Textured earth moving between sphere, cylinder and flat map | Sphere to cylinder, cylinder to plane, spin, tumble; orbit camera | **Needs moving sheet.** Has `surface`, `sheet` |
| `hemisphereMap` | Close | Looking straight down on a hemisphere gives a map that squeezes everything near the rim. | Orthographic projection | Textured northern hemisphere flattening to a disk | Flatten, spin, tumble; orbit camera | **Needs moving sheet.** Has `surface`, `sheet` |
| `mercatorMap` | Close | Mercator's height function balances the east-west stretching, so the flat map keeps every angle. | Mercator projection, height log tan(pi/4 + latitude/2) | Textured earth moving between sphere, cylinder and flat map | Sphere to cylinder, cylinder to plane, spin, tumble; orbit camera | **Needs moving sheet.** Has `surface`, `sheet` |
| `stereographicMap` | Close | Projecting the sphere from its north pole onto the plane keeps angles, sending the pole to infinity. | Stereographic projection to the equatorial plane | Textured earth sliding along rays onto the plane | Sphere to plane, spin, tumble; orbit camera | **Needs moving sheet.** Has `surface`, `sheet` |
| `torus-mcg-custom` | Skip | Any integer matrix with determinant 1 or -1 acts on the torus; type one and see its effect on two loops. | Integer matrices acting on the square torus | Torus of revolution with transformed loops or grid | Four matrix entries, loops or grid; orbit camera | See maps/torusMCG, the same torus and shader with named examples and iteration |
| `torusMCG` | Ready | Iterate a shear or a hyperbolic matrix on a torus: one winds a pattern steadily, the other stretches it exponentially. | Powers of integer matrices acting on the square torus | Textured torus of revolution | Identity, shear or hyperbolic map; sweater, grid or two loops; 1 to 10 iterations | `surface`, `sheet` |

### ode (5): 1 ready, 4 close

| Scene | Status | The point | Mathematics | Draws | Change or grab | Kit functions, or what is missing |
| --- | --- | --- | --- | --- | --- | --- |
| `flowlines3D` | Close | Every starting point of one flow in space is drawn onto the same strange attractor (the Aizawa system). | One autonomous ODE in dimension 3 | 100 short moving streaks and one long trail, thin at both ends | Orbit camera only | **Needs many curves.** Has `Dop853`, `record`, `tube`, `trailDrawing` |
| `slopeField2DPlotter` | Close | A first order equation assigns a slope to each point of the plane, and a solution is a curve that is tangent to those slopes. | One first order ODE y' = f(x, y), default sin(xy + t) with t a clock that moves the whole field | 10,000 small rods colored by angle on a glass panel, one optional solution curve | Type f; sliders for a, b, c, number of rods, starting point; show the curve (hidden at first) | **Needs arrow field.** Has `Dop853`, `record`, `tube` |
| `vectorField2DPlotter` | Close | Solutions of a planar system follow its arrows; the default is Lotka-Volterra, whose orbits close up around the equilibrium (1, 1). | Planar autonomous ODE; conserved quantity x - ln x + y - ln y | 400 cones colored by direction, sized by speed, and one optional solution curve | Type both components; five parameters; number of arrows; starting point; show the curve (hidden at first) | **Needs arrow field.** Has `Dop853`, `record`, `tube`, `formula` |
| `vectorField3DPlotter` | Close | A vector field in space is an arrow at each point; the default is the outward field (x, y, z). | Evaluation of a map R3 to R3 | 8,000 cones on a cubical grid, all one color and one size | Type three components (press reset to apply); a, b, c; the six faces of the box | **Needs arrow field.** Has `formula` |
| `waveString` | Ready | A standing wave keeps its shape and only its height oscillates, faster for shorter wavelengths. | y = sin(kx) sin(kt) with k = n pi / L on [-L, L] | One tube with balls at the ends in front of a glass panel | Mode number n from 0 to 10 | `curve`, `tube` |

### pde (6): 3 close, 3 later

| Scene | Status | The point | Mathematics | Draws | Change or grab | Kit functions, or what is missing |
| --- | --- | --- | --- | --- | --- | --- |
| `eigenfunctionsCylinder` | Close | The vibration modes of a cylinder are products of a wave around it and a wave along it, with free or fixed ends. | Laplace eigenfunctions cos(n theta) cos or sin(pi m y / h) | A vibrating cylinder colored by height, with contour bands | m, n, radius, height, amplitude, choice of Neumann or Dirichlet ends | **Needs moving sheet.** Has `surface`, `sheet` |
| `eigenfunctionsDisk` | Later | The pure tones of a round drum are Bessel functions along the radius times waves around it, scaled so the rim stays still. | J_m(lambda r) cos(m theta), lambda a zero of J_m divided by the radius | A vibrating disk colored by height, with contour bands | n, m, radius, amplitude | **Needs special functions and moving sheet.** Has `surface`, `sheet`, `newton` |
| `eigenfunctionsRectangle` | Close | The modes of a rectangular drum are products of two sine waves, one along each side. | sin(pi n x / a) sin(pi m y / b) | A vibrating sheet colored by height, with contour bands | Two side lengths, n, m, amplitude | **Needs moving sheet.** Has `surface`, `sheet` |
| `eigenfunctionsSphere` | Later | Spherical harmonics are the vibration modes of a sphere, and can also be drawn as graphs of distance from the center. | Associated Legendre functions, real part of Y_l^m, eigenvalue l(l+1) | A vibrating sphere, or a lobed graph of the harmonic, colored by value | l, m, amplitude, three ways to draw it, true or equal vibration speeds | **Needs special functions and moving sheet.** Has `surface`, `sheet` |
| `eigenfunctionsTorus` | Close | The flat torus sits in the three-sphere, and its vibration modes are products of cosines around its two circles. | Flat torus of radii sin and cos in S3, its normal in S3, rotation of R4, stereographic projection | A vibrating torus seen by stereographic projection while S3 turns, colored by value | m, n, ratio of the two radii, amplitude, turning speed | **Needs moving sheet.** Has `surface`, `sheet` |
| `hydrogen2DSlice` | Later | The states of the hydrogen atom are products of a radial function and a spherical harmonic; the height over a horizontal slice shows the real part. | Laguerre polynomials, spherical harmonics, energy levels | A disk-shaped slice pushed up and down by the wave function, colored by height | n, l, m, zoom, height of the slice | **Needs special functions and moving sheet.** Has `surface`, `sheet` |

### raytrace (16): 9 close, 7 skip

| Scene | Status | The point | Mathematics | Draws | Change or grab | Kit functions, or what is missing |
| --- | --- | --- | --- | --- | --- | --- |
| `multipixel-pathtrace` | Close | A tidy square bundle of 400 rays is scattered after a few mirror reflections in a room with three curved mirrors. | Ray-scene intersection by signed distance, mirror reflection | 400 bouncing paths as thin rods in a half-transparent room with three mirror balls and three lamps | Number of bounces shown (-1 to 20); a switch that reveals them one by one | **Needs light paths.**  |
| `onebounce-animation-single` | Skip | One fixed camera ray meets a glass ball and is randomly reflected or refracted again every frame. | Snell refraction, Fresnel choice, random scattering | One path with its next segment, in a room with three balls and three lamps | Orbit camera only | See raytrace/onebounce-glass-multiple, which draws 200 of these samples at once |
| `onebounce-dielectric-multiple` | Close | A shiny rough ball turns one incoming ray into a narrow cloud of reflected rays, widening with roughness, plus a few diffuse ones. | Mirror reflection blended with a random direction; cosine-weighted diffuse scattering | 200 random outcomes of one ray at a ball, in a closed room | Roughness slider, animate switch | **Needs light paths.**  |
| `onebounce-glass-multiple` | Close | A slightly rough glass ball bends one ray into a spreading bundle of refracted rays, with a few reflected off the front. | Snell's law at entry and exit, total internal reflection, Schlick's approximation to Fresnel | 200 random outcomes of one ray through a glass ball, onto the walls | Orbit camera only; the aim sweeps by itself | **Needs light paths.**  |
| `onebounce-sss-multiple` | Close | Light entering a cloudy ball wanders at random and leaves in many places, showing why wax and skin look soft. | Random walk with exponential step lengths and a direction memory, stopped at the sphere | 50 random walks inside a translucent ball, then straight out to the walls | Isotropy number box, rerun button | **Needs light paths.**  |
| `onebounce-sss-single` | Skip | One random walk through a cloudy ball, redrawn every frame. | Random walk with exponential step lengths, stopped at the sphere | One walk inside a translucent ball, then out to a wall | Animate switch | See raytrace/onebounce-sss-multiple, same ball and material (identical oneBallScene.js) with 50 walks |
| `phong-shadow` | Close | A point is lit by a lamp only if the straight segment from the point to the lamp meets nothing else. | First hit of a ray, then a second ray aimed at each lamp and compared with the distance to it | Camera ray, surface normal, and three rays to three lamps, yellow if they arrive and dark red if blocked | Orbit camera only; the aim sweeps by itself | **Needs light paths.**  |
| `phong-single-tolight` | Skip | At the hit point, draws the normal and the segment to one lamp. | First hit of a ray, surface normal | Camera ray, normal arrow, one segment to a lamp | t slider, animate switch | See raytrace/phong-shadow, the same figure for three lamps that also stops at obstacles |
| `phong-single` | Skip | At the point a camera ray hits, shading depends on the normal and the direction to the lamp. | First hit of a ray, surface normal, unit vector to a lamp | Camera ray and two arrows at the hit point: normal and direction to one lamp | t slider, animate switch | See raytrace/phong-triple, the same arrows with three lamps |
| `phong-triple` | Close | Where a camera ray lands, brightness is governed by the angles between the normal and the directions to each lamp. | First hit of a ray, surface normal, unit vectors to three lamps | Camera ray, normal arrow coloured like the object, three arrows toward the lamps | t slider (broken), animate switch | **Needs light paths.**  |
| `raymarch-single-progressive-2` | Close | A ray may always advance by the distance to the nearest object: big steps in open space, tiny ones when it skims a surface. | Signed distance to balls and planes; sphere tracing | One ray and its growing chain of transparent spheres, three balls, two walls and the floor | Orbit camera only; one step per second | **Needs light paths.**  |
| `raymarch-single-progressive` | Skip | Reveals the safe spheres of one march, one step per second. | Signed distance to balls and planes; sphere tracing | One ray with its chain of transparent spheres, most walls hidden | Orbit camera only | See raytrace/raymarch-single-progressive-2, identical except for the aim and which walls show |
| `raymarch-single` | Skip | A ray can safely advance by its distance to the nearest object, so a chain of touching spheres carries it to a hit. | Signed distance to balls and planes; sphere tracing | A swept ray with its chain of transparent spheres, in a room with three balls | Orbit camera only; the aim sweeps by itself | See raytrace/raymarch-single-progressive-2, the same march revealed step by step |
| `single-pixel-progressive` | Skip | Reveals one mirror path a bounce at a time. | Ray-scene intersection, mirror reflection | One path revealed bounce by bounce, with three mirror balls and lamps | t slider, animate switch, reset | See raytrace/single-pixel-two-paths, whose first path is exactly this one |
| `single-pixel-two-paths` | Close | Two rays an eighth of a degree apart separate completely after a few bounces off curved mirrors. | Ray-scene intersection, mirror reflection; sensitive dependence on direction | Two mirror paths revealed together bounce by bounce, in a room with three mirror balls | Reset button | **Needs light paths.**  |
| `single-pixel` | Close | The light path behind one pixel bounces many times, and a slight turn of the camera ray gives a wholly different path. | Ray-scene intersection by signed distance, mirror reflection | One path of up to 500 mirror bounces, gold if it reaches a lamp, dark red if not | t slider, animate switch | **Needs light paths.**  |

### topology (15): 6 ready, 7 close, 2 skip

| Scene | Status | The point | Mathematics | Draws | Change or grab | Kit functions, or what is missing |
| --- | --- | --- | --- | --- | --- | --- |
| `HopfTori/hopfTorusFolds` | Skip | Each closed curve on the 2-sphere lifts through the Hopf map to a torus of circles in the 3-sphere; folding the curve folds the torus. | Hopf lift, rotation of R4, stereographic projection | One grid-colored torus, breathing and turning | Folds, amplitude, grid thickness, rotation speed; orbit camera | See demos/pinkall, which is on the kit |
| `KnotComplements/trefoilComplementS3` | Close | A tube of constant spherical radius about the trefoil swells and turns inside out as the 3-sphere rotates, so either side can be seen as the knot complement. | Torus knot on the Clifford torus, frames and geodesic circles in the 3-sphere, stereographic projection | One tube surface about the knot, colored by a grid, turning | Tube thickness, rotation speed; orbit camera | **Needs moving sheet.** Has `surface`, `sheet`, `gridInk` |
| `boysSurface` | Ready | Boy's surface is the projective plane in space: a disk about its center and a Möbius strip about its boundary together make the whole surface. | Bryant-Kusner formula, a rational function of one complex variable | A colored moving slice of the surface inside a glass copy of all of it | Slice by Möbius strip, disk, height or angle; width, position, stripes, animate | `surface`, `sheet` |
| `cuttingCylinder` | Close | A torus is a square with opposite sides joined: undo one joining and then the other, and watch two curves on it open up. | Explicit family of torus patches with two roll parameters | Patch rolling into a torus, two core curves, four end balls | rollU and rollV; orbit camera | **Needs moving sheet.** Has `surface`, `sheet`, `chartCurve`, `lift`, `tube`, `gridInk` |
| `cuttingTorus` | Close | A cylinder unrolls to a flat rectangle without stretching, and a circle around it opens into a straight segment of the same length. | Circular arcs of radius 1/roll with constant arc length | Patch rolling between rectangle and cylinder, one curve, two end balls | Roll; orbit camera | **Needs moving sheet.** Has `surface`, `sheet`, `chartCurve`, `lift`, `tube`, `gridInk` |
| `fixedPoint` | Skip | Shows the same sliced Klein bottle as topology/kleinBottle; nothing in the code concerns fixed points. | Piecewise Klein bottle formula | Sliced Klein bottle in glass | Same as topology/kleinBottle | See topology/kleinBottle; main.js and src are byte for byte identical |
| `kleinBottle` | Ready | A Klein bottle is two Möbius strips glued along their edges, shown by growing colored bands on the usual bottle. | Four-piece formula for the bottle, with coordinates twisted so the Möbius strips are bands | A colored part of the bottle inside a glass copy of all of it | Two strips, one strip, sweep or height; position, stripes, animate | `surface`, `sheet` |
| `kleinBottleFig8` | Ready | A figure eight turned through half a turn on its way round a circle sweeps out a Klein bottle, again two Möbius strips glued together. | Figure-eight immersion of the Klein bottle | A colored part of the surface inside a glass copy of all of it | Two strips, one strip, sweep or height; position, stripes, animate | `surface`, `sheet` |
| `morseFunctionPlotter` | Ready | Raise a plane through a torus: the part below it changes shape only at the four critical heights of the height function. | Height function on a surface, sublevel sets, level curves | The part of a surface below a movable glass plane, with contour bands | Plane height, animate, keep or drop the top, domain, a, typed formulas for the surface | `surface`, `sheet`, `triangulate`, `sampleField`, `cut`, `sections`, `pathTubes` |
| `solitar` | Close | An annulus whose ends wrap p times round one circle and q times round another is the skeleton of a torus knot complement. | Orbits of a circle action on the 3-sphere, rotation of R4, stereographic projection | Bands about two linked circles, or the whole surface joining them, turning | p, q, how much is visible, rotation, animate; orbit camera | **Needs moving sheet.** Has `surface`, `sheet` |
| `stereoCube` | Ready | Push a cube outward onto the sphere, then project from the pole: its twelve edges become a planar drawing with no crossings. | Radial projection to the sphere, stereographic projection | Sphere, plane and twelve tubes moving between them | Nothing; it animates; orbit camera only | `curve`, `tube` |
| `stereoProj` | Close | Stereographic projection matches loops in the plane with loops on the sphere, so shrinking one to a point shrinks the other. | Stereographic projection and its inverse, straight-line rays from the pole | Sphere, plane, a loop on each, and the moving cone of rays joining them to the pole | Loop size, labelled Nullhomotopy; orbit camera | **Needs moving sheet.** Has `curve`, `tube`, `surface`, `sheet` |
| `sudaneseMobius` | Close | A Möbius strip can have a perfectly round circle as its edge; more half twists give strips bounded by torus knots. | Lawson Möbius strip in the 3-sphere, rotation of R4, stereographic projection | One strip with dark edge, optional checkerboard holes, turning | 1, 3, 5 or 7 half twists, rotation, checkers, animate; orbit camera | **Needs moving sheet.** Has `surface`, `sheet` |
| `torusFundamentalGroup` | Ready | A loop on a torus may wander freely, but the two numbers p and q counting its turns never change. | Homotopy classes of loops on the torus | Glass torus with a wiggling loop and a ball at its base point | p and q from 0 to 5; orbit camera | `surface`, `sheet`, `chartCurve`, `lift`, `tube`, `gridInk` |
| `wobbleSphere` | Close | A sphere with its radius disturbed by smooth noise; there is no further mathematical claim. | Radial displacement by smooth noise | One shiny wobbling blob | Amplitude; orbit camera | **Needs moving sheet.** Has `surface`, `sheet` |

### vcalc (18): 8 ready, 5 close, 5 skip

| Scene | Status | The point | Mathematics | Draws | Change or grab | Kit functions, or what is missing |
| --- | --- | --- | --- | --- | --- | --- |
| `crossProduct.js` | Ready | The cross product is perpendicular to both vectors, and its length is the area of the parallelogram they span. | Cross product in space | Two arrows, their parallelogram, and the cross product arrow; optional axes | All six coordinates; axes; animation on or off | `surface`, `sheet` |
| `graph3DPlotter.js` | Skip | A function of two variables drawn as a surface over its domain. | Graph z=f(x,y), sin(xy) by default | One lit graph with a rainbow coordinate grid | Formula; domain; a, b, c | See vcalc/partialDerivativePlotter, which draws the same kind of graph with the same grid and adds the slice and its slope |
| `graph3DSystem` | Skip | At each point of a graph the two partial derivatives span the tangent plane, which moves with the point. | Partial derivatives of a graph | Graph of sin u sin v, glass tangent plane, the two tangent lines, coordinate curves on the surface and on the flat domain below | The point; formula; domain; a, b, c; animation | See vcalc/parametricTangentPlane.js: the same construction; a graph is the special case x=u, y=v |
| `iteratedIntegralFunctionBounds` | Close | Over a region between two curves, volume is found by integrating slice areas; each slice runs between bounds that depend on x. | A(x) = integral of f(x,y) for y from yMin(x) to yMax(x) | The solid under the graph with translucent walls, one filled slice, and beyond it the filled graph of A(x) with a rod at the slice | Slice position; formula for f; both bounding curves; x range | **Needs graph figure.** Has `surface`, `sheet`, `curve`, `tube`, `Dop853`, `record` |
| `iteratedIntegralPlotter` | Close | Over a rectangle, volume is the integral of slice areas, and you may slice in either direction. | A(y) = integral of f(x,y) dx, or the same with x and y exchanged | The solid under the graph with translucent walls, one filled slice, and the filled graph of slice area standing alongside | Slice position; which variable is integrated first; formula; domain | **Needs graph figure.** Has `surface`, `sheet`, `curve`, `tube`, `Dop853`, `record` |
| `levelSetSlice` | Ready | A horizontal plane cuts a graph in a curve; its shadow on the floor is the level set, which changes shape at critical heights. | Level sets of 2(cos u + sin(uv/5)) | The graph shaded differently above and below the plane, a glass plane, the cut curve highlighted, and the level set on a floor below | Height of the plane; formula; animation | `surface`, `sheet`, `triangulate`, `sampleField`, `sections`, `pathTubes`, `mapPath` |
| `parametricCurvePlotterGPU` | Skip | A formula in one parameter draws a curve in space, and a ball runs along it. | Parametric space curve | A closed curve on a torus as a tube with colored parameter marks, and a moving ball | Three formulas; range of s; a, b, c | See vcalc/parametricCurveSystem: the same class with position vector and tangent line added |
| `parametricCurveSystem` | Ready | A curve in space is traced by the tip of its position vector, and its velocity points along the tangent line. | Parametric curve and its derivative | A closed curve on a torus as a tube with colored parameter marks, moving ball, position arrow, tangent line | Three formulas; range of s; a, b, c; position s when not animating | `formula`, `curve`, `jet`, `tube` |
| `parametricLineAnimation.js` | Ready | A line is a fixed point plus every multiple of a direction: p + s v. | Vector addition and scaling | Arrows for p, v, the scaled v placed at p, and their sum, whose tip slides along the line | s; the coordinates of p and v; animation | `curve`, `tube` |
| `parametricPlaneAnimation` | Ready | A plane is a point plus all combinations of two vectors, so (u,v) are coordinates on it, matching the flat domain below. | The affine map p + s u + t v | The plane with a rainbow grid, two arrows stretching as s and t vary, coordinate lines meeting at the moving point, and the flat domain below with the same marks | Coordinates of p, u and v; the point moves by itself | `surface`, `sheet`, `lift`, `curve`, `tube`, `gridInk` |
| `parametricSurfaceAnimation` | Skip | A parametric surface is a flat rectangle carried into space; a point and its two coordinate lines are followed in both pictures. | Parametric surface; a surface of revolution with radius 2+sin v | The surface and its flat domain with matching colors, and matching coordinate lines through a moving point | The point; three formulas; domain; a, b, c; animation | See vcalc/parametricTangentPlane.js, which has the same surface, colored domain and coordinate lines, plus tangents |
| `parametricSurfacePlotter` | Close | Magnify a parametric surface about the point u=v=0, (X(hu,hv)−X(0,0))/h, and it flattens into its tangent plane there. | Parametric surface; the blow-up limit that defines the derivative | A seashell with a rainbow coordinate grid, or its magnified version | Three formulas; domain; a, b, c; a checkbox that animates the magnification | **Needs moving sheet.** Has `surfaceFromFormula`, `linearize`, `sheet`, `gridInk` |
| `parametricTangentPlane.js` | Ready | The images of the two coordinate directions span the tangent plane of a parametric surface, away from points where they fail to be independent. | Partial derivatives of a parametric surface | A sphere, glass tangent plane, two tangent lines, the moving point, coordinate curves on the surface and on its flat domain below | The point; three formulas; domain; a, b, c; animation | `surfaceFromFormula`, `linearize`, `sheet`, `lift`, `curve`, `tube`, `gridInk` |
| `partialDerivativePlotter` | Ready | Holding v fixed cuts a graph in a curve; the slope of that curve is the partial derivative in u. | Slice of a graph and its derivative | Graph of sin 2u sin 2v, solid on one side of the slice and glass on the other, with the slice curve, its tangent line, the point, and the flat domain below | The point; three formulas; domain; a, b, c; animation | `surfaceFromFormula`, `linearize`, `sheet`, `lift`, `curve`, `tube`, `gridInk` |
| `polarIntegralPlotter` | Close | In polar coordinates the slices are arcs or rays, and the integrand must carry an extra factor r. | Integral of f r dθ over an arc, or of f r dr along a ray | The solid under a graph over an annular sector, one curved or radial slice, and behind it the filled graph of the inner integral | Slice position; which variable is integrated first; formula; range of r and θ | **Needs graph figure.** Has `surface`, `sheet`, `curve`, `tube`, `Dop853`, `record` |
| `riemannSum2DFubini` | Close | Summing a grid of boxes by rows, by columns, or all at once gives the same volume. | Double midpoint sum and its row and column sums | A grid of boxes, a row of slabs along each side with the same volumes as the rows and columns, and one block with the total volume | Number of boxes; formula, which may depend on time; a, b, c | **Needs bars and slices.**  |
| `riemannSum2DPlotter` | Skip | Volume under a graph as a sum of boxes over a square grid. | Double midpoint sum | A grid of boxes, green above and red below | Number of boxes, up to 40000; formula, which may depend on time; a, b, c | See vcalc/riemannSum2DFubini, which draws the same grid of boxes and adds the row, column and total sums |
| `vectorComponents.js` | Ready | A vector is reached by walking along each coordinate axis in turn. | Coordinates in space | Three axes, an arrow, and a path of three rods parallel to the axes ending at its tip | Three coordinates; show or hide the path; animation | `curve`, `tube` |

### woodcut-orig (6): 3 ready, 3 skip

| Scene | Status | The point | Mathematics | Draws | Change or grab | Kit functions, or what is missing |
| --- | --- | --- | --- | --- | --- | --- |
| `bump-center` | Skip | Parallel geodesics launched across a round hill bend toward it and cross behind. | Geodesics and parallel transport on the graph of a Gaussian | A 12 by 6 board with a hill, height bands, and 10 geodesic tubes | Height, sharpness and position of the hill; number, direction, spread and position of stripes | See demos/geodesic-boards, Dome with Stripes: a Gaussian hill, imports the kit |
| `bump-side` | Skip | Parallel geodesics passing a dip near one edge of the board are bent only on that side. | Geodesics and parallel transport on the graph of a Gaussian | A 12 by 6 board with a dip off centre, height bands, and 18 geodesic tubes | Depth, sharpness and position of the dip; number, direction, spread and position of stripes | See demos/geodesic-boards (imports the kit); also bump-center with its position slider moved to 2 |
| `eggcarton` | Ready | On an egg-carton surface parallel geodesics are focused and spread again and again until neighbours part company. | Geodesics and parallel transport on z = a(sin ku + sin kv) | A rippled board with height bands and 16 geodesic tubes | Amplitude, frequency; number, direction, spread and position of stripes | `surfaceFromFormula`, `inducedMetric`, `graphFrame`, `parallelGuide`, `geodesic`, `sheet`, `tube` |
| `graphingCalc` | Skip | Type any height function and see parallel geodesics cross its graph. | Geodesics and parallel transport on z = f(u,v) | A board with height bands and 16 geodesic tubes | Formula box, a, b, c; number, direction, spread and position of stripes | See geodesic-program/geodesicStripes in World: same default formula, stripes and formula box, with the box repaired |
| `ripples` | Ready | Parallel geodesics cross circular ripples around a central peak and are scattered by the rings. | Geodesics and parallel transport on a radial graph | A board with concentric ripples, height bands and 10 geodesic tubes | Amplitude, frequency and position of the ripples; number, direction, spread and position of stripes | `surfaceFromFormula`, `inducedMetric`, `graphFrame`, `parallelGuide`, `geodesic`, `sheet`, `tube` |
| `waves` | Ready | A corrugated sheet looks curved but is intrinsically flat, so parallel geodesics never spread or cross. | Geodesics on z = a sin(b(u+v)); Gaussian curvature is zero | A corrugated board with height bands and 18 geodesic tubes | Amplitude, frequency; number, direction, spread and position of stripes | `surfaceFromFormula`, `inducedMetric`, `graphFrame`, `parallelGuide`, `geodesic`, `sheet`, `tube` |
