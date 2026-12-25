# Survey: linkages, black holes and oscillators

**Answer.** These three families hold 62 demos. Thirteen joint pages and two plain rebuilds could cover 53 of them, one is already covered, and eight should stay as they are. Two rebuilds need almost no new kit code and teach the most: a mass control and a fan of geodesics added to `four-rod-geodesics`, and one page on the harmonics of a driven nonlinear oscillator. The main reason to rebuild the linkage demos is correctness. In the older four-rod geodesic demos, 15 of 200 random launches became NaN within 1,500 frames, because passing near a pole of the (φ, t) chart breaks the integrator before the "bounce" can act. The kit's `mechanisms` has no chart and no such failure. The black hole demos integrate accurately, but several captions are wrong: the "impact parameters" are launch offsets, and the extremal funnel is a two-ended surface, not an infinite throat. The oscillator demos are sound, with two exceptions: a driver that loses step with its ball, and Duffing sweeps that hide a second steady state.

**How this was done.** I read the sources, not running pages, so nothing here is a judgement of how a demo looks. The oscillator demos share most of their page code, which I read once. Numbers come from short Node scripts that ran the demos' own functions against the kit. Timings were taken on a busy machine, so trust only their rough size. Nothing in the repository was changed. History says little: most commit messages are "new demos". The headers in each `main.ts` are the real record.

**Rechecked by the coordinating chat.** With different random launches, 7 of 200 geodesics in `m4-geodesic-linkage` became NaN, so expect a few percent, not exactly 15. The two Duffing states appear for ω from 1.65 to 2.20, with powers up to 73 times apart. At offset 5.146 from x = −13 the conserved impact parameter is 5.196. The extremal funnel's radius (1 + m/r)² r has its minimum 4m at r = m. The total absorption (π/4)|A|² follows because the eigenvectors are orthonormal. The rest is the surveyor's work.

---

## 1. Linkages (21 demos)

### What each one shows

ψ³ and ψ⁴ are Steve's explicit parametrizations of the poses of three and four unit rods pinned L apart. "Kinetic metric" means unit masses at the free hinges and massless rods, unless stated. Proposals L1 to L4 are described below.

| Demo | The one thing it shows | Method, and what it borrows | Proposal |
| --- | --- | --- | --- |
| `linkage` | A three-rod chain, its closed curve in T³, and the curve's shadow in T², all moving together | ψ³ in closed form. `src/math/linkages` | L3 |
| `m3-parametric-torus` | The same curve in T³ and its projection, as L changes | ψ³ in closed form. `NumericalCurve`, `CurveTube` | L3 |
| `m3-parametric-linkage` | A point on an abstract circle drives the chain | ψ³ in hinge positions, with a smooth signed amplitude | L3 |
| `m3-geodesic-linkage` | On a circle a geodesic is only pacing. Equal ticks of arc length crowd where the linkage is heavy | Metric in closed form, then arc length. No integrator, on purpose. `MetricCircle`, `DragBehavior` | L3 |
| `linkage-4` | Chain, abstract sphere and image in T³ on one page | ψ⁴ in closed form | L4 |
| `m4-parametric` | How ψ⁴ carries latitude and longitude into T³ | ψ⁴ angles, grid tubes rebuilt with L | L4 |
| `m4-parametric-linkage` | A point on the sphere drives the chain | ψ⁴ positions, with φ flipped | L4 |
| `linkage-4-geodesic` | Throw a point, and the chain follows a geodesic | Closed-form metric, finite-difference Christoffel symbols, RK4 | L1 |
| `m4-geodesic-linkage` | The same, with a cleaned metric, for the dynamics post | Closed-form `metric4`, then as above | L1, already rebuilt as `four-rod-geodesics` |
| `m4-geodesic-massweighted` | How rod mass and hinge mass change the paths | Second differences of ψ⁴, mass-weighted projection, own RK4 | L1 |
| `m4-jacobi` | Ten nearby geodesics spread or bunch according to curvature, on the K map and as ten overlaid chains | As above, unweighted, with the K map behind | L1 |
| `linkage-4-curvature` | K on the sphere. A second mode shows **log of area against the round sphere**, normalized to total area 4π | Closed-form metric, Brioschi formula by differences | L2 |
| `m4-gaussK` | K on the sphere, with separate scales for each sign | `metric4`, Brioschi by differences | L2 |
| `m4-gaussK-massweighted` | How the masses change K | Gauss equation from a nine-point stencil | L2 |
| `m4-bending` | Total bending \|II\|² in R⁶, which K cannot show | Same stencil | L2 |
| `m4-bending-massweighted` | The same with masses | Same stencil, weighted product | L2 |
| `m4-stiffness` | **Direction** of bending: ellipses for \|II(v,v)\|² | Same stencil, constant and 2ψ Fourier modes | L2 |
| `linkage-config-space` | The space for every L: genus 4 below 2, pinched at 2, a sphere, a point, then empty. Motion with no chart | Level set raymarched in T³. RATTLE in R⁶ | Stay |
| `linkage-flex` | A first-order motion may be no motion. Two octahedra with equal nullity, one flexes and one is locked | Reverse AD, rank and second-order test | Stay |
| `linkage-branches` | One list of six lengths, four certified poses, opposite responses | Pseudo-arclength continuation, integer certificate | Stay |
| `linkage-monodromy` | A loop in two lengths carries pose A to pose C without a fold | Path lifting, certified tube | Stay |

### Near-duplicates, and the exact difference

- **`linkage` and the `m3` parametric demos** use one curve. `linkage` line 22 is `m3-parametric-torus` line 26 with the rods listed from the other pin and t replaced by π/2 − t. They agree to 4 × 10⁻¹⁶.
- **`linkage-4` with the two `m4-parametric*` demos**, and **`linkage-4-geodesic` with `m4-geodesic-linkage`**, are earlier and later versions of the same ideas. The earlier chart starts from the other pin. Both metrics come from unit hinge masses. K from `linkage-4-curvature` agrees with the kit to 6 × 10⁻⁵ away from its bad meridians.
- **Weighted and unweighted.** These are different metrics, but the unweighted demo is one point of the weighted one, (m_e, m_v) = (0, 1). The header of `m4-gaussK-massweighted` says so at line 12, and that of `m4-bending-massweighted` at line 11. The two bending functions agree to 3 × 10⁻¹⁴. Only the ratio m_e/m_v changes shapes and paths. Scaling both masses by λ divides K by λ, which I checked to 10⁻¹⁴.
- **`m4-parametric` and `linkage-config-space`** draw the same surface for 2 < L < 4. ψ⁴ satisfies the second demo's equation to 4 × 10⁻¹⁵ and never leaves the cube. The first adds the grid, which is its whole point.
- **K, \|II\|² and stiffness are not duplicates.** K is ⟨II₁₁, II₂₂⟩ − \|II₁₂\|², \|II\|² is a sum of squares, and stiffness depends on direction. They are linked by \|II\|² = \|II₁₁ + II₂₂\|² − 2K, which a joint page could show.

### Faults I could demonstrate

1. **Geodesics die near the poles.** At step 0.02 and L = 3, I made 200 random launches with \|φ\| < 1 and ran 1,500 frames. With the integrator of `m4-geodesic-linkage`, 15 became NaN and 17 reached the pole clamp. The mass-weighted integrator also lost 15. The bounce code (`m4-geodesic-linkage` lines 562–565) runs too late: in one case φ was already 10⁶⁸ when it acted. The opening launch is safe. It never reaches a pole, though its hinges are off by 0.07 at time 40 and 0.49 at time 60. `m4-jacobi` uses the same method for ten geodesics at once. A bounce would be wrong anyway, since a true geodesic passes through the pole.
2. **`linkage-4-curvature` and `linkage-4-geodesic` are singular on the meridians t = 0 and π**, as the second one's comment admits. At t = 10⁻⁶ the first gives K = 10,511, where the true value is 0.011. Its picture avoids this by sampling between the meridians.
3. **The ellipses in `m4-stiffness` are not quite what the header says.**
   - The two axes are perpendicular in the kinetic metric but are drawn on the round sphere, where they meet at 63° to 117°. So the drawn curve has different axes, typically 7° off.
   - In 31 of 150 glyphs the smaller value is negative and is set to zero, which gives a flat ellipse.
   - The dropped 4ψ part is 7% of the maximum in the median glyph and 22% at worst.
   - The header also describes instanced rings that the code no longer uses.
4. **`m3-parametric-torus` cuts corners near L = 1.05.** Its 400 equal steps in t contain a jump of 0.98 radians.
5. **Stale headers.** `m3-parametric-torus` promises a draggable t slider that does not exist. `linkage-4-curvature` promises a T³ view that is really the area mode.

Where they do work, the older formulas are right. K, \|II\|² and the mass-weighted K agree with `kit/math/mechanisms` to between 10⁻⁶ and 4 × 10⁻⁵ at 900 random poses, about what finite differences allow.

### Proposed demos

**L1. Coasting, with mass.** Extend `four-rod-geodesics` with a mass control and a switch from one geodesic to a fan of ten.
- *Covers* `m4-geodesic-linkage`, `m4-geodesic-massweighted`, `m4-jacobi`, `linkage-4-geodesic`.
- *Kit:* everything exists (`jointMass`, `barMass`, `dynamics`, `launch`). One frame of motion took about 0.3 ms, so ten chains are affordable.
- *Loses:* Steve's closed-form metric, which was a result in its own right. The K map behind the fan also goes, unless it is shared with L2. Keep `geodesic-metric-compare`, outside this survey, as the home of the formula.

**L2. The shape of the sphere of poses.** One sphere and one chain. Choose what to color: K, \|II\|², or log area. Turn direction glyphs on or off, and set the masses.
- *Covers* `m4-gaussK`, `m4-gaussK-massweighted`, `m4-bending`, `m4-bending-massweighted`, `m4-stiffness`, `linkage-4-curvature`.
- *Kit:* `motions`, `secondForm`, `gaussCurvature`, `meshDrawing`, `fieldColor`. It needs a fast map over many poses. One `gaussCurvature` call took about 0.24 ms, so a 192 × 192 map would take about 9 seconds.
- *Loses:* side-by-side comparison, and the tuning of each color scale. `m4-gaussK` scales the two signs separately, and `m4-bending` compresses differently. Keep those scales per quantity. Fix the glyphs by drawing \|II(v,v)\|² itself as a polar curve, which keeps the 4ψ part.

**L3. Three rods, a circle of poses.** A chain, its circle, and its curve in T³ and T². One switch chooses the clock: the parameter t, or arc length.
- *Covers* `linkage`, `m3-parametric-torus`, `m3-parametric-linkage`, `m3-geodesic-linkage`.
- *Kit:* `mechanism`, `dynamics`, `kit/figure`, `tube`. I checked that a unit-speed run at L = 1.5 returns after 10.76904634, equal to the demo's circumference to all digits shown.
- *Loses:* the lesson that this motion needs no integrator. Say it in the text, and draw the ticks from arc length. A page with four pictures is also busier than any original.

**L4. Latitude and longitude for poses.** The abstract sphere with its grid, the image in T³, and the chain.
- *Covers* `linkage-4`, `m4-parametric`, `m4-parametric-linkage`.
- *Kit:* `sheet` with `update`. The angles contain `acos`, which formulas lack, but `atan2` can express it.
- *Loses:* little. It is nearly `linkage-4` redrawn.

**A new page the kit now makes possible.** Curvature on the space for L < 2, where no demo has gone. I grew the surface from its four bar equations in R⁶ with `kit/math/implicit`. At L = 1.7 it came out clean with Euler characteristic −6, so genus 4, and total curvature −12.17π against the exact −12π on a coarse mesh. K matched `mechanisms` to 7 × 10⁻¹⁵. Growth took 7 seconds, so precompute it for a few values of L.

**Stay as they are.** `linkage-config-space` is the only one that crosses L = 2, needs no chart, and was repaired this week. `linkage-flex`, `linkage-branches` and `linkage-monodromy` form one documented series with certificates that `mechanisms` does not offer.

---

## 2. Black holes (13 demos)

The eleven MP and Schwarzschild demos after `light-cone` below use `src/math/relativity` and `demos/_shared/theme.ts`, except `mp-geodesics-3d`, which writes its own metric. Christoffel symbols come from finite differences, with fixed RK4 steps. MP means Majumdar–Papapetrou, extremal charged holes in balance.

| Demo | The one thing it shows | Method | Proposal |
| --- | --- | --- | --- |
| `light-cone` | The whole future front of a flash, with every self-crossing, around zero, one or two holes | `mpLightCone`: DOP853 in time t, adaptive in angle | Stay |
| `schwarzschild-lightcones-ef` | Cones tip over and cross the horizon | Null geodesics in Eddington–Finkelstein coordinates | Stay, one repair |
| `schwarzschild-lightcones` | Height by proper length or by time t: a plain 45° cone against a spike on the horizon | Optical geodesics carrying both clocks, 200 equal angles | B3 |
| `mp-lightcones` | The same blend for two holes | Same | B3 |
| `schwarzschild-optical` | One fan of rays, flat or on the funnel that necks at r = 3M | Optical geodesics, embedded surface of revolution | B1 |
| `mp-single-optical` | The same for an extremal hole | Same | B1 |
| `schwarzschild-funnel` | One spray swings slowly through plunge, spiral and escape | Same, retraced as b changes | B1 |
| `bh-geodesics-2d` | Fourteen rays drift and sample every fate at once | Optical geodesics, retraced each frame | B2 |
| `mp-optical` | A parallel beam lensed by two holes | Same | B2 |
| `schwarzschild-geodesic-project` | Six rays as spacetime curves above their shadows | Optical geodesics lifted by t | B2 |
| `mp-geodesic-project` | One nearly critical ray, a coil of 2.7 turns above its shadow | Same | B2 |
| `mp-optical-3d` | A beam in space is one plane slice, rotated | A plane fan, turned | B4 |
| `mp-geodesics-3d` | Every ray, however launched, lies in its own plane | Optical geodesics in three dimensions | B4 |

### Near-duplicates

- `schwarzschild-optical` and `mp-single-optical` share their structure (`traceRay`, `liftPoint`, `setMode`) but not their mathematics. They use different metrics and different embeddings.
- `schwarzschild-lightcones` and `mp-lightcones` are the same program with a different hole and event.
- `mp-lightcones` and `light-cone` differ in an important way. `light-cone` cuts every ray at one time t. `mp-lightcones` cuts at one spatial length and blends the height. The blend appears nowhere else.
- `mp-optical-3d` and `mp-geodesics-3d` reach one conclusion from different sides: a symmetric beam, and unrelated rays.

### Faults I could demonstrate

1. **The numbers called "impact parameter" are vertical launch offsets at a finite distance.** For M = 1 the critical impact parameter is 3√3 ≈ 5.196, but the critical offset is smaller:

   | Demo | Launch | Critical offset |
   | --- | --- | ---: |
   | `schwarzschild-optical` | x = −13 | 5.146 |
   | `schwarzschild-geodesic-project` | x = −11 | 5.119 |
   | `schwarzschild-funnel` | rim r = 12 | 5.117 |

   So the ray labelled critical has b = 5.28 and escapes. The funnel's sweep lingers slightly off the true spiral. The fix is to launch from the conserved b.
2. **`schwarzschild-geodesic-project` stops every ray at t = 20.8**, before the fates its header describes. The ray at offset 4.5 ends at r = 2.63 and needs t ≈ 32 to reach the hole. The one at 5.196 ends at r = 3.46, still circling, and needs about 50 to leave.
3. **The extremal funnel does not have an "infinitely deep throat" that keeps narrowing.** Its circumferential radius is (1 + m/r)² r. This is smallest at r = m, where it is 4m, and then grows again. The inversion r → m²/r preserves the optical metric, so the surface has two equal ends, each flat far away. The demo stops at r = 0.6, just past the neck, where the radius is already 4.25. I think this is the best new idea in the family: the symmetric waist is the light orbit.
4. **The cones in `schwarzschild-lightcones-ef` do not end at one time.** Each ray stops at a time limit, a floor at r = 1, an outer radius or an affine length of 9. For the event at r = 3 the rim runs from t̃ = 1.98 to 11. A reader will take the rim for a wavefront.
5. **Two hundred equal angles are too few for `mp-lightcones`.** At its largest size, neighboring rays separate by up to 1.97 and the mesh spans the gap. The kit's adaptive cone, with a similar pair of holes, needed 3,360 rays to keep gaps under 0.15.
6. **`bh-geodesics-2d` cuts some rays in mid-flight.** For 22 of 200 aims the 1,400-step limit ended the ray inside the frame.

`mp-geodesic-project` is accurate: halving the step twice changes nothing in the first three decimals.

### Proposed demos

**B1. Rays on the funnel.** Choose Schwarzschild or extremal. Draw a parallel fan or one spray, and drag the true b through its critical value. Switch between flat and funnel.
- *Covers* `schwarzschild-optical`, `mp-single-optical`, `schwarzschild-funnel`.
- *Kit:* `staticSpacetime`, `optical.geodesic`, `sheet`, `tube` with `update`. The one new part is the profile of a surface of revolution from a metric, about 20 lines on `record`.
- *Loses:* the unattended sweep of `schwarzschild-funnel`, which suits a talk. Keep it as the opening animation.

**B2. A ray and its shadow.** Holes are a list. Rays lie in the plane, or rise with t above it. Three launch patterns: a beam, one nearly critical ray, and drifting rays from all sides.
- *Covers* `mp-optical`, `bh-geodesics-2d`, `schwarzschild-geodesic-project`, `mp-geodesic-project`. It would also answer World's `mpbh-binary`.
- *Kit:* all present. Adaptive steps and a terminal event replace the step limits.
- *Loses:* focus. This proposal is the most at risk of becoming a control panel. If so, split the drifting rays off.

**B3. Two clocks for a light cone.** The blend from proper length to time, for one or two holes.
- *Covers* `schwarzschild-lightcones`, `mp-lightcones`.
- *Kit:* `mpLightCone` traces only extremal holes and does not return proper length, though it can be summed from what it does return. A Schwarzschild cone needs the same adaptive tracing with another metric, using `refine`.
- *Loses:* nothing I can see. It could instead be a control in `light-cone`, but that page tells one clear story and I would leave it alone.

**B4. One slice is enough.** A beam turning into a surface, and one arbitrary ray with its plane.
- *Covers* `mp-optical-3d`, `mp-geodesics-3d`. It overlaps `black-hole-rays` and World's `bh4`, so extend `black-hole-rays` rather than starting again.
- *Kit:* all present.
- *Loses:* the hands-off "cycle planes" mode made for a talk.

**Stay.** `light-cone` is already on the kit with tests. `schwarzschild-lightcones-ef` is the only demo that crosses a horizon. It needs a common end time.

---

## 3. Oscillators (28 demos)

γ is damping, ε the nonlinearity, ω the drive frequency. RK4 is written out separately in each demo that integrates.

| Demo | The one thing it shows | Method | Proposal |
| --- | --- | --- | --- |
| `oscillator-linear-driven-motion` | A ball in its well, pushed by a moving driver | RK4 | O2 |
| `oscillator-linear-transients` | Every start settles to one steady motion | Closed form, all three damping cases | O2 |
| `oscillator-quadratic-potential` | The cubic term opens a way out of the well | Closed form | O2 |
| `oscillator-quadratic-driven-motion` | The ball in the lopsided well | RK4 | O2 |
| `oscillator-quadratic-transients` | Starts settle to a biased motion, or escape | RK4, step 0.1 | O2 |
| `oscillator-quadratic-steady-state` | The biased waveform, or a gray panel if none exists | RK4 after a settling time | O2 |
| `oscillator-duffing-transients` | Starts settle to a motion that is not a sine | RK4, step 0.1 | O2 |
| `oscillator-duffing-steady-state` | That waveform | RK4 | O2 |
| `oscillator-linear-phase-lag` | The response lags by the angle of χ(ω), seen as a point on its curve in the plane | Closed form | O4 |
| `oscillator-linear-dissipation` | Absorption is the average of the dissipation rate | Closed form | O4 |
| `oscillator-linear-absorption` | The area under the spectrum is π/4 for every γ | Closed form | O4, already rebuilt as `linear-absorption-figure` |
| `oscillator-duffing-fourier` | One waveform and its harmonics. Even ones vanish | RK4, direct sums | O1 |
| `oscillator-duffing-ck-spectrum` | Each odd harmonic has its own resonance near ω = 1/k | Same, swept in ω | O1 |
| `oscillator-duffing-absorption` | New absorption peaks near 1/3, 1/5, 1/7 | Averaged power, each ω from rest | O1 |
| `oscillator-duffing-nonlinear-absorption` | Only the part linear theory lacks | Harmonics 3, 5 and 7 | O1 |
| `oscillator-quadratic-absorption` | A lopsided force gives peaks at every 1/k | Averaged power, swept upward | O1 |
| `oscillator-coupled-linear-motion` | Edit a symmetric matrix and watch four coupled balls | RK4 | O3 |
| `oscillator-coupled-linear-diagonalization` | The same motion in two bases. Drag in either | RK4 and Jacobi eigenvectors | O3 |
| `oscillator-coupled-linear-absorption` | Four coupled spectra are a sum of four simple ones | Closed form from eigenvectors | O3 |
| `oscillator-coupled-motion` | Energy moves through the coupling ε x₁²x₂ | RK4 | O5 |
| `oscillator-coupled-driven-motion` | The same with drive and damping | RK4 | O5 |
| `oscillator-coupled-phase-portrait` | The path in the (x₁, x₂) plane and the cycle it settles to | RK4, looks for periods 1 to 4 | O5 |
| `oscillator-coupled-absorption` | Absorption against its uncoupled value | RK4, swept upward | O5 |
| `pendulum` | A pendulum you can throw, and every orbit at once as level sets | `SymplecticGradient`, stepped by RK4 | P1 |
| `n-pendulum` | Two to ten rods, thrown together, fall apart | Hand-derived mass matrix, Gauss 4 | P2 |
| `henon-heiles` | A Poincaré section filling in | Gauss 4, bisection | Covered by the next |
| `henon-heiles-section` | The same, with regular and chaotic orbits told apart | Forest–Ruth, Hénon's trick, a Lyapunov estimate | Stay |
| `double-pendulum` | Thousands of pendulums in linked phase views | RK4 on the GPU | Stay |

`double-pendulum-methods` asks a different question, how three methods conserve energy, and also stays.

### Near-duplicates

- **Linear and quadratic driven motion** differ only in the force and the ε slider. At ε = 0 they are the same program.
- **Three Duffing sweeps** contain an identical `rk4Step`. `duffing-nonlinear-absorption` is a weighted sum of what `duffing-ck-spectrum` plots: power is 4γω² Σ k²\|c_k\|².
- **Transients and steady states** in each force family show one solution at different times.
- **The coupled potential is not Hénon–Heiles.** It lacks the term −x₂³/3. Do not merge them.
- **`henon-heiles`** is fully covered by `henon-heiles-section`, whose header calls itself its rebuild.

### Faults I could demonstrate

1. **The driver loses step with the ball.** In `oscillator-linear-driven-motion` (lines 353–358) and its quadratic twin, the ball's path repeats after 80 time units while the driver runs on. After the first repeat, about 50 seconds in, the driver is 2.3 radians out of phase at ω = 0.5.
2. **Duffing sweeps hide hysteresis.** For γ = 0.1 and ε = 1, both allowed by the sliders, sweeping ω up and down gives different steady states for ω from 1.65 to 2.20, with powers up to 73 times apart. The three Duffing sweeps start each ω from rest, so the curve jumps between the two branches with no explanation. At the default settings there is only one state. Showing both sweeps would turn a flaw into the lesson.
3. **`henon-heiles` never seeds the right side.** It stops after its first 14 allowed starts, counted from the left. At E = 0.1, orbits may start from −0.40 to 0.57, but its seeds end at −0.08. It misses the island around q₂ ≈ 0.28, whose orbits stay between 0.25 and 0.30.
4. **The step of 0.1 in the transient demos is coarse at the extremes.** For Duffing with γ = 0.05, ε = 1, ω = 3 and a start near the corner of the box, x is off by up to 0.20. With ε = 0.1 the error is 0.0002.
5. **The header of `n-pendulum`** first gives the mass matrix with min(i, j), which is wrong, and corrects it below. The code is right, and matches the kit's `pullback` to 4 × 10⁻¹⁶.
6. **`pendulum`** says it integrates by the symplectic gradient. The field is symplectic, but the steps are RK4.

One claim I tested and could not break: that `coupled-phase-portrait` draws a cycle other than the one the visible path approaches. It settles from rest, not from the chosen start, so this could happen, but I found no case.

### Proposed demos

**O1. Harmonics of a nonlinear oscillator.** On the left, one steady waveform with its harmonics. On the right, power or \|c_k\|² against ω, with the linear answer dashed. Choose the force x² or x³. Show the sweep up and the sweep down.
- *Covers* the four Duffing spectrum demos and `oscillator-quadratic-absorption`.
- *Kit:* `Dop853` and `kit/figure` with a log axis. It needs a small helper for the steady periodic state and its Fourier coefficients.
- *Loses:* the slow drawing of the curve point by point, and the clean look of the nonlinear part alone. Keep that as a choice.

**O2. A driven well.** The potential with its ball and driver, the box of starting states, and x(t). Choose linear, quadratic or cubic force.
- *Covers* the eight demos marked O2.
- *Kit:* `Dop853`, `record`, `kit/figure`, whose `grab` replaces the pointer code. An event reports escape.
- *Loses:* the exact linear solution, and the calm of the single-idea pages. Eight demos in one is a lot. Hide ε when the force is linear.

**O3. Four springs in two bases.** The matrix, both sets of rails, and the spectrum below.
- *Covers* the three `coupled-linear` demos.
- *Kit:* it has no symmetric eigenvalue routine. `src/coupled-linear/jacobi.ts` is short and would do. SVD is not a substitute, because the page must say when the matrix stops being positive definite.
- *Gains* a fact none of them state: total absorption is (π/4)\|A\|² whatever the matrix. I computed 3.14159 for four unit drives.

**O4. Where the push goes.** The phasor, the lag, the dissipation rate and its average, and the spectrum with its area. Extend `linear-absorption-figure`.
- *Covers* the three demos marked O4.
- *Kit:* all present.
- *Loses:* little. The area result should stay the ending, not one panel among five.

**O5. Two coupled oscillators.** Two rails, the (x₁, x₂) plane, and absorption, with the drive able to be zero.
- *Covers* the four `coupled` anharmonic demos.
- *Kit:* as O1. Without a drive it is a `mechanicalSystem`.
- *Loses:* room. Six sliders already crowd each original. This is the weakest of the oscillator merges.

**P1. The pendulum and its phase plane.** Rebuild `pendulum` with `kit/figure` contours and several pendulums, which also answers World's `pendulum`. It loses the pixel-exact shading.

**P2. Chains of rods.** Rebuild `n-pendulum` with `mechanism`, where no mass matrix is derived. It loses that derivation, which is worth keeping in the text.

**Stay.** `double-pendulum` for its large ensemble, and `henon-heiles-section`.

---

## 4. All proposals, ranked

By how much each teaches, and how little new kit code it needs.

| Rank | Proposal | Originals covered | New kit code |
| ---: | --- | ---: | --- |
| 1 | L1 Coasting, with mass | 4 | None |
| 2 | O1 Harmonics | 5 | Small: steady state and Fourier coefficients |
| 3 | B1 Rays on the funnel | 3 | Small: profile from a metric |
| 4 | L2 Shape of the sphere of poses | 6 | Faster curvature over many poses |
| 5 | O3 Four springs in two bases | 3 | Small: symmetric eigenvalues |
| 6 | L3 Three rods | 4 | None |
| 7 | B3 Two clocks | 2 | Adaptive cone for any optical metric |
| 8 | O2 A driven well | 8 | None |
| 9 | O4 Where the push goes | 3 | None |
| 10 | B4 One slice is enough | 2 | None |
| 11 | B2 A ray and its shadow | 4 | None |
| 12 | L4 Latitude and longitude | 3 | None |
| 13 | O5 Two coupled oscillators | 4 | As O1 |

The thirteen cover 51 originals. P1 and P2 are plain rebuilds of one demo each. `henon-heiles` is already covered by `henon-heiles-section`. The other eight stay: `linkage-config-space`, `linkage-flex`, `linkage-branches`, `linkage-monodromy`, `light-cone`, `schwarzschild-lightcones-ef`, `double-pendulum` and `henon-heiles-section`.

---

## 5. What the kit lacks

Needed by two or more demos:

1. **A page that holds a stage and some figures.** L3, O1 to O5, B1 and B2 all need one. The first World batch ranked this first too.
2. **Fourier coefficients of a periodic signal, and the steady state of a driven system.** Seven demos do the settling by hand, and three do the sums. The kit has flows with derivatives and Newton's method, so a direct solve for the periodic state looks possible. I have not tried it.
3. **Curvature over many poses at interactive speed.** Six demos color a sphere this way.
4. **A linkage drawing.** Fixed and free joints that differ, and joints that can be picked. `rods` has one joint size and one color per path. `demos/_shared/studies/mechanismView.ts` already does it for two demos.
5. **A surface of revolution from a rotationally symmetric metric**, reporting where it stops embedding. Three demos.
6. **Symmetric eigenvalues and eigenvectors.** Two demos use them directly, and a third shares the panel that computes them.
7. **An adaptive light cone for any optical metric.** Two demos.
8. **`acos` in formulas.** ψ³ and ψ⁴ use it throughout. `atan2` can replace it, less readably.
9. **A cheap long run.** `verlet` through a formula took 1.8 seconds for 80,000 Hénon–Heiles steps, where the demo's own loop took 7 ms. `Dop853` with a hand-written right side took 25 ms, so there is a way around it.

Needed by one demo: a future null direction in a spacetime with a dt dx term (`schwarzschild-lightcones-ef`), and glyphs for direction (`m4-stiffness`).

---

## 6. Questions only Steve can answer

1. **Which addresses are in use?** The headers name blog posts: Animations 1 to 4 for `m3-parametric-torus`, `m3-parametric-linkage`, `m4-parametric` and `m4-parametric-linkage`, and a dynamics post for `m4-geodesic-linkage`. Must those pages keep their addresses and their single-idea form, even if a joint page is made?
2. **Is the closed-form metric part of the story?** L1 would show the motion without it.
3. **One mass control or two?** Only the ratio of rod mass to hinge mass changes shapes and paths. Two sliders show the masses, and one shows the mathematics.
4. **Which way up is the sphere?** `m4-parametric` and `m4-parametric-linkage` flip φ, and the other `m4` demos do not. So one point on the drawn sphere means different poses in different demos.
5. **Should the Duffing page be about hysteresis?** The originals hide it. Showing it changes what the page teaches.
6. **Is the two-ended extremal funnel something you want to show?** It contradicts the present caption.

---

## 7. Cheap repairs, if the originals stay for a while

- Wrap the driver's time with the ball's in the two driven-motion demos.
- Seed `henon-heiles` across the whole allowed interval.
- Say "launch offset", or launch from the true b, in the three Schwarzschild ray demos, and let the rays in `schwarzschild-geodesic-project` finish.
- End the cones in `schwarzschild-lightcones-ef` at one time.
- Correct the captions of `mp-single-optical`, `m3-parametric-torus`, `linkage-4-curvature`, `m4-stiffness` and `n-pendulum`.
- Do not repair the poles in the `m4` geodesic demos. Replace them with L1.
