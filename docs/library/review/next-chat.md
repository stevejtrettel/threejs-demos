# Handoff for the next design conversation

**Start here.** We are building a TypeScript mathematical sketchbook for research mathematicians and their coding agents. The next conversation is for design and critique. Leave implementation paused until the author chooses the next piece of work. No increment 9 has been agreed.

## What to carry forward

The [current checkpoint](current.md) records what works and where to stop. The seven increments in the [design](../design.md#build) have working studies. Increment 8 followed a real numerical failure in the saved sphere. Its [contour and field transfer work](after-seven.md#increment-8-contour-fix) meets the stated exit criterion for that example. A zero contour can be valid even when a zero-level cut cannot produce usable triangles. Preserve that distinction.

Use branch `codex/rebuild`. The commit containing this handoff includes the presentation and contour work following the mesh heat study at `f2d7ef3`. Check `git status` for subsequent local changes. The last full run reported 490 passing Node tests and passing TypeScript and import checks. Browser checks run separately. See [verification](../presentation.md#verification) for scope.

**Settled.** Authors compute explicitly and share answers by naming and passing them. The mathematical model decides what an edit changes. A script can compute without graphics. An illustrator can use existing data without a solver. The application can own a custom Three.js scene, clock, GPU pipeline and resources. Physical materials, HDR environments and TSL are real use cases. Use ordinary mathematical language and distinguish implemented calls from proposals.

**Paused.** The recent image comparisons exercise particular unlit scenes. No Lambert reference or custom lighting system was implemented. The [gallery quality checklist](../roadmap.md#quality-checks-that-follow-every-study) and [release backlog](../presentation.md#before-a-wider-release) are available when relevant. Neither sets the next assignment. The older [review brief](handoff.md) predates implementation.

## Recommendation to challenge

**Design one complete mathematical sketch from the author's point of view.** Start by describing what the mathematician writes, which quantities the reader can trust and what a small edit costs. Then inspect how close the public kit comes today. Prefer a worked example if it already suffices. Propose an addition only where the example exposes a specific problem.

My candidate is **When does a curvature contour on a saddle break into four arcs?** It combines a real mathematical distinction, an existing quantitative diagram and the opportunity for a polished physical illustration. It needs no new solver. The test of the architecture is whether another author can understand the calculation, substitute a different field and keep the drawing useful.

On the smooth saddle \(z=xy\), the level \(K=-0.3\) projects to the circle \(x^2+y^2=s\), with \(s=1/\sqrt{0.3}-1\). Along it, squared distance from the origin is \(s+(s^2/4)\sin^2(2\theta)\). Shrinking a closed ball through radius \(\sqrt{s+s^2/4}\approx0.9981003\) takes the full loop through four tangencies into four arcs, until radius \(\sqrt{s}\approx0.9087034\), where only four points remain. The [existing cut study](../../../demos/saddle-cut/model.ts) interpolates sampled curvature and squared distance on triangles. Its transition can shift with resolution. At radius 1 a coarse drawing can suggest the wrong answer to the smooth question.

### What to inspect

1. Read the [authoring principles](../design.md#authoring) and [working public guide](../../../kit/guides.md#find-a-working-example). Keep the model short enough to read independently of the scene.
2. Compare the [cut model](../../../demos/saddle-cut/model.ts) and [linked chart drawing](../../../demos/saddle-cut/main.ts) with the [physical saddle scene](../../../demos/saddle/scene.ts). The latter shows what the finish could look like. Its parametrized disk and moving section are different geometry. Reuse the actual cut and its contours if pursuing this proposal.
3. Inspect [sheet](../../../kit/three/sheet.ts), [fieldSheet](../../../kit/three/field.ts), [pathTubes](../../../kit/three/path.ts) and [cut source mapping](../../../kit/geometry/index.ts). A sheet accepts an author's material. A field drawing supplies a scalar attribute, unlit ramp and face-based picking. It does not supply normals or chart coordinates. Ask what belongs in a reusable drawing and what the scene can already do directly.
4. Challenge any proposed API against [a bending sheet](../../../demos/associate-family/moving-sheet.ts), [saved heat fields](../../../demos/sphere-heat-replay/replay.ts) and [a GPU-owned field](../../../demos/torus-pde/main.ts). A chart, analytic normal or CPU array may be unavailable. A chart seam may need different coordinates on two corners sharing a vertex. See [triangulation](../../../kit/geometry/grid.ts).

### What the next conversation should settle

- Show the shortest credible author workflow using today's kit. Identify the first place where the mathematics disappears under setup or data conversion. Separate that problem from scene-specific artistic work.
- Explain how a script, a calibrated chart and a physically shaded view could share the calculation. A picked value should identify its source face and interpolation. Surface brightness alone cannot report a scalar under changing illumination.
- Trace edits to radius, resolution, selection and material. The cut depends on the first two. A camera or finish change should leave it alone. Distinguish smoothing a highlight from moving a point off the computed mesh.
- Compare a local scene, a small reusable geometry adapter and any stronger alternative that the evidence warrants. Give the costs and a reason to choose one. If a different mathematical study would teach more, make the case.

Stop with a proposed scope, one author-facing example and a short explanation of what would count as success. Leave the implementation decision with the author.
