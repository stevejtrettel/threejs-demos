# Rebuilding World scenes: notes

Companion to [the worklist](world-worklist.md). Read a scene's note before rebuilding it. The errors come first because copying a formula from World without checking is the easiest way to go wrong.

**Confirmed** means derived by hand, computed, or produced by running World's own class in Node. **Suspected** means read and not proved. Nothing here was checked by looking at a World page in a browser. Paths are inside `World`, except `demos/` and `kit/`. Some faults in shared code appear under more than one heading, because each reader met them in a different scene.

## Errors, by area

### Black holes, dynamics and compute

**Shared code, affecting many scenes**

1. **The "symplectic integrator" is only first order.** `code/compute/cpu/SymplecticIntegrator.js:34-65`. Confirmed. The coefficients are Ruth's third-order ones, but velocity is updated before position. They belong to position first (or to the same steps in reverse). The second-order condition for this order, sum of a_i (b_1+...+b_i) = 1/2, gives 0.153. On a circular Kepler orbit to t=1 with 50, 100, 200, 400 steps the errors are 8.8e-3, 4.4e-3, 2.2e-3, 1.1e-3. Swapping the two updates gives 1.5e-7, 1.8e-8, 2.2e-9, 2.7e-10. Used by emdbh-planar, all mpbh scenes, twoByTwo, choreography and doublePendulum.
2. **It is also used where it cannot be symplectic.** `code/items/geometry/MPBH.js:140`, `worlds/dynam-sys/doublePendulum/src/DoublePendulumSim.js:170`. Confirmed. The accelerations depend on velocity, so kick-drift splitting has no such guarantee.
   - Double pendulum: energy starts at -2.605 and falls by 0.63 in 60 time units. World's own Runge-Kutta at the same step changes it by 1e-9. The two motions differ by 0.1 rad at t=5 and 1.7 at t=12.
   - Majumdar-Papapetrou rays: U^2 |x'| should be constant, and changes by up to 3 percent along the default rays I ran, 7.7 percent for the rosette.
3. **The cube rosette is tuned to that error.** `worlds/blackhole/mpbh-cube-rosette/src/Extremal.js:12,26`. Confirmed. World's path (launch 0.9015, length 98.72) returns within 0.015 of its start. The accurate ray at that parameter is near (-4.06, -4.48, 0), 4.6 away.
4. **Planet trails collapse.** `code/compute/cpu/RungeKutta.js:47` with `code/items/basic-shapes/Planet.js:70`. Confirmed by running TwoBody. The step changes the state in place, so every point pushed onto the trail is the same vector. After 50 frames a trail held just two distinct points. Affects coOrbit, accelerator, eject, fig8, oscillator. twoByTwo escapes because the other integrator makes new vectors. Fix: store `pos.clone()`.
5. **The GPU spring solver is not velocity Verlet.** `code/compute/gpu/ComputeSystem.js:125-133` (textures are refreshed only after all passes). Confirmed by transcription for one oscillator, not on a GPU. Each pass reads the previous cycle's data, so velocity gains one step of force every two cycles while position moves on every cycle. The period comes out sqrt(2) = 1.41425 times too long, as if every mass were doubled, and without damping the amplitude grows (20 percent over 40000 cycles at step 0.003). Affects springCube, springGrid, springSurface. The same delay makes the curvature colours of surfaceCurvature lag a moving surface by four frames.
6. **The collision version uses the wrong velocity.** `code/compute/gpu/VerletCollision.js:135` passes `velocity`; `VerletDissipative.js:116` passes `velocity2`. Confirmed by reading. The second damping force repeats the first.
7. **Random points are not on the sphere or uniform in the ball.** `code/utils/math/random.js:21,34`. Confirmed. The point (cos t, sin t, z) has length from 1 to 1.414; it should be (sqrt(1-z^2) cos t, sqrt(1-z^2) sin t, z). The radius should be r^(1/3), not r^1.3333. Used by the random reset buttons.
8. **The spray ignores its time argument.** `code/items/odes/IntegralCurveSpray-Traditional.js:37` passes the constant 9 in place of `t`. Confirmed. The animation in schwarzschild-geodesics is frozen while all 33 rays are recomputed every frame.

**Black holes**

9. **Mass is ignored in the light-ray equation.** `code/items/misc/BlackHole.js:31`. Confirmed. The coefficient is fixed at 3/2; it should be 3M. All scenes here use M = 1/2, where this is right. For the default M = 1 the circular orbit at r = 3M needs acceleration 1/3 and gets 1/6. Also `updateMass` (line 92) does not rebuild `nullIntegrator`.
10. **Duplicate rays.** `worlds/blackhole/schwarzschild-geodesics/BlackHoleGeodesics.js:87-90`. Confirmed. Indices -5 to 5 make 11 rays but the angle has period 10, so the first and last coincide.
11. **Dead sliders.** `worlds/blackhole/bh6/Objects.js:49-50,68-74`. Confirmed. The launch rule ignores both `approach` and `spread`.
12. **Miswired sliders.** `worlds/blackhole/mpbh-colinear/src/Extremal.js:67-70,90-93`. Confirmed. `p` also overwrites `vx`, `vz` overwrites `vy`, and the velocity sliders always return the start to x = -3.
13. **Slider overwritten every frame.** `worlds/blackhole/mpbh-octahedron/src/Extremal.js:67-73`. Confirmed. In addition 0.01 is applied twice, so the animation moves the launch by only 1e-4.
14. **The ray depends on slider history.** `worlds/blackhole/mpbh-binary/src/Extremal.js:64-90`. Confirmed. One component is replaced in an already normalized vector and the result is normalized again, so equal slider positions can give different rays.
15. **Starting value shown is wrong.** `worlds/blackhole/emdbh-planar/src/Extremal.js:23,44`. Confirmed. The scene starts at alpha = 1 while the slider shows 2.
16. **Spurious ejection from a hole.** `worlds/blackhole/emdbh-planar/src/Extremal.js:23-35`, which gives no stopping rule. Confirmed. At alpha = 2 the default ray falls into a hole. World steps past the singularity and sends the ray out with |x'|^2 about 15600 times its correct value.

Checked and correct: the conformal geodesic equation (`MPBH.js:115-135`), the dilaton force and its normalization (`EMDBH.js:63-118`), and the launch offset 2.5901446 in bh3 (critical value from x = -10 is 2.5901578).

**Dynamics**

17. **"Co-orbiting" bodies are unbound.** `worlds/dynam-sys/2-body/coOrbit/params.js:9,17`. Confirmed. Relative speed 3.3 at distance 5 with total mass 11; escape speed is sqrt(22/5) = 2.10. The separation is 33 after 100 frames.
18. **One of the "two by two" pairs is unbound.** `worlds/dynam-sys/5-body/twoByTwo/params.js:28-42`. Confirmed. Bodies D and E have relative energy 2^2/2 - 4/4 = +1 and are 143 apart at t = 100. The collision test also looks only at the first three bodies.
19. **Replay after a random reset is wrong.** `worlds/dynam-sys/3-body/ThreeBody.js:182-183`. Confirmed. The state of C is saved into `stateB`, so B restarts from C's data and C from its old data.
20. **Mass sliders do not cover the masses.** `worlds/dynam-sys/3-body/ThreeBody.js:216-228`, `2-body/TwoBody.js:149-156`. Confirmed. The maximum is 5, but the masses are 512 in fig8, 25 in accelerator, 10 in coOrbit. Touching a slider destroys the motion.
21. **Damped hyperbolic spring: missing square.** `worlds/dynam-sys/hyperbolic-spring-damped/src/DampedSpring.js:60`. Confirmed. The Lagrangian m(l'^2 + cosh^2(l) h'^2) - 2k(l-l0)^2 gives l'' = sinh(l)cosh(l) h'^2 - (2k/m)(l-l0). The code has h' in place of h'^2. World's largest stretch is 1.30; the corrected equation gives 2.15.
22. **Two different drag rates.** Same line and line 59. Suspected. Momentum decays at rate c/m, which fits drag of -c times velocity on each mass, but then the l equation needs -(c/m) l', not -2(c/m) l'. It would be right if an extra dashpot was intended.
23. **Time-dependent Runge-Kutta loses its order.** `code/compute/cpu/RungeKuttaParams.js:26-41`. Confirmed. All four stages use the starting time, so the explicit time dependence is only first order. Effect here is small: h is off by 0.08 in 40 at the end.
24. **Undamped hyperbolic spring ignores k and m.** `worlds/dynam-sys/hyperbolic-spring/src/HyperbolicSpring.js:53`. Confirmed. It uses 2(l-l0) where 2k/m = 10 with the declared values. The two spring scenes also mean different things by `vel` (true speed here, h' in the damped one).
25. **The inhomogeneous spring is not a solution of anything.** `worlds/dynam-sys/inhomogeneous-spring/src/InhomogeneousSpring.js:24-45`. Confirmed; the comment admits it.
26. **Compression at the ends of the chains.** Confirmed.
    - `worlds/dynam-sys/OscillatorChain/Circle-Dynamics/src/CircleDynamics.js:66,69`: should be u[N-1]-u[1] for the first ball and u[N-2]-u[0] for the last. Both use u[N-1]-u[0].
    - `Interval-Dynamics/src/IntervalDynamics.js:82,85`: should be -u[1] and u[N-2], with the walls at zero. They use -u[0] and u[N-1].
27. **Balls turn inside out.** Lines 73-76 and 89-92 of the same files. Confirmed. The scale 1 + 2(difference) reaches about -1.5 on the circle and -1.9 on the interval.
28. **Wrong comment.** `worlds/dynam-sys/OscillatorGrid/Square3D/src/Square3D.js:45,80`. Confirmed. It says springs are left at 1; the code uses k = 100 and ignores the class settings.
29. **Some rows of the orbit table are ordered differently.** `worlds/dynam-sys/choreography/Choreography.js:159`. Confirmed for rows 5, 19, 20, 21 of `initialConditions.txt`: after a third of a period the bodies permute the other way, so joining A, C, B makes jumps. The rows named in the example file are fine. Row 251 fails to close by 0.06; suspected to be instability or a bad digit.

**GPU scenes**

30. **Sprott parameters come from Lorenz.** `worlds/compute/Attractors/sprottAttractor/sprottSystem.js:12-22,27-28`. Confirmed. The sliders are offsets, but start at 10 and 2.6666, giving A = 12.07 and B = 4.4566. The base values are 2.07 and 1.79, and the first slider (9 to 11) cannot reach them. The orbits stay bounded, so the scene shows a different attractor.
31. **The surface runs 3 percent past its domain.** `worlds/compute/surfaceCurvature/src/SurfaceCurvature.js:446-447`. Confirmed by arithmetic. Dividing by 0.97 hides bad derivatives at the edge, but the mesh still covers the whole square, so u reaches uMin + 1.031(uMax-uMin).
32. **The computed normals are never used.** `code/compute/materials/createCSMShaders.js:85`. Confirmed. It tests `options.nVec`, but the normal function arrives as a separate argument, so lighting always uses a coarse difference of positions.

Checked and correct: both curvature formulas; and for the pentagram map, both invariants are preserved to 1e-9 over 20000 steps, they commute, and X1 (first two components tested) is the Hamiltonian field of F1.

### Topology, maps and geometry

**Wrong mathematics**

1. **Torsion has the wrong sign on half the curve.** `worlds/geometry/curvature-torsion/src/SpaceCurve.js:120-121`. Going backward along a curve reverses T, so B = T × N must reverse too. The code reverses only T. With curvature 1 and torsion 1 the forward half has torsion +1 and the backward half −1, so the result is two mirror-image helices joined at the origin. Set the starting B to (0,0,−1) as well. Confirmed by running World's own integrator.
2. **Length is doubled.** Same file, lines 50, 59 and 124. The curve runs `length` in each direction, so `length = 10` gives a curve of length 20. Confirmed (401 points, 0.05 apart).
3. **The "normal" is not perpendicular to the curve.** `code/items/geometry/FrenetFrame.js:48` and `code/compute/parametric/ParametricCurve.js:17`, used by frenetFrameField. Both normalize the second derivative. That is N only at constant speed; otherwise subtract its tangential part first. On the default curve the angle between "N" and T falls to 84.1 degrees, and B = T × N is then not a unit vector in the tube shader. Confirmed.
4. **Two stereographic projections that are not inverse to each other.** `code/shaders/geometry/projectR4.js:11-15` projects from w = −1; lines 23-27 invert the projection from w = +1. Together they give p / |p|², an inversion, not p. So `worlds/geometry/threeSphereMesh/src/ThreeSphereMesh.js:43-45` shows an inverted head even at angle 0. Use `vec4(2p, 1 − |p|²)/(1 + |p|²)`. Confirmed in Node.
5. **Normals are not carried by the map.** `worlds/geometry/threeSphereMesh/src/ThreeSphereMesh.js:78` passes the original normal through a map that rotates and distorts. Shading is therefore wrong even for the plain rotation in lines 37-40. Confirmed from the code; the comment at line 145 shows the problem was known.
6. **The Dehn twist is a double twist.** `worlds/maps/torusMCG/src/TorusMCG.js:25`. `mat2(1,2,0,1)` is stored by columns, so it is (x, y) → (x, 2x + y), the square of a Dehn twist. One twist is `mat2(1,1,0,1)`. Confirmed.
7. **The torus picture shows the inverse map.** `worlds/maps/torusMCG/src/TorusMCG.js:31,45,149` and the same step in `torus-mcg-custom`. The color at x is read at Mx, so the pattern shown is the original carried by M⁻¹. Harmless if stated; wrong if the picture is labelled M. Confirmed.
8. **The custom matrix is not checked.** `worlds/maps/torus-mcg-custom/src/TorusMCG.js:173-184`. Unless ad − bc = ±1 the matrix does not give an invertible map of the torus. Confirmed.
9. **The earth is mirrored in two maps.** `code/items/maps/Equirectangular.js:92` (its flat map, cylinder and sphere) and `code/items/maps/Stereographic.js:86-95` (its sphere). East runs to the viewer's left from outside. Archimedes and Mercator use `theta = −2π uv.x`, and Hemisphere flips one sign, which is right. The stereographic plane seen from above does come out unmirrored. Confirmed by comparing orientations in Node; the image file itself is the usual way round.
10. **The sliders "toCyl" run backward.** `code/items/maps/Archimedes.js:95`, `Equirectangular.js:99-104`, `Mercator.js:96-99`. At 0 the surface is the cylinder; at 1 it is the sphere. Confirmed.
11. **Unrolling a sphere sends it away.** Same three files, for example `Archimedes.js:100-101`. The formula z = R r cos(θ/R) − R is right only when r = 1. With toCyl = 1 and toPlane near 1, points off the equator go to minus infinity (at h = 0.5 and toPlane = 0.99, z = −26.8), then jump back at toPlane = 1. Use radius R − 1 + r in the arc, or force the cylinder first. Confirmed.
12. **Holes near the poles during the Mercator motion.** `code/items/maps/Mercator.js:99`. The radius uses the blended height h, not sin(latitude), and the root becomes imaginary: above latitude 84.6 degrees at toCyl = 0.5, and 79.2 degrees at 0.9. Confirmed.
13. **Only the north pole is trimmed in Mercator.** `code/items/maps/Mercator.js:130`. The south edge has height log 0 = minus infinity, but the test removes only uv.y near +0.5. Trim both ends. Confirmed. (The same test is right in Stereographic, where only the north pole goes to infinity.)
14. **The rolling torus crosses its own axis.** `worlds/topology/cuttingTorus/src/CuttingTorus.js:17-21`. The distance to the axis is 1 + 1/rollU + sin(v)/rollV. With rollU = 1 it becomes negative once rollV < 1/2, down to −1.09 at rollV = 0.1. Undo rollU first. Confirmed.
15. **The figure-eight Klein bottle is covered twice.** `worlds/topology/kleinBottleFig8/src/params.js:7`. The long parameter runs to 4π, but u → u + 2π with v → −v is the same point. So Sweepout has already drawn everything when the slider is at one half. Confirmed.
16. **Height slices use the other bottle's limits.** `worlds/topology/kleinBottleFig8/src/KleinBottleFig8.js:71`. This surface has heights −1.25 to 1.25, so the slider does nothing below 0.24 or above 0.64. Confirmed.
17. **An extra annulus when p is odd.** `worlds/topology/solitar/src/params.js:7`. For p even and q odd, u in [0, π] covers one annulus twice. For p odd it draws two different annuli, so the surface no longer has the group a^p = b^q. Use u in [0, π/2]. Confirmed (nearest distance between the two halves is 0.60 for p = 3, q = 2).
18. **Not a Baumslag-Solitar complex.** `worlds/topology/solitar/src/BSolitar.js:145`. The ends of the annulus lie on two different linked circles, which gives the torus knot group ⟨a, b | a^p = b^q⟩. The group BS(p,q) needs both ends on the same circle. Confirmed for the drawn surface; whether the name was meant loosely is unknown.
19. **The loop is not lifted off the torus evenly.** `worlds/topology/torusFundamentalGroup/src/TorusFundamentalGroup.js:38`. The height should be `rad*Math.cos(t)`. As written, the loop lies exactly on the torus at the top and bottom and is half buried there. Confirmed.
20. **"Möbius Strip" button does not make one here.** `worlds/topology/morseFunctionPlotter/src/MorseFunctionPlotter.js:286-291`. It cuts v to [−π/2, π/2]. For the commented-out Boy's surface that is a Möbius strip; for the default torus it is an annulus. Confirmed.
21. **Reflections that are projections.** `worlds/hyperbolic_soccer/src/TriangleGroup.js:34-50`. A reflection is v − 2 B(v,n)/B(n,n) n; the 2 is missing. Also line 30 divides by B(v,v), not by the square root of its absolute value, and line 26 changes its argument, so computing R1 alters n1 from (1,0,0) to (1,0,−0.5). Lines 13-17 fix (2,3,7) and ignore p, q, r. Confirmed; nothing calls these yet.

**Broken pages and controls**

22. **cuttingTorus cannot load.** `worlds/topology/cuttingTorus/main.js:6` imports `{ World }`, but `code/World/World.js` has only a default export. Line 50 also passes the old arguments. Confirmed from the module rules.
23. **The two cutting folders are swapped.** `worlds/topology/cuttingCylinder/main.js:2` loads the torus and `worlds/topology/cuttingTorus/main.js:2` loads the cylinder. Confirmed.
24. **Typing a new curve breaks the frames.** `worlds/geometry/frenetFrameField/src/FrenetFrameField.js:171,181,189` call `this.frame`, but only the array `this.frames` exists. The tube changes, then an error is thrown and the frames stay on the old curve. Confirmed.
25. **Frames leave an open curve.** Same file, lines 234 and 239: `sMin` is added twice. On [−3, 2] the frames range over about −6 to 4. Confirmed.
26. **Missing textures.** `worlds/geometry/ctc/src/CTC.js:31-32` asks for `assets/textures/`; the files are in `3party/assets/textures/`. Confirmed.
27. **Parameters b and c overwrite a.** `worlds/topology/morseFunctionPlotter/src/MorseFunctionPlotter.js:151-156`. Hidden for now because b and c are commented out. Confirmed.
28. **Noise feeds on itself.** `worlds/topology/wobbleSphere/src/WobbleSphere.js:52-61` reads the already displaced vertex, so the shape depends on earlier frames and frame rate. Keep the original directions. Confirmed.
29. **Constructor argument ignored.** `worlds/topology/boysSurface/src/BoysSurface.js:254` always uses the defaults. Confirmed.
30. **Tube resolution ignored.** `code/compute/materials/ParametricTube.js:29`: `16.||options.tubeRes` is always 16. Confirmed.

**Wrong comments and names**

31. `worlds/topology/boysSurface/src/BoysSurface.js:65,74`: the comments for slice types 1 and 3 are exchanged. Type 1 is the band about the edge; type 3 is height. The menu is right. Confirmed.
32. `code/shaders/geometry/hopfMap.js:36-39`: the code computes q·e^(−is), not e^(is)·q. Each is a Hopf circle, but for different Hopf maps. Line 23 should say the lift fails at z = −1, not x = −1. Confirmed.
33. `worlds/topology/stereoProj/src/stereoProj.js:122-125`: `stereo` computes u and v but returns x and y. It is never called. Confirmed.
34. `worlds/topology/fixedPoint`: a copy of kleinBottle, with nothing about fixed points. Confirmed.

Main formulas checked and found right: Boy's surface (opposite edge points agree), both Klein bottles, inverse projection in stereoProj, projection in stereoCube, Lawson strip, equal ring areas in both sphereAndCylinder scenes, Mercator height, Hopf lift, rotations of R4.

### Differential equations, complex functions, color and geodesics

**Affect what you see**

1. **Flow lines collapse to points.** `code/items/odes/FlowLine.js:24, 57-65` with `code/compute/cpu/RungeKutta.js:47-48`. `step` changes the state in place and returns the same object, so every entry of `pts` is that one object. After 50 steps the 20 points of a trail were 1 distinct object. Fix: push `state.clone()`, or return a new state as the commented line did. Ran.
2. **3D arrows are perpendicular to the field.** `code/items/vector-calculus/VectorField3D.js:76, 134`. `lookAt` turns the z axis toward the target, but a cone points along y. Fix: turn the cone geometry by pi/2 about x once. This is the cause of the problem reported in `worlds/ode/vectorField3DPlotter/BROKEN.md`. Also `:34-47` lacks the half-step offset the 2D version has, so the grid runs from -10 to 9. Derived.
3. **Vibration frequencies ignore the shape.** With wave speed 1, up to one common factor:
   - Cylinder, `worlds/pde/eigenfunctionsCylinder/src/cylinderSetup.js:90`: uses sqrt(n^2 + m^2). Should be sqrt(n^2/R^2 + pi^2 m^2/h^2), where h is the `height` slider (half the length).
   - Rectangle, `worlds/pde/eigenfunctionsRectangle/src/rectangleSetup.js:59`: uses sqrt(n^2 + m^2)/2. Should be pi sqrt(n^2/a^2 + m^2/b^2), where a, b are the half lengths. A square has only the wrong overall speed; other rectangles have wrong ratios.
   - Torus, `worlds/pde/eigenfunctionsTorus/src/torusSetup.js:103`: uses sqrt(n^2 + m^2). Should be sqrt(m^2/r1^2 + n^2/r2^2), r1 = sin(pi a/2), r2 = cos(pi a/2). At the default a = 0.8, the modes (3,0) and (0,3) should have frequencies 3.15 and 9.71; the scene makes them equal. Derived.
4. **Hydrogen runs at the wrong rate.** `worlds/pde/hydrogen2DSlice/src/hydrogenSetup.js:75`. The energy is set to n. It should be -1/(2 n^2) in atomic units, so high states should be slower, not faster. Derived.
5. **Wrong zeros of Bessel functions.** `code/shaders/math/bessel.js:28-43`. The starting guess was fitted for n up to 5, but the disk sliders allow n up to 10. Newton lands on the wrong number for 19 of the 110 pairs, all with n >= 8. Examples: (m,n) = (0,8) gives 148.7, should be 24.352; (0,9) gives zero number 8; (1,9) gives -703. The rim then moves or the wrong mode appears. The 14-point rule itself is good to 0.009 for x up to 40. The comment at `:35` says 3 Newton steps; the loop does 5. Ran a double precision port against directly computed zeros; the GPU's exact wrong values may differ.
6. **Negative m breaks spherical harmonics.** `worlds/pde/eigenfunctionsSphere/src/sphereSetup.js:19-23` allows m from -15, but `code/shaders/math/legendre.js:13-34` divides by k1 (2m + k1) and takes its square root. For l = 4, m = -2 it gives NaN. It needs |m| and a sign. For m >= 0 it is right: normalized to 8e-5 for all l up to 15 by my quadrature. The Laguerre and hydrogen radial functions are also normalized correctly (7e-11). Ran.
7. **Color is taken from the neighboring point.** `code/compute/materials/createCSMShaders.js:26-54, 79-90`. `displace` writes `vVec2` and `vVec3`, and is called again for two neighbors to find the normal. The fragment shader gets the last write, from uv + (0, 0.01). Colors are therefore shifted against the shape on the cylinder and the torus, and on the sphere in the Modulus and Polar styles. This answers the comment "NO IDEA why this is more accurate" at `sphereSetup.js:149`. Fix: store the varyings after the neighbor calls. Derived from the call order.
8. **Two wrong functions in the modulus plot.** `worlds/complex/modulusPlot/src/ModulusPlot.js`:
   - `:45-49`: the axes are 2 uv, but tan is evaluated at uv, so the picture is |tan(z/2)|.
   - `:62-64`: there is no square root, so the picture is |1/(z^2-1)|^2. At z = (1+i)/2 the code gives 0.8; the modulus is 0.894.
   - `:42, 49` put the imaginary part on x; `:55, 65` put the real part on x. Derived.
9. **The compound product stops one factor early.** `worlds/complex/cExp/src/CExp.js:40-45` draws powers 0 to N-1 of 1 + z/N, so the chain ends at (1 + z/N)^(N-1), not (1 + z/N)^N. Derived.
10. **Heavy ball descent is only faster descent.** `code/items/geodesic-program/surface/Surface.js:343-356`. With step 0.005 and beta 0.75 the momentum forgets in about 4 steps, so it acts like plain descent with step 0.005/(1 - 0.75). In the comparison scene 2,493 of 2,500 balls reach the same low point either way, and one timed path took 4.1 times fewer steps. The formula is standard; the constants hide the effect. Ran a port.
11. **"Symplectic" steps are first order and lose energy.** `code/items/geodesic-program/Integrators/Symplectic.js:18-54`. Ruth's coefficients are right, but they need a force that does not depend on velocity. The geodesic acceleration (`Surface.js:303-317`) is quadratic in velocity. On the default surface, halving the step halves the position error (0.17, then 0.087 at t = 2), and speed squared drifts by up to 7 percent at the step used. A geodesic must have constant speed. Use Dop853, or a method made for this. Ran.
12. **Normalizing a vector uses the wrong length.** `code/items/geodesic-program/surface/Surface.js:232-233`. `applyMatrix3` changes V before the dot product, so it computes |gV| instead of sqrt(V . gV). In gravityDisk the starting speed should be 1 and is 0.23. Ran.
13. **Reflection divides by the wrong thing.** `Surface.js:259-260`. A unit tangent is t / sqrt(g(t,t)); the code divides by g(t,t). Bounces are right only where the edge is level. With velocity (1,1) on the default surface a bounce lost up to 16 percent of the energy. Ran.
14. **The integral curve's end balls drift away.** `code/items/odes/SlopeFIeldIntegralCurve.js:45-46, 101-106`. Both balls share one geometry, and `translate` adds to it at each update. The slope field scene updates every frame. Fix: set `mesh.position`. The curve also begins one step after the starting point (`:77-97`). Derived.
15. **Slope field starting point forgets the other coordinate.** `worlds/ode/slopeField2DPlotter/src/SlopeField2DPlotter.js:174, 182`. `thisObj.iniCond` is never updated, so moving x0 resets y0 to 0 and the reverse. The vector field scene does it correctly. The slider also says 50 rods per side when 100 are drawn (`:18, 37`). Derived.
16. **Light wave controls do nothing, and the sweep is wrong.** `worlds/colorvision/lightWave/src/LightWave.js:39-45` overwrites both sliders each frame. The wave is sin(f(t)(x - t/3)) (`code/items/misc/EMWave.js:60-63`) with f changing in time, so the pattern stretches about the point x = t/3, which moves ever farther away. The jumps grow with time. A sweep should accumulate the phase. Derived.
17. **The spectrum wave stands still.** `worlds/colorvision/spectrumDecomposition/src/SpectrumDecomposition.js:122, 127`. `waveData.t` is set but `update()` is called without it, so t stays 0. Derived.
18. **Zero modes give NaN.** The cylinder (`cylinderSetup.js:99-100`) and rectangle (`rectangleSetup.js:59-62`) divide by the frequency, and both sliders allow m = n = 0. Derived.

**Missing modes and labels**

19. **Half the modes are missing.** `worlds/ode/waveString/src/WaveString.js:18-19`, `rectangleSetup.js:53-57`, `cylinderSetup.js:77-88`. The interval is [-L, L], of length 2L. Fixed ends allow sin(k pi (x+L)/(2L)); the code has only even k. The fundamental arch cannot be shown. Free ends on the cylinder have the same gap. Derived.
20. **Dead or wrong controls.** `gridThickness` does nothing (`diskSetup.js:34-38`, `rectangleSetup.js:33-37`). The angle slider in gradientDescentSingle does nothing (`GradientDescentSingle.js:77`), because descent has no starting velocity. In `VectorField3DPlotter.js:104, 122` the yMax and zMax sliders are labelled yMin and zMin, and at `:135, 137` b and c are labelled a.
21. **Paused spiral does not follow its sliders.** `worlds/complex/complexSpiral/src/ComplexSpiral.js:227-234`. With animation off, changing a or b moves the curves but leaves the arrows, end balls and tangent line behind. In cExp the sliders stay tied to the first z after `CExp.js:84` replaces it. Derived.

**Formulas that are wrong but barely show here**

22. **Two Christoffel symbols are wrong.** `code/items/geodesic-program/parallel-transport/TransportIntegrator.js:48-49`. For a graph every symbol is f_k f_ij / (1 + |grad f|^2). So `Guuu` is fu fuu / denom and `Gvvv` is fv fvv / denom, without the extra terms. Along the left edge used by the stripes the length error stays below 0.3 percent. Along the line v = 0.3 the length of the transported vector grew from 1.1 to 53. Ran.
23. **Random points in a ball.** `code/utils/math/random.js:17-25`: the "sphere" is a cylinder, with radii from 1 to 1.414. It needs the factor sqrt(1 - z^2). `:33-34`: a uniform ball needs r^(1/3), not r^1.3333. 54 percent of points fall within half the radius; it should be 12.5. Ran.
24. **Inverse stereographic projection has the wrong sign.** `code/shaders/geometry/projectR4.js:23-27`. The forward map is p/(1+w), so the inverse is (2p, 1 - r^2)/(1 + r^2). The code has r^2 - 1. The round trip gives p/|p|^2, an inversion, which reverses orientation. `code/shaders/geometry/parameterizedKnots.js` uses it for knots, so a chiral knot would come out as its mirror image if drawn with this forward map. The copy at `code/utils/math/projectR4.js:15-18` also cannot run (`p.clone.multiplyScalar`). The torus scene uses only the forward map. Derived.
25. **Complex helpers.** `code/shaders/math/complex.js:9`: `HALF_PI_INV` is 1/(2 pi), not 2/pi. `:13-19`: the modulus of 0 is 0/0, so `cmod`, `csqrt`, `clog` and `cpow` fail at 0. `cpolar` (`:245`) returns angle first, then size. The other functions I checked by hand are right.
26. **Surface normal is not unit.** `Surface.js:245-249`: the third component is 1, should be 1/len. Length 1.40 at the origin. Nothing in these scenes uses it. Ran.
27. **A stop test that never stops.** `CustomScheme.js:17` passes the whole state where a position is expected. The grid makes its own check, so it does not show. Ran.
28. **Normals of short waves lag.** `createCSMShaders.js:40-54` uses a one-sided difference of 0.01 in uv. For the rectangle with n = 10 this shifts the shading by 18 degrees of phase. Derived.
29. **Unused and wrong.** `SpectrumDecomposition.js:87` subtracts the minimum where it should add it. `Rod.js:23-25` ignores a material passed to it, since it is stored in a local variable. `ParametricTube.js:29` always uses 16 sides.
30. **Fans and angles.** `GeodesicSpray.js:49-51` gives angles from -0.5 to 0.4 of the spread, so the fan is not centered. Equal angles in the chart are not equal on the surface, and curve "length" is coordinate time: starting speeds in the default fan run from 1.6 to 4.1. A choice of convention, but the labels do not say so. Ran.

**Suspected.** `ParametricCurve.js:9-20` builds its frame from the second difference. On a straight curve, such as the complex spiral at b = 0, that vector is parallel to the tangent and the tube should collapse. I did not look at it in a browser.

### Calculus and vector calculus

**Scenes that fail**

- `worlds/vcalc/iteratedIntegralPlotter/main.js:2`: imports `code/vignettes/vector-calculus/CartesianIntegralPlotter.js`. The folder `code/vignettes` does not exist, so the scene cannot load. The class is still at `worlds/vcalc/iteratedIntegralPlotter/src/IteratedIntegralPlotter.js`. Confirmed (file missing).
- `code/items/basic-shapes/Cylinder.js:15,48,51,101,104`: the shell passes JavaScript functions to `ParametricCurve`, the class that expects shader text and has no `setCurve`. It should import `ParametricCurveCPU`, as `Washer.js:11` does. In cylinderShellPlotter the slice, axis and formula controls all throw `this.topCurve.setCurve is not a function`, and the generated shader contains `uniform undefined radius;`, so the shell's rims cannot compile. Confirmed (run).
- `worlds/calculus/monteCarloAnimation/src/MonteCarloPlotter.js:73-74`: the counter has no upper limit. With N=1000 rods it reads `rods[1000]` on the 1000th frame, about 17 seconds at 60 frames per second, and throws. In this three.js the next frame is requested only after the callback returns, so the picture stops for good and Reset cannot restart it. Confirmed (run with N=50; same code).
- Same file, line 83, with `ValueRod.js:55`: Reset moves rods to x=−100 to hide them, but the test is `x < -100`, so they stay visible far to the left. Confirmed (run).
- `worlds/calculus/riemannSumAnimation/src/RiemannSumPlotter.js:239-242`: the count rises by 10 a second without limit, but only 1000 bars exist. After about 100 seconds the bars no longer reach the right end. At a count of 2000 the sum for f=1 on [0,1] is 0.5, not 1. Confirmed (run).
- `code/items/basic-shapes/GlassPanel.js:55`: `resize` treats a Group as a mesh and throws, so `BlackBoard.resize` and the `GraphOnBoard` setters throw too. No scene here calls them. Confirmed (run).
- `code/items/calculus/TangentLine.js:75`: `setF` calls `rod.resetRod`, which does not exist; it should be `resize`. No scene here calls it. Confirmed (run).
- `worlds/vcalc/partialDerivativePlotter/src/PartialDerivativePlotter.js:286`: a stray `s` after the semicolon raises `ReferenceError: s is not defined` whenever the z formula is edited. It is the last statement, so the edit still takes effect. Confirmed (run).

**Wrong mathematics**

- `worlds/calculus/diskRiemannSumPlotter/src/DiskRiemannSumPlotter.js:45,128`: `areaFn` returns `3.14/2 * r²`. The area of a disk is πr². The bars therefore add up to half the volume (9.861 against 19.731), with 3.14 used for π. If the half was meant to fit the picture, nothing says so. Confirmed (run).
- `code/items/calculus/Graph2DIntegral.js:20-21,75-79`: a comment says "right endpoint" sum. The code adds f(x_i)Δx before plotting at x_i, so the plotted value is f(x_0)Δx plus the right endpoint sum. It starts at f(a)Δx, not 0. The curve also stops one step before the right end. For cos x + x/(1+x²) on [−10,10] the error reaches 0.066. In ftcPlotter the secant slope at x=5 tends to 0.461 as h shrinks, while f(5)=0.476. Plot first, then add, for a left sum; better, use midpoints. Confirmed (run).
- `code/items/calculus/Graph2DIntegral.js:127-131`: for x past the right end, `getIntegral` returns an extrapolation that wraps back to the first points of the curve. In ftcPlotter with x=0.95, h=2 the second bar stands at 11 with height −1.05; the true value is −1.45. Confirmed (run).
- `code/items/vector-calculus/CartesianVarIntegrate.js:82-93`: the inner integral is a left sum with 10 steps. For the scene's own f it is too large by 5.3, 10.6, 15.5, 12.4 and 7.3 percent at x = −2, −1, 0, 1, 2. It then returns half the value (`z/2.`) with no label. Confirmed (run against the exact integral).
- `code/items/vector-calculus/CartesianSliceIntegrate.js:90,131` and `PolarSliceIntegrate.js:91,122`: the plotted slice integral is also halved without a label. Confirmed (run for polar; read for Cartesian).
- `worlds/calculus/DiskAndWasherPlotter/src/DiskAndWasherPlotter.js:170-174` and `cylinderShellPlotter/src/CylinderShellPlotter.js:167-171`: the background graphs omit constants. Turning by angle θ gives washer area (θ/2)(R²−r²) and shell area θ·radius·height, so for a full turn the factors are π and 2π. No label says they are missing. Confirmed (derived).
- Same two functions: the axis can be moved from −5 to 5, past the region. With the axis above both curves, R²−r² changes sign: outer 3, inner 0, axis 5 gives −21, though the solid has positive volume. Likewise x−axis is negative to the left of a vertical axis. Use |R²−r²| and |x−a|, and note that a region crossing the axis covers itself. Confirmed (run for washers, derived for shells).
- `code/compute/parametric/ParametricCurve.js:9-20`: N is the normalized second difference. That is normal to the curve only at constant speed. For (s, s², 0) at s=2, T·N = 0.97, so the tube is squashed nearly flat. The true normal needs the part along T removed. Where the acceleration vanishes, as on a typed straight line, N is 0/0. The scenes' default curve happens to be mild (|T·N| about 0.1 where sampled). Confirmed (calculated; the 0/0 is derived).
- `worlds/vcalc/parametricCurveSystem/src/ParametricCurveSystem.js:187-193`: `derivative` accepts the parameters a, b, c but evaluates the curve without them, so tangents belong to a=b=c=0. For y = s³−s+bs at s=0, b=1 it returns −1; the derivative is 0. Confirmed (run).
- `parametricCurveSystem/src/ParametricCurveSystem.js:145-157,326-327` and the same lines of logic in `parametricCurvePlotterGPU`: a curve is called periodic when its endpoints agree, and then s = time/2 grows forever. For the closed loop (s²−1, s³−s) on [−1,1], the ball is at (399, 7980) after 40 seconds. Reduce s to the interval. Confirmed (run).
- Mirror images: `graph3DPlotter.js/src/Graph3DPlotter.js:68`, `graph3DSystem`, `partialDerivativePlotter`, `RiemannSum2D.js:104` and `vectorComponents.js` draw (x,y,z) as (x,z,y). That map has determinant −1, so the picture is a reflection: right-handed axes appear left-handed. `Graph3D.js:113` and the Cartesian and polar volume classes correctly use (x,z,−y). A cross product drawn with the first convention would point the wrong way. Confirmed (derived).
- `worlds/vcalc/graph3DSystem/src/Graph3DSystem.js:114-131` and `parametricTangentPlane.js/src/ParametricTangentPlane.js:119-137`: to repair that reflection the marker on the flat domain is flipped (`newV = 1-vPos`), but the colors are not. The marked point therefore has different colors on the domain and on the surface. Confirmed (derived: the green part is cos(2πv+2) in one and cos(2πv−2) in the other).
- `worlds/vcalc/partialDerivativePlotter/src/PartialDerivativePlotter.js:224,352,381`: v is flipped by negating it, which is right only when the v range is symmetric about 0. With v in [1,3] the slice is drawn at v=−2. Use vMin+vMax−v. Confirmed (run).
- `code/items/basic-shapes/Vector.js:32,42`: the arrowhead, of height 0.3, is centered on the tip, so every arrow is 0.15 too long. Confirmed (run: length 2 is drawn as 2.15).

**Broken controls**

- `worlds/vcalc/parametricSurfacePlotter/src/ParametricSurfacePlotter.js:169-171`: unless the animation is on, every frame resets the magnification to 1, so the Homotopy slider never has a visible effect. With the animation on, or at 0, the formula divides by zero at h=0; the limit there is the tangent plane. The operation is a blow-up at a point rather than a general homotopy. Confirmed (derived).
- `worlds/vcalc/parametricPlaneAnimation/src/ParametricPlaneAnimation.js:200`: the Vy slider writes `params.uz` instead of `params.vz`. The u arrow then uses the wrong value and leaves the plane. Confirmed (run: moving Vy changed uz from 0.25 to 1.5).
- Same file, lines 108-109 and 180: u and v are built with their second and third coordinates exchanged relative to the shader's plane (lines 118-122). The animation hides this. Lines 135-136 compute y and z with the x coefficients, but nothing uses them. Confirmed (run for the unused function, derived for the rest).
- `worlds/calculus/ftcPlotter/src/FTCPlotter.js:168,178`: changing the domain sets the shaded area to run from xMin to x, instead of x to x+h, until x or h is moved. Confirmed (run: [5,7] became [−10,4.25]).
- `worlds/calculus/riemannSumPlotter/src/RiemannSumPlotter.js:32-34,47`: `setRange` stores `this.domain`, but `update` reads `this.range`; and lines 179-182 never pass a new formula to the running block. The block keeps integrating the original function on the original interval. Confirmed (run: block 2, bars 9.68, then 44).
- `worlds/calculus/cylinderShellPlotter/src/CylinderShellPlotter.js:153-154,205,295,331`: `x` is a fraction from 0 to 1, but these lines use it as a coordinate. At the start the shell is at 7.5 and its marker at 0.75. Line 338 converts it properly. Confirmed (run).
- `code/items/calculus/AreaBetweenCurves.js:54-55`: the parameters a, b, c are dropped, so the shaded regions ignore those sliders. Confirmed (run: curve at 3, region still at 2).
- `DiskAndWasherPlotter.js:350-358`: the marker is not updated when a, b or c changes (it stayed at 4 while the integrand became 9). Confirmed (run).
- `worlds/vcalc/parametricLineAnimation.js/src/ParametricLineAnimation.js:23-38`: the sliders open at v=(1, 0.5, 0), p=(1, 2, −1), but the picture shows v=(1, −2, −1), p=(0, 1, 2). Confirmed (run).
- `worlds/calculus/secantLinePlotter/src/SecantLinePlotter.js:49`: passes `mainColor`, but `SecantLine.js:39,53` reads `color`, so the secant is white. Line 86 starts the 0 to 1 slider with the coordinate −2.6. Confirmed (run for the color, derived for the slider).
- `worlds/calculus/riemannSumSequencePlotter/src/RiemannSumSequencePlotter.js:166,168`: the sliders for b and c are both labeled "a". Confirmed (read).
- `worlds/vcalc/iteratedIntegralPlotter/src/IteratedIntegralPlotter.js:60-75`: the limits for x and y are labeled rMin, rMax, tMin, tMax, left over from the polar scene. Confirmed (read).
- `Graph3DSystem.js:189-190` and `ParametricTangentPlane.js:181-182`: the first v tangent is computed with the u functions and with the slider fraction in place of the coordinate. It points along x. The first animated frame corrects it. Confirmed (run).

**Smaller shared faults**

- `code/items/calculus/Graph2D.js:69-73`: samples i=0 to res−1 of res steps, so each graph stops one step short of its end ball. `functions_singleVar.js:9-12` omits the right end in the same way when finding the range. Confirmed (derived).
- `code/items/calculus/Graph2DIntegral.js:108`: a whole point is passed as the y coordinate, so the end ball has no valid position. Confirmed (run).
- `code/items/basic-shapes/Rod.js:23-25,44`: a supplied `material` is stored in a local variable and ignored. Confirmed (run).
- `code/World/template/lights.js:21`: `direction2.addToScene` adds `direction`, so the second light is never in any scene. Confirmed (derived).

### Ray tracing and woodcuts

**Woodcuts**

1. **The surface never redraws. Confirmed.** `code/packages/woodcuts/Plot/PlotGPU.js:84-92`: the whole body of `update()` is commented out. In all six woodcuts a surface slider moves the geodesics but leaves the old surface, so the curves leave the sheet.
2. **Typing a formula throws. Confirmed.** `worlds/woodcut-orig/graphingCalc/src/GraphingCalc.js:80`: ``value`\n` `` calls a string as a function (TypeError; a `+` is missing). Even without the error, line 83 replaces `F` but not the derivatives or the parametrization, which captured the old `F`; the call to `update` is commented out.
3. **The second `a` slider undoes itself. Confirmed by reading.** Same file, 92-96: it passes the `a` captured when the panel was built, not the new value. Its range is 0 to 1 while `a` starts at 2.
4. **Wrong Christoffel symbols. Confirmed.** `code/packages/woodcuts/Parallel/TransportIntegrator.js:48-49`. For a graph, Gamma^k_ij = f_k f_ij / (1 + f_u^2 + f_v^2), so Guuu = fu fuu / denom and Gvvv = fv fvv / denom. The code adds extra terms (-fu fv fuv + fv^2 fvv, and the mirror). The other four are right. The effect in these scenes is small because the launch edge is nearly flat: at most about 0.2 degrees (ripples), and zero for waves, where the extra terms cancel. The geodesic equation, `worlds/woodcut-orig/Surface.js:226-247`, is correct.
5. **Transported vectors sit at the wrong place by about 1%. Confirmed.** `code/packages/woodcuts/Parallel/ParallelTransport.js:16-22,24-37,54-58`: the guide has samples at i/100 for i = 0..99, but the spline stretches them over [0,1]. The vectors are then stretched a second time, so `getVector(t)` pairs a position with a vector from slightly earlier on the guide. The guide also stops at 99% of its length.
6. **Stripes are not centred on "Position". Confirmed.** `worlds/woodcut-orig/GeodesicStripes.js:77-78` uses i/N, so the last launch is one gap short. In bump-center the setting is 0.286 and the launches average 0.024. Use i/(N-1), or (i+1/2)/N.
7. **Exported normals are wrong twice. Confirmed.** `worlds/woodcut-orig/Surface.js:168-183`: x and y are divided by the length but z is left at 1; it should be 1/len. At (1, 0.7) the "unit" normal has length 1.11 to 1.23 on the five fixed surfaces. `worlds/woodcut-orig/Geodesic.js:78` then evaluates it at (pt.x, pt.y), but pt.y is the height; v is -pt.z. This affects the "Download All" file.
8. **Reflection formula off by a factor. Confirmed by derivation, unused in these scenes.** `worlds/woodcut-orig/Surface.js:157-166` divides the tangent by its squared length, not its length. The result is -v + 2<v,t>t/|t|^4 where it should be /|t|^2. Right only when |t| = 1. The same code is live in `code/packages/woodcuts/Surface/Surface.js:158,292-296`, used by the billiards there.
9. **Exported formulas do not match the surface. Confirmed.**
   - `bump-center/src/BumpCenter.js:51` writes a minus sign; the surface is +a exp(...). It is also named `BumpDown`.
   - Both bump files write (u-c)^2; the code uses u^2.
   - `ripples/src/Ripples.js:50` writes 1+u^2-(v-c)^2 and drops a bracket; the code uses 1+u^2+(v-c)^2.
10. **"Direction" is not an angle. Confirmed.** `worlds/woodcut-orig/GeodesicStripes.js:60`: the launch is (1, sin(pi x/2)), so the slider's end is 45 degrees in the chart, not 90.

**Ray scenes**

11. **Rough glass breaks Snell's law on the way out. Confirmed.** `code/items/raytrace/interaction/scatter.js:35-41` blends two unit vectors without renormalizing. `refractIn` (14-30) and `TIR` (71-77) assume unit length. For 30 degrees inside glass the exit should be 48.6 degrees; with length 0.96 the code gives 52.5. This is live in onebounce-glass-multiple, roughness 0.2. Normalize in `mix`.
12. **Rough reflection sends rays into the ball. Confirmed.** `code/items/raytrace/OneBounce.js:124-129` computes the cosine-weighted `diffuseVec` and then blends with the raw `randomVec`. At roughness 1, 47% of rays head into the surface. At the default 0.3 there is no effect.
13. **"Move off the surface" turns the ray and does not move it. Confirmed.** `OneBounce.js:146-149`: `TVec.add` adds to the direction. Grazing rays then register an instant hit: 6% of diffuse rays stop where they start, 24% of all rays at roughness 1. `Path.js:74` does it correctly, on `pos`.
14. **Scattering steps are about a third of the stated mean free path. Confirmed.** `OneBounce.js:187-194`: the direction shrinks with each blend and is then multiplied by the step length. With mfp 0.05 and isotropy 0.5 the measured mean step is 0.018.
15. **The exit point of a scattering walk is overwritten. Confirmed.** `OneBounce.js:203` stores `tv.pos` itself, not a copy, and later motion changes it, so the last two points coincide (251 of 269 walks in a run). The drawing barely changes because the ray leaves in the same direction.
16. **Exit refraction runs only for walks that never exit. Confirmed by reading.** `OneBounce.js:197-205` returns early; lines 215-218 are reached only when the step limit runs out inside. Harmless at the index 1 used here.
17. **Reflection at normal incidence is counted twice. Confirmed.** `scatter.js:43-67` with `OneBounce.js:106`: for index 1.5 the reflected share should be 4%; the code gives 8.3%, because the 4.5% base chance is added to Schlick's own 4%. The arguments `normal` and `incident` are also swapped in the call, which is harmless since only their dot product is used.
18. **The t slider crashes. Confirmed by reading.** `worlds/raytrace/phong-triple/src/test.js:77,84` uses `this.path`, which does not exist; the paths are `path1` to `path3`.
19. **Misleading names.** `raytrace/multipixel-pathtrace` and `Path.js` do mirror reflection only (`Path.js:69`), whatever the material's diffuse or refraction chances. `multipixel-pathtrace/src/test.js:28` has `new Vector3(0,0,4,8)`: a comma for a point, so rays start at z = 4 and not 4.8.
20. **About a quarter of mirror paths die in mid-air. Confirmed.** `code/items/raytrace/Path.js:32-51,58-59`: a ray skimming a wall uses up its 100 marching steps before it lands. Nothing is then within 0.001, so the path stops and is coloured dark red, "missed the lamp". In 300 paths near the single-pixel aim, 228 met a lamp, 71 ended this way and 1 used all 500 bounces. In single-pixel-two-paths the second path ends like this, 0.0027 from the ceiling. With only balls and planes, exact intersection removes the fault.
21. **Minor.** `single-pixel-progressive/src/test.js:61` advances the counter while paused, so the reveal jumps on resume.

## Smaller things the kit lacks

None of these decided a status. Each would shorten several rebuilds.

**Black holes, dynamics and compute**

- **Family of trajectories.** Several scenes solve one ODE from many starts and redraw on a slider. Doable by hand with record and tube, but a helper would shorten bh3, bh4 and pendulum. many curves covers only the drawing.
- **Rotating and projecting R^4.** pentagramMap needs it for points and Hopf pictures would use it too. Small, perhaps part of Lie groups.
- **Many moving balls.** The chain, grid and spring scenes all want one InstancedMesh updated from a state vector. Short enough for the author, so not counted as missing.

**Topology, maps and geometry**

- **Show part of a surface.** Boy's surface, both Klein bottles and the Morse scene all need the same small material: keep points where a scalar is below a level and draw a dark line at the level, over a glass copy. It can be written by hand today, so I did not count it as missing. It belongs beside `gridInk`.
- **The live sheet should also accept a triangle mesh**, for threeSphereMesh.
- **Closed surfaces need matching normals at the seam.** `sheet` computes normals on an open grid, so a glossy closed surface can show a line there. `demos/pinkall/scene.ts` repairs this by hand.
- **Surfaces in the 3-sphere.** Solitar, the round-edged Möbius strip and the trefoil tube share one step: rotate in R4, project, and leave out cells near infinity.

**Differential equations, complex functions, color and geodesics**

- **Motion constrained to a surface with a potential, and walls.** `geodesic` has no force term and stops at the edge. The gravity scenes need gravity, drag and reflection in the surface metric. An author can write this, but it is easy to get wrong: World did, twice (items 12 and 13).
- **Many starting points for one flow.** Balls or streaks advanced together with one frame clock. Dop853 can take them as one large system: 900 balls under gravity cost about 4 ms per frame in my test, with one shared step size. The GPU version is in `demos/_shared/studies/particleFlow.ts`, not in kit.
- **A tube that accepts repeated points.** Polygonal paths such as partial sums have them, and `tube` refuses.

**Calculus and vector calculus**

- **A cutoff in a sheet's material** at a chosen parameter value (u < u0) or height. It would give the sweep of a solid of revolution, the half glass graph and the level set shading without resampling. An author can write it now as a custom material, but at least three scenes here want it.
- **A solid under a graph**: top, walls and floor over a rectangle, a region between curves, or a polar sector. World has three separate classes for this. `sheet` can draw each face, so it is a convenience.
- **A flat domain linked to its surface**: same colors, same moving point, same coordinate lines. Four vcalc scenes rebuild it.
- **Axis convention.** Any scene that puts z upward should use (x, z, −y) in three.js. World is split between that and its mirror image.

**Ray tracing and woodcuts**

- **Straight rods with balls at the joints**, many paths in one draw call, with "show the first N segments". Every bounce and march scene needs it. `pathTubes` is built for smooth curves.
- **Seeded random numbers.** The scattering scenes draw fresh samples each frame and flicker.
- **Writing curves with surface normals to a text file.** The woodcuts exist to be cut; "Download All" is their purpose.

## What to know about each scene

Worth runs from 1 to 5 and judges the mathematics and the picture together. "Would help" lists pieces that improve the scene but do not block it.

### blackhole

| Scene | Status | Worth | Note | Would help | Evidence in World |
| --- | --- | ---: | --- | --- | --- |
| `bh2` | Skip | 2 |  | spacetimes, many curves | worlds/blackhole/bh2/Objects.js:28 |
| `bh3` | Ready | 4 | Six-dimensional right side of a few lines, one tube per ray, terminal event at the horizon. The launch offset 2.5901446 is the critical value for starting at x=-10 (computed 2.5901578); from infinity it is 3*sqrt(3)*M = 2.598. The demos schwarzschild-geodesic-project and bh-geodesics-2d are on the older src/ library, so they do not supersede. | spacetimes, many curves | worlds/blackhole/bh3/Objects.js:29; code/items/misc/BlackHole.js:31 |
| `bh4` | Ready | 4 | By symmetry all 41 rays are one solution rotated about the axis. Combine with bh3 as two launch patterns of one study if preferred. | spacetimes, many curves | worlds/blackhole/bh4/Objects.js:48 |
| `bh5` | Skip | 2 |  | spacetimes | worlds/blackhole/bh5/Objects.js:48 |
| `bh6` | Skip | 2 |  | spacetimes | worlds/blackhole/bh6/Objects.js:49 |
| `emdbh-planar` | Ready | 3 | alpha = 4 recovers Majumdar-Papapetrou, so one study could cover both. Needs a stopping rule near a hole: at alpha = 2 the default ray falls in and World draws a spurious ejected ray. | metrics in any dimension, Hamiltonian systems, spacetimes | code/items/geometry/EMDBH.js:63-121 |
| `mpbh-binary` | Ready | 4 | Keep the list of holes as data: the four mpbh scenes marked Skip are this program with other lists. One ray at tolerance 1e-11 took about 70 ms in Node, so moving a slider is fine. The kit demo light-cone treats two holes too, but draws wavefronts in a plane, not single rays in space. | metrics in any dimension, spacetimes, many curves | worlds/blackhole/mpbh-binary/src/Extremal.js:24 |
| `mpbh-colinear` | Skip | 2 | The default ray is captured early. | metrics in any dimension, spacetimes | worlds/blackhole/mpbh-colinear/src/bhLine.js:9 |
| `mpbh-cube-rosette` | Skip | 3 | The rosette is a good preset, but its launch 0.9015 and length 98.72 fit World's inaccurate integrator. With an accurate solver that ray does not close; the best near-return in a coarse scan was near 0.905. Find it again by shooting. | metrics in any dimension, spacetimes | worlds/blackhole/mpbh-cube-rosette/src/Extremal.js:26 |
| `mpbh-octahedron` | Skip | 3 |  | metrics in any dimension, spacetimes | worlds/blackhole/mpbh-octahedron/src/Extremal.js:69 |
| `mpbh-planar` | Skip | 3 |  | metrics in any dimension, spacetimes | worlds/blackhole/mpbh-planar/src/Extremal.js:52 |
| `schwarzschild-geodesics` | Skip | 3 | Meant to grow and shrink the rays in time, but the time is frozen by a bug. The point source makes a useful second launch pattern for bh4. | spacetimes, many curves | worlds/blackhole/schwarzschild-geodesics/BlackHoleGeodesics.js:104 |

### calculus

| Scene | Status | Worth | Note | Would help | Evidence in World |
| --- | --- | ---: | --- | --- | --- |
| `DiskAndWasherPlotter` | Close | 3 | No volume is ever computed. The graph omits the factor π (θ/2 for sweep θ). A full surface of revolution with a cutoff in its material gives the sweep without rebuilding; a new axis or formula needs a rebuild. Opens at angle 0. | moving sheet, integrals, typed formula | worlds/calculus/DiskAndWasherPlotter/src/DiskAndWasherPlotter.js:170-174 |
| `areaFunctionPlotter` | Close | 3 | The formula may contain the time t. Pairs naturally with ftcPlotter: this one defines the area function, that one differentiates it. The bars are only a fill, so a filled area replaces them. | integrals, bars and slices, typed formula | worlds/calculus/areaFunctionPlotter/src/AreaFunctionPlotter.js:186-189 |
| `cylinderShellPlotter` | Close | 3 | Slice, axis and formula controls are broken in World (see notes). The graph omits 2π (θ for sweep θ). Best shown beside the washer scene: same region, two ways to slice. | moving sheet, integrals, typed formula | worlds/calculus/cylinderShellPlotter/src/CylinderShellPlotter.js:167-171 |
| `diskRiemannSumPlotter` | Close | 2 | The bars show (3.14/2)f², half the disk area. Both sums are computed but no value is shown. | integrals, graph figure, typed formula | worlds/calculus/diskRiemannSumPlotter/src/DiskRiemannSumPlotter.js:43-46 |
| `ftcPlotter` | Close | 4 | World's running sum is off by one step, so the secant slope at x=5 tends to 0.461 rather than f(5)=0.476. Use an accurate integral. Draw the tangent of slope f(x) as well. | integrals, bars and slices, typed formula | worlds/calculus/ftcPlotter/src/FTCPlotter.js:127-144 |
| `monteCarloAnimation` | Close | 2 | Stops with an error after 999 samples. A rebuild must show the running mean and its error of order 1/√n, which is the point. | integrals, bars and slices, typed formula | worlds/calculus/monteCarloAnimation/src/MonteCarloPlotter.js:71-78 |
| `newtonMethodPlotter` | Close | 3 | The number of steps is fixed at 2. The kit's newton returns only the final state, so the author writes the step to draw it. Near a critical point the next guess jumps very far (x0=0 gives 20000), so clip. | typed formula | worlds/calculus/newtonMethodPlotter/src/NewtonsMethodPlotter.js:48 |
| `riemannSumAnimation` | Skip | 1 | Carry over the growing count as a play button. After 100 seconds the count passes the 1000 allocated bars and the picture goes wrong. | graph figure | worlds/calculus/riemannSumAnimation/src/RiemannSumPlotter.js:239-242 |
| `riemannSumPlotter` | Close | 3 | The sum is computed but never displayed as a number. The running block ignores changes of domain and formula. | integrals, graph figure, typed formula | code/items/calculus/RiemannSum.js:85-116 |
| `riemannSumSequencePlotter` | Close | 3 | Up to about 14,900 bars, redrawn every frame. All convergence is visible in one still image, which is rare. | integrals, typed formula | worlds/calculus/riemannSumSequencePlotter/src/RiemannSumSequencePlotter.js:66-78 |
| `secantLinePlotter` | Close | 2 | The formula is fixed in the code. World's own picture is only tubes and balls, which the kit can already draw; marked Close because the whole scene is a flat graph on a board with axes. | typed formula | worlds/calculus/secantLinePlotter/src/SecantLinePlotter.js:41-64 |

### colorvision

| Scene | Status | Worth | Note | Would help | Evidence in World |
| --- | --- | ---: | --- | --- | --- |
| `dichromat` | Skip | 2 |  | integrals, color science | worlds/colorvision/dichromat/src/Dichromat.js:18-36, 45-59 |
| `lightWave` | Ready | 3 | Two updated tubes with a few arrows make the point; World fills each wave with 1000 bars. E x B does point along the motion here. The wave lurches because the frequency is swept incorrectly (see notes). | moving sheet, bars and slices, color science | worlds/colorvision/lightWave/src/LightWave.js:39-45; code/items/misc/EMWave.js:60-63 |
| `manvsdog` | Close | 4 | The response curves are invented bumps, not measured data; color science would supply real ones. To make the point, let the viewer change the spectrum along the kernel of the dog map and watch only the human numbers move. | integrals, color science, graph figure | worlds/colorvision/manvsdog/src/ManVsDog.js:12-53 |
| `monochromat` | Close | 3 | Kept beside manvsdog because of its N slider: this is the integral itself being built. | integrals, color science, graph figure | worlds/colorvision/monochromat/src/Monochromat.js:62-69; code/items/basic-shapes/BarGraph.js:79-98 |
| `spectrumDecomposition` | Close | 2 | The bar graph of the spectrum is commented out, so the code shows only a rod rising and falling. The point needs the graph, hence Close. The wave does not travel, though the code meant it to (see notes). | color science, bars and slices | worlds/colorvision/spectrumDecomposition/src/SpectrumDecomposition.js:49-50, 99, 115-133 |
| `trichromat` | Skip | 3 | Keep its sweeping narrow band as one of the spectra in the rebuild. Its path in R3 is the spectral curve. | integrals, color science | worlds/colorvision/trichromat/src/Trichromat.js:12-41 |

### complex

| Scene | Status | Worth | Note | Would help | Evidence in World |
| --- | --- | ---: | --- | --- | --- |
| `cExp` | Ready | 4 | Expose N and mark e^z: without them the limit, which is the point, is not visible. In 3D use one InstancedMesh for rods and one for joints. Do not use tube: it refuses repeated points, which occur at z = 0. The last vertex is one factor short (see notes). | complex numbers, graph figure, balls and rods | worlds/complex/cExp/src/CExp.js:35-46 |
| `complexSpiral` | Ready | 4 | Six arrows are six ArrowHelpers. At b = 0 the World curve collapses to a flat strip because its frame needs curvature; the kit tube does not have this problem. | complex numbers, graph figure, arrow field | worlds/complex/complexSpiral/src/ComplexSpiral.js:252-273 |
| `modulusPlot` | Ready | 4 | Two of the four choices plot the wrong function (see notes). World colors by height only, not by phase; adding phase needs complex numbers. Heights are not clipped, and ∣e^z∣ reaches about 3000. | complex numbers, lit field | worlds/complex/modulusPlot/src/ModulusPlot.js:34-69 |
| `powerSeries` | Ready | 4 | A natural companion to cExp; the two limits could share one page. In 3D use InstancedMesh, not tube, since late partial sums coincide. | complex numbers, graph figure, balls and rods | worlds/complex/powerSeries/src/CplxPowerSeries.js:30-44, 107-112 |

### compute

| Scene | Status | Worth | Note | Would help | Evidence in World |
| --- | --- | ---: | --- | --- | --- |
| `Attractors/lorenzAttractor` | Skip | 4 |  | GPU simulation, point cloud | worlds/compute/Attractors/lorenzAttractor/lorenzSystem.js:35 |
| `Attractors/sprottAttractor` | Later | 3 | World runs it at A = 12.07, B = 4.46 by mistake; its own library lists 2.07 and 1.79. Little new work after demos/lorenz, whose GPU code lives in the demos, not the kit. A single long orbit as a tube is possible today but loses the cloud. |  | worlds/compute/Attractors/sprottAttractor/sprottSystem.js:27 |
| `pentagramMap` | Close | 5 | Checked: F1 and F2 are preserved, commute for the bracket {a,b}=ab, {c,d}=cd, and the flow X1 is the one generated by F1. A single orbit computed on the CPU makes the point, so GPU simulation is only a help. World uses the map, not the flow. I did not establish which polygons (a,b,c,d) describes; ask Steve. | GPU simulation, implicit surfaces | worlds/compute/pentagramMap/src/PentagramMap.js:351-407 |
| `springCube` | Later | 3 | Balls fit in one InstancedMesh. Ten steps of 0.003 per frame with up to 28 springs per mass is the reason for the GPU. | balls and rods | worlds/compute/springCube/src/springSetup.js:69 |
| `springGrid` | Skip | 2 |  | spring networks, GPU simulation, balls and rods | worlds/compute/springGrid/src/SpringGrid.js:71 |
| `springSurface` | Later | 4 | The simulator underneath does not do what it says (see the notes); rebuild from the equations. The forces alone could be tried first with spring networks on the CPU at smaller size. | lit field | worlds/compute/springSurface/src/SpringSurface.js:125 |
| `surfaceCurvature` | Close | 5 | Counted on a fixed or slider-driven surface; the default ripple would also need moving sheet. surfaceGeometry already returns both curvatures and the normal. Use exact derivatives instead of differences. | typed formula, moving sheet | worlds/compute/surfaceCurvature/src/SurfaceCurvature.js:226 |

### dynam-sys

| Scene | Status | Worth | Note | Would help | Evidence in World |
| --- | --- | ---: | --- | --- | --- |
| `2-body/coOrbit` | Ready | 2 | As written the pair is unbound: relative speed 3.3 exceeds the escape speed 2.10, so they fly apart. Choose speeds below escape. Trails are broken by a bug. The kit demo kepler-replay shows one precessing planet, not two bodies. |  | worlds/dynam-sys/2-body/coOrbit/params.js:17 |
| `3-body/accelerator` | Ready | 4 | Space is needed, so planarThreeBody does not apply; write the 18-dimensional right side. An accurate solve confirms the ejection (height -689 at time 200). Reducing the masses from 25, 25, 2.5 to 5, 5, 0.5 gives the oscillator scene, so a mass control shows both. |  | worlds/dynam-sys/3-body/accelerator/params.js:4 |
| `3-body/eject` | Skip | 3 | An accurate solve confirms the escape, starting around time 120. Worth keeping as a preset. |  | worlds/dynam-sys/3-body/eject/params.js:4 |
| `3-body/fig8` | Skip | 4 |  |  | worlds/dynam-sys/3-body/fig8/params.js:5 |
| `3-body/oscillator` | Skip | 3 | Stays bound to time 600 in an accurate solve. |  | worlds/dynam-sys/3-body/oscillator/params.js:4 |
| `5-body/twoByTwo` | Ready | 2 | The lower pair is unbound and flies apart (relative energy +1), so the picture suggested by the name never happens. Pick bound pairs first. |  | worlds/dynam-sys/5-body/twoByTwo/params.js:28 |
| `OscillatorChain/Circle-Dynamics` | Ready | 3 | One InstancedMesh. Exact solution available from the dispersion law omega = 2∣sin(k/2)∣. The kick has net momentum, so the whole ring also drifts. World's stretch factor goes negative and flips balls: choose a positive scale. | spring networks, eigenvalues | worlds/dynam-sys/OscillatorChain/Circle-Dynamics/src/CircleDynamics.js:38 |
| `OscillatorChain/Interval-Dynamics` | Skip | 2 |  | spring networks, eigenvalues | worlds/dynam-sys/OscillatorChain/Interval-Dynamics/src/IntervalDynamics.js:46 |
| `OscillatorGrid/RectangleDynamics` | Ready | 2 | One InstancedMesh and a short linear right side. Only the y component is kicked, so the x component stays zero. Height shows size of strain, not density. | spring networks, eigenvalues | worlds/dynam-sys/OscillatorGrid/RectangleDynamics/src/RectangleDynamics.js:54 |
| `OscillatorGrid/Square3D` | Close | 2 | Doubtful: the four-neighbour force could be written by hand in about 15 lines, which would make it Ready. A good first test for spring networks: no diagonal springs, one kind of pin. | moving sheet, balls and rods | worlds/dynam-sys/OscillatorGrid/Square3D/src/Square3D.js:80 |
| `choreography/example` | Ready | 5 | T in the table is already a third of the period. Integrate to T and join the paths of A, C, B. With the kit's solver 330 of the 345 rows close to 1e-4 that way; rows 5, 19, 20, 21 need the order A, B, C; row 251 misses by 0.06. Not superseded by demos/figure-eight, which shows only the eight. | graph figure | worlds/dynam-sys/choreography/Choreography.js:93; choreography/example/main.js:5 |
| `doublePendulum` | Skip | 4 |  |  | worlds/dynam-sys/doublePendulum/src/DoublePendulumSim.js:153 |
| `hyperbolic-spring-damped` | Skip | 2 | Its equation is wrong: a square is missing. See the notes. |  | worlds/dynam-sys/hyperbolic-spring-damped/src/DampedSpring.js:60 |
| `hyperbolic-spring` | Ready | 4 | Correct system: l'' = sinh(l)cosh(l) h'^2 - (2k/m)(l-l0), h' = H/cosh^2(l). World ignores k and m. It draws flat coordinates; a Poincare disk or a surface of curvature -1 would show the geometry. | Hamiltonian systems, Lie groups | worlds/dynam-sys/hyperbolic-spring/src/HyperbolicSpring.js:47 |
| `inhomogeneous-spring` | Ready | 4 | Doubtful, since the mathematics must be new. With metric dl^2 + f(h,l)^2 dh^2, f even in l, the masses stay at (h, l) and (h, -l) and their distance is 2l, so the motion is a four-dimensional ODE with derivatives of f from jet. | Hamiltonian systems, lit field | worlds/dynam-sys/inhomogeneous-spring/src/InhomogeneousSpring.js:24 |
| `pendulum` | Ready | 3 | demos/pendulum is on the older src/ library and does not supersede. A phase portrait beside it would add most. | graph figure | worlds/dynam-sys/pendulum/src/PendulumSim.js:78 |

### geodesic-program

| Scene | Status | Worth | Note | Would help | Evidence in World |
| --- | --- | ---: | --- | --- | --- |
| `geodesic` | Skip | 3 | What the existing demo lacks is the choice of surface: World lets you change a and b and type the height. | typed formula | worlds/geodesic-program/geodesic/src/SingleGeodesic.js:33, 59-72 |
| `geodesicSpray` | Skip | 4 | World spaces directions equally in the chart, not on the surface. | typed formula, many curves | worlds/geodesic-program/geodesicSpray/src/Board.js:25-26 |
| `geodesicStripes` | Skip | 4 |  | typed formula, many curves | worlds/geodesic-program/geodesicStripes/src/Board.js:21; code/items/geodesic-program/trajectories/GeodesicStripes.js:83-90 |
| `gradientDescentComparison` | Ready | 3 | With World's numbers momentum only makes the balls about 4 times faster: 2,493 of 2,500 reach the same low point either way. Use a larger step or beta near 1, with sliders, to show balls escaping shallow wells. The flat arrow field is a backdrop, not the point. | arrow field, typed formula, many curves | worlds/geodesic-program/gradientDescentComparison/src/GradientDescentComparison.js:15-55; code/items/geodesic-program/surface/Surface.js:343-356 |
| `gradientDescentGrid` | Ready | 3 | One InstancedMesh. Coloring each ball by where it ends would show the basins. Include gravityDescentGrid as a switch. | arrow field, typed formula, lit field | worlds/geodesic-program/gradientDescentGrid/src/GradientDescentGrid.js:15, 24-29, 47 |
| `gradientDescentSingle` | Close | 3 | Also draw the path in the flat map, so the arrows and the path can be compared. World draws it only on the graph. demos/vector-field-gradient is on the older src/ library. | typed formula | worlds/geodesic-program/gradientDescentSingle/src/GradientDescentSingle.js:26-38, 77 |
| `gradientSurface` | Skip | 2 |  | typed formula | worlds/geodesic-program/gradientSurface/src/GradientDescentSingle.js:37 |
| `gravityDescentGrid` | Skip | 3 | Make it a switch in gradientDescentGrid. I ran 900 balls with drag through Dop853 as one system of 3,600 numbers: about 4 ms per frame. | typed formula, Hamiltonian systems | worlds/geodesic-program/gravityDescentGrid/src/GravityDescentGrid.js:24-29 |
| `gravityDisk` | Ready | 4 | The drag (0.2 times speed squared) is written into Surface.js and not shown. Reflection at the edge is a few lines, but must use the surface metric; World gets it wrong (see notes). | arrow field, typed formula, Hamiltonian systems, many curves | worlds/geodesic-program/gravityDisk/src/GravityDisk.js:20-43; code/items/geodesic-program/surface/Surface.js:319-333 |

### geometry

| Scene | Status | Worth | Note | Would help | Evidence in World |
| --- | --- | ---: | --- | --- | --- |
| `ctc` | Ready | 2 | Purely a sculpture. No spacetime appears in the code. Use closed: true. |  | worlds/geometry/ctc/src/CTC.js:12-24 |
| `curvature-torsion` | Ready | 5 | Checked in Node: Dop853 in dimension 12 with record gives the right helix both ways from 0. World starts as a straight line because a = 0. Fixed choices such as constant, a*s and sin(s) carry the point without typing. | typed formula, graph figure | worlds/geometry/curvature-torsion/src/SpaceCurve.js:16-40 |
| `frenetFrameField` | Close | 3 | The default curve winds four times round a torus. One moving frame alone would be Ready with three arrows; the field of 180 arrows is what is missing. | typed formula | worlds/geometry/frenetFrameField/src/FrenetFrameField.js:29-31, 38 and 91-98 |
| `pythagorean3D` | Ready | 2 | No lengths are written on screen. Unrelated to demos/pythagorean, which is a three-body problem. | labels | worlds/geometry/pythagorean3D/src/Pythagorean3d.js:70-87 |
| `sphereAndCylinder` | Ready | 4 | Sphere, cylinder, cones, disk and ring are standard three.js. At height 0 or 1 a boundary circle shrinks to a point, where kit tube will refuse; hide it there. | graph figure | worlds/geometry/sphereAndCylinder/src/SphereAndCylinder.js:135-136 and 195-196 |
| `sphereAndCylinder2` | Later | 5 | Judged Later because both the outer surface and the whole stack of rings change every frame. An author willing to rebuild ring geometry by hand would need only the live sheet. Give the deformation a slider; World has it commented out. |  | worlds/geometry/sphereAndCylinder2/src/SphereAndCylinder2.js:19-24, 97-118 and 350-392 |
| `threeSphereMesh` | Close | 3 | Needs the live update for a loaded triangle mesh, not only a grid, with normals carried by the map. three.js supplies the OBJ loader. | Lie groups | worlds/geometry/threeSphereMesh/src/ThreeSphereMesh.js:33-47 and 78 |

### hyperbolic_soccer

| Scene | Status | Worth | Note | Would help | Evidence in World |
| --- | --- | ---: | --- | --- | --- |
| `hyperbolic_soccer` | Skip | 2 | The idea is good and would score 4. A rebuild is a new demo and would be Later: Lie groups for the reflections and many curves for the edges. demos/triangle-tiling and demos/poincare-disk draw (p,q,r) tilings, but on the older src library. |  | worlds/hyperbolic_soccer/main.js:54-57 |

### maps

| Scene | Status | Worth | Note | Would help | Evidence in World |
| --- | --- | ---: | --- | --- | --- |
| `archimedesMap` | Close | 4 | Tumbling turns the earth under the fixed map, which is a uniform in the texture lookup. Better as one scene with equirectangular and Mercator, which differ only in the height function. demos/archimedes-map exists but is on the older src library. |  | code/items/maps/Archimedes.js:90-110 |
| `equirectangularMap` | Close | 2 | Tumbling turns the earth under the fixed map, which is a uniform in the texture lookup. Best as one choice in a shared cylindrical map scene. |  | code/items/maps/Equirectangular.js:90-123 |
| `hemisphereMap` | Close | 2 | Tumbling turns the earth under the fixed map, which is a uniform in the texture lookup. Natural companion to the stereographic map. |  | code/items/maps/Hemisphere.js:88-98 |
| `mercatorMap` | Close | 4 | Tumbling turns the earth under the fixed map, which is a uniform in the texture lookup. Stop short of both poles. Interpolate radius and height separately to avoid holes in the middle of the motion. |  | code/items/maps/Mercator.js:89-114 |
| `stereographicMap` | Close | 4 | Tumbling turns the earth under the fixed map, which is a uniform in the texture lookup. A few circles drawn on it would make the angle claim visible. |  | code/items/maps/Stereographic.js:96-105 |
| `torus-mcg-custom` | Skip | 3 | Move its four matrix entries into torusMCG, and reject determinants other than 1 and -1. |  | worlds/maps/torus-mcg-custom/src/TorusMCG.js:23-28 and 173-184 |
| `torusMCG` | Ready | 5 | The torus never moves; the matrix acts on texture coordinates in a custom node material on sheet. The picture shown is the pattern carried by the inverse matrix. Include the free matrix from torus-mcg-custom. |  | worlds/maps/torusMCG/src/TorusMCG.js:23-46 and 126-140 |

### ode

| Scene | Status | Worth | Note | Would help | Evidence in World |
| --- | --- | ---: | --- | --- | --- |
| `flowlines3D` | Close | 3 | The scene looks broken as written: all points of a trail are one shared object, so each trail collapses to a dot (see notes). demos/lorenz uses kit trails (kit/three/trails.ts) for the same kind of picture, but its GPU stepping lives in demos/_shared, not kit, and its equations differ. | GPU simulation, typed formula | worlds/ode/flowlines3D/src/flowSetup.js:21-23, 38 |
| `slopeField2DPlotter` | Close | 3 | The clock t is a parameter of the field, not the independent variable. The curve is recomputed with t held fixed at each frame. | typed formula, graph figure | worlds/ode/slopeField2DPlotter/src/SlopeField2DPlotter.js:45, 201-205; code/items/calculus/SlopeField.js:101-143 |
| `vectorField2DPlotter` | Close | 3 | The sliders a to e do nothing until a typed formula uses them. demos/vector-field-dual-view and vector-field-gradient are on the older src/ library, so they do not supersede it. Checked with the kit: the orbit from (2, 1) returns to within 1e-9. | typed formula, graph figure | worlds/ode/vectorField2DPlotter/src/VectorField2DPlotter.js:48-49; code/items/vector-calculus/VectorField2D.js:104-155 |
| `vectorField3DPlotter` | Close | 2 | Its own BROKEN.md says the arrows point the wrong way. Cause found, see notes. A full cubical grid of 8,000 arrows hides itself; choose a slice or fewer arrows, and a more interesting default field. | typed formula | worlds/ode/vectorField3DPlotter/BROKEN.md; code/items/vector-calculus/VectorField3D.js:76, 134 |
| `waveString` | Ready | 2 | n = 1 is a full wave, not the fundamental half arch, so half the modes are missing (see notes). A sum of modes or a pluck would make it worth more. | graph figure | worlds/ode/waveString/src/WaveString.js:17-21 |

### pde

| Scene | Status | Worth | Note | Would help | Evidence in World |
| --- | --- | ---: | --- | --- | --- |
| `eigenfunctionsCylinder` | Close | 3 | The vibration frequency ignores the radius and height, and half of the modes along the axis are missing (see notes). Color depends on the function, not the position, but a material can compute it from chart coordinates. | lit field | worlds/pde/eigenfunctionsCylinder/src/cylinderSetup.js:84-101 |
| `eigenfunctionsDisk` | Later | 4 | World finds the wrong zero for 19 of the 110 choices on its sliders (all with n at least 8), which breaks the fixed rim. demos/drum-modes computes drum modes another way without the kit, so it does not supersede. | eigenvalues, lit field | worlds/pde/eigenfunctionsDisk/src/diskSetup.js:57-66 |
| `eigenfunctionsRectangle` | Close | 3 | The frequency ignores the side lengths and the fundamental mode cannot be shown (see notes). Mixing two modes of equal frequency on a square would add a point: nodal lines are not fixed by the frequency. | lit field | worlds/pde/eigenfunctionsRectangle/src/rectangleSetup.js:56-64 |
| `eigenfunctionsSphere` | Later | 5 | Negative m gives no picture (NaN), and m > l gives a still sphere. In the Polar style the value is a signed radius, so for odd l the two halves lie on top of each other. The two static styles need only special functions. | lit field, Lie groups | worlds/pde/eigenfunctionsSphere/src/sphereSetup.js:74-117 |
| `eigenfunctionsTorus` | Close | 5 | The vibration frequency ignores the two radii (see notes). The rotation of R4 is a few lines by hand; Lie groups would make it cleaner. When the turning torus passes the projection point it runs off to infinity. | Lie groups, lit field | worlds/pde/eigenfunctionsTorus/src/torusSetup.js:92-130 |
| `hydrogen2DSlice` | Later | 4 | The slice is perpendicular to the axis, so at height 0 the picture is blank whenever l - m is odd. Time runs at the wrong rate (see notes). For m not 0 the real part of the true state should turn about the axis, not stand still. | complex numbers, lit field | worlds/pde/hydrogen2DSlice/src/hydrogenSetup.js:59-79 |

### raytrace

| Scene | Status | Worth | Note | Would help | Evidence in World |
| --- | --- | ---: | --- | --- | --- |
| `multipixel-pathtrace` | Close | 3 | Purely mirror reflection, not path tracing in the graphics sense. Traced once, then only revealed. Straight segments: one InstancedMesh of cylinders and one of balls draw every path. Tubes would round the corners. A checked run put 100 of the 400 on a lamp within 20 bounces. | many curves | worlds/raytrace/multipixel-pathtrace/src/test.js:32-46 |
| `onebounce-animation-single` | Skip | 1 | A single sample flickers each frame, so the distribution cannot be seen. |  | worlds/raytrace/onebounce-animation-single/src/test.js:51-63 |
| `onebounce-dielectric-multiple` | Close | 3 | Straight segments: one InstancedMesh of cylinders and one of balls draw every path. Tubes would round the corners. Redraws new random samples each frame; a fixed seed would read better. See the roughness error in the notes before copying the formula. | many curves | worlds/raytrace/onebounce-dielectric-multiple/src/test.js:28-32,66; code/items/raytrace/OneBounce.js:115-132 |
| `onebounce-glass-multiple` | Close | 3 | Index 1.5. The roughness slider is commented out; restore it. Straight segments: one InstancedMesh of cylinders and one of balls draw every path. Tubes would round the corners. The exit refraction is wrong for rough glass, see notes. | many curves | worlds/raytrace/onebounce-glass-multiple/src/test.js:70-84; code/items/raytrace/OneBounce.js:223-272 |
| `onebounce-sss-multiple` | Close | 4 | The walk itself is a few lines; the ray meeting the ball and walls is the missing piece. Paths averaged about 190 points and some hit the 995-step cap. Static until rerun, so one InstancedMesh is enough. Step lengths are not what the setting says, see notes. | many curves | code/items/raytrace/OneBounce.js:155-221; worlds/raytrace/onebounce-sss-multiple/src/test.js:49-71 |
| `onebounce-sss-single` | Skip | 1 |  |  | worlds/raytrace/onebounce-sss-single/src/test.js:23,50-61 |
| `phong-shadow` | Close | 3 | All objects are balls and flat walls, so three.js Raycaster would also do it; counted as missing because the kit has no ray-scene step. Shadow test checked and correct up to the 0.6 margin around a lamp. |  | code/items/raytrace/PhongShadowPath.js:53-82 |
| `phong-single-tolight` | Skip | 1 | Three lamps are in the room but only one is used, and its segment passes straight through obstacles. |  | worlds/raytrace/phong-single-tolight/src/test.js:62-75; code/items/raytrace/PhongPath.js:41-43 |
| `phong-single` | Skip | 1 |  |  | worlds/raytrace/phong-single/src/test.js:72-90 |
| `phong-triple` | Close | 2 | The scene never computes the brightness: no dot product appears. A rebuild should show n.l for each lamp. Raycaster plus four ArrowHelpers would also draw this. Merge with phong-shadow. | labels | worlds/raytrace/phong-triple/src/test.js:89-121 |
| `raymarch-single-progressive-2` | Close | 4 | This aim takes 21 steps and reaches the blue back wall. Let the viewer drag the aim. The mathematics is about 20 lines. |  | code/items/raytrace/RaymarchPath.js:25-51; worlds/raytrace/raymarch-single-progressive-2/src/test.js:20,57 |
| `raymarch-single-progressive` | Skip | 2 | This aim hits the red ball in 12 steps. |  | worlds/raytrace/raymarch-single-progressive/src/test.js:20,57 |
| `raymarch-single` | Skip | 2 | Keep its one extra idea, moving the aim, when rebuilding the other. |  | worlds/raytrace/raymarch-single/src/test.js:48-55 |
| `single-pixel-progressive` | Skip | 1 |  |  | worlds/raytrace/single-pixel-progressive/src/test.js:27; worlds/raytrace/single-pixel-two-paths/src/test.js:24 |
| `single-pixel-two-paths` | Close | 4 | Computed: the rays start 0.121 degrees apart, are 0.04 apart at the first hit and 2.0 apart at the fourth; one meets a lamp after 11 bounces; the other stops after 78 only because the marcher runs out of steps, see notes. Give the two paths different colours and let the viewer set the angle. |  | worlds/raytrace/single-pixel-two-paths/src/test.js:23-34,53-58 |
| `single-pixel` | Close | 3 | All surfaces are mirrors, so this is a billiard with curved scatterers. Over the first 80 seconds of motion the path length ranged from 8 to 229 bounces. About a quarter of paths stop early by a numerical fault, see notes. Merge with single-pixel-two-paths. |  | worlds/raytrace/single-pixel/src/test.js:50-59; code/items/raytrace/Path.js:55-78,126-127 |

### topology

| Scene | Status | Worth | Note | Would help | Evidence in World |
| --- | --- | ---: | --- | --- | --- |
| `HopfTori/hopfTorusFolds` | Skip | 4 | pinkall uses the same wavy latitude with sliders for wave, lobes, latitude and projection window, and adds the true flat lattice. It does not animate the base curve by itself. |  | worlds/topology/HopfTori/hopfTorusFolds/src/curve.js:2 and demos/pinkall/model.ts:3 |
| `KnotComplements/trefoilComplementS3` | Close | 4 | Only the boundary torus of the tube is drawn. kit tube will not do it: a normal circle in the 3-sphere projects to a circle, but off center and of varying size. A closed-form frame is easy because the knot is an orbit of a one-parameter group. The motion is a rotation of the 3-sphere before stereographic projection, so the drawn surface changes every frame. A single fixed view is possible today with sheet, but the turning is how one sees the surface. | Lie groups | worlds/topology/KnotComplements/KnotComplementS3.js:106-131 |
| `boysSurface` | Ready | 5 | The surface is fixed. Slicing is a discard in a custom node material on sheet, driven by a uniform. demos/boys-surface exists but is on the older src library. | complex numbers | worlds/topology/boysSurface/src/BoysSurface.js:124-146 and 161-185 |
| `cuttingCylinder` | Close | 4 | Folder names are swapped: this folder draws the TORUS. The two curves meet at the point opposite both cuts. Undo rollU first; rollV below 1/2 with rollU at 1 makes the surface cross its axis. |  | worlds/topology/cuttingCylinder/main.js:2 and worlds/topology/cuttingTorus/src/CuttingTorus.js:17-21 |
| `cuttingTorus` | Close | 2 | Folder names are swapped: this folder is meant to draw the CYLINDER. As written it does not load, because main.js uses a named import that World.js does not export. Natural first step of the torus scene. |  | worlds/topology/cuttingTorus/main.js:2 and 6; worlds/topology/cuttingCylinder/src/CuttingCylinder.js:17-21 |
| `fixedPoint` | Skip | 1 | The name suggests a fixed point theorem that was never written. |  | diff of worlds/topology/fixedPoint and worlds/topology/kleinBottle is empty |
| `kleinBottle` | Ready | 4 | The surface is fixed; slicing is a discard in a custom node material on sheet. Keep the twist u + v/4. demos/klein-bottle exists but is on the older src library. |  | worlds/topology/kleinBottle/src/KleinBottle.js:58-78 and 204-206 |
| `kleinBottleFig8` | Ready | 4 | Works best beside topology/kleinBottle, sharing its slicing. Let the long parameter run to 2 pi, not 4 pi, which covers the surface twice. |  | worlds/topology/kleinBottleFig8/src/KleinBottleFig8.js:177-188 |
| `morseFunctionPlotter` | Ready | 5 | The default torus stands on edge, so its critical heights are -4.5, -1.5, 1.5 and 4.5. Checked in Node: sections gives 1, 2, 1 curves at heights -3, 0.1, 3. For a lit picture discard above the height in a material; fieldSheet is unlit. | typed formula | worlds/topology/morseFunctionPlotter/src/settingsAndParams.js:30-32 and src/MorseFunctionPlotter.js:99-120 |
| `solitar` | Close | 5 | By default only bands near the two circles show. The full surface has the group of the (p,q) torus knot; a Baumslag-Solitar group needs both ends on one circle, which the code does not do. Use u in [0, pi/2]. The motion is a rotation of the 3-sphere before stereographic projection, so the drawn surface changes every frame. A single fixed view is possible today with sheet, but the turning is how one sees the surface. | Lie groups | worlds/topology/solitar/src/BSolitar.js:107-126 and 82-84 |
| `stereoCube` | Ready | 3 | Twelve tubes with update(curve) are enough. World rebuilds all twelve geometries every frame. Add a slider for the projection. |  | worlds/topology/stereoCube/src/stereoCube.js:67-80 and 126-156 |
| `stereoProj` | Close | 3 | The two loops alone are Ready with tube.update. The missing piece is the cone of rays, which is the main visible object and changes every frame. |  | worlds/topology/stereoProj/src/stereoProj.js:137-149 and 244-280 |
| `sudaneseMobius` | Close | 5 | For one half twist the strip runs over the full width, giving a great circle as edge; for the others it stops on the Clifford torus, where the edge is a (2, k) torus knot. The motion is a rotation of the 3-sphere before stereographic projection, so the drawn surface changes every frame. A single fixed view is possible today with sheet, but the turning is how one sees the surface. | Lie groups | worlds/topology/sudaneseMobius/src/SudaneseMobius.js:93-115 |
| `torusFundamentalGroup` | Ready | 4 | The torus is fixed; only the loop moves, so lift and tube.update suffice. The base point drifts, so this is free homotopy. p = q = 0 also gives a small wandering loop. The flat square beside it would help. |  | worlds/topology/torusFundamentalGroup/src/TorusFundamentalGroup.js:45-70 |
| `wobbleSphere` | Close | 1 | Close to a material test. Smooth noise comes with three.js, so only the moving surface is missing. |  | worlds/topology/wobbleSphere/src/WobbleSphere.js:43-67 |

### vcalc

| Scene | Status | Worth | Note | Would help | Evidence in World |
| --- | --- | ---: | --- | --- | --- |
| `crossProduct.js` | Ready | 2 | Mostly plain three.js: three ArrowHelpers and a parallelogram that is one unit square moved by a matrix. While animating, v is fixed at (1,2,3) and the sliders do nothing. Show both numbers, area and length. | labels | worlds/vcalc/crossProduct.js/src/CrossProduct.js:97-109 |
| `graph3DPlotter.js` | Skip | 1 |  | typed formula | worlds/vcalc/graph3DPlotter.js/src/Graph3DPlotter.js:60-70 |
| `graph3DSystem` | Skip | 2 | Include a graph among the example surfaces when rebuilding the tangent plane scene. | typed formula | worlds/vcalc/graph3DSystem/src/Graph3DSystem.js:273-278 |
| `iteratedIntegralFunctionBounds` | Close | 3 | Every piece, including the filled graph, is a small sheet or tube. World draws A(x)/2 without saying so, and its 10-step left sum is 5 to 15 percent too large. | integrals, moving sheet, typed formula | code/items/vector-calculus/CartesianVarIntegrate.js:82-93 |
| `iteratedIntegralPlotter` | Close | 3 | Does not load: main.js imports a folder that no longer exists. The working class is still in the scene's own src folder. Show that both orders give the same total. | integrals, moving sheet, typed formula | worlds/vcalc/iteratedIntegralPlotter/main.js:2 |
| `levelSetSlice` | Ready | 4 | Checked: sections on a 161 by 161 grid takes 15 to 100 ms, so use a coarser grid or fewer updates while dragging. World marks a band ∣z−c∣<0.1, so its line thickens where the graph is flat; sections gives true curves. | lit field, typed formula | worlds/vcalc/levelSetSlice/src/LevelSetSlice.js:77-86,134-145 |
| `parametricCurvePlotterGPU` | Skip | 1 |  | typed formula | worlds/vcalc/parametricCurvePlotterGPU/src/ParametricCurvePlotterGPU.js:263-270 |
| `parametricCurveSystem` | Ready | 2 | By default the velocity arrow is off and the tangent line is on. The default curve closes after one turn around the torus and four around the tube, so it is unknotted. The kit's tube frame also avoids World's twisted and collapsing tubes. | typed formula | worlds/vcalc/parametricCurveSystem/src/ParametricCurveSystem.js:285-315 |
| `parametricLineAnimation.js` | Ready | 1 | Four ArrowHelpers and one tube. | labels | worlds/vcalc/parametricLineAnimation.js/src/ParametricLineAnimation.js:133-143 |
| `parametricPlaneAnimation` | Ready | 2 | The map is affine, so one flat mesh with a matrix covers every change of p, u and v. The slider for the second coordinate of v spoils u in World (see notes). | labels, moving sheet | worlds/vcalc/parametricPlaneAnimation/src/ParametricPlaneAnimation.js:117-123,212-233 |
| `parametricSurfaceAnimation` | Skip | 2 | Use its surface of revolution as an example there, and let the tangent plane be switched off so that this simpler picture remains. World's domain colors match the surface here, but are mirrored in the tangent plane scene. | typed formula | worlds/vcalc/parametricSurfaceAnimation/src/ParametricSurfaceAnimation.js:62-87 |
| `parametricSurfacePlotter` | Close | 4 | World calls this a homotopy and leaves it off; its slider never works. The static seashell alone is Ready with sheet. Let the viewer pick the center and end at h=0 with the exact linear map. | typed formula | worlds/vcalc/parametricSurfacePlotter/src/ParametricSurfacePlotter.js:67-91 |
| `parametricTangentPlane.js` | Ready | 3 | Offer a graph and a surface of revolution as other examples. At the poles of the sphere one direction vanishes; worth showing on purpose. | typed formula | worlds/vcalc/parametricTangentPlane.js/src/ParametricTangentPlane.js:255-284 |
| `partialDerivativePlotter` | Ready | 3 | Only the u derivative is drawn; add a switch for v. The moving solid edge is a cutoff in the sheet's material, so nothing is resampled. | moving sheet, typed formula | worlds/vcalc/partialDerivativePlotter/src/PartialDerivativePlotter.js:223-233,372-397 |
| `polarIntegralPlotter` | Close | 3 | For arcs the plotted value is half the area of the slice. For rays it is not the slice area, because of the factor r; the picture never says so. That difference is the lesson. | integrals, moving sheet, typed formula | code/items/vector-calculus/PolarSliceIntegrate.js:81-92,112-123 |
| `riemannSum2DFubini` | Close | 4 | Checked: boxes, both sets of slabs and the block have equal volumes to rounding. Signed volumes appear as red and green. | integrals, typed formula | code/items/vector-calculus/IteratedIntegral.js:19-37 |
| `riemannSum2DPlotter` | Skip | 1 |  | typed formula | worlds/vcalc/riemannSum2DPlotter/src/RiemannSum2DPlotter.js:59 |
| `vectorComponents.js` | Ready | 1 | One ArrowHelper and a few tubes. | labels | worlds/vcalc/vectorComponents.js/src/VectorComponents.js:68-74 |

### woodcut-orig

| Scene | Status | Worth | Note | Would help | Evidence in World |
| --- | --- | ---: | --- | --- | --- |
| `bump-center` | Skip | 2 | geodesicData.js holds only four launch settings (number, direction, spread, position), no stored curves. The demo recomputes everything and spaces the launches by true arc length; World spaces them evenly in v. The demo has no hill sliders. |  | worlds/woodcut-orig/bump-center/src/BumpCenter.js:45-47; demos/geodesic-boards/model.ts:15 |
| `bump-side` | Skip | 2 | A dip and a hill of the same size have the same intrinsic geometry, so the sign changes the look and not the geodesics. A good fact to show in the existing demo. |  | worlds/woodcut-orig/bump-side/src/BumpSide.js:45-47 |
| `eggcarton` | Ready | 4 | Checked with the kit: 12 of 16 launched stripes meet a focus before the edge. Start from geodesic-boards and change the height function. Rebuild the sheet when a slider moves. |  | worlds/woodcut-orig/eggcarton/src/Eggcarton.js:34-40 |
| `graphingCalc` | Skip | 2 | The formula box here throws an error on every edit, see notes. | typed formula | worlds/woodcut-orig/graphingCalc/src/GraphingCalc.js:77-89; code/items/geodesic-program/surface/Examples/GraphingCalc.js:75-92 |
| `ripples` | Ready | 3 | Rotationally symmetric, so angular momentum about the centre is conserved; a natural check. Checked with the kit: 16 stripes in about 0.1 s. |  | worlds/woodcut-orig/ripples/src/Ripples.js:44-47 |
| `waves` | Ready | 4 | World never says the sheet is flat; the rebuild should. Checked with the kit: separation of neighbours at the far edge equals the start to four decimals for 16 stripes. Unrolling it beside the board would finish the idea. |  | worlds/woodcut-orig/waves/src/Waves.js:38-40 |

**Not counted:** `dynam-sys/OscillatorChain/Circle-Eigenmodes` has a folder but no page, and its source file is empty.
