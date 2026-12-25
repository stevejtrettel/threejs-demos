# Mathematical studies for the rebuild

[Design index](README.md) · [Library build sequence](roadmap.md) · [Source survey](sources.md)

This is the working list of things we want to make. Collect hard examples first. During the rewrite, look for operations that survived very different problems, along with cases that forced different choices. A good study leaves a checkable calculation, a way to inspect it and a record of where it fails. A finished presentation can come later.

**How to read this list.** Checked means we have a working study to consult. It says nothing about production readiness or a final API. Open entries include both proposed projects and extensions to working examples. Priorities are provisional. When a study lands, check its entry, link its code or notes, and record the unresolved question separately. Keep the detailed derivations and measurements in the topic notes.

**First nonlinear comparisons.** The [three examples](../../experiments/math/nonlinear/examples.ts) use the native function module on a caustic receiver, inconsistent distances and an elliptical level set. The [interactive ellipse](../../demos/ellipse-projection/main.ts) compares correction with a nearest point. The [flow examples](../../experiments/math/flows/examples.ts) add shooting with a moving return time.

## Index

- [Independent audits](#independent-audits) · [Geometric flows and mesh experiments](#geometric-flows-and-mesh-experiments)
- [Linear algebra](#linear-algebra) · [Large systems](#large-linear-systems-and-inverse-operators) · [Nonlinear systems](#nonlinear-systems) · [Differentiation](#differentiation)
- [Continuation and singularities](#continuation-and-singularities) · [Dynamics](#dynamics-and-periodic-orbits)
- [Caustics and rendering](#caustics-and-implicit-rendering) · [Meshes](#meshes-metrics-and-differential-geometry)
- [Particles](#particles-and-fluids) · [PDEs](#pdes-and-fields) · [Geometry and views](#geometry-and-views)
- [Questions for the rewrite](#questions-for-the-rewrite)

## Independent audits

These are open assignments for separate reviewers. Pick one while new studies continue. Start by reproducing a failure or measuring a baseline. Keep changes local to the study and leave library design decisions for the rewrite.

- [ ] **Numerical correctness.** Stress [nonlinear solves](#nonlinear-systems) with badly scaled, nearly dependent and exactly rank-deficient equations. Compare with known solutions and an independent reference. For [continuation](#continuation-and-singularities), approach a fold, a node and a tangency from both directions while reducing the step size. Check which branch returns, when the tracker stops and what the local model actually guarantees.
- [ ] **Linear algebra and performance.** Use the [Laplacian benchmarks](laplacian.md) and [spectrum study](spectrum.md). Compare sparse layouts, preconditioners and multigrid as the problem grows. Time setup and repeated solves separately, count allocations and measure peak storage. Split a repeated eigenvalue by a controlled perturbation. Check the whole invariant subspace as the gap closes.
- [ ] **Discrete geometry.** Start with the [closed mesh measurements](ddg.md). Vary mesh spacing, element quality and time step independently. Compare curvature estimators and check distances near the cut locus. Reproduce the folded sphere and the fine torus fit. Track chord errors, intersections and triangle quality alongside edge strain. Measure how remeshing changes the metric and transported fields.
- [ ] **GPU computation and rendering.** Run [particles](particles.md) and [PDEs](pdes.md) from identical seeded inputs against a double-precision CPU reference. Measure short-time error and long-time drift in appropriate invariants or statistics. Separate TSL compute, reductions, synchronization, transfers and drawing. Render a known field to isolate interpolation and shading errors from solver errors.

**What each reviewer should leave behind**

- [ ] A small reproducible case with inputs, reference answer or invariant, tolerance and a regression test.
- [ ] A working fix for confirmed defects where feasible. Preserve a failing example and explain any remaining limits.
- [ ] Before and after measurements at several sizes, including accuracy at matched cost or cost at matched accuracy. Record commands, hardware, precision and warm-up procedure.
- [ ] Findings in the relevant topic notes, linked here. Record assumptions and counterexamples to revisit alongside the [differentiation studies](#differentiation) during the rewrite.

## Linear algebra

Build a small reference suite with known singular values, changes of scale, nearly dependent rows and exact null spaces. Compare residuals, backward error and sensitivity of the answer. Count factorizations separately from solves.

- [x] [Orthogonalized constraint rows](../../demos/_shared/equations/rows.ts) used by the atlas and real continuation studies. Keep as a comparison for small dense systems.
- [x] [Dense vectors, matrices and pivoted LU](../../kit/math/linear/README.md) for repeated right-hand sides, transpose solves, condition and backward error checks. [Tests](../../test/kit/linear.test.mjs)
- [ ] Compare scaling and iterative refinement for badly scaled systems. Measure when a cheaper reciprocal condition estimate is preferable to n solves.
- [ ] Cholesky for positive-definite problems and pivoted LDLᵀ for symmetric indefinite constraints.
- [x] [Column-pivoted Householder QR and minimum-norm least squares](../../kit/math/linear/README.md#fit-all-equations-with-pivoted-qr). [Tests](../../test/kit/qr.test.mjs) include a Kahan-type counterexample to diagonal rank estimation.
- [x] [Linkage obstructions and noisy range fitting](../../experiments/math/least-squares/examples.ts) with AD Jacobians, a second-order compatibility check and height observability near the anchor plane.
- [x] [Thin SVD](../../kit/math/linear/README.md#inspect-weak-directions-with-svd) for minimum-norm solutions, pseudoinverses, both null spaces and truncation. [Examples](../../experiments/math/svd/examples.ts) vary the rank threshold, pair flexes with self-stresses and fit a proper rotation. [Tests](../../test/kit/svd.test.mjs)

### Large linear systems and inverse operators

**First comparison.** Use the same positive Dirichlet Laplacian for a Poisson solve, a point-source response and the first drum modes. Start on a square with known discrete sine modes, then use the existing cut-out drums. Compare one solve with many right-hand sides on the same domain. Change the mask to test what has to be rebuilt.

- [x] [Drum modes](../../demos/drum-modes/model.ts) compact a 56 × 56 mask, factor a banded matrix by Cholesky once and reuse triangular solves in block inverse iteration with Rayleigh–Ritz extraction. This is our existing example of applying an inverse repeatedly.
- [x] [Structured PDE solves](pdes.md) include real and complex tridiagonal systems and iterative GPU pressure projection. The older [dense matrix library](../../src/math/linear-algebra/README.md) has LU solves, explicit inversion, Cholesky and symmetric Jacobi eigenvectors for comparison.
- [x] [A field and a sensor](field-sensor.md) separates discrete error from continuum error. Open **field-sensor**, move the sensor and compare the forward and adjoint readings. [Tests](../../test/kit/field-sensor.test.mjs) cover mask and material changes and probes on cell edges. Transfer to a changing mesh remains open.
- [x] [Discrete Laplacian benchmarks](laplacian.md) compare stencil and CSR products, preconditioned CG, geometric V-cycles, a sine inverse and Green functions on square and cut domains. CPU tests reach 1,046,529 unknowns.
- [ ] **Storage and scale.** Compare compact sparse layouts, include a 3D case and stop methods that exceed the memory budget.
- [ ] **Direct solvers.** Compare banded and sparse Cholesky, sparse LU and fill-reducing orderings. Separate symbolic analysis, numerical factorization and triangular solves. Change only b, then coefficients, then connectivity. Test sparse assembly on a mesh and a multiple-shooting system.
- [ ] **Iterative solvers.** Compare preconditioned CG on positive-definite problems, MINRES on symmetric indefinite constraints, restarted GMRES on nonsymmetric transport and LSQR on rectangular mesh fitting. Check transpose products with an inner-product identity.
- [ ] **Preconditioning.** Compare diagonal scaling, incomplete factorizations and geometric multigrid V-cycles. Test anisotropy, irregular domains and how iteration counts grow with refinement. Explore algebraic multigrid on unstructured meshes.
- [ ] **Inverse operators.** Compare explicit inversion on small matrices with reusable solves for A⁻¹b, transpose solves and blocks of right-hand sides. Inspect individual inverse columns as discrete Green functions. For periodic Poisson, check compatibility of the forcing and fix the constant mode before comparing solutions.
- [x] [Large eigenproblems](spectrum.md) with block iteration, multigrid corrections, a variable-density membrane and first-order splitting of a repeated mode.
- [ ] **Spectra.** Compare the drum method with Lanczos for symmetric problems and Arnoldi for nonsymmetric return maps. Use shifted solves to target interior eigenvalues. Include generalized mesh modes Kx = λMx, mass orthogonality and nearly repeated eigenspaces.
- [ ] **CPU and GPU.** Keep a double-precision CPU reference. Measure GPU stencil passes, reductions, transfers and synchronization. Test mixed-precision iterative refinement and report when it stalls.

Record peak storage, factor fill, setup time, cost per subsequent solve, iteration counts and the true residual recomputed from the original operator. Manufacture b = Ax for a known x to measure forward error independently. For eigenvalue clusters compare invariant subspaces. Keep discretization error separate from algebraic error.

## Nonlinear systems

For F from ℝⁿ to ℝᵐ, keep the question attached to the problem. A small step, small gradient of the cost and small equation residual have different meanings. Record rejected trials, domain failures, rank estimates, residual evaluations and derivative work.

- [x] Local reference cases in the [ray map](../../demos/ray-map/main.ts), [complex homotopy](../../demos/homotopy/solver.ts) and [real branch tracker](../../demos/_shared/equations/branch.ts).
- [x] [Local square Newton](../../kit/math/linear/newton.ts) with joint residual and Jacobian evaluation, tested on a formula and on [single and multiple shooting](../../experiments/math/surface-curves/multiple.test.mjs) for a closed geodesic.
- [x] [Square, tall and wide nonlinear solves](../../kit/math/linear/README.md#choose-a-nonlinear-solve) with [tests](../../test/kit/nonlinear.test.mjs) for invalid trials, rank loss and distinct stopping reasons. Compare full and backtracked Newton, Gauss–Newton and Levenberg–Marquardt, and level correction against the nearest point on an ellipse.
- [ ] **Square.** Add fixed damping and trust regions to the comparison. Include cycles and a nearly singular root.
- [ ] **Expensive Jacobians.** Compare frozen or periodically refreshed Newton steps and Broyden updates on a numerical flow.
- [ ] **Tall.** Add Powell dogleg and exact objective Hessians to the range fit. Compare weights and robust losses.
- [ ] **Wide.** Minimum-norm linearized corrections, null-space motion, pinned coordinates and projection along chosen directions. Compare with the true nearest point using a constrained solve.
- [ ] **Constraints.** Lagrange multipliers, saddle-point systems and sequential quadratic programming. Test gauge fixing for rigid motions and optimization along a manifold.
- [ ] **Singular.** Compare rank truncation, regularization, multiplicity corrections and deflation of a multiple root. Track conditioning as two roots coalesce.
- [ ] **Additional roots.** Deflate already found solutions and compare multistart searches against known counts. Keep this separate from singular-root deflation.
- [ ] **Large systems.** Inexact Newton–Krylov with Jacobian-vector products for implicit evolution. Compare work with and without preconditioning.
- [ ] **Other routes to equilibrium.** Anderson acceleration of fixed-point iteration and pseudo-transient continuation.
- [ ] **Certification.** Interval Newton and Krawczyk tests on small boxes. Distinguish exclusion, certified uniqueness and unresolved regions.

## Differentiation

The [function casebook](function-cases.md) keeps the analytic controls, stable-norm brackets, fifth maximum and elliptic solution operator together for authoring decisions.

Start with the [working function design and measurements](function-design.md), [function and autodiff plan](autodiff.md) and [gravity comparison](../../experiments/math/autodiff/gravity.mjs). See [language experiments](language.md), [numerics](numerics.md) and [existing derivative checks](equations.md#cases-for-the-future-autodiff-study).

- [x] [Authoring functions and jets](authoring-functions.md). Propagate input jets through mixed formula and solver compositions, including a moving event and an elliptic solve.
- [x] [Finite stable norm area](stable-area.md) measures marked polygons, estimates support caps and checks fixed-fan Hessians. Open **stable-area**, compare cutoffs 1, 2 and 8, then inspect the unresolved caps at 10. [Tests](../../test/kit/stable-area.test.mjs) compare independent shoelace differences. Validated endpoints and derivatives of the limiting area remain open.
- [x] [Functions as inputs and outputs](operators.md). Compose callable fields and elliptic solves, pull a sensor through variable conductivity, differentiate an orbit through its fifth maximum and test implicit Taylor coefficients against finite stable-norm fixtures.
- [x] [Differentiation on a curved space](spaces.md). Track the base point through a change of coordinates, separate the covector from its metric gradient, and test geodesic Taylor expansions and mechanical flows.
- [x] [Implicit linkage maps](linkages.md). Compare pushes, pullbacks and path series on arbitrary bar graphs, including two octahedra with the same nullity and different second-order compatibility.
- [x] [Same lengths, four poses](linkage-branches.md). Follow a spatial platform through folds, identify repeated settings and certify four poses and their derivative signs.
- [x] [Real monodromy](monodromy.md). Certify a regular change of assembly along a closed square in two controls, then test a second lap and the transported Taylor expansion.
- [x] [Reverse mode for mesh area](mesh-autodiff.md) through 122,886 active coordinates. Compare generated element sums, a handwritten derivative and Rose, including grouped descent steps.
- [x] [Multivariate jet composition](autodiff.md#the-central-law-for-k-jets) with [checks](../../experiments/math/autodiff/jets.test.mjs) for shifted centers, mixed partials and restriction to curves.
- [x] [Function design study](function-design.md) with [working maps](../../experiments/math/autodiff/examples.ts), scalar and vector outputs, nonlinear chart composition and a custom implicit rule. The [first native implementation](../../kit/math/functions/README.md) now lives in the kit.
- [x] [Compare Jv, Jᵀv and full Jacobians](../../experiments/math/autodiff/formula.test.mjs) against hand derivatives and finite-difference step sweeps for pair gravity.
- [ ] Hessians at stationary points, tangent cones, higher-order Taylor coefficients and Puiseux series. Check factorial conventions.
- [x] [Differentiable ODE flows](../../kit/math/functions/README.md#differentiate-an-ode-flow) with continuous variational equations, energy lift, moving event time and a near-grazing test. Compare [fixed and moving Kepler observations](../../demos/moving-apocenter/main.ts). [Tests](../../experiments/math/flows/examples.test.mjs) cover geodesics, Kepler, van der Pol and Hénon–Heiles.
- [ ] Differentiate a discrete integrator and compare with continuous variational equations under refinement. Include the moving event time, the energy lift and a near-grazing event.
- [ ] Test complex spatial derivatives in changing projective charts, including W = 0. Keep the real homotopy parameter separate.
- [ ] Evaluate which derivative operations need CPU precision and which are useful in TSL. Compare values and derivatives at identical inputs.

## Continuation and singularities

[Equation studies and reproducible checks](equations.md)

- [x] Plane curve discovery, component tracing, nodes, contact and [intersections of two surfaces](../../demos/intersection/main.ts).
- [x] [Surface atlas](../../demos/atlas/solve.ts) with two tangent directions, high-genus examples and constraints defined by a flow. Inspect the mesh separately from the smooth equations.
- [x] [Singular surfaces](../../demos/singular-surfaces/main.ts), [automatic plane blow-ups](../../demos/blow-ups/main.ts), embedded resolution and local series.
- [x] [Total-degree homotopy](../../demos/homotopy/main.ts) with complex projective endpoints, rerouting, coalescence and points at infinity.
- [x] [Pseudo-arclength](../../demos/continuation/main.ts) through Bratu and tilted-sine folds, with a rank-loss example.
- [ ] Adaptive atlas radii, chart overlap, frontier coverage, sheet identity and unresolved regions. Compare with the fixed-spacing atlas.
- [ ] **Two-parameter continuation.** Grow a solution surface F(x, λ, μ) = 0. Separately trace distinguished curves on it by adding an equation for a fold, stability boundary or constant period. Test against one-parameter slices.
- [ ] Localize branch points and switch branches. Compare numerical null spaces, higher derivatives and blow-up charts where applicable.
- [x] [Complex monodromy](complex-monodromy.md). Discover cubic and quintic roots, certify generator permutations, transport jets and resolve a known double root in a square-root coordinate.
- [ ] Infer ramification indices and construct endgames for unknown singular endpoints. Test divergent branches in projective charts.
- [ ] Extend resolution experiments beyond real plane centers. Compare generic procedures with known special parametrizations.

## Dynamics and periodic orbits

[Integration](ode.md) · [Trajectory storage](trajectory/README.md) · [Generative experiments](generative.md)

- [x] [Figure eight](figure-eight.md) with syzygies and shape sphere, [Burrau close encounters](pythagorean.md) with regularization, [falling triangles](falling-triangles.md) with a survey of initial conditions.
- [x] [Hénon–Heiles families](../../demos/periodic-orbits/model.ts) via first-return shooting, variational equations, transverse Floquet multipliers and independent replay. Keep the [tests](../../test/kit/continuation.test.mjs) for autodiff.
- [ ] Refine the ±1 multiplier events. Examine the straight family's suspected rank loss near E = 0.16155. Seek period-two orbits and verify the first return is genuinely different.
- [ ] Recover the figure eight by shooting from perturbed data. Remove phase, symmetry and conservation degeneracies explicitly. Verify the full labeled state and period.
- [ ] Continue three-body families in one mass ratio, angular momentum or force exponent. Check which symmetry constraints remain valid as parameters change.
- [ ] Use two independent mass ratios for a surface of periodic solutions. Compare its slices with separately continued orbit families.
- [ ] Multiple shooting with sparse matching constraints for unstable trajectories. Compare single shooting and orthogonal collocation on the same boundary-value problem.
- [ ] Track near-collisions, section changes and missed crossings. Preserve event identities when sampling and replaying in physical time.

## Caustics and implicit rendering

[Optical benchmarks and sources](generative.md#equation-solving-study--how-many-rays-reach-a-point) · [Equation experiments](equations.md)

- [x] Three-cusp ray map, signed preimages and fold counts. [Implicit plane curves](../../demos/implicit-curves/main.ts) and [component discovery](../../demos/find-curve/main.ts).
- [ ] Follow stationary optical paths as the receiver moves. Reproduce the hidden-loop example and compare continuation with subdivision and independent root counts.
- [ ] Compare direct ray intersections, adaptive meshing and smooth contours on the same cubic. Measure silhouettes, depth, normal error and thin missed components.
- [ ] Two-interface refraction, detector footprints, flux conservation and inverse optical design. Separate missing paths from incorrect weights.
- [ ] Test anti-aliased level sets under zoom, repeated factors, singular points and nearly tangent rays.

## Meshes, metrics and differential geometry

Read [the PathTracerWGPU source guide](geometry.md#mesh-study--draw-on-a-level-set) before mesh work. Revisit the Orithan and sim-wgpu experiments for metric embedding. Use the older projects as mathematical references and build independent comparisons here.

- [x] [Clebsch cubic](clebsch.md) with refined tetrahedral crossings and single-seed surface continuation. Compare boundary loops, orientation, triangle quality and error at similar face counts.
- [ ] **Later, anisotropic meshing for path tracing.** Try longer edges along low-curvature directions on tubes, knots and folds. Compare with [isotropic adaptive sampling](clebsch.md#curvature-adaptive-continuation) at matched geometric and silhouette error. Measure triangle count, BVH memory and render time. Keep separate quality checks for simulation meshes, since long, thin triangles can hurt conditioning and accuracy.
- [ ] Add surface nets, disconnected components, exact grid hits and empty levels. Compare grid-seeded continuation with projected remeshing.
- [x] [Surface paths](surface-paths.md) on implicit equations. Compare smooth, intrinsic and unfolded geodesics. Trace principal and asymptotic lines, measure holonomy and inspect conjugate points and wavefront crossings.
- [ ] Trace sections, find umbilics automatically and validate candidate cut points with independent shortest distances.
- [x] [Closed mesh study](ddg.md) with cotangent stiffness, two mass matrices, curvature, diffusion, heat distance, low modes and spectral reconstruction. Compare direct and staged metric fits against independently measured chord distances.
- [ ] Improve metric recovery on the fine torus. Compare spring relaxation, rectangular nonlinear least squares and constrained optimization. Include incompatible lengths, flexes and rigid modes.
- [ ] Extend the mesh operators to wave motion, boundaries and consistent-mass eigenmodes. Compare against analytic spectra or regular-grid solutions under refinement.
- [ ] Periodic seams, corner attributes, fitted cuts, rims, woven nets, thickness and export. Preserve source coordinates through picking and deformation.

### Geometric flows and mesh experiments

Suggested build order while the audits run. Keep an analytic test and a challenging example for each method.

1. [x] [Mean curvature flow](ddg.md#mean-curvature-flow) on the shrinking sphere and torus. Check the exact sphere radius and compare time steps with and without extrapolation.
2. [x] [Curve shortening](ddg.md#curve-shortening) on the circle, Angenent oval and two nonconvex loops. Compare sampling, signed curvature, roundness and area loss.
3. [x] [Surface flows](ddg.md#normalization-and-bending) compare ordinary and area-normalized mean curvature with discrete Willmore descent on rippled spheres and tori. [Torus curve shortening](ddg.md#shortening-a-noncontractible-loop) follows five winding classes in two metrics and compares lengths to independent geodesics.
   - [ ] Check Willmore time accuracy and tangential drift under joint refinement. Test stability near the outer equator and convergence for higher windings.
4. [x] [Intrinsic mesh processing](ddg.md#intrinsic-triangulation-and-field-transfer) with Delaunay flips, an isometric fold, common subdivision and conservative L² projection.
   - [x] [Half-edge lab](half-edge.md) with explicit exterior cycles, local flips and splits, checked contraction, signed incidence and numerical layout benchmarks.
   - [x] [Local contraction and field bookkeeping](half-edge.md#local-contraction) with reference comparisons, corner seams and incremental lengths.
   - [x] [Adaptive remeshing](half-edge.md#adaptive-remeshing) on fixed smooth surfaces. Measure triangle quality against interpolation error as refinement moves.
   - [ ] Couple remeshing to evolving surfaces. Compare conservative transfer with interpolation and protect marked features and seams throughout the adaptive schedule.
5. [ ] **Parameterization.** Start with a disk and prescribed boundary values for a harmonic map. Compare conformal flattening and discrete conformal changes of metric. Measure angular and area distortion separately and flag flipped triangles.
6. [ ] **Variational problems.** Span fixed boundary curves with minimal surfaces. Compare competing catenoid solutions between two rings. Add constraints and elastic energies, then check stationarity, constraint violation and stability independently.
7. [ ] **Metric embedding.** Return to the Orithan problems and the [fine torus benchmark](ddg.md#recovering-the-metric). Compare continuation, bending regularization and constrained fitting on the same prescribed lengths. Include a non-affine target and a metric with no exact fit.

## Particles and fluids

[Particle studies and transfer benchmarks](particles.md)

- [x] Solid beads, additive micro-points and smoothed density from a shared sample. GPU Lorenz integration, large populations, lifetimes and respawn after escape or stagnation.
- [x] Lorenz and ABC histories with independent trail styles. Keep drawing choices downstream of simulation and history storage.
- [x] Geodesic billiards with tiny angular spread and metric reflection. Double pendulum ensembles with physical drawings and torus, cylinder and plane projections.
- [x] Dam break and particle–grid transfers, including fused passes.
- [ ] Stress-test clustered particles and transfer contention at scale. Compare sorting and local reduction against the existing approach. Record memory and numerical drift alongside timings.
- [ ] Compare billiard reflections with precisely located boundary events. Include grazing, multiple hits and convergence as the time step shrinks.

## PDEs and fields

[Methods, old experiments and comparisons](pdes.md)

- [x] [Heat on a sphere](sphere-heat.md) compares space and time refinement on closed meshes. In **sphere-heat**, flip the marked edge and switch transfer methods. [Tests](../../test/kit/sphere-heat.test.mjs) include skipped edits and repeated eigenspaces. General remeshing remains open.
- [x] Heat diffusion, explicit and implicit methods, Laplacian stencils and Walk on Spheres for steady Dirichlet problems.
- [x] Classical and Schrödinger double slits, spectral and finite-difference evolution, CPU and GPU comparisons.
- [x] Dedicated [absorbing boundary study](../../demos/absorbing-layers/main.ts) with wall, sponge, split-field PML and quantum absorption.
- [x] Gray–Scott, pressure projection, intrinsic torus fields, drum modes and numerical error comparisons.
- [ ] Compare nonlinear implicit steps against explicit refinement on the same physical time interval. Separate solver tolerance, discretization error and precision limits.
- [ ] Compare intrinsic operators on flat and curved metrics with a fixed drawing. Then change the embedding while keeping the operator fixed.
- [ ] Connect mesh and grid PDEs through common manufactured solutions. Compare deterministic and probabilistic elliptic solvers where both apply.

## Geometry and views

The [presentation guide](presentation.md#what-shipped) gives run commands and expected results for increment 7.

- [x] [sphere-heat-replay](../../demos/sphere-heat-replay/main.ts) links two views of one saved mesh. Select **Temperature ≤ 0.01** and compare the [cut and original readings](../../test/kit/heat-transfer.test.mjs). Rotate the sphere and compare markers. [File and pick tests](../../test/kit/mesh-fields.test.mjs).
- [x] [kepler-replay](../../demos/kepler-replay/main.ts) distinguishes visits to one position. Select the fifth apocenter. [Path tests](../../test/kit/paths.test.mjs).
- [x] [associate-geodesic](../../demos/associate-geodesic/main.ts) and [field-sensor](../../demos/field-sensor/main.ts) share results across edits. Move a sensor and watch the solve count. [Update tests](../../test/kit/interactive.test.mjs).
- [x] [harmonic-cap](../../demos/harmonic-cap/model.ts) solves on a mesh with boundary. Cut a cap from a sphere, flatten it by two harmonic functions and warp the rim. [Tests](../../test/kit/mesh.test.mjs) compare it with stereographic projection.
- [x] [saddle-cut](../../demos/saddle-cut/model.ts) compares a polygonal rim and smooth boundary. Refine the grid at radius 1. [Geometry tests](../../test/kit/geometry.test.mjs).
- [x] [torus-pde](../../demos/torus-pde/main.ts) shares one WebGPU field. Freeze the chart while waves advance. [Readback tests](../../test/kit/torus-pde.ts).
- [ ] Test a second mesh application against the experimental file format. Determine which source and chart data it actually needs.
- [x] [Repeated replay teardown and interrupted PNG export](presentation.md#replay-lifetime-and-png-export) across two independent instances. Run the [browser check](../../test/kit/browser/lifetime.html).
- [x] Record [desktop frame intervals and 18 layout checks](presentation.md#rendering-performance-and-responsive-layouts).
- [x] Compare [whole and clipped sphere exports](presentation.md#sphere-image-comparison) with independently interpolated pixels.
- [x] Compare [six fixed Three.js views](presentation.md#threejs-fixed-views) and check that deliberate rendering errors fail.
- [ ] Compare the desktop timings with a named phone. See [remaining checks](presentation.md#before-a-wider-release).

- [x] [Saddle and lighting studies](rendering.md), [unwinding](first-study.md), [Hopf fibers](hopf-links.md) and [light cones](light-cone.md).
- [x] [Geodesic boards and Pinkall tori](boards-and-tori.md) with conformal lattices and Hopf fiber directions.
- [ ] Rebuild Hopf Wander alongside the original. Keep linked selections across source, fiber and projected views. Check chart poles and seams.
- [ ] Compare transported tube frames, tapering and closure around a periodic trajectory. Expose singular directions and projection cuts.
- [ ] Compare quantitative unlit fields, illustrated shading, physical rendering and high-quality stills using identical geometry and camera.

## Questions for the rewrite

| Decision | Studies to compare |
| --- | --- |
| What is a mathematical function, and how does it report domain failure or unavailable derivatives? | Ray inversion, event shooting, implicit surfaces, autodiff |
| Which parts of a solver can vary independently? | Jacobian source, factorization, acceptance rule, stopping reason and diagnostics across the three Jacobian shapes |
| Which coordinates determine dynamics, metric, topology and appearance? | Pendulum, billiards, torus PDEs, Pinkall, shape sphere |
| What survives a change of view, resolution or theme? | Linked selections, particle histories, orbit replay, adaptive samples, chart identities |
| Where should work run, and which precision does it require? | [CPU, worker and GPU comparisons](computation.md), long integrations, field solvers and particle transfers |
| Which updates need new mathematics? | [Parameter dependencies](parameters.md), cached trajectories, styling and interactive refinement |
| What must be saved to reproduce a result? | [Infrastructure](infrastructure.md), equations, input data, seed, tolerances, method, camera and export settings |

Before promoting an abstraction, find a second problem that uses it and a counterexample that strains it. Carry both into the design review. Keep this inventory alongside the [foundation plan](foundation-plan.md) and the [archive migration milestones](roadmap.md).
