# Independent adversarial review brief

Give this file to a reviewer with access to the working tree. Assign one of the three perspectives below or request a general review. No previous conversation is needed.

## Assignment

Review the proposed architecture and development sequence for a research mathematics and visualization library in TypeScript. Work independently and read only. Return findings in your response. Do not edit code, write tests into the repository, run a publishing build, change dependencies or delegate further. The decision under review is what to design and in what order. Implementation is paused.

State your own preferred architecture in a few sentences after inspecting the evidence. Then read the draft and try to disprove its strongest claims. Challenge the selection of studies and the costs of new concepts. Prior AI conclusions, the draft and the number of passing tests carry no special authority. If your preferred design also fails a counterexample, say so.

## Context and breadth

The intended author is a research mathematician or an AI coding agent implementing a mathematical idea. A short sketch should read like the calculation at the blackboard. The same mathematics should support an independent numerical investigation, a custom visualization and a reproducible figure. Small one-off illustrations and high-cost scientific computation both matter.

The scope includes smooth and discrete geometry, dynamics with changing clocks and events, implicit equations, singularities, continuation, monodromy, constrained mechanisms, linear and nonlinear systems, variational problems, elliptic operators and evolving fields. Work ranges from scalar expressions to million-variable discretizations. Some claims need exact certificates. Some answers are stochastic estimates. Linked 3D, SVG and Canvas views, GPU-resident simulations, picking, fabrication and export place different demands on the same objects.

Carry forward this repository, the portable numerical core, the current Three.js WebGPU/TSL direction for new 3D pieces and the investment in native real-coordinate differentiation unless you can show a compelling incompatibility. Other interfaces, package boundaries and the order of development are open. Distinguish mathematical necessities from engineering choices and authoring preferences.

## Check the snapshot

The draft used local changes on top of `54efaee`. Run `git rev-parse --short HEAD` and `git status --short`. Verify that [flow.ts](../../../kit/math/functions/flow.ts), [metric.ts](../../../kit/math/metric.ts), [linear](../../../kit/math/linear/README.md) and [flow examples](../../../experiments/math/flows/examples.ts) are present. These were untracked during the initial review. An agent with only the base commit will see a different library. Report missing evidence and continue with accessible parts. Record the snapshot and any limits on verification.

## Read in this order

1. [Design index](../README.md), [original architecture](../architecture.md), [roadmap](../roadmap.md), [behavioral contracts](../core/contracts.md), [parameters](../parameters.md) and [mathematical inventory](../studies.md). The isolated [declarations](../core/math.d.ts) describe proposals.
2. [Working guide](../../../kit/README.md), [public exports](../../../kit/package.json) and at least one implementation, test, experiment and demo relevant to your perspective. Trace one computation from mathematical definition to its use. Record your initial judgment privately.
3. [Draft plan](README.md), [decisions D1–D8](decisions.md), [acceptance studies](studies.md) and [probes P1–P5](probes.md). Reproduce relevant observations where feasible. Try at least one additional example or thought experiment.
4. Return your review before consulting any other review. The draft is the common target. You may disagree with its premise.

Useful commands from the repository root include `npm run check:kit`, `npm run test:kit` and `node --test experiments/math/*/*.test.mjs`. Focused checks suffice. The kit suite includes demo regressions. In-memory Vite builds exercise bundling. A browser or GPU run needs separate evidence.

## Review perspectives

**1 · Mathematical semantics and authoring.** Challenge D1, D2, D3 and D6. Compare [eleven maps](../../../experiments/math/authoring/examples.ts), [based vectors](../../../experiments/math/spaces/chart.ts), [operators](../../../experiments/math/operators/operator.ts), [continuation](../../../kit/math/continuation/README.md) and [function cases](../function-cases.md). What essential structures have been conflated? Can the proposed abstraction express a moving probe, a singular projection or a field-valued answer without burdening the saddle example? Argue for the smallest viable alternative.

**2 · Numerical analysis and evidence.** Challenge D2–D6. Inspect [flow](../../../kit/math/functions/flow.ts), [event detection](../../../kit/math/integrate/events.ts), [linear algebra](../../../kit/math/linear/README.md), [solver comparisons](../../../experiments/math/flows/examples.test.mjs) and [spectra](../spectrum.md). Which promises are unverifiable, misleading, too expensive or dependent on hidden choices? Separate mathematical error, discretization, arithmetic, search completeness and selection. Attack at least one stopping criterion.

**3 · Visualization, history and engineering.** Challenge D5, D7, D8 and the sequencing of stages 1–4. Inspect [drawing code](../../../kit/three/), [Unwind](../../../demos/unwind/drawing.ts), [linked views](../../../demos/pinkall/main.ts), [worker handling](../../../demos/falling-triangles/main.ts), [mesh edits](../../../demos/half-edge/changes.ts) and [GPU fields](../../../demos/torus-pde/gpu.ts). Can the design survive a changed mesh, stale work, an interrupted export and a view with no remaining evaluator? Which extraction would you advance, cancel or defer?

All reviewers should challenge the roadmap. Identify one seductive abstraction to avoid and one investment whose delay would cause substantial rework.

## Return format

* Give a verdict on readiness to start stage 1. Separate blockers to that stage from later concerns.
* Rank up to five findings by consequence. For each give the decision or stage, a file and location or mathematical example, the failure, the smallest credible alternative, its cost, and a test that could settle the disagreement.
* Identify a claim the evidence supports, one remaining uncertainty and the strongest objection to your own recommendation. Label reproduced observations, inferences and preferences.
* State what you actually read or ran. Keep the report focused, ideally under 1,200 words.

The editor will compare reports by claim, reproduce decisive cases, preserve disagreements and return unresolved choices to the project owner. Agreement by headcount is insufficient evidence.
