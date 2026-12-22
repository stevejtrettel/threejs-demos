# Project checkpoint after the increment 8 contour work

**[Next conversation handoff](next-chat.md)** · Where to resume, what to read and one proposed study to challenge.

**Status** · The seven [planned increments](../design.md#build) have working studies. The follow-up on computed contours and field transfer meets its [stated exit criterion](after-seven.md#increment-8-progress) on the saved sphere. Work on further rendering tests is paused. No increment 9 has been agreed.

This checkpoint accompanies the presentation and contour work on `codex/rebuild`, following the mesh heat study at `f2d7ef3`. See the [handoff](next-chat.md) for the starting point.

## What we are building

A mathematician or coding agent should be able to read a TypeScript sketch from top to bottom, see exactly which numerical calculation it requests, inspect the answer, and use it in a paper, another calculation or an ambitious interactive illustration. A drawing should also be able to start from someone else's data.

**Settled decisions.** Computation is explicit. Authors name and share the mathematical context, preparations and answers. The model decides what an edit invalidates. Mathematics works without a renderer. A drawing can consume saved data without loading the original solver. Keep live mathematical objects, portable data and Three.js resources distinct.

## What works today

| Work | What an author can do | Evidence and limits |
| --- | --- | --- |
| 1–6 · Computation | Work with geodesics, return maps, field solves and sensitivities, finite stable norms and mesh heat. Retain the evidence specific to each answer. | [Study results](after-seven.md#what-the-seven-increments-established) and [public imports](../../../kit/README.md). The studies establish particular methods and domains. |
| 7 · Presentation | Draw one result in several ways, save paths and mesh fields, replay without solvers, batch edits, construct cuts and sections, and freeze one step of a GPU field. | [Six working examples](../presentation.md#what-shipped). Applications still own their scenes, controls, clocks and disposal. Saved samples support interpolation and have limited provenance. |
| 8 · Computed contours | Trace the heat equator independently of vertex numbering. Cut once at 0.01, restrict two fields and relate a pick to its original face. | [Numerical results](after-seven.md#increment-8-contour-fix). The zero section is one 48-segment loop. The zero **cut** consistently reports loss of triangle precision. The 0.01 cut gives 222 usable triangles. |

Run `npm run replay` to inspect the linked heat fields or `npm run cut` to explore how mesh refinement changes saddle contours. The focused check is `node --test test/kit/heat-sections.test.mjs test/kit/heat-transfer.test.mjs` (7 passed at this checkpoint).

## Rendering direction

The intended use includes advanced physical materials, HDR environments, mathematical shading in TSL and custom WebGPU scenes. There is already substantial working code.

- [Saddle](../../../demos/saddle/scene.ts) supplies a physical material to `sheet`, adds a chart grid and variable roughness in TSL, writes analytic normals and uses studio lighting. [Rendering studies](../rendering.md) describe the reflection, shadow and illumination experiments.
- [Bending geodesic](../../../demos/associate-geodesic/drawing.ts) combines a shared numerical path with a [deforming sheet](../../../demos/associate-family/moving-sheet.ts). The analytic normals stay fixed under this particular deformation. The two copies of the meridian must be free to separate.
- [Torus PDE](../../../demos/torus-pde/main.ts) keeps evolving state on the GPU. The application chooses when to [capture a step](../presentation.md#capturing-one-torus-step).

The [kit sheet](../../../kit/three/sheet.ts) accepts a caller's Three.js material and defaults to a physical node material. The [field drawing](../../../kit/three/field.ts) owns an unlit scalar color ramp. These serve different purposes. A color scale used to read a value may need to remain independent of the illumination used to reveal shape.

**Proposed next discussion.** Compare the authoring code for the physical saddle and the computed cut saddle. Can the author reuse the same computed cut, contours and picks in a studio illustration and a quantitative diagram? Identify what is awkward about supplying normals, chart coordinates, field values and materials, and who owns each resource. Check the answer against the deforming sheet and GPU study before proposing shared APIs. The next deliverable and its scope remain open.

## Where to stop

I let the older [gallery quality checklist](../roadmap.md#quality-checks-that-follow-every-study) drive the work past the contour question. The [lifetime, timing, layout and image checks](../presentation.md#replay-lifetime-and-png-export) remain available as supporting evidence. The fixed Three.js comparisons use unlit scenes. They establish limited geometry and field behavior. They cannot judge a finished physical illustration. The proposed Lambert lighting reference was never implemented.

Leave further reference rendering paused. Review lighting and grazing angles in an actual physical study when a concrete authoring or illustration question calls for it. The [release backlog](../presentation.md#before-a-wider-release) includes independent author trials, device measurements and a second mesh application. Desktop timings varied and phone performance is unknown. These items remain separate from choosing the next mathematical study.
