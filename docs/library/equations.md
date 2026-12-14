# Equations, varieties and caustics

See the [nonlinear solver backlog](studies.md#nonlinear-systems) and [continuation plans](studies.md#continuation-and-singularities).

[Design index](README.md) · [Prior experiments](generative.md#equation-solving-study--how-many-rays-reach-a-point)

Keep solvers local while we collect worked examples. Start with a single gradient map on the plane. Make its image, its inverse problem and its critical values independently checkable. The source projects are mathematical references only.

| Stage | Experiment | What must be checkable |
| --- | --- | --- |
| 1. Many rays, one point | [Ray map](../../demos/ray-map/main.ts) with a draggable receiver, launch grid, transported grid and ray density | Compare a local Newton orbit against elimination. Follow opposite signs into a fold. |
| 2. Drawing an equation | [Plane curves](../../demos/implicit-curves/main.ts) including the same caustic | Test line width under zoom, singularities and agreement with a separate parametrization. |
| 3. Finding components | [Finding a curve](../../demos/find-curve/main.ts) · Adaptive subdivision, ordered contours and predictor-corrector tracing | Tiny ovals, tangencies, branch switches, unresolved cells and repeated roots. Keep a distinction between a numerical search and a proof. |
| 4. Following a family | Continue stationary optical paths as the detector moves. Compare against a periodic orbit return map. | Monitor residual, rank and step size. Use pseudo-arclength at folds. Look for disconnected families separately. |
| 5. Surfaces and intersections | Ray intersection and mesh extraction on the same cubic, then jointly constrain two surfaces | Compare hit depth, normals and silhouettes. Vary mesh resolution independently of trace error. See [mesh notes](geometry.md#mesh-study--draw-on-a-level-set). |
| 6. Light and design | A two-interface refractor, finite detector footprints, then an inverse design problem | Distinguish missing paths from incorrect weights. Compare total flux and retraced target error. |

## First benchmark

Use the dimensionless gradient of (x³/3 − xy²) + a(x² + y²) with a positive. Its determinant vanishes on the circle of radius a. That circle maps to a three-cusped deltoid scaled by a². The map sends each regular interior target four rays and exterior targets two. At a smooth fold two roots coincide. The signed count away from the caustic is −2.

Given detector coordinates (u,v), substitute y = v / (2(a − x)) to obtain a quartic in x. Rotate by a third turn when helpful and handle the center separately. Partition at derivative roots to recover even-multiplicity solutions numerically. Check both original equations. This bounded-degree example supplies a comparison for Newton without using Newton to decide which solutions exist.

What to compare across studies: the same point can be a pixel, a root of two equations, a critical value or a sample on a traced branch. A visible stroke has a width in pixels. A residual uses the equation's units. A path has a sampling tolerance. Keep all three controls separate.

## Try the first pair

Start at `/demos/ray-map/`. Move the receiver or choose Fold. **Curve at this height** passes the focus and receiver height to `/demos/implicit-curves/`. At the same height the slice finds intersections with the caustic. Those intersections are where the number of inverse rays can change as the receiver moves horizontally. The count of intersections and the count of inverse rays answer different questions.

The plane renderer first shifts its polynomial in binary64 for the viewport. **Gradient** uses the linearized screen distance, which can draw false extensions near cusps. **Roots** solves on both rows and columns using the [same polynomial routine](../../demos/_shared/equations/roots.ts) as the inverse ray problem. It packs the results in two rows of floating-point texels. TSL searches nearby samples for the stroke. **Split** compares both. The example provides singular points separately, including the cubic’s isolated point. Neither the root tolerance nor the finite lattice certifies the topology. Sampling, derivative estimates and the independent mapped circle are distinct checks.

## Finding a curve

Open [Finding a curve](../../demos/find-curve/main.ts) at `/demos/find-curve/`. The same [expression tree](../../demos/find-curve/field.ts) feeds scalar evaluation, interval evaluation and a TSL fragment shader. This is an experiment in sharing mathematical inputs. The gradient for CPU correction uses centered differences. GPU derivatives measure variation in screen coordinates.

- **Cells** searches breadth first with an interval enclosure. Each discarded square excludes zero under the numerical model. A square with two sign-changing edges supplies samples for seeding. It can still contain additional components. Ambiguous, tangent and budget-limited cells remain visible. Trigonometric bounds rely on padded library evaluations. No completeness certificate is implied.
- **Trace** projects a selected point, then takes tangent predictors in opposite directions. Corrections hold each predictor's normal fixed. Large corrections, turning angles or gradient variation shorten the step. Closure checks the gap, normal agreement and a midpoint projection. A viewport exit is refined by bisecting and reprojecting. These are local diagnostics. Close parallel branches and high-order singularities can still defeat the tests.
- **Shader** estimates pixel distance from local derivatives. Use the [Dürer folium](https://mathworld.wolfram.com/DuererFolium.html) or the cusp to inspect the failure of that approximation at singularities.

For Tiny rings, start at depth 5 and move to 8. The small circle has radius 0.02 at a = 1. At depth 5 all corners of its containing square have the same sign. Its interval still contains zero. At depth 8 the edges supply samples. The [regression tests](../../test/kit/find-curve.test.mjs) also check convergence of polygonal length and behavior at the work limit.

### Continuing through contact

Choose **Trace** and seed a regular point in the plane. Compare **Stop** with **Continue**. The [blow-up study](../../demos/find-curve/blowup.ts) recognizes small polynomials of the form y² = x^(2k)(b + cx) with k ≥ 1 and b ≥ 0, excluding b = c = 0. Other equations retain the ordinary tracer. The origin alone cannot select between two branches.

Substitute y = xv and cancel the common factor x² before evaluating at x = 0. This gives the strict transform. The new points over the origin record slopes. Repeating at the origin gives v = y/x^j and v² = x^(2k−2j)(b + cx). In the last chart we can sample exactly using v as parameter if c ≠ 0, or x along one of two horizontal lines otherwise. Every view projects the same ordered samples. This explicit parametrization is special to the family. A general implementation would also need to recenter at nonzero slopes and use a reciprocal chart for vertical directions.

- On the nodal cubic y² = x²(1+x), the two visits to the origin occur at v = −1 and +1 on a single parabola.
- With y² = x⁴ the first chart shows a node and the second separates the branches. Joining opposite parabolas at zero would still be C¹. The second chart detects that switch.
- With y² = x⁶ each analytic branch changes sides of the x-axis. Its third chart coordinate stays constant. Try switching charts while paused near the contact.
- On y² = x³ the lifted parabola is smooth and tangent to the exceptional line. Its projection (v², v³) has zero velocity at the tip. Smooth continuation upstairs does not require a regular projected curve.

### A test for higher dimensions

Intersect z² = 1+x with y = xz. The gradients (−1,0,2z) and (−z,1,−x) are independent everywhere. The intersection projects to precisely the nodal cubic above. Its points (0,0,±1) should pass through the same screen location without triggering singular handling. The explicit parametrization (t²−1, t(t²−1), t) provides a reference for a numerical tracer.

For n−1 independent constraints in n variables, predict along an oriented unit vector in the Jacobian kernel. Correct by solving the constraints together with the hyperplane equation perpendicular to that vector through the prediction. Keep rank diagnostics in the solve coordinates and measure rendering error separately in each projection. If the Jacobian loses rank, the tangent predictor alone no longer identifies a branch.

### Surface intersections

Open [Surface intersections](../../demos/intersection/main.ts) at `/demos/intersection/`. The [continuation routine](../../demos/intersection/trace.ts) takes a pair of value-and-gradient functions and a regular seed. It uses the normalized cross product for orientation. Each Newton correction solves both equations in a fixed plane. Short steps near rapid changes in the sine of the plane angle help avoid jumping through a tangency. To close, intersect the initial normal plane again and compare position and orientation in the solve space. All these tests are numerical. Tracing from one seed does not enumerate components.

The [examples](../../demos/intersection/models.ts) provide separate surface patches for rendering. The cubic tracks two exact height sections over its node and clips at x = 1. The sphere and saddle test closure with no global height parameter. At a = 0 the saddle becomes a plane and the polygonal length approaches 2π.

For Viviani’s curve intersect the unit sphere with x² + y² = ax. Below a = 1 the two loops project to the same circle. Above it the two poles belong to one loop. At equality the normals align at (1, 0, 0). Ordinary continuation stops there. To follow an analytic branch set v = y/z and cancel z², obtaining x = 1 − z² and v² = x. The same tracer closes a regular loop in (x,v,z). Push the tangent forward by the differential of (x,v,z) ↦ (x,zv,z). At v = ±1 above the double point the two spatial tangents are orthogonal, even though the original normals coincide. The study supplies this chart explicitly.

The display samples by accumulated spatial chord length, interpolates in the solve coordinates and corrects back to the constraints. The reported residual and plane angle belong to the original equations. [Tests](../../test/kit/intersection.test.mjs) check tangents, residuals, closure and branch selection.

### Two-dimensional continuation

Open [Surface atlas](../../demos/atlas/main.ts) at `/demos/atlas/`. Each [constraint system](../../demos/atlas/models.ts) supplies values and Jacobian rows in its ambient coordinates. With n − 2 independent rows the [solver](../../demos/atlas/solve.ts) constructs an orthonormal tangent pair. Add two linear equations to hold the predicted tangent coordinates fixed during Newton correction. Nearby charts inherit an oriented frame by projecting the previous pair and orthonormalizing. The study grows a breadth-first sample from one seed with fixed spacing and a work limit. It stores chart centers, frames and parents. Growth replays the discovery order after meshing.

The [mesh](../../demos/atlas/mesh.ts) uses local restricted Delaunay candidates. For a triple, replace the tangent equations by two equidistance planes. Accept a nearby solution on the surface if its ambient ball is empty. These centers become the corners of the dual cells. Finite neighbor searches, symmetric ties, tight folds, rank loss and unresolved areas can all cause trouble. Edge pairing and Euler characteristic are diagnostics on this sample, never a coverage proof.

- On the sphere and the torus of revolution compare the mesh area with 4π and 1.8π².
- On the Clifford torus compute all distances, areas and tangent planes in ℝ⁴. Its area is 4π². Rotating and stereographically projecting the vertices can severely stretch triangles on screen.
- On Flow, solve for initial states (q,p,z) whose time-one image under q′ = p, p′ = −q³, z′ = 0 lies on the unit sphere. Differentiate each kick and drift of the discrete Verlet map. The two terminal sensitivities give the constraint gradient by the chain rule. Scrubbing time evolves the same initial sites with the same connectivity.

The [tests](../../test/kit/surface-atlas.test.mjs) check all three spacings, including ambient empty balls, the orientation of shared edges, area convergence and independently differenced flow derivatives. For the medium Flow sample, the maximum endpoint difference against 384 steps is about 9.6e−5 with 48 steps and 2.3e−5 with 96. The residual of the 48-step equation is much smaller. Carry both diagnostics into future shooting and periodic-orbit studies.

### Stress test for surface continuation

Try `/demos/atlas/#quartic` and `/demos/atlas/#sextic`. Both solve Σ f(xᵢ)² = 3/2 in three dimensions. Use f(t) = t² − 1 or (t³ − 3t)/2. Each squared term has two or three minima of value zero and intervening maxima of value one. The sum has critical levels 0, 1, 2 and 3. At level 1 each index-one saddle attaches a tube joining adjacent wells. At 3/2 the sublevel set is a thickened grid graph. Its boundary has genus E − V + 1.

| Equation | Wells | Tubes | Genus | Expected χ |
| --- | ---: | ---: | ---: | ---: |
| Quartic | 8 | 12 | 5 | −8 |
| Sextic | 27 | 54 | 28 | −54 |

The cutaway clips the rendered mesh. The counts refer to the full triangulation. Failed predictions are local attempts that were discarded. Other charts can reach the same region. Check connectedness, edge pairing and a single cycle in each vertex link before interpreting the Euler characteristic. During development a sextic run at spacing 0.23 returned χ = −54 with six inconsistent edges. The three displayed spacings pass these tests. None of these checks rules out geometric self-intersection.

Neighborhood queries bucket the first three ambient coordinates. Candidates always undergo a full ambient distance test, including the fourth coordinate of the Clifford torus.

### Singular surfaces

Open [Singular surfaces](../../demos/singular-surfaces/main.ts) at `/demos/singular-surfaces/`. The study separates general numerical procedures, explicit local models and independent checks.

**Morse.** The [implicit routines](../../demos/singular-surfaces/implicit.ts) accept a value and gradient in three variables. Sample a box once, subdivide each cube consistently into six tetrahedra and refine bracketed edge roots with safeguarded Newton steps. Share exact grid hits by vertex index. A separate grid of Newton starts solves the stationary equations with a differenced Hessian. For the quartic, the sample lattice meets the critical coordinates exactly. The topology captions describe that family. On an arbitrary field, off-grid singularities, narrow components and multiple roots on one edge require further work. A stationary-point survey does not certify completeness.

The [quartic-specific reference](../../test/kit/quartic-reference.mjs) clips the simplex Σ uᵢ = a on each branch of uᵢ = (xᵢ² − 1)². Only the tests use that construction. Compare connected components, Euler characteristic, vertex links and edge pairing with the generic extractor. At a = 1 the twelve pinches have Hessian spectrum (−4, 8, 8). At a = 2 the six pinches have spectrum (−4, −4, 8). Shading splits the apex normals while topology retains a shared vertex.

**Blow-up.** The [explicit maps](../../demos/singular-surfaces/maps.ts) pair two views of one path. A cylinder collapses its waist to the double cone point. The Whitney umbrella chart identifies opposite slopes on the double ray. The negative handle of the real equation is drawn separately. These charts are supplied by the author. Finding a resolution algorithmically remains open.

**Links.** The [local mesher](../../demos/singular-surfaces/links.ts) takes a field, center and sampling radius. It brackets candidates on sphere edges, corrects against both equations and uses the space-curve tracer on each uncovered seed. It then follows the sampled loops over concentric spheres using the previous tangent to constrain Newton correction. Separate rings meet only at the central vertex. The local patch is displayed independently of the global mesh. Welding it into an arbitrary surrounding triangulation would require matching the cut boundary. Reconstruction assumes a sufficiently small conical neighborhood, regular links and no intervening radial critical values. Finite seed sampling and proximity-based deduplication can miss loops. The Hessian toggle compares exact field evaluation with the local quadratic approximation at a stationary point.

The [regressions](../../test/kit/singular-surfaces.test.mjs) also exercise a shifted ellipsoid and an oblique cone away from the origin. Preserve the distinction between general field operations, model-specific predictions and independent references in future studies.

### Automatic blow-ups of plane curves

Open [Automatic blow-ups](../../demos/blow-ups/main.ts) at `/demos/blow-ups/#nested`. The equation (y² − x³)² = x⁷ requires four point blow-ups in this study. Its centers have multiplicities 4, 2, 2 and 2. The second step changes to the reciprocal chart. Choose either smooth leaf and return through earlier centers to watch the same lifted path project to the original cusp.

**Locating centers.** For a reduced polynomial of total degree n, choose two slopes t for which F(z, tz+w) has constant nonzero leading coefficient in z. A singular point maps to a root of the resultant of this polynomial and its z derivative. The resultant has degree at most n(n−1) in w. The [elimination routine](../../demos/blow-ups/eliminate.ts) scales the expanded coefficients to integers, evaluates Sylvester determinants by fraction-free elimination and interpolates on consecutive integers. Remove repeated factors before finding real roots numerically. Intersect candidate projection fibers, then check F and both partial derivatives with termwise relative residuals. The search square is [−2,2]².

**Following directions.** Translate the center. For each monomial XⁱYʲ the [polynomial operations](../../demos/blow-ups/polynomial.ts) produce sⁱ⁺ʲ⁻ᵐvʲ or sⁱ⁺ʲ⁻ᵐvⁱ. At s = 0 solve for directions and recurse only over the chosen center. Both charts are available. The [tree](../../demos/blow-ups/tree.ts) assigns each direction once by taking the smaller absolute slope and breaking ties in favor of the x chart. Each new center is expressed in the preceding chart’s coordinates. The [ordinary tracer](../../demos/find-curve/search.ts) starts on a smooth lift with an analytic gradient. Every ancestor uses that same sequence of samples. Independent row and column roots supply the background curve.

The Smooth mode stops at smooth real lifts. Smoothness can occur before transverse contact with the exceptional divisor. The Normal crossings mode below follows those contacts further. Degree nine, coefficient scaling, chart depth and work budgets bound the experiment. Only the integer resultant stage is exact after scaling. Real roots, coefficient cleanup, translations and tracing are numerical. The [tests](../../test/kit/automatic-blow-ups.test.mjs) check candidate filtering, multiplicities, both substitution identities, chart overlap and projected residuals.

### Embedded resolution and Puiseux parametrizations

Compare `/demos/blow-ups/#smooth-2` and `/demos/blow-ups/#crossings-2`. The cusp becomes smooth after one blow-up, tangent to E1. The second center is smooth and produces a branch through the E1–E2 crossing. Blowing up that corner inserts E3 between them. The resulting graph has self-intersections −3, −2 and −1 in order of creation, with pullback orders 2, 3 and 6. Click a divisor for the chart in which it was created. The graph always represents the final configuration.

The [embedded calculation](../../demos/blow-ups/embedded.ts) follows real centers only. Stop at a smooth branch transverse to its single incident exceptional component. Each blow-up adds a vertex of weight −1, decreases the weights of incident divisors and subdivides an edge if there were two. At a terminal branch propagate multiplicities back to both proximate centers. Sum products of the two multiplicities at common centers to get the intersection number of distinct branches. This gives 6 for the cuspidal pair and 7 for the nested cusps. No minimality or complex completeness is claimed.

At a smooth transverse lift the coordinate s parametrizes the branch. Solve for each coefficient of v(s) by cancelling the residual of the same order with the nonzero linear coefficient Fᵥ. Compose the chart maps and revert the longitudinal coordinate to ±tᵐ relative to its center. For multiplicity m, retain coefficients through N + m − 1 to normalize through order N. The plotted truncation has no promised radius of accuracy. Compare with the independently traced branch and the [coefficient tests](../../test/kit/embedded-resolution.test.mjs).

#### Cases for the future autodiff study

Keep the series code local for comparison. The following experiments give independent checks before choosing a core representation.

- For the nested cusps, start at the transverse chart and recover x = t² and y = t³ ± t⁴/2 − t⁵/8 + … . Compare ordinary power-series coefficients with derivatives divided by factorials. Verify by composing the original equation through degree twelve.
- For the vertical translated cusp, test nonzero base points and interchange of the independent coordinate. For y³ = x⁵ the first nonzero derivative of x has order three.
- For the [flow surface](../../demos/atlas/models.ts), compare the differentiated discrete map with the handwritten Verlet sensitivities. Refine the integrator separately to measure flow error.
- For the [quartic survey](../../demos/singular-surfaces/implicit.ts), compare Hessians at stationary points and the induced tangent cones. A zero gradient here is a meaningful result that downstream algorithms must handle.

### Homotopy continuation

Open `/demos/homotopy/` and change γ. The [tracker](../../demos/homotopy/solver.ts) connects a rotated roots-of-unity grid to two homogenized real plane polynomials of degrees one through four. The [resultant](../../demos/_shared/equations/resultant.ts) uses an integer shear preserving both degrees and tests enough slices to detect a common factor after coefficient scaling.

Each step fixes the largest coordinate in ℂP², predicts using the parameter derivative, then corrects both complex equations with Newton at fixed time. The [views](../../demos/homotopy/plot.ts) can use a different denominator. In the two-circle example switch from W to X to see the two circular points at Y/X = ±i and W/X = 0. In the cusp example three paths coalesce at the origin. Compare the local intersection order by substituting x = s², y = s³ into the tangent equation y = 0.

The [tests](../../test/kit/homotopy.test.mjs) check intermediate solutions and endpoint clusters across two phases. The comparison ignores seed permutations. Residuals, numerical clustering and repeated runs cannot certify path identity or multiplicity. Close roots can merge and singular Newton corrections can stall. A useful autodiff comparison would hold a patch fixed and recover both the complex spatial Jacobian and the real parameter derivative, including at W = 0.

### Numerical continuation and shooting

The [branch tracker](../../demos/_shared/equations/branch.ts) accepts n residuals in n + 1 real coordinates. Each row supplies a residual and its gradient. A null result rejects a trial outside the domain. Start with a point and a normal to a transverse plane. Predict along the unit tangent and correct in the plane through that prediction perpendicular to the tangent. Orthogonalizing the augmented equations produces both the Newton correction and the oriented tangent. This uses the [same row operations](../../demos/_shared/equations/rows.ts) as the surface atlas.

In `/demos/continuation/`, compare the Bratu mesh fold against the continuous family u(x) = 2 log(cosh(a)/cosh(a(2x−1))) with λ = 8a²/cosh²(a). The derivative of λ along the branch vanishes at a regular fold. The symmetry-breaking example instead loses rank in the full Jacobian. A reversal of the oriented determinant triggers step reduction and a possible rank loss report. This heuristic can miss multiple or even-order events. The row score measures relative independence in the supplied order. Dense solves here suit small systems with comparably scaled coordinates.

In `/demos/periodic-orbits/`, the [shooting residual](../../demos/periodic-orbits/model.ts) is a complete numerical simulation. Use q₁ = 0 and p₁ > 0, recover p₁ from the energy, then integrate until the next positive crossing. Differentiate both the energy lift and the moving crossing. At the event apply v ↦ v − f v₁/p₁ to each variation before reading q₂ and p₂. The first two columns form DP at fixed energy. The third measures sensitivity to E. Newton uses DP − I in the first two columns. A multiplier of −1 allows this correction to stay regular, while a +1 multiplier makes the fixed-energy solve singular. Examine the full augmented system to distinguish a fold from suspected rank loss.

For future autodiff experiments use the [regression tests](../../test/kit/continuation.test.mjs) to compare the three derivative columns against fresh event solves. Also compare the transverse determinant to one and replay the orbit at its predicted period with tighter integration tolerances. These checks concern the selected first-return families. They give no completeness guarantee or automatic branch switching.
