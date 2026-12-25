# Implicit surfaces

**Goal:** grow and mesh a surface given by equations, in `kit/math/implicit/`.

## Why

`demos/atlas/solve.ts` and `demos/atlas/mesh.ts` grow charts over a surface defined by an equation and join them into a mesh. Clebsch, genus two, the torus lattices, surface paths and singular surfaces all borrow from them. The kit's `continuation` module already corrects points onto a level set and builds local charts with exact derivatives. The two were written days apart for different questions and overlap.

## Read

- `docs/library/equations.md`, `docs/library/clebsch.md`, `docs/library/genus-two.md`, `docs/library/torus-lattice.md`
- `demos/atlas/`, `demos/_shared/equations/{rows,branch}.ts`, and how each borrower uses them
- `kit/math/continuation/{implicit,rows,transport}.ts` and its README

## Build

1. A table of what overlaps between the two and which version is better at each job. This decides the design.
2. Growing charts from a seed over a surface given by a kit formula, inside a stated region, with spacing that follows curvature.
3. A triangle mesh from those charts, with an honest report of boundary, defects and coverage. The Clebsch notes explain why a clean-looking mesh can still have a gap.
4. Curves on or cut from the surface, if the first three are finished.

Return plain positions and faces that the kit's `triangleMesh` accepts. Do not invent a mesh type. Another chat is studying that.

## Check

A sphere and a torus against exact area and Euler characteristic, with refinement. The Clebsch cubic and the genus-two surface against the values in `test/kit/clebsch.test.mjs` and `genus-two.test.mjs`. A surface with a singular point, which must be reported and not smoothed over.

## Rebuild

The Clebsch cubic, and one algebraic surface Steve has not drawn yet.
