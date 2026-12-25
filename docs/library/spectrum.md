# Low eigenmodes and symmetry breaking

[Master list](studies.md#large-linear-systems-and-inverse-operators) · [Laplacian solves](laplacian.md) · [Checks](../../test/kit/spectrum.test.mjs)

Open `/demos/spectrum/` for a CPU worker. On the uniform square rotate the second and third modes. Select **Align with mass patch** to find the combinations chosen by a small perturbation, then **Heavy patch** to solve the full weighted problem. Switch to the cut drum to remove the square symmetry.

## What the solver needs

The [block iteration](../../kit/math/discrete/block.ts) takes two actions on vectors, one for the symmetric positive operator and one for the correction, plus an independent starting block. The [grid model](../../demos/spectrum/model.ts) supplies both. The iteration has no grid dimensions, stencil or boundary logic. This is a useful test of how little a solver needs from the eventual linear algebra interface.

We use locally optimal block preconditioned conjugate gradients. Compare the [SciPy LOBPCG description](https://docs.scipy.org/doc/scipy/reference/generated/scipy.sparse.linalg.lobpcg.html). With k requested modes, take b = k + 2 trial vectors to leave some room for clusters. Each Rayleigh–Ritz step uses the current block, corrected residuals and previous search directions. Orthogonalize and discard dependent additions. A small cyclic Jacobi eigensolve on at most 3b coordinates selects the next block. Rotate the large basis only for the retained columns. Stored vectors cost O(Nb) and the dot products and projections cost O(Nb²) work per step, in addition to the operator and correction applications.

For the pinned membrane, K is n² times the unscaled five-point stencil and M is diagonal. Transform Ku = λMu by v = √M u and apply M⁻¹ᐟ² K M⁻¹ᐟ². The corresponding inverse, up to a scalar, wraps a Poisson solve with √M on both sides. A single symmetric V-cycle also works as an approximate inverse. Compare both with uncorrected residuals. Set the stopping test in the original coordinates and independently recompute ‖Ku − λMu‖₂ / ‖λMu‖₂. The physical modes satisfy UᵀMU = I.

## Checks that matter

- On a square, project analytic sine modes into their computed eigenspaces. Sign and basis depend on the run. Also split the domain into two congruent components and recover the duplicated fundamental eigenvalue.
- Reuse the exact active sites of the old [56² drum](../../demos/drum-modes/model.ts) by padding with pinned vertices inside a 64-interval grid. Multiply new eigenvalues by (57/64)² before comparing. The first six agree within 1.4 × 10⁻¹² in a local run. This isolates the solver from changes in boundary sampling.
- For M(ε) = I + εD and an isolated double eigenvalue, differentiate the equation and project onto its orthonormal basis U. The terms involving the derivative of u cancel because UᵀK = λUᵀ. The two slopes are the eigenvalues of −λUᵀDU. The associated combinations give the limiting modes. The test changes basis and solves again at ε = 10⁻⁵. Use this as an example of why differentiating one arbitrary eigenvector at a degeneracy is problematic.
- Small residuals verify the pairs returned. They cannot certify that no lower modes were skipped. Finite grid error remains separate. The 60-step budget deliberately exposes the failure of raw residuals on some grids. This implementation targets a small number of low modes with positive eigenvalues and diagonal mass.

## Measurements

Run `node scripts/compare-spectrum.mjs 32 128 1024`. These are single elapsed times on Node v26.13.1 arm64, including setup and final checks, excluding drawing. The command skips slow references on large grids. The browser limits 1024 intervals to three requested modes to contain memory use.

| Domain | Unknowns | Modes | Correction | Steps | Seconds | Worst relative residual |
| --- | ---: | ---: | --- | ---: | ---: | ---: |
| Cut | 11,179 | 6 | V-cycle | 17 | 0.55 | 7.24e-7 |
| Cut | 11,179 | 6 | Inverse solve | 14 | 0.69 | 3.84e-7 |
| Square | 1,046,529 | 3 | V-cycle | 14 | 11.87 | 7.69e-7 |
| Cut | 716,719 | 3 | V-cycle | 19 | 16.58 | 9.25e-7 |
| Cut with heavy patch | 716,719 | 3 | V-cycle | 21 | 18.30 | 3.98e-7 |

The accurate correction on the smaller cut drum used 1,022 inner CG iterations. A single V-cycle took more outer steps but less time in this run. For the square, the direct sine solve was competitive. Recheck on other runtimes. The million-unknown square gave a maximum relative error of 1.05 × 10⁻¹³ against the first three discrete eigenvalues.

## Follow-ups

- Compare block storage and reductions on CPU and GPU before porting the whole iteration. Test a warm start from interpolated coarse modes and measure total work including the coarse solve.
- [Meshes](../../kit/mesh/README.md#eigenfunctions) now use the same iteration, with a cotangent stiffness, a lumped mass and the constants removed. A consistent mass would need a replacement for the square root.
- For interior frequencies try a shifted solve. Compare invariant subspaces across refinements and track a cluster through a parameter change.
