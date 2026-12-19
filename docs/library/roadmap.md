# Build sequence

Use the [recommended build order](design.md#build) for work on the mathematical library. This earlier sequence preserves the gallery milestones, handover criteria and quality checks.

For the current study backlog and links to working examples, see the [master list of mathematical studies](studies.md). This page tracks the longer library build.

[Proposal](README.md) / What ships together and how we will judge it

The unit of progress is a mathematical picture someone can use, accompanied by the pieces that made it easy to build. Each milestone ends with working source, a reference view, a reproducible check and a short explanation of how to adapt it. The order below is a proposal. The first two milestones are detailed enough to start after review.

For the next mathematical studies, see [Generative mathematics](generative.md). It records questions to settle experimentally before committing to shared interfaces. The larger migration milestones below remain open.

**Native functions and AD.** [The first kit implementation](../../kit/math/functions/README.md) supports scalar and multivariate maps, pushforwards, pullbacks, Taylor jets and indexed energies. The [comparison notes](compiled-autodiff.md) record the choice to develop our own backend.

## Absorbing boundaries

The [absorbing layer experiment](../../demos/absorbing-layers/main.ts) compares a fixed wall, a sponge and a split-field PML with adjustable angle, width, strength and ramp power. Switch to Quantum for the complex potential comparison. The [wave study](pdes.md#classical-waves) retains its fully two-dimensional auxiliary flux implementation.

## Choose the collection

Group existing demos, World pieces and standalone projects by the mathematical idea a viewer should be able to explore. For each group record the best source, the proposed destination, useful math and tests, and known published links. Choose whether to rebuild, replace, combine or retire. A new piece can come entirely from a standalone project.

The [extended source review](checks.md#source-trail) identifies eight standalone projects and specific algorithms, checks and authoring ideas to bring forward. Decide on removals by name before deleting anything. Bring chosen code and checks here with their source revisions. Avoid runtime dependencies on sibling checkouts.

## Before extraction · Visual studies

Use the [three rendering studies](rendering.md) to choose defaults for illustration, room lighting and interactive sculpture. Keep both light and dark modes and paired palettes in every new example. Compare techniques on the same subject before putting any of them in a shared API.

## 0 · A small mathematical foundation

Follow the [first build plan](foundation-plan.md). Make the real `kit/math` import work, then implement a surface, a curve, their lift and reusable samples. Port only the code and tests those operations need. Keep a separate comparison against the existing associate-family equations.

**Exit** — run one saddle model in Node, a browser and a worker from a clean install. Verify the six samples and an off-grid point against analytic values. Check the existing validators and report legacy type errors separately. The first review ends here, before any gallery entry changes.

## 1 · A first finished illustration

**Deliverable** — [A circle becomes a straight line](first-study.md), built with WebGPURenderer and TSL, a bare formula example, and a small page of reusable drawing recipes.

| Reviewable change | Use from the archive | Evidence to bring to review |
| --- | --- | --- |
| A. Prepare the side-by-side comparison | [Foundation tests](foundation-plan.md), [existing model](../../demos/associate-family/model.ts) and [reference views](first-study.md) | Direct development route for the replacement, original still usable, known angles and invariant checks. Build in memory or isolated staging without rewriting tracked HTML. |
| B. Draw a sheet and tube | [LiveSurfaceMesh](../../src/math/surfaces/LiveSurfaceMesh.ts), [tube builder](../../src/math/curves/buildTubeGeometry.ts), `World` curves | Static saddle and curve in a plain Three scene. Stable attributes, correct winding, holes, deliberate open and closed seams, no tube flips at inflections. |
| C. Compose a scene | [Shared theme](../../demos/_shared/theme.ts), [fitView](../../src/scene/fitView.ts), `World` environments | Paper and studio renders with the same camera, plus lit sphere, matte patch and glossy tube as calibration objects. Check highlights, shadows and readable grids. |
| D. Make it respond | [Params](../../src/Params.ts), [DragBehavior](../../src/interaction/DragBehavior.ts), `World` domain markers | Angle, lift, point and normal respond together. Test a dependency diamond, simultaneous edits, stale async work, cycle rejection and disposal. Verify the [cascade tests and work counts](parameters.md#implementation-sequence-and-acceptance). |
| E. Finish the piece | [Timeline](../../src/app/TimelineManager.ts), [export](../../src/app/ExportManager.ts) | Keyboard and touch interaction, small embed, saved view, clean still, deterministic frame sequence and a minimal example with UI removed. |

**Before replacing the public entry.** Verify a relative standalone build and a Pages subpath, two independent previews, a saved and restored view, and repeated mount, resize and teardown. Confirm the original route still works after the switch. Use the [handover procedure](foundation-plan.md#how-an-old-demo-becomes-a-new-one).

**Authoring check.** Return to the [saddle experiment](language.md#one-question-three-experiments) as metrics and geodesics arrive. Compare the diagonal with the induced geodesic by arc length, then change the initial direction. Check the [constant metric regression](core/contracts.md#metrics-derivatives-and-orientation) with the first metric implementation and the [cylinder seam counts](checks.md#connectivity-and-cuts) with periodic meshes. The full cutter and section tools can wait for a piece that needs them.

**Exit** — review the three reference angles together, confirm the mathematical checks, and ask a second author to substitute a different map using only public imports. Record what they had to look up or work around.

## 2 · Rebuild Hopf Wander alongside the original

**Question** — can one mathematical computation feed three convincing, synchronized views?

Keep the [old example](../../demos/hopf-wander/main.ts) as a visual reference. Drive the sphere curve, lattice and projected torus from one lift. Carry color around the fiber and along the base consistently. Allow moving the projection window without recomputing the lift. Exercise wrapped seams, singularity masks, high-frequency animation and independent camera framing. Test a watertight mesh export against [Hopf Torus Export](../../demos/hopf-torus-export/main.ts).

**Exit** — run the existing Hopf checks, compare old and new at fixed times, and show recomputation counts for a chart change, curve change and color change. Verify the trace of a selected point through all views. Check edge incidence on the welded export separately from texture seams in the preview.

## 3 · Motion and multi-view software

**Question** — does the library still help when the main subject is time evolution?

Rebuild `math-lib/demos/scenes/calder-mobile.ts` with reusable rods, joints, trails and a synchronized energy plot. Keep the original tree mechanics. Exercise fixed steps, pause, single step, checkpoint, replay and error reporting. Host it in a custom page using an existing renderer. Follow with [dual-view vector fields](../../demos/vector-field-dual-view/main.ts) to test shared integration and metric choice. Apply the [numerical review criteria](numerics.md#what-qualifies-a-port) and test [events in both directions](checks.md#backward-events) as the solvers arrive.

**Exit** — compare conserved quantities at two step sizes. Replay the same initial state at different display rates and compare after equal simulation steps. Show that two views share a solve. Mount two independent scenes without shared input, layout or clock state.

## 4 · Finish a still and validate GPU authoring

These experiments can begin after milestone 1 when a project needs them.

- **Traced still.** Verify the WebGPU path tracer on a plain physical mesh first. Prepare the first study and a subset of [Torus Grid](../../demos/torus-grid/main.ts). Compare silhouette, camera, grid intersections, color meaning, shadows and reflected light. Check a dark and a light background, output resolution, cancellation, resize and repeated mode switches. Report sample count, time and memory. A missing curve or clipping plane is a failed comparison.
- **TSL verification.** Check the [first shader rewrite](architecture.md#renderer-policy) against the original study and record the measurements. A GPU preview still needs a trustworthy way to evaluate a picked point and prepare an export.
- **Animation output.** Verify a fixed-time frame sequence at a requested aspect ratio. Stream large jobs in bounded chunks, allow cancellation and restore the interactive state after success or failure.

## Quality checks that follow every study

| Property | How we will measure it |
| --- | --- |
| Mathematical fidelity | Analytic cases, independent formulations and refinement tables. State the scale, precision and tolerance in the test. |
| Responsiveness | Begin with a 129 × 97 sample sheet and a 256-segment tube. After warm-up, record median and 95th percentile frame intervals over 10 seconds of continuous edits. Initial goals are about 60 fps on a named desktop and 30 fps on a named phone. Record actual results before setting CI limits. |
| Cost of change | Count evaluations, buffer replacements, uploads and draw calls. Fixed topology keeps buffer identities. A material-only edit triggers zero surface evaluations. An idle scene renders zero frames after settling. |
| Lifetime | Repeat mount, change, export and dispose 20 times. Check listeners, active callbacks and GPU resource counts after warm-up. Investigate continued growth. |
| Visual quality | Review fixed views at 390 × 844, 720 × 480 and 1440 × 900. Inspect grazing angles, seams, contrast, legibility, focus and safe framing. Use tolerant image comparison on a pinned browser and human review across devices. |
| Ease of use | Compile the snippets from runnable examples. Confirm the minimal scene, custom host and Node example use the same model. Track required imports and boilerplate before and after each abstraction. |

## How the rest of the archive comes forward

| Next mathematical question | Source material | Reusable pieces to extract when needed |
| --- | --- | --- |
| How does a curve bend and twist? | `World/worlds/geometry/curvature-torsion`, [sphere holonomy](../../demos/sphere-holonomy/main.ts) | Frames, transport, curvature plots, swept ribbons |
| How does a region accumulate area or volume? | `World/code/items/calculus`, `World/worlds/vcalc`, [surface of revolution](../../demos/surface-rev/main.ts) | Interval partitions, slices, washers, revolutions, linked graphs |
| How does geometry shape a flow? | `World/code/packages/woodcuts`, [geodesics](../../src/math/geodesics/README.md), [relativity](../../src/math/relativity/README.md) | Bounded trajectories, sprays, chart changes, vector plots, lighting for dense line work |
| How can a constrained mechanism move? | [Linkages](../../src/math/linkages/README.md), [mesh relaxation](../../demos/mesh-relax/main.ts), `math-lib` roots | Residuals, tangent bases, projection, adaptive refinement, diagnostics |
| What does a high-dimensional object look like in a chosen chart? | [Lie groups](../../src/math/lie), [lattices](../../src/math/lattices), [complex curves](../../src/math/algebraic-curves), [stable norms](../../demos/stable-norm-graph/main.ts) | Projections, fundamental domains, level sets, branches, annotations and datasets |

Leave research-specific results close to their demos. When a piece graduates into the kit, record its mathematical assumptions, numerical limits, ownership, visual example and original source. A discoverable catalog with working examples is part of the library.
