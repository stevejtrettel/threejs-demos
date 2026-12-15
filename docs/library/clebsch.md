# Two meshes of the Clebsch cubic

[Study](../../demos/clebsch/main.ts) · [Numerical checks](../../test/kit/clebsch.test.mjs) · [Geometry references](geometry.md#mesh-study--draw-on-a-level-set)

Can one regular seed reach the handles of an unbounded cubic? In the affine coordinates of the PathTracerWGPU example, start at (0, 0, −1/3) and keep the part inside the ball of radius 1.2. The [field and gradient](../../demos/clebsch/cubic.ts) use symmetric power sums.

## Construction

- [Continuation](../../demos/atlas/solve.ts) grows a two-dimensional atlas in the ambient space. The new optional domain test runs after correction. Extend the sampling radius by 2.6 chart spacings so [restricted Delaunay triangles](../../demos/atlas/mesh.ts) near the cut have neighbors. The seed and growth bound determine what is reachable.
- [Marching tetrahedra](../../demos/clebsch/grid.ts) takes inspiration from the implicit and trim kernels in PathTracerWGPU. Six permutations give compatible tetrahedra. Share edge roots, bisect sign changes and use the shorter diagonal for a quadrilateral. This small comparison keeps the whole sampled volume. The two-plane sweep in PathTracerWGPU is worth revisiting for large grids.
- [Shared clipping and measurement](../../demos/clebsch/model.ts) first intersect each crossing chord with the sphere. Solve F = 0 and (‖p‖² − R²)/2 = 0 together by successive minimum-norm Newton corrections. Both adjacent triangles use the same corrected vertex. The half-edge mesh counts boundary cycles and checks vertex fans. Compare face normals against the analytic gradient separately.
- Playback reveals the finished triangles in order of their last discovered sample. The gold curve interpolates the rim for display. Measurements use the actual triangle mesh.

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

### Recommended order

1. Keep the atlas interior fixed. Use the intersection tracer on the cubic and sphere as an independent reference for the rim. Compare the present cut with a local pass that contracts short rim edges, splits long ones and redistributes samples along the curve. Correct boundary vertices against both constraints. Reject folds, boundary crossings and changes to the loop structure. Measure spacing, poor faces, curve deviation between samples and cost.
2. Compare against building the boundary first and filling the last strip with constrained edges. [CGAL Mesh_3](https://doc.cgal.org/latest/Mesh_3/index.html) treats curves as explicit features and protects them during refinement. Our proposed strip experiment is simpler and has no such guarantee.
3. Run the same local improvement machinery on both initial meshes. Keep construction costs separate from improvement costs. [PMP remeshing](https://www.pmp-library.org/remeshing.html) is a useful reference for curvature-based sizing. Test two nearby flat sheets as well, since small curvature alone does not imply safe step sizes.
4. Study component discovery independently. [CGAL surface meshing](https://cgal.github.io/9465/doc/Surface_mesher/index.html) describes the role of initial component samples. [Plantinga and Vegter](https://math.nyu.edu/~exact/pap/mesh/vegter/isotopic-meshing.pdf) show how interval subdivision can give stronger guarantees under regularity assumptions. A coarse sign grid may miss an entire small sphere inside a cell.
