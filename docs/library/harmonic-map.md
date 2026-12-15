# Harmonic parameterization

[Viewer](../../demos/harmonic-map/main.ts) · [Solver and measurements](../../demos/harmonic-map/model.ts) · [Regression tests](../../test/kit/harmonic-map.test.mjs)

Start with the hemisphere and select **Relative area**. The polar region shrinks more than the equator. Switch to **Angle distortion** and refine the mesh. The grid approaches a conformal chart even as its cells vary substantially in area. Now vary the boundary warp. Fixing the target circle still leaves a choice of correspondence along it.

## Separate the domain, boundary data, solve and measurement

The examples have disk topology. Use the exterior half-edge cycle in reverse order, anchored at its smallest vertex index, to assign a normalized arc length angle θ. The rim maps to angle θ + w sin θ. Its derivative stays positive for |w| < 1. For convergence comparisons preserve the anchor through refinement.

On each triangle, the edge opposite angle α contributes ½ cot α to its edge weight. Sum the contributions, form the positive stiffness matrix K, and prescribe both coordinate values on the boundary B. For each coordinate solve K_II x_I = −K_IB x_B on the interior I with diagonally preconditioned conjugate gradients. Compare with setting all edge weights to one. Both solves use identical rim data. Only the cotangent solve minimizes the piecewise linear Dirichlet energy measured with the source metric. Negative cotangent sums can occur, so inspect orientation separately.

In a local orthonormal frame on each face compute the 2 × 2 Jacobian D of the map. The signed determinant measures area change. Divide by total signed chart area over source area to visualize relative changes. Use the ratio K of singular values for anisotropy, aggregated as the source-area-weighted RMS of log K. A reflection also has K = 1, so count flips separately. Compute energy as the sum of half the squared Frobenius norm of D times source triangle area.

## Numerical checks

The planar test reproduces affine coordinates and deliberately swaps and collapses them to test orientation. The unwarped hemisphere has exact smooth chart (x, y)/(1 + z). At 8, 16 and 32 rings, maximum vertex errors were 1.00e−3, 2.55e−4 and 6.40e−5. Facewise distortion converges more slowly than vertex values.

| Rippled disk, 32 rings, zero warp | Energy | RMS log K | Flips |
| --- | ---: | ---: | ---: |
| Cotangent | 3.162263 | 0.1246 | 0 |
| Uniform | 3.487974 | 0.4801 | 0 |

The TSL grid interpolates the same piecewise linear coordinates on both drawings. A regular grid on the target is automatic. The source view and per-face diagnostics reveal the distortion. The next comparison is a free-boundary conformal flattening with two pinned vertices, followed by discrete changes of metric. General surfaces first need a verified disk cut. See the [cut network coverage warning](surface-paths.md#coverage-audit).

## Why the six kinks persist

Select **Flat disk**, zero warp, and **Uniform weights**. Click a point in either drawing to see the same barycentric combination of corresponding triangle corners in both views. With overlapping triangles, a click chooses a ray intersection and the inverse need not be unique.

The triangles connect like a regular triangular lattice cut into a hexagon. Drawing each ring on a circle changes edge lengths and angles. The uniform interior equation still sets each vertex to the average of its graph neighbors. Along the six sector boundaries that stencil is asymmetric in the physical disk, so even the identity coordinates fail the averaging equation. Refining the same construction preserves this bias. At radius 0.5 on the six spokes the uniform image radius is about 0.5537 for 16, 32 and 64 rings. Cotangent weights recover 0.5 to solver accuracy. The tests reconstruct adjacency from triangle indices and check both coordinate averages independently.

Use the uniform solve to study graph embeddings with a convex boundary. For a physical Laplace problem on the given surface, use the metric stiffness matrix and check convergence. A small linear residual only checks the chosen discrete equation.
