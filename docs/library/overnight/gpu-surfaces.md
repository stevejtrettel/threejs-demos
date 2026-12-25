# Surfaces on the GPU

**By morning:** an answer, with measurements, to this question. *Can an author write a surface or a field once and have it run on both the CPU and the GPU, accurately enough to trust?*

"No, and here is exactly why" would be a useful result.

## A past decision you must answer

`docs/library/computation.md` argues **against** a universal equation compiler, with reasons: precision changes the mathematics, a compiler can faithfully preserve a bug, and an expression language is an imposition on someone writing ordinary TypeScript. It allows a restricted language only for a demonstrated need, tried first on World's surface editor. Read all of it, especially the contract for alternate evaluators, and meet that contract.

Two things have changed since. The kit now has a small formula language with derivatives and code generation in `kit/math/functions/`. And the prototype re-samples surfaces on the CPU on every slider move, which is where World was much better.

## Read

- `World/code/compute/parametric/`, `World/code/items/vector-calculus/Graph3D.js` and `DomainPlot.js`. The same coloring function marks the domain and the surface, and equations are typed live. Say what made it good, not just that it was fast.
- `kit/math/functions/formula.ts` and `execute.ts`. The operations are add, sub, mul, div, sqrt, sin, cos, exp and log.
- `demos/associate-family/moving-sheet.ts`, which blends two stored endpoints and may beat a compiler for that family.
- `demos/torus-pde`, for a field that lives on the GPU.

## Compare three ways

1. Sample on the CPU and upload, done as well as possible, with reused buffers and a worker if it helps
2. Translate a kit formula to TSL, with exact derivatives giving the normals
3. A paired version: the author writes the TSL by hand and a check compares it with the TypeScript

Use a torus, a Hopf torus or another surface with a hard formula, a graph typed by the user, and a family with a slider. Include one formula the language cannot express.

## Measure

- Position and normal error against double precision, including near poles, at large coordinates and at high curvature
- Time per slider move at 100×100, 300×300 and 1000×1000, first use and afterwards, including compile time
- What happens at a singular point. A bad vertex must not become a spike across the screen.
- Picking: how do you find the chart point under the pointer when the CPU has no mesh? The prototype needs a good answer to this anyway.
- Shadows, a frozen still and an exported mesh showing the same surface

## Then

Say which way should be the default, when to use the others, and what the author would write in each case. If a translator is worth having, keep it small and list what it refuses.
