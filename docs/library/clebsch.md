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
