# Paths on smooth surfaces

> [!WARNING]
> **Known coverage failure — the default Clebsch search misses a candidate arc.** Seven rim ends and zero interior ends do not establish completeness. The default Clebsch graph fails a conditional Euler characteristic check. See [the coverage audit](#coverage-audit) before using this study as a reference for a global solver.

[Viewer](../../demos/surface-paths/main.ts) · [Numerical checks](../../test/kit/surface-paths.test.mjs) · [Geodesic Boards](../../demos/geodesic-boards/model.ts)

Start with **Exponential map → Ellipsoid → Opposite view**. Increase the front radius. Pink samples are local failures of the exponential map. Cyan samples come from two distinct headings reaching approximately the same point at the same time. On a torus, opposite meridians reach the inner equator from the outer equator after π × 0.38, before either ray focuses.

## What carries over

Geodesic Boards already integrates a signed Jacobi field, transports a launch frame along a guide and supports both parallel stripes and angular fans. Its [adaptive chart solver](../../kit/math/geodesics.ts) provides a reference here. The PathTracerWGPU differential kernels in tracing, curvature, transport and drawing suggested keeping a path independent of its rendering and distinguishing a wavefront from a distance contour.

The new [surface input](../../demos/surface-paths/geometry.ts) is a regular implicit equation with gradient and Hessian, plus an optional domain test. The same differential serves all five views. We use S = Dn, which gives a positive principal curvature on the outward unit sphere. The mesh provides the drawing and the picked face. The continuous equations use the projected face centroid and evaluate their own derivatives at every stage.

## Three paths on a torus

- [Smooth ray](../../demos/surface-paths/flow.ts). Integrate p′ = v and v′ = −n ⟨Sv,v⟩ by fixed-step RK4. Project position and normalize the tangential velocity after every accepted step. Integrate J″ = −KJ with angular launch data (0,1) in the same stages. Focus times use a sign bracket and linear interpolation.
- [Intrinsic ray](../../demos/surface-paths/metric.ts). A metric and its first partials determine the Euler–Lagrange equation in a two-dimensional chart. Only the comparison of endpoints needs an embedding. The torus has major radius 0.9 and minor radius 0.38. The tests compare both solutions with the adaptive board solver.
- [Polyhedral ray](../../demos/surface-paths/front.ts). Launch from the unprojected centroid, project the selected heading into that triangle and preserve its along-edge component across each hinge. Stop at vertex hits and the boundary. The endpoint gap includes launch discretization and accumulated drift. This is a straightest path experiment with no shortest-path guarantee.

## Line fields and transport

Diagonalize S in an oriented tangent basis. Choose the sign of each new line by continuity with the previous heading. Stop on a large turn or loss of direction. Asymptotic branches only run in K < 0. For the ellipsoid with semiaxes a > b > c the four known umbilics have y = 0, x² = a²(a² − b²)/(a² − c²), z² = c²(b² − c²)/(a² − c²). Winding the doubled direction angle in a frame extending across each disk measures index +½. The sphere is umbilic everywhere. Automatic detection on arbitrary surfaces remains open.

Parallel transport uses Rodrigues rotations between neighboring normals. For circular or wavy polar disks, independently integrate KJ in radius and angle. Compare modulo a full turn, counting multiplicity. The picked path mode projects short chords between face centers. It reports a return angle only when the loop closes. It makes no choice of spanning disk.

## Numerical boundaries

The gold curve samples exp at fixed radius. Rapid angular variation triggers extra ray solves. Short segments interpolate with endpoint derivatives J(n × v) and project to the smooth surface. A finite subdivision budget leaves gaps on strongly diverging fronts. Clebsch paths stop at the last sample inside the sphere.

The crossing search solves a local two-variable least-squares problem against a time-dependent strip between sampled rays, discarding post-focus samples. It can miss near-tangent intersections and can accept a meeting after some other route already became shorter. This produces candidate cut points only. The Equal arrivals study below uses these crossings to seed a smooth solve.

## Equal arrivals and competing routes

Open Surface paths with `?mode=arrivals&surface=gyroid`. Choose **Show three arrivals**, enable **See through** and try all three pairs. The slider selects corrected samples in continuation order. Each seed comes from a 64-ray fan sorted by estimated travel time. Several seeds can lead to the same branch.

Let E(a,t) be the unit-speed endpoint for heading a at time t. Solve E(a,t) − E(b,t) = 0 with distinct headings. In a tangent frame held fixed during each correction, the [two residual rows](../../demos/surface-paths/maxwell.ts) have three columns given by

    Jₐ(nₐ × vₐ),  −Jᵦ(nᵦ × vᵦ),  vₐ − vᵦ.

The [shared pseudo-arclength corrector](../../demos/_shared/equations/branch.ts) adds a plane normal to the previous branch tangent. The full ambient endpoint gap must also be below 1e−7. A projected zero alone can match different sheets. Walk both ways, shrink failed or sharply turning steps, and insert corrected midpoints where a short step in parameter space spans a long distance on the surface. Avoid crossing the diagonal modulo 2π and stop when the headings nearly merge. Each walk has a finite step budget. The sphere has a whole family of headings meeting at the antipode and is displayed analytically.

For three arrivals solve four equations for three headings and a common time. Search the other fan segments near each branch sample to get starting guesses. A meeting can have higher multiplicity. Each of the three pairs can seed another continuation. Violet marks a junction, cyan the selected equality curve and pink dots the first conjugate samples.

A separate shooting solve varies both heading and time to find a shorter path to the selected point. A solid pink path is evidence against minimality. Failure to find one leaves minimality undecided. This finite search cannot certify a cut locus. Future checks could compare with an independent shortest-distance field.

The [regression tests](../../test/kit/maxwell.test.mjs) compare the Jacobi derivatives with finite differences, check opposite meridians on the torus, prevent label exchange near the ellipsoid diagonal and repeat the gyroid triple solve at half step. The gyroid default triple has common length about 0.61718. Its numerical endpoint gap measures agreement for the chosen integrator, independently of discretization error.

## Cut network

### Coverage audit

The [clipped Clebsch mesh](clebsch.md) has genus three, one rim and χ = −5. Suppose the rim together with the cut graph divides the surface into one disk. Subdividing the rim adds equally many vertices and edges. The default graph adds one interior junction and five edges, so adding the disk gives χ = 1 − 5 + 1 = −3. This leaves a discrepancy of two in the edge count minus interior vertex count. It does **not** identify two particular missing arcs. Check the graph incidence, the disk assumption and the treatment of the rim. The current solver stops rays at first exit and ignores paths that follow the boundary.

A denser search at 384 headings and length 2.4 recovered an additional rim-to-rim candidate near (0.522, −0.509, −0.953) and (0.520, −0.954, −0.509). It also appeared at 768 headings and length 2. Reintegrating its 68 samples at half step gave a maximum endpoint gap below 8e−8. A 1024-direction search found no shorter witness at those samples. Adding this arc still leaves a discrepancy of one under the disk assumption.

For a follow-up, cut the mesh along the candidate graph and measure the connected components, boundary loops and Euler characteristics of the pieces. Independently propagate distance on the mesh, look for competing arrival directions away from traced arcs, and feed those regions back to smooth shooting. Repeat under mesh refinement and shifts of the launch fan. Keep evidence of shortest arrival on existing arcs separate from evidence of coverage.

### Tracing procedure

[Try Clebsch](../../demos/surface-paths/?surface=clebsch&mode=network) or [Gyroid garden](../../demos/surface-paths/?surface=gyroid&mode=network). Enable See through to see the far side.

The [network search](../../demos/surface-paths/network.ts) starts with approximate equal-time crossings from a fan. It allows a larger strip interpolation error here because each seed must still pass the same pair correction. It compares unordered heading pairs and travel time against segments of previous continuations, lifting across the angular seam. Nearby points in space can represent entirely different pairs.

At a corrected triple with no known shorter route, queue AB, BC and CA ahead of the remaining fan seeds. The incoming pair is normally already covered. Split the traces at shared corrected endpoints. On AB, first variation gives the derivative of the competing length difference along a displacement u,

    d(L_C − L_A)(u) = ⟨v_C − v_A, u⟩.

The negative side loses to C. Repeat cyclically. A separate shorter-route check every eight samples brackets possible switches and bisects down to adjacent samples. If triple correction fails there, leave the sampled end open. Check the middle of each resulting piece again. Show rejected extensions exposes the discarded pieces in pink.

Gold ends include near-merging headings, clipping, unresolved switches and solver limits. The search stops after 32 continuation attempts and reports pending seeds, which may include duplicates. The reported degree counts incident retained ends. Nearby junctions, higher multiplicity, brief changes in shortest path, and poorly sampled directions can defeat these tests. Clipped geodesics do not model travel along the clipping boundary. A drained queue gives no completeness guarantee.

[Regression tests](../../test/kit/cut-network.test.mjs) exercise a Clebsch junction with three retained and three rejected arms, a gyroid search with a tight budget and repeated seeds on the ellipsoid.

### Clebsch endpoint check

At the default source two rays meet nearly head-on near time 0.8292. The pair curve turns sharply in angle and time while its image on the cubic remains regular. The old minimum continuation step of 0.002 stalled there even when the flow integration step was quartered. The smaller floor of 0.00005 lets the predictor turn. Carry successful shorter shots between checkpoints in both directions to avoid inventing a transition when the sampled fan loses a competitor.

With search length 2, both 96 and 192 headings give seven open ends on the clipping sphere. The panel counts ends within 0.001 of its radius as rim ends. Reintegrating 301 paired samples with half the integration step gave maximum separation below 3.4e−7. Searching every fifth sample on each arc with 512 directions found no shorter witness. These checks concern the branches found for this source and leave completeness open.
