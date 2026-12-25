# The moving sheet

**Goal:** a sheet that can change shape after it is made. The [World worklist](../world-worklist.md) ranks this first: it finishes 17 scenes alone and is needed by five more.

## Why it is missing

World moved surfaces in a shader, so a drum, an unrolling cylinder and a rotating torus were easy. `kit/three/sheet.ts` samples once and returns a mesh. `tube` can already change through `sweep`. The associate family has its own moving sheet in `demos/associate-family/moving-sheet.ts`, which blends two stored surfaces and keeps exact normals. Read all three, and `docs/library/computation.md`.

Another study measured the choices: `/Users/stevejtrettel/Code/threejs-demos/.claude/worktrees/overnight-gpu-d71ce5/experiments/studio/gpu/REPORT.md`, read-only. The main lesson is that sorting the work by variable makes the CPU fast enough at 300 × 300, about ten times faster than recalculating everything. The GPU can wait.

## Build

1. **`update(surface)` on `sheet`.** Same buffers, material and drawing. New positions, correct normals, holes and bounds. Match how `tube` does it. Picking, shadows and `sheetFromSnapshot` must keep working.
2. **Exact normals when the surface has derivatives**, and computed ones otherwise. World's difference normals were visibly wrong on fine detail.
3. **A fast path for formulas**, sorting work by variable as the study did, if it stays small and clear. Leave it out if it does not.

You may edit `kit/three/sheet.ts` and `kit/three/index.ts`, and add files beside them. Existing calls must behave exactly as before.

## Check

Existing tests unchanged. Repeated updates against a fresh sheet, point for point. Domains with holes that open and close. No growth in GPU memory over many updates. Time per update at 100, 300 and 500 squared. A shadow that follows the surface: Three redraws a shadow only once per browser frame.

## Rebuild

`World/worlds/topology/sudaneseMobius`, `maps/mercatorMap` and `pde/eigenfunctionsTorus`, each in a new demo folder. Keep their point and their interaction, and avoid the errors listed in `docs/library/world-worklist-notes.md`.
