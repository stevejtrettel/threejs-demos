# One sample, three pictures

Run `npm run dev` and open [the particle study](../../demos/particles/main.ts) at `/demos/particles/`. Choose a distribution and change views without changing the sample or camera. Drag to turn, pinch or scroll to zoom. Play rotates the cloud, leaving the samples fixed. The displayed rate is browser frame throughput during rotation, subject to display and scheduling limits.

[Sampling](../../demos/particles/model.ts) runs on the CPU when a distribution changes or its prefix grows. The GPU holds a single instanced attribute with four floats per sample, including a color coordinate. Capacity is one million samples (16 MB). This is a rendering study. The point generator can later give way to an ODE solver.

## Reading the views

- **Spheres** compares orthographic hemisphere reconstruction on a quad with subdivided icosahedra. Both use the same studio lighting function in [TSL](../../demos/particles/render.ts). The shader writes front-surface depth and discards fragments outside the disk. The mesh spends 80 triangles per instance, versus two for the shader. The mesh path can be expensive at large counts. Compare while rotating and again after zooming in.
- **Points** adds tent-shaped footprints into a floating-point target without a depth test. Exposure maps the sum to the palette. A larger footprint adds more light. Widths below two device pixels can flicker during motion.
- **Density** estimates the projected probability density. A tent two bins wide distributes unit weight to the four nearest centers. Two normalized 13-tap Gaussian passes smooth the histogram. Divide by count and the area of a bin in the projection plane. Blur is the approximate Gaussian standard deviation in CSS pixels, with additional smoothing from binning and display interpolation. The half-float target can lose precision in very crowded bins. Near a cropped edge the estimate excludes offscreen samples and the filter clamps to the edge. Use the unzoomed view for comparison.

Compare `?view=density&shape=shell&count=1000000` with `?view=density&shape=ball&count=1000000`. For projected radius r below one the respective densities are 1/(2π√(1−r²)) and 3√(1−r²)/(2π). The first concentrates near the rim and the second near the center. The [tests](../../test/kit/particles.test.mjs) check second moments, sample reproducibility and kernel normalization.

The projected field changes with the viewing direction. A spatial density in three dimensions would require a different estimator.

## A moving cloud · Lorenz flow

Open [Lorenz flow](../../demos/lorenz/main.ts) at `/demos/lorenz/` on WebGPU. Choose Small cloud and Spheres, then enable Color by release position in Display. Replay to see the distribution split. Pause and compare Density against Points at the same time. Adjusting ρ changes the running field. Changing count restarts the release.

[The compute pass](../../demos/lorenz/flow.ts) owns a vec4 per sample. The first three coordinates stay in Lorenz units, and the fourth holds the original normalized x label. The deterministic box is centered at (0,0,25) with side lengths (32,36,34). Attractor runs the box forward 800 steps before drawing. Small cloud scales all three sides by 1/40. Each invocation integrates its own state in place, using a loop over fixed RK4 steps, then writes once. The shared particle renderer consumes the same storage as a vertex attribute. The clock caps elapsed time per frame at 100 ms before applying speed.

At startup four seeds and their GPU results at t = 0.25 are read back and compared with [DOP853](../../demos/lorenz/model.ts) at ρ = 28. The maximum absolute coordinate error must be below 0.001. The mathematics dialog shows the actual result. This short test checks the kernel, not long-time trajectory agreement or invariant statistics. There is no per-frame readback or CPU fallback.

### Replenishing an ensemble

[Particle flow](../../demos/_shared/studies/particleFlow.ts) separates an integration step from a release function and optional respawn rules. Each invocation owns one trajectory. The first three components store the current point and the fourth stores a label assigned at release. A pair of unsigned integers tracks the generation and the number of consecutive slow steps (8 MB per million slots). The ordinary integration kernel skips these history accesses. Enabling either rule selects a second kernel without restarting the population.

[The Lorenz example](../../demos/lorenz/flow.ts) hashes the slot index and generation to release a fresh point from the current box. Replay resets both counters. Each completed RK4 step can trigger at most one replacement. Remaining steps in the dispatch advance the new point. The Lorenz study starts with settling enabled beside ρ. Display includes both switches and the thresholds.

- **Outside the boundary** tests a sphere in mathematical coordinates centered at (0, 0, 25). Try ρ = 40 with radius 32. This clips a viewing region even though Lorenz trajectories are bounded. Choose the boundary well inside the range of numerically safe steps for a divergent field. This endpoint test cannot locate exact exit times or protect intermediate RK stages from overflow.
- **When settled** requires 50 consecutive endpoints with speed below the selected threshold. Try ρ = 14 and speed 5. A faster step clears the counter. Slow motion can also occur near a saddle or on a periodic orbit. A field with known sinks can supply a more specific predicate.

These are sampling choices. With either rule enabled, density describes a population with replacements, not the pushforward of one initial distribution. The recorder cuts the history on a generation change.

Open [the GPU checks](../../test/kit/particle-flow.html) at `/test/kit/particle-flow.html` with the gallery running. They use small readbacks to check exact replacement steps, interrupted slow periods, passive labels, disabled rules, repeatability across dispatch batches and both Lorenz regimes.

## Drawing a history

[The recorder](../../demos/_shared/studies/trails.ts) keeps a circular GPU buffer in mathematical coordinates. Write one sample per integration step. Cut the path on a respawn or a jump across the periodic cube.

[The drawing](../../kit/three/trails.ts) reads a TrailSource. Each instance can sample past(offset) back to available intervals. Use mapTrail(source, project) to draw several projections of one history. Changing the style, projection or visible length works while paused. Ribbon fades a square-ended strip. Comet tapers the strip and adds a semicircular nose. Bead puts a sphere on a thin swept tube. Tube sweeps a thicker section with rounded ends. Both solid styles use depth testing and cost more triangles per sample.

- Lorenz integrates the selected population and records 129 samples each for the first 2,048 slots at most. Display controls the visible subset. The default 256 paths represent only a sample of the 100,000 trajectories.
- [ABC flow](../../demos/abc-flow/flow.ts) evolves up to 4,096 points in the periodic cube. RK4 sees the smooth periodic field on the cover. Wrap only after a completed step. A jump greater than π indicates a seam since the maximum displacement per step is at most 4√3/64. Shear sets B and C to zero for an exact comparison. With A = 1 the displacement after time t is (t sin z, t cos z, 0) modulo the periods.

## Four coordinates, several drawings

[Traced flow](../../demos/_shared/studies/tracedFlow.ts) is a separate study of four-component states. Supply a release, a step and a lift. Its ring can also retain an intermediate point for a bend during a step. A particle's age prevents a trail from connecting separate lifetimes. Both history implementations are experiments in the demos, pending a common design.

[Geodesic billiards](../../demos/geodesic-billiards/flow.ts) evolves (u,v,u′,v′) on the analytic boards. The lift offsets the mark slightly along the normal. The default source is a single chart point with a total angular width of 0.01° in the local orthonormal frame. The slider covers zero and 0.00001° to 360° logarithmically. Single precision can merge directions at very small widths. Try zero spread on the plane before returning to the hills. Distance, trail length and lifetime are measured in intrinsic units. Zero lifetime means no replacement.

Two velocity half-steps surround a linear drift of length parameter 0.025. The wall hit is computed on that drift, not by event location on the exact curved path. With metric G and wall tangent t, reflect v to 2t(tᵀGv)/(tᵀGt) − v. The remaining drift uses this velocity. Normalize in G at the end. At most two hits are processed per step and the drawing stores the last bend. Exact corner hits are ambiguous and use the u wall first on ties. The simulation illustrates separation of nearby starts without asserting that all billiard trajectories are dense.

[Double pendulums](../../demos/double-pendulum/flow.ts) evolves both absolute angles and their angular velocities from rest. With unit lengths, masses and gravity, the mass matrix has diagonal 2,1 and off-diagonal cos(θ₁−θ₂). Solve the two acceleration equations at each RK4 stage. The [two views](../../demos/double-pendulum/scene.ts) share one state index, even when changing the phase projection. The drawing uses two line segments and two disk instances per mechanism. The outer bob's path is lifted before recording, so angle wrapping creates no spatial gap. A click reads back one snapshot for nearest-point selection. Fixed RK4 is not symplectic and drift over long runs remains possible.

[Coordinate views](../../demos/double-pendulum/coordinate-view.ts) treat an angle as a circle and a bounded linear axis as an interval. Their products give the torus, cylinder and plane. Set wrap to false for a flat chart. [The TSL view](../../kit/three/coordinate-view.ts) shares its map with CPU selection. The pendulum retains the four coordinates of each sample so that switching axes also reprojects the selected trajectory.

### Checks

Open [board checks](../../test/kit/billiards.html) for the exact folded plane, comparison to the adaptive geodesic solver, speed after reflections, lifetime and narrow launch. [Ensemble checks](../../test/kit/particle-flow.html) include trail cuts, periodic shear and short-run pendulum energy. Run these pages with the Vite gallery on WebGPU. They are separate from Node tests.

## Dam break

In Lorenz and ABC each particle reads a prescribed velocity field. In a liquid, the particles collectively determine the forces that advance them. Two ways to organize that communication are worth studying.

- [Fluids v.3](https://ramakarl.com/fluids3/) uses smoothed particle hydrodynamics. Count particles per spatial cell, prefix-sum the counts and scatter into contiguous ranges. Each particle searches nearby ranges for neighbors within the kernel radius. Preserve a persistent ID or sort indices so a trail follows one parcel across reordering.
- [MLS-MPM](https://yzhu.io/publication/mpmmls2018siggraph/paper.pdf) transfers information through a temporary grid. [WebGPU Ocean](https://github.com/matsuoka-601/webgpu-ocean) and [Spill](https://github.com/APS4087/spill) show browser implementations. Spill uses Three.js and TSL.

[Dam break](../../demos/dam-break/main.ts) releases a column into a dry 160 × 80 tank. The [solver](../../demos/dam-break/solver.ts) starts with 16 particles per filled cell. The population menu changes spatial and temporal resolution together and restarts the release. For example, open `/demos/dam-break/?particles=1032192` for the finest grid.

| Grid | Parcels | Steps per simulated second |
| --- | ---: | ---: |
| 160 × 80 | 64,512 | 240 |
| 320 × 160 | 258,048 | 480 |
| 480 × 240 | 580,608 | 720 |
| 640 × 320 | 1,032,192 | 960 |

At refinement factor r the cell size and timestep both shrink by r. Velocity units stay constant, gravity in cells per step squared scales as 1/r and the brush radius in cells grows by r. Total work on particles per simulated second scales as r³. Target sets the requested playback rate. The readout shows submitted frames per second and simulated seconds per wall second. The scheduler keeps up to two frames in flight and adjusts the step budget to preserve interaction under load.

The parcels retain their initial labels through their indices. Each carries velocity and a local affine approximation. Quadratic weights on a 3 × 3 stencil connect particles to nodes. Clear grid accumulators, scatter mass and momentum, estimate density and scatter pressure forces, apply gravity and walls on the grid, then gather velocity and its local affine approximation and advance particles. This variant permits compression. Track density variation as pressure stiffness and timestep change. Fixed-point atomic sums need bounds on peak cell occupancy, momentum and stress to avoid overflow.

The [WebGPU checks](../../test/kit/dam-break.html) compare the initial deposited mass and transport under constant velocity to the analytic values. At each resolution they check containment, finiteness and flow across the centerline after 2.5 simulated seconds. The page separately times a batch of 32 solver steps and 12 Layers draws at 1024 × 512. Timings include browser overhead and queue completion. The grid uses signed integers with 18 fractional bits. A pressure cap, slip walls and a speed limit of 0.65 cells per step stabilize the study. These approximations and compression limit physical accuracy.

The [drawing](../../demos/dam-break/render.ts) sums an independent radial kernel per particle into a half-float texture. Divide accumulated pigment by weight for the color and use the weight for the surface outline. Layers uses the initial row, Points narrows the kernel and Speed uses velocity magnitude. No particle data returns to the CPU during playback.

### Fusing grid transfers

The dam break uses the G2P2G idea from [Wang et al.](https://sites.google.com/view/siggraph2020-multigpu). At release, seed the particle state and scatter the initial mass and momentum. Each subsequent step takes three dispatches.

1. Read the complete mass grid to estimate density and add pressure impulses to grid momentum.
2. Convert momentum to velocity, apply forces and walls, then clear each accumulator. One invocation owns each node. The velocity field has separate storage.
3. Gather velocity and its affine approximation, move the particle and scatter its contributions at the new position immediately. Only position and velocity persist on the particle. The next step starts with the grid already populated.

This removes a four-float particle buffer and two dispatches per step. It preserves the pressure barrier. The grid seen by diagnostics now represents the most recent particle positions. A separate experiment combined the two momentum writes per component into one. It reduced atomic traffic, but small early differences grew over time. We kept the version that matched the reference on this device.

Run [the transfer comparison](../../test/kit/transfers.html) at `/test/kit/transfers.html` for a side-by-side test. It checks a moving initial condition, resets both solvers, warms up for 96 steps, then alternates the order of ten 96-step batches per solver. It reports median elapsed time per step including queue completion and maximum absolute state difference after 1,056 steps. Rendering and snapshots are outside the timed regions. Different adapters can produce different timing and floating-point results.

[GPU Optimization of Material Point Methods](https://mingg13.github.io/papers/2018_GPU_MPM.pdf) describes sorting and reducing contributions from nearby particles. A future sorting experiment should retain stable particle IDs because the Layers view uses release order.
