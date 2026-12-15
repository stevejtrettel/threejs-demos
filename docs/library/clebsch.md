# Meshing the Clebsch cubic

[Study](../../demos/clebsch/main.ts) · [Numerical checks](../../test/kit/clebsch.test.mjs) · [Geometry references](geometry.md#mesh-study--draw-on-a-level-set)

Can one regular seed reach the handles of an unbounded cubic? In the affine coordinates of the PathTracerWGPU example, start at (0, 0, −1/3) and keep the part inside the ball of radius 1.2. The [field and gradient](../../demos/clebsch/cubic.ts) use symmetric power sums.

## Construction

- [Continuation](../../demos/atlas/solve.ts) grows a two-dimensional atlas in the ambient space. The new optional domain test runs after correction. Extend the sampling radius by 2.6 chart spacings so [restricted Delaunay triangles](../../demos/atlas/mesh.ts) near the cut have neighbors. The seed and growth bound determine what is reachable.
- [Marching tetrahedra](../../demos/clebsch/grid.ts) takes inspiration from the implicit and trim kernels in PathTracerWGPU. Six permutations give compatible tetrahedra. Share edge roots, bisect sign changes and use the shorter diagonal for a quadrilateral. This small comparison keeps the whole sampled volume. The two-plane sweep in PathTracerWGPU is worth revisiting for large grids.
- [Shared clipping and measurement](../../demos/clebsch/model.ts) first intersect each crossing chord with the sphere. Solve F = 0 and (‖p‖² − R²)/2 = 0 together by successive minimum-norm Newton corrections. Both adjacent triangles use the same corrected vertex. The half-edge mesh counts boundary cycles and checks vertex fans. Compare face normals against the analytic gradient separately.
- Playback reveals the finished triangles in order of their last discovered sample. Gold dots and straight segments show the actual rim vertices and chords. Measurements use the actual triangle mesh.

## Evidence

All six presets give one connected orientable mesh with χ = −5 and one boundary loop, hence genus three. The rim vertices satisfy the sphere constraint to under 1e−10 in radius. Agreement cannot exclude a component missed by both algorithms.

| Method | Spacing or cells per axis | Triangles | Shape score below 0.3 | RMS distance estimate |
| --- | ---: | ---: | ---: | ---: |
| Atlas | 0.055 | 7,450 | 1.99% | 0.001082 |
| Grid | 23 | 7,488 | 11.42% | 0.002721 |
| Atlas | 0.040 | 13,816 | 1.49% | 0.000515 |
| Grid | 31 | 14,094 | 10.37% | 0.001149 |
| Atlas | 0.029 | 25,324 | 1.07% | 0.000283 |
| Grid | 41 | 25,326 | 13.10% | 0.000847 |

Shape score is 4√3 times triangle area divided by the sum of squared edge lengths. RMS uses |F|/‖∇F‖ at triangle centroids with area weights. It estimates local geometric error and gives no bound on the worst deviation. The grid built faster here. The atlas spent more work finding neighbors and solving for empty-ball centers, producing better triangle shapes at comparable face counts.

## Failure cases and next experiment

At atlas spacing 0.10 the raw mesh has inconsistent edge orientations near a tight bend. At 61 grid cells per axis six faces oppose the analytic gradient even though the combinatorial checks pass. Sign sampling can miss multiple roots, and vertex-based clipping can miss a chord with both endpoints outside. Neither path tests for global self-intersection.

Try a coarse grid to discover candidate components, followed by an atlas seeded on each uncovered patch. Compare against remeshing the grid directly with the [half-edge edits](half-edge.md#adaptive-remeshing). Project interior edits onto the equation and boundary edits onto both equations. Measure angular quality, error and time at equal face budgets, retaining the two failure cases as stress tests.

## Where quality is lost

A rim face has at least one vertex on an exterior half-edge cycle. Counts below use the same shape threshold as the viewer. The first column of counts excludes the rim faces.

| Sampling | Poor interior / interior | Poor rim / rim |
| --- | ---: | ---: |
| Atlas 0.055 | 0 / 6,533 | 148 / 917 |
| Grid 23 | 558 / 6,564 | 297 / 924 |
| Atlas 0.040 | 0 / 12,553 | 206 / 1,263 |
| Grid 31 | 1,056 / 12,798 | 405 / 1,296 |
| Atlas 0.029 | 0 / 23,618 | 270 / 1,706 |
| Grid 41 | 2,718 / 23,550 | 600 / 1,776 |

All six reversed faces on grid 61 are interior. Correcting the rim alone cannot address those. For the atlas, inspect the boundary first. A cut arbitrarily close to a vertex can leave a vanishingly short edge even when both endpoints satisfy the equations accurately.

### Original experiment plan

1. Keep the atlas interior fixed. Use the intersection tracer on the cubic and sphere as an independent reference for the rim. Compare the present cut with a local pass that contracts short rim edges, splits long ones and redistributes samples along the curve. Correct boundary vertices against both constraints. Reject folds, boundary crossings and changes to the loop structure. Measure spacing, poor faces, curve deviation between samples and cost.
2. Compare against building the boundary first and filling the last strip with constrained edges. [CGAL Mesh_3](https://doc.cgal.org/latest/Mesh_3/index.html) treats curves as explicit features and protects them during refinement. Our proposed strip experiment is simpler and has no such guarantee.
3. Run the same local improvement machinery on both initial meshes. Keep construction costs separate from improvement costs. [PMP remeshing](https://www.pmp-library.org/remeshing.html) is a useful reference for curvature-based sizing. Test two nearby flat sheets as well, since small curvature alone does not imply safe step sizes.
4. Study component discovery independently. [CGAL surface meshing](https://cgal.github.io/9465/doc/Surface_mesher/index.html) describes the role of initial component samples. [Plantinga and Vegter](https://math.nyu.edu/~exact/pap/mesh/vegter/isotopic-meshing.pdf) show how interval subdivision can give stronger guarantees under regularity assumptions. A coarse sign grid may miss an entire small sphere inside a cell.

## Boundary comparison

For a regular patch F = 0, G ≤ 0, the same pair of value-and-gradient functions drives the [intersection tracer](../../demos/intersection/trace.ts), chart growth and vertex correction. The [tests](../../test/kit/clebsch.test.mjs) also use a sphere cut by a plane. The viewer uses Clebsch throughout.

**Clip + repair** starts with the same clipped atlas. The [repair pass](../../demos/clebsch/repair.ts) attempts contractions below 0.68h and splits above 1.4h. For a contraction, score the two endpoints and corrected midpoint by the worst surviving triangle in either fan. Apply the half-edge link checks and carry vertex data through compaction. Relax the boundary toward its two curve neighbors and the adjacent interior row toward its surface neighbors. Project onto both equations for a rim sample and only F for an interior sample. Flip diagonals locally when the worse shape improves. Repeat five times.

**Boundary first** starts near (−0.14, −0.155, −1.18). [Trace the closed intersection](../../demos/clebsch/boundary.ts) with step at most h/5, interpolate equal intervals of accumulated chord length, then correct each point onto both equations. Put an oriented chart at every point. With n = ∇F and m = ∇G, the first axis follows n × m and the second follows n × (n × m), pointing into G < 0. Grow all charts together. The restricted Delaunay test can omit required edges, so explicitly reject a mesh unless the entire prescribed loop appears in order as the sole boundary. This experiment assumes a single regular closed rim and does not recover missing constraints.

### Medium resolution, h = 0.04

| Construction | Triangles | Poor faces | Rim vertices | Longest / shortest chord | Largest midpoint correction |
| --- | ---: | ---: | ---: | ---: | ---: |
| Clip | 13,816 | 206 | 846 | 967.47 | 0.001231 |
| Clip + repair | 13,418 | 0 | 448 | 1.570 | 0.000612 |
| Boundary first | 13,138 | 0 | 428 | 1.0004 | 0.000528 |

Both new methods had zero faces below the 0.3 threshold and zero reversed faces across all three resolutions. All retained one component, one boundary and χ = −5. The midpoint statistic measures the displacement of each chord midpoint under correction to both constraints. It can miss an error elsewhere on the chord. Boundary first improves that statistic here, while the repaired mesh gives slightly smaller area-weighted surface RMS at medium resolution. Timings in the viewer include construction and numerical checks in a worker and exclude rendering. Replay shows the final connectivity in sample order, with repaired faces ordered by their surviving vertices.

Keep both routes available for future tests. Repair can reuse an existing surface mesh. Starting at the boundary gives direct control over the curve sampling. Neither method certifies coverage or rules out global self-intersections. Next test several disjoint loops and tangencies where the constraint gradients lose independence.

## Curvature-adaptive continuation

Switch between **Curvature adaptive** and **Boundary first** with the comparison button. Both grow inward from identical traced vertices. The curvature and sampled error colors use fixed logarithmic scales so colors remain comparable across resolutions. Turning off the wireframe helps reveal the error near the necks.

[Compute the principal curvatures](../../demos/clebsch/curvature.ts) from the eigenvalues of the ambient Hessian restricted to an orthonormal tangent frame and divided by the gradient length. This uses the differential of the unit normal as the sign convention. Take κ = max(|κ₁|, |κ₂|). Mean curvature could vanish at a saddle with two large opposing principal curvatures.

For a short chord, the leading normal deviation in the most curved direction is κℓ²/8. To roughly equalize it, request ℓ = h√(2.23/κ), clamp to [0.43h, 1.65h], and blend linearly back to h within radial distance 3h of the clipping sphere. The reference 2.23 was calibrated for similar face counts on this cubic. It has units of inverse length. The fixed rim isolates the effect of interior adaptation.

- [Chart growth](../../demos/atlas/solve.ts) takes a bounded spacing function. Average the parent and predicted sizes for the tangent step. After correction compare the candidate to each neighbor using the mean of their two requested spacings.
- [Triangulation](../../demos/atlas/mesh.ts) anchors each candidate triple at its coarsest site and breaks ties by index. The first implementation anchored by index alone and missed a single triangle at h = 0.055. The coarsest chart has the largest search radius. Retain all nearby samples for the empty-ball test.
- [Measurement](../../demos/clebsch/model.ts) uses |F|/‖∇F‖. RMS weights centroids by area. Peak takes the largest estimate across centroids and edge midpoints. Midpoints help catch saddle triangles that happen to have an accurate centroid. Neither metric certifies a global maximum.

| h | Uniform / adaptive faces | Uniform / adaptive RMS | Uniform / adaptive peak |
| --- | ---: | ---: | ---: |
| 0.055 | 7,073 / 6,931 | 0.001049 / 0.000612 | 0.01345 / 0.00426 |
| 0.040 | 13,138 / 13,034 | 0.000525 / 0.000320 | 0.01003 / 0.00227 |
| 0.029 | 25,368 / 24,778 | 0.000289 / 0.000167 | 0.00536 / 0.00113 |

Each case has one loop, genus three, no reversed faces and no shape scores below 0.3. All three adaptive meshes took longer to construct locally. The tests also check that edges incident to κ > 6 average less than 65% of the length of those incident to κ < 1. These spacings are isotropic. Nearby distinct sheets can still require shorter steps than curvature suggests.

## Gyroid garden

Open the [second surface](../../demos/clebsch/gyroid.ts) with the Gyroid garden link or append `?surface=gyroid` to the study URL. Let (X, Y, Z) = 7.5(x, y, z) and r² = X² + Y² + Z². The level set is

    sin X cos Y + sin Y cos Z + sin Z cos X + (r / 8.9)⁶ = 0.

The trigonometric pattern approximates a gyroid. Adding the positive sixth power confines the zero set to a ball because the periodic part is bounded. This creates a closed sculpture without a clipping curve. The origin is regular, with gradient 7.5(1,1,1). Grow from this one chart using the same atlas and empty-ball triangulation. The adaptive target is h√(6/κ), clamped to [0.29h, 1.32h]. The cutaway is a display operation and leaves the half-edge mesh intact.

| h | Uniform / adaptive faces | Uniform / adaptive RMS | Uniform / adaptive peak |
| --- | ---: | ---: | ---: |
| 0.050 | 22,312 / 24,048 | 0.002122 / 0.001408 | 0.02326 / 0.00684 |
| 0.040 | 34,966 / 37,920 | 0.001342 / 0.000878 | 0.01667 / 0.00434 |
| 0.032 | 55,148 / 59,748 | 0.000824 / 0.000547 | 0.00980 / 0.00262 |

All six meshes are connected with no boundary, χ = −70 and genus 36. None has a reversed face or a shape score below 0.3. The adaptive runs use about 8% more triangles. Agreement across resolutions is numerical evidence for the component reached by the seed. Other components and global self-intersections are not ruled out.
