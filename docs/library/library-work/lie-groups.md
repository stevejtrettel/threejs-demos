# Lie groups

**Goal:** SO(3), SU(2), SE(3), SL(2,ℝ) and SL(2,ℂ) in `kit/math/lie/`, with the actions people actually draw.

## Why

Eleven demos use `src/math/lie`. It is thoughtful work with good notes. What the kit needs is the same mathematics with less machinery: most demos want to compose, exponentiate, invert and act on points.

## Read

- `src/math/lie/README.md`, `types.ts` and the groups, `docs/planning/lie.md` and `lie-noncompact-groups.md`
- The demos: `dirac-belt`, `dzhanibekov`, `exp-one-parameter`, `mobius-h2`, `modular-tiling`, `riemann-sphere`, `rolling-ball`, `rotation-noncommutativity`, `spinning-top`, `tumbling-flight`. List the operations they use and how often. **That list is your specification.**
- `kit/math/linear/matrix.ts` and `kit/math/values.ts`

## Build

1. One representation for each group, chosen for how it is used. Unit quaternions for SU(2), for example. Say how to convert.
2. Compose, inverse, exp, log, adjoint, and interpolation along one-parameter subgroups. Be exact near the identity and explicit at the cut locus.
3. Actions: rotations on space, SU(2) on S³ and the Hopf map, Möbius maps on the disk, half-plane and sphere, and isometries of H³.
4. A rigid body step that keeps rotations as rotations.

Decide whether an abstract group interface earns its place by whether two real callers use it.

Another chat is building general Hamiltonian motion. Do not depend on it.

## Check

Group laws on random elements. exp and log at angles near 0 and π. SU(2) to SO(3) as a double cover, including the sign after a full turn. Möbius maps preserving hyperbolic distance. A free rigid body conserving energy and angular momentum against the exact period of a symmetric top.

## Rebuild

`dzhanibekov` or `spinning-top`, and `mobius-h2`.
