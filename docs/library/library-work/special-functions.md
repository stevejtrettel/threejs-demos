# Complex and special functions

**Goal:** complex functions in `kit/math/complex/`, and Bessel, Legendre, Laguerre and spherical harmonics in `kit/math/special/`.

This is the smallest job. Make it a pleasure to use and completely trustworthy.

## Read

- `World/code/shaders/math/`, including `complex`, `bessel`, `legendre`, `laguerre`, `sphericalHarmonic` and `hydrogenOrbital`. Some came from Shadertoy with short iteration counts and starting guesses fitted to small orders. Treat them as pictures, not references.
- `src/math/algebra/complex.ts`, `src/math/algebraic-curves/complex.ts`, `src/math/lattices/{theta,weierstrass}.ts`. There are at least two complex number conventions here. Choose one and say why.
- `kit/math/continuation/complex.ts`, which already has complex formulas inside the formula language
- `demos/drum-modes`, which computes disk modes another way

## Build

- **Complex:** arithmetic, powers, exp, log, the trigonometric functions, polynomial and rational evaluation, and a standard coloring by phase and size as a plain function. State the branch cuts.
- **Special:** integer-order J and its zeros, Legendre and associated Legendre, Laguerre, real and complex spherical harmonics with the normalization and sign convention stated in the first paragraph, and hydrogen orbitals from those pieces.

Stable recurrences or published expansions, cited. State the range of orders and arguments you tested.

Do not add gamma, elliptic or theta functions this time.

## Check

Published tables such as the [DLMF](https://dlmf.nist.gov). Orthogonality by quadrature. The differential equations themselves. Addition theorem for spherical harmonics. Bessel zeros against the modes in `demos/drum-modes`. Large orders, zero, and points beside a branch cut.

## Rebuild

`World/worlds/pde/eigenfunctionsDisk`, `pde/eigenfunctionsSphere` and `complex/modulusPlot`. Compare the pictures with the originals.
