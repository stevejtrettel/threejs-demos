# Braiding the roots

[Public API and examples](../../kit/math/continuation/README.md) · [Three.js study](../../demos/root-braids/main.ts) · [Experiments](../../experiments/math/monodromy/cover.ts) · [Proof](../../experiments/math/monodromy/proof.ts) · [Tests](../../experiments/math/monodromy/cover.test.mjs)

Start `npm run dev` and open `/demos/root-braids/`. Press **Finish** on the cubic, then **Reverse order** and **Finish**. Root A starts at zero in both runs. It ends at +√3 or −√3 even though each path winds once around each branch value. Try **Clear** and append the same loop twice. The permutation becomes the identity while the strands still wind. Drag vertically to change the projection. The horizontal axis of the Three.js braid measures progress, while each transverse plane represents one copy of the complex root plane.

## What the library should remember

An equation F(z,w) = 0 defines a relation. A regular solution above a base parameter selects a germ, a local function near that parameter. A path with that initial germ determines the continuation as far as it stays regular and finite. A loop can act on several germs at once. These are distinct data structures.

| Data | What can be recovered |
| --- | --- |
| Family | Residual and partial derivatives. No preferred root ordering. |
| Branch | Value, local map, differential, pullback, directional series and, for scalar holomorphic families, a full real jet. |
| Lift | Intermediate states, actual endpoint and a new branch on success. |
| Orbit | Branch labels relative to a seed and generator order, generator lifts, and permutations on the discovered set. |
| Word | Ordered travel through the stored lifts. A permutation forgets the intermediate motion. |
| Certificate | A check of specified equations and paths using independent bounds. It is optional and problem-specific. |

The public [continuation module](../../kit/math/continuation/index.ts) owns the general operations. Three.js only sees the resulting points and labels. A caller can use exactly the same branch in a plot, a solver or a composition. Never index a cache of inverse functions by w alone. Keep the initial solution, parameter and definition together. Sheet numbers are local to a catalog. After reordering the catalog the action changes by conjugation.

## Two finite covers

Use f(z) = zⁿ − nz and solve f(z) = w for n = 3 and 5. Critical points satisfy zⁿ⁻¹ = 1. Their values are (1−n)z. Since f″ is nonzero there, each is a simple ramification. The base point w = 0 is regular. Seed only z = 0. For each critical value p follow the polygon

    0 → p(1 − i/2) → 3p/2 → p(1 + i/2) → 0.

For each endpoint outside the current catalog, add a branch and apply all generators to it. This is a small instance of [solving polynomial systems by monodromy](https://arxiv.org/abs/1609.08722). A single quintic loop discovers two roots. All four loops discover five. A closed orbit under a chosen set of loops alone does not establish that all roots have been found.

| Polynomial | Branch values in generator order | Certified swaps | Generated permutations |
| --- | --- | --- | ---: |
| z³ − 3z | −2, +2 | (A B), (A C) | 6 |
| z⁵ − 5z | −4, +4, +4i, −4i | (A B), (A C), (A D), (A E) | 120 |

B and C are positive and negative real respectively. For the quintic, D is negative imaginary and E positive imaginary. The certified transpositions exchange A with every other sheet. Composing (A B), (A C), (A B) exchanges B and C, and the same construction works for any two outer sheets. Thus the generators produce the full symmetric groups. Explicit enumeration independently checks their sizes. These paths lift on every sheet. The [real platform](monodromy.md) illustrated how a regular path for one solution can encounter a fold on another.

## The derivatives also travel

At a regular root of f(z) = w the complex derivative is 1/f′(z). The kit stores two real coordinates. A push multiplies by that complex number. The transpose acting on real covector components corresponds to multiplication by its conjugate. For a general residual the derivative solves F_z dz = −F_w dw. Differentiate the solved equations, independent of the Newton iteration history.

The two cubic orders take A to different roots with the **same** first derivative. With h a complex increment at w = 0, the local expansions begin

    A       −h/3 − h³/81 + O(h⁵)
    B       √3 + h/6 − (√3/72)h² + O(h³)
    C      −√3 + h/6 + (√3/72)h² + O(h³).

For a holomorphic germ one series along the real axis gives the complex coefficients cₖ. The coefficient of uᵃvᵇ in the two-input real jet is binomial(a+b,b) iᵇ cₐ₊ᵦ. The mixed partial is (a+b)! iᵇ cₐ₊ᵦ. The [adapter](../../kit/math/continuation/complex.ts) retains k+1 complex coefficients, reconstructs mixed entries on demand and uses complex Horner evaluation. Composing each inverse jet with the original polynomial recovers the identity through degree six on all eight base roots in the two examples. The derivative and jet computations use floating point.

## Verifying the whole braid

The numerical predictor and Newton corrector propose 64 steps on each of four edges. A separate verifier encloses each root throughout each segment. It uses [Rouché’s theorem](https://web.math.princeton.edu/~js129/PDFs/teaching/MAT330_spring_2024/MAT330_Lecture_Notes.pdf#page=86) on a moving disk of radius r = 1/128.

Write c and c+h for the proposed centers. Let w(t) join a and b linearly. On |u| = r compare f(c+th+u) − w(t) with f′(c)u. The constant and linear terms left over are affine in t. Bound the rest by the binomial expansion. The sufficient strict inequality is

    max(|f(c)−a|, |f(c)+f′(c)h−b|)
      + Σₖ₌₂ⁿ binomial(n,k) |c|ⁿ⁻ᵏ (|h|+r)ᵏ  <  |f′(c)| r.

This proves one root counted with multiplicity inside every disk, hence simplicity. A second check compares each pair's initial separation to twice the radius plus the relative displacement. The disks remain disjoint. Degree n then accounts for the entire fiber. Adjacent segments share their disks exactly. The endpoint disks are taken directly from the initial catalog under the proposed permutation. The wrong permutation fails the test.

Only the proposed centers are rounded, to a 2⁻³⁰ grid. The verifier checks the exact parameter polygon and subdivisions. It uses Gaussian integer arithmetic after multiplying by 2³⁰ⁿ. For the Euclidean norm, max(|x|,|y|) is a lower bound and adding half the smaller component magnitude gives an upper bound, rounded upwards. All 1,536 cubic and 5,120 quintic strand segments pass. Concatenation reuses the same endpoint disks. This proves the root transport along the specified polygons. Smoothed rendering geometry, arbitrary new families and floating-point jet accuracy are outside the certificate.

## At a singular endpoint

At z = 1 and w = 1−n there is no ordinary inverse jet. Put w = 1−n+s² and z = 1+sv, divide the equation by s² and evaluate the resulting polynomial at s = 0. Its two regular solutions have v(0) = ±√(2/(n(n−1))). The [ramified chart](../../experiments/math/monodromy/polynomial.ts) computes jets of v in s. Multiplying by s and adding 1 gives the two Puiseux expansions in w. Tests evaluate both signs at complex offsets and substitute back into the original equation. This chart was derived for a known double root. Inferring the ramification index from an unresolved path remains open.

## Reproduce

```sh
npm run check:kit
node_modules/.bin/tsc -p experiments/math/monodromy
node_modules/.bin/tsc -p demos/root-braids
node --test test/kit/monodromy.test.mjs experiments/math/monodromy/cover.test.mjs
```
