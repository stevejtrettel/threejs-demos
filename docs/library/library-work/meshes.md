# Triangle meshes

**Goal:** a choice for Steve. Two real designs for bringing his mesh code into the kit, each working on the same three demos, with your recommendation.

This is the first item in [next extractions](../next-extractions.md#1-triangle-meshes) and the one with a decision that is his. Do not try to finish the whole extraction.

## Why

Twelve demos borrow `demos/ddg/mesh.ts`, eleven borrow `demos/ddg/scene.ts` and nine borrow `demos/half-edge/topology.ts`. The kit meanwhile has `ClosedSurface` for solving, and `TriangleMesh` with `MeshField` for cutting, saving and drawing. `docs/library/review/after-seven.md` explains why those two are kept apart on purpose. A fourth kind of mesh would be a failure.

On the drawing side, `sheet` takes the author's material but only a smooth surface. `fieldSheet` takes a computed mesh but only its own unlit colors. So a computed mesh cannot be lit properly. `docs/library/review/current.md` explains why value colors and lighting may need to stay separable.

## Read

- `docs/library/ddg.md`, `docs/library/half-edge.md`, `docs/library/sphere-heat.md`
- `demos/ddg/{mesh,fields,scene}.ts`, `demos/half-edge/{topology,changes,operators}.ts`
- `kit/math/discrete/{assembly,surface}.ts`, `kit/mesh-fields/index.ts`, `kit/geometry/index.ts`, `kit/three/{sheet,field,mesh}.ts`

## Build

Two designs that differ in something that matters, such as who owns connectivity after an edit, or whether solving and drawing share one mesh. Put them in `experiments/meshes/a/` and `experiments/meshes/b/`, **not in `kit/`**. This is the exception to the shared rule on folders.

Each design includes one mesh drawing that accepts the author's material, a computed field, edge lines and picking.

Write the same three demos on both: heat on a sphere, an edge flip that carries a field with it, and one surface from `torus-lattice` or `harmonic-map`.

## Check

The existing tests for `ddg`, `half-edge` and `sphere-heat` give reference values. Match them. Also measure memory and time on a mesh of about 40,000 vertices.

## The report

Put the same short program in both designs side by side, first. Then what each makes easy, what each makes awkward, what would happen to the twelve demos, and which you would choose.
