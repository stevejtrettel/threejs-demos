# Discrete Laplacian solver study

[Master list](studies.md#large-linear-systems-and-inverse-operators) · [Browser worker](../../demos/laplacian/worker.ts) · [Regression tests](../../test/kit/laplacian.test.mjs)

Open `/demos/laplacian/` for local browser timings. The [command-line comparison](../../scripts/compare-laplacian.mjs) uses the same TypeScript in Node with native type stripping.

```sh
node scripts/compare-laplacian.mjs 64 128 256 512 1024
LOAD=point node scripts/compare-laplacian.mjs 128
LOAD=uniform node scripts/compare-laplacian.mjs 128
```

## One problem, two geometries

On a unit square with n intervals per side, A = h²(−Δₕ) has diagonal 4 and four neighbor weights −1. Grid vectors include a zero rim. On the cut drum the active principal submatrix enforces zero exterior values, including inside the hole. The matrix-free and CSR products use the same padded vectors. A compact CSR implementation could save work for very sparse masks.

The manufactured test computes b = Ax from a known field with many frequencies. A single exact eigenmode would let CG converge in one step. The point load solves for one column of A⁻¹ without materializing the inverse. The uniform load uses b = h² on active sites. These tests measure algebraic error. Boundary staircasing and convergence to a continuum solution are separate experiments.

## Why these solvers

- [Sine diagonalization](../../demos/laplacian/sine.ts) exploits the square and constant coefficients. An odd extension of length 2n implements [FFTW's DST-I convention](https://www.fftw.org/fftw3_doc/1d-Real_002dodd-DFTs-_0028DSTs_0029.html) with a local radix-two FFT. Divide by the sum of the two eigenvalues 4 sin²(πk/2n) and normalize the round trip by (2n)². Work grows as O(N log N) for N interior sites.
- [Geometric multigrid](../../demos/laplacian/multigrid.ts) uses a hierarchy with two weighted Jacobi sweeps before and after coarse correction. See [Demmel's Poisson notes](https://people.eecs.berkeley.edu/~demmel/cs267/lecture25/lecture25.html) for the multiscale argument and [MFEM example 26](https://mfem.org/examples/?amg=) for matrix-free preconditioning. One V-cycle costs O(N). Total work depends on the measured iteration count.
- [Preconditioned CG](../../demos/laplacian/solve.ts) relies on symmetry and positive definiteness, as discussed in [PETSc's CG documentation](https://petsc.org/release/manualpages/KSP/KSPCG/). With unscaled stencils, restriction is the transpose of bilinear prolongation. The factor four relative to full weighting absorbs the change of h². Each cycle starts at zero. Test symmetry through inner products.
- On the drum, zero extension E lets us apply an enclosing-square inverse B as EᵀBE. This is a preconditioner. The masked variant additionally samples the mask at coincident coarse vertices and projects after smoothing and prolongation. It rediscretizes the operator on every level. Thin features can disappear and other geometries need separate checks.

## Local measurements

One Node v26.13.1 arm64 CPU run with Float64 and the manufactured load. Setup is separate. Solve time is the median of three zero-start solves after one warm-up, including recomputing the relative residual with the original stencil. MiB counts retained solver typed arrays only. It excludes grid data, input, reference field, transient allocations and UI copies. Timing depends on runtime, JIT and system load. Above 256 intervals set `SLOW=1` to include the costly CG baselines and sine preconditioner.

| Domain | Unknowns | Method | Setup ms | Solve ms | Steps | MiB | Relative residual |
| --- | ---: | --- | ---: | ---: | ---: | ---: | ---: |
| Square | 65,025 | CSR CG | 1.93 | 451.09 | 799 | 5.98 | 9.69e-9 |
| Square | 65,025 | Stencil CG | 0.01 | 198.11 | 799 | 2.02 | 9.69e-9 |
| Square | 65,025 | V-cycle CG | 0.07 | 7.83 | 8 | 3.54 | 4.74e-10 |
| Square | 65,025 | Sine inverse | 0.05 | 5.21 | direct | 1.02 | 5.71e-13 |
| Square | 1,046,529 | V-cycle CG | 0.91 | 183.28 | 8 | 56.14 | 1.72e-9 |
| Square | 1,046,529 | Sine inverse | 0.14 | 129.72 | direct | 16.09 | 9.62e-12 |
| Cut | 716,719 | Square V-cycle CG | 4.58 | 1795.73 | 64 | 56.14 | 9.84e-9 |
| Cut | 716,719 | Masked V-cycle CG | 9.19 | 557.28 | 13 | 56.56 | 5.18e-9 |

The sine inverse won on the large square. Keeping the boundary in the hierarchy mattered on the drum. At 256 intervals on the drum, the sine preconditioner took 36 steps and 234 ms while plain stencil CG took 624 steps and 155 ms. Count cost per iteration alongside iteration count.

## Next comparisons

1. Reuse these inverse applications inside the [drum eigensolver](../../demos/drum-modes/model.ts) on identical discrete masks. Match sample placement and eigenvalue scaling before comparing low eigenspaces and repeated-solve cost.
2. Stress thin channels, coefficient contrast and anisotropy. Compare smoother choices, compact sparse layouts and algebraic multigrid.
3. Benchmark WebGPU with the same loads. Measure resident solves separately from transfers, account for reductions and check the true residual in Float64. Test mixed-precision refinement before setting GPU tolerances.
