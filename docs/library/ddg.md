# Discrete differential geometry on closed surfaces

[Master list](studies.md#meshes-metrics-and-differential-geometry) · [Study](../../demos/ddg/main.ts) · [Numerical checks](../../test/kit/ddg.test.mjs)

Open `/demos/ddg/`. Try **Direct fit** on the medium sphere, then switch between the two error fields. Compare **Staged fit** at its last step. The two solvers see the same final target lengths. Only the diagnostics see target coordinates.

## Operators worth keeping separate

The [mesh calculation](../../demos/ddg/mesh.ts) assumes one closed, connected, oriented triangular surface. Check face area, paired opposite edges, connectivity and vertex links. A torus has shared indices across both seams. In the [renderer](../../demos/_shared/studies/mesh-view.ts), duplicate triangle corners for barycentric shader attributes only after computing shared normals. Keep this distinction when bringing in sheets and cuts from the [geometry plan](geometry.md). The smooth level sets in PathTracerWGPU are a useful independent comparison for later work.

For a scalar at each vertex, G gives the constant gradient on each face in ambient coordinates. Each opposite oriented edge crossed on the left by the face unit normal gives a barycentric gradient after division by twice the area. Write W for face areas repeated across vector components. The independently assembled positive stiffness K uses one half of the sum of opposite cotangents per edge. Verify K = GᵀWG on arbitrary fields. Signed weights on obtuse triangles need care in diffusion even though this energy is nonnegative.

The lumped mass M assigns one third of each incident area. The consistent element matrix is area times (I + 11ᵀ)/12. Both integrate constants identically. Shifted solves use diagonal-preconditioned CG. The integrated angle defect checks Gauss–Bonnet on both topologies. The magnitude of M⁻¹Kx/2 estimates unsigned mean curvature with the average-principal-curvature convention.

## Diffusion, distance and spectra

The [field experiments](../../demos/ddg/fields.ts) use a unit point load in the weak equation. For heat evolution solve (M + Δt K)u₁ = b and use Mu₁ as the next load. Check 1ᵀMu = 1. For [the heat method](https://www.cs.cmu.edu/~kmcrane/Projects/HeatMethod/), take one step at t = c h² with mean edge length h. Set X to the normalized negative gradient. Solve Kφ = GᵀWX with a rank-one lift of the constant mode, then subtract the value at the source. Underflow, obtuse elements and poor sampling of a cut locus can affect the directions even with small linear residuals. This implementation uses the original connectivity throughout.

Unit sphere, vertex zero, c = 2. RMS great-circle errors at 42, 162, 642 and 2,562 vertices were 0.0989, 0.0448, 0.0219 and 0.0116 radians. Picking a different vertex changes these numbers.

The [block eigensolver](spectrum.md) operates on M⁻¹ᐟ² K M⁻¹ᐟ² with the constant direction √M 1 projected away. Rough solves with K + σM, for σ = 4π divided by the area, correct the residuals. The [kit](../../kit/mesh/README.md#eigenfunctions) does this. Check every returned mode in the original equation and test mass orthogonality. The first two positive spherical clusters approach 2 and 6 with multiplicities three and five. Reconstruction keeps the center of mass plus projections of each coordinate onto the selected modes. Cutting through a repeated cluster is basis dependent. Shader displacement changes the view only.

## Recovering the metric

The stretch experiments in sim-webgpu motivated a separate [matrix-free length fit](../../demos/ddg/embedding.ts). Each row of J evaluates one difference of vertex velocities along an edge. The transpose scatters equal and opposite forces. Check both against central differences, the transpose identity and rigid motions. Approximately solve (JᵀJ + μI)δ = Jᵀ(target − lengths) and lower damping on accepted steps. The staged version takes twelve linear steps in squared lengths with the same initial damping and iteration budget per stage. This gives it more total work. A linear interpolation of positive definite ambient Gram matrices realizes this particular path.

The target scales the axes by 1.24, 0.96 and 0.79. Report relative ℓ² edge mismatch to the current stage and maximum absolute chord discrepancy to the final target over all vertices paired with twelve landmarks. The latter ignores rigid motions. It is a diagnostic with limited coverage.

| Mesh and method | Relative edge error | Landmark chord error |
| --- | ---: | ---: |
| Sphere, 642 vertices, direct | 3.85e-11 | 0.0207 |
| Sphere, 642 vertices, staged | 3.89e-12 | 8.95e-11 |
| Torus, 512 vertices, staged | 3.20e-8 | 2.20e-5 |
| Torus, 2,048 vertices, staged | 1.00e-4 | 0.0386 |

The direct sphere case is a regression example of local metric agreement with global shape mismatch. No convexity, bending or intersection constraints are imposed. Keep the fine torus as a challenge for adaptive continuation, explicit handling of rigid modes, bending regularization and comparisons with rectangular least-squares methods. Save the residuals and the geometry independently.

## Refinement and local accuracy

Keep three separate checks for a computed field. Measure the residual of the linear system, compare the observable with an exact solution where available, and inspect its variation as the mesh or time grid changes. Color scales can exaggerate small errors. The spherical curvature views use a stable range and report maximum error directly.

At vertex zero with c = 2 on 10,242 sphere vertices, ordinary CG stopped with 4,081 untouched zeros in the implicit heat solution. Normalizing the gradient then gave 0.364 radians RMS distance error. For distance only, after the global tolerance is met, periodically recompute the residual at every vertex and require |rᵢ| ≤ 10⁻⁸ |Aᵢᵢ uᵢ| with nonzero scale. RMS error fell to 0.00687 radians and reached 0.00460 at 40,962 vertices. This check assumes a nonvanishing heat field. It can fail with underflow or cancellation and does not bound angular error at a critical point.

For pointwise curvature try [mixed Voronoi areas from Meyer et al.](https://cs-people.bu.edu/edchien/gpcourse24/papers/meyer-2003.pdf#page=10). Split obtuse faces in fractions ½, ¼, ¼ with the largest part at the obtuse vertex. Otherwise sum circumcentric wedges. On the 2,562-vertex sphere the maximum unsigned mean curvature dropped from 1.14517 to 1.000009 against an exact value of one. Keep barycentric lumping for the original heat and spectral comparisons.

The worker reuses one assembly per heat or distance view. The renderer retains triangle buffers across updates and uploads only the scalar field when positions are unchanged. Dense and Ultra refer to actual mesh refinements. The study caps modes at Dense and the iterative fits and flow at Fine to control latency.

## Mean curvature flow

[Flow code](../../demos/ddg/flow.ts) uses velocity Δx = −2H n. For each coordinate, solve (M + Δt K)δ = −Δt Kx using mixed areas, update x by δ and reassemble. Compare a full step with two half steps. Taking twice the latter positions minus the former cancels the leading local time error on smooth trajectories. Reassemble at the extrapolated positions as well. This costs more and extrapolation need not preserve the base scheme’s stability properties.

The unit sphere has radius √(1 − 4t). At t = 0.16 on 2,562 vertices, maximum radius errors were 0.00157 and 0.000426 for 12 and 24 extrapolated steps respectively. On the torus check area decay over the tested interval ending at t = 0.045. The residual shown there concerns linear subsolves only. Both runs keep connectivity fixed and end early. Neither detects singularities or resolves changes in topology. A performance follow-up would cache vertex links and edge indices while updating the metric-dependent weights at each step.

## Curve shortening

[Interactive view](../../demos/curve-shortening/main.ts) · [Solver](../../demos/curve-shortening/model.ts) · [Tests](../../test/kit/curve-shortening.test.mjs)

For a periodic immersion X(u), split Xᵤᵤ into its normal part |Xᵤ|²κN and tangential part (∂ᵤ|Xᵤ|)T. Dividing by |Xᵤ|² gives the required normal speed and moves samples along the curve. Compare shapes without assuming corresponding labels. Start with approximate equal arc lengths or deliberately uneven samples. The drawing can hold area fixed while all measurements continue to use physical coordinates.

At vertex i take mᵢ as the average of the two incident squared edge lengths. The frozen equation is mᵢ(Yᵢ − Xᵢ) = Δt(Yᵢ₋₁ − 2Yᵢ + Yᵢ₊₁). Retain the closing vertex as a border, eliminate the tridiagonal chain, then back substitute. The two coordinates share one factorization with linear work and storage. Combine one step and two half steps as in the surface study. This extrapolation can lose monotonicity, so the tests check length throughout both nonconvex runs.

For a simple counterclockwise curve the area derivative is −∫κ ds = −2π. Compare against the smooth initial area, including polygon sampling error. Stop at 96% of the predicted lifetime. The circle checks temporal error especially well since uniform vertices on a circle give the exact radial speed in the semidiscrete equation. The [Angenent oval](https://aosunmath.github.io/GMT-stack/sections/an-explicit-ancient-oval/) checks spatial variation. At 480 steps the maximum absolute residual in cos x − exp(t − 3) cosh y fell from 0.00102 to 0.000149 going from 128 to 512 vertices. This measures the defining equation, not Euclidean distance.

The study assumes regular simple loops. It does not handle collisions or continue through extinction. A useful follow-up would compare tangential redistribution against explicit remeshing while transporting a marked material field.

## Geometric flows on the torus and sphere

[Interactive study](../../demos/geometric-flows/main.ts) · [Surface steps](../../demos/geometric-flows/surface.ts) · [Loop steps](../../demos/geometric-flows/loop.ts) · [Tests](../../test/kit/geometric-flows.test.mjs)

### Normalization and bending

Compare the same rippled seed under ordinary and normalized mean curvature flow. For normalization, follow each extrapolated step by a dilation about the new area centroid by √(A_old / A_new). Reassemble before the next step. This defines a discrete area-normalized evolution. Physical time in the unscaled problem differs from this clock. No volume constraint is imposed.

For Willmore descent define p = M⁻¹Kx / 2 and W = Σ mᵢ |pᵢ|² with barycentric vertex masses. This choice makes W differentiable on nondegenerate meshes even when an angle crosses π/2. Use the identity Kx = ∇A. Differentiating the quadratic form gives

    ∇W = Hess(A) p − Σ_faces average_face(|p|²) ∇A_face.

The first term comes from differentiating each triangle's area gradient along p. The second accounts for changing mass. Test the result against centered differences and check x · ∇W = 0 from dilation invariance. The color and energy in this study both use barycentric masses. The mean curvature time step retains its mixed areas.

With B = M + √(Δt/2) K, compute the displacement −Δt B⁻¹ M B⁻¹ ∇W by two shifted solves per coordinate. The corresponding implicit operator has a fourth-order term (Δt/2) K M⁻¹ K and additional second-order damping. Backtrack until the discrete energy decreases sufficiently. The filter approaches inverse mass for fixed mesh and vanishing step. This is a stabilized numerical descent with a step parameter, without a demonstrated continuum time accuracy or control of tangential mesh drift.

The fine rippled torus went from W = 29.797 to 19.590 over 36 steps. The [smooth torus bound](https://warwick.ac.uk/fac/sci/maths/people/staff/peter_topping/papers/topping_willmore_calcvar.pdf) of 2π² is higher than this final discrete value. The medium mesh ended near 19.11. Compare under refinement before interpreting the final shape. The tests separately compare unperturbed samples to the smooth energies 4π for the unit sphere and π²R²/(r√(R²−r²)) for the circular torus. Connectivity stays fixed and the study stops before collapse.

### Shortening a noncontractible loop

Set a(v) = R + r cos v, R = 0.9 and r = 0.38. Compare the revolution metric a² du² + r² dv² to a flat one with a = R. The same map draws both. In the lift, X(σ + 1) = X(σ) + 2π(p,q). Solve for periodic displacements with the plane study's cyclic solver. Add the deck translations only when differencing across the closing edge.

Divide the covariant acceleration by squared speed. The two connection terms in the revolution metric are −2r sin(v) u′v′/a and a sin(v) (u′)²/r. Treat them explicitly and the second differences implicitly, then extrapolate. The tangent component changes the labels. Test length decay and recover winding from wrapped increments at every frame. This requires samples fine enough to resolve each increment inside a half turn. The examples use five primitive classes and positive tube radius. They do not attempt singularity handling.

For an independent closed geodesic with q ≠ 0, use unit speed and Clairaut's integral c = a² du/ds. For increasing v, ds/dv = ra/√(a²−c²). Integrate du/dv = (c/a²) ds/dv over one turn and bisect c to get longitude change 2π|p/q|. Multiply one turn's length by |q|. For (2,3), the reference is 11.570222. The final measured lengths at 128, 256 and 512 points were 11.571718, 11.570595 and 11.570315. For (1,0) compare the inner equator and for flat geometry use the straight segment between lifted endpoints. A stationary outer equator is another possible solution in class (1,0), so winding alone does not select a unique limit.

## Intrinsic triangulation and field transfer

[Study](../../demos/intrinsic-mesh/main.ts) · [Mesh and projection](../../demos/intrinsic-mesh/model.ts) · [Tests](../../test/kit/intrinsic-mesh.test.mjs)

Open the folded patch. Its diagonal crosses the crease at the midpoint. Each half measures 0.58, so the intrinsic length stays 1.16 as the fold angle θ changes. The chord measures 1.16 cos(θ/2). Connecting the two vertices by a straight segment in space would change the metric.

Store oriented incidence, intrinsic lengths and a correspondence with the input mesh separately. Unfold each neighboring pair using the law of cosines. For negative cotangent weight, check that the candidate diagonal crosses the open shared edge and does not already exist. Measure it in the unfolded plane. Only the four neighboring tests need to go back in the queue. This study assumes oriented triangle meshes, leaves boundary edges alone and disallows multiple edges between a vertex pair. Blocked edges can prevent complete Delaunay conversion. Near ties use a tolerance. The predicates use floating-point arithmetic.

Carry the common subdivision through successive flips. Clip each piece by the new diagonal and retain both sets of barycentric coordinates. These give the original 3D position, two edge overlays and two linear interpolants everywhere on a piece. See [Geometry Central on function transfer](https://geometry-central.net/surface/intrinsic_triangulations/function_transfer/) for the mathematical comparison. To transfer f, integrate f times every new hat function over the common subdivision. Solve the new consistent mass system against that load. Constants belong to the target space, so the residual is orthogonal to constants and the integral is conserved. Positivity is not enforced.

On the twisted torus 152 flips removed all 144 initially negative interior weights. The smallest angle went from 18.78° to 27.14°. Area and each vertex angle sum stayed fixed to roundoff. Copying nodal values produced L² error 0.17646 and integral drift −0.02887. Projection gave error 0.13349 and absolute drift below 10⁻¹². Tests check coverage per input triangle, the projection equations, inverse flips and affine precision.

The slider rebuilds from the original mesh to avoid projecting a field repeatedly while scrubbing. A moving mesh needs a separate experiment on accumulated transfer error. Next compare adaptive splits and collapses, where the vertex set changes and a collapse may alter the metric itself.
