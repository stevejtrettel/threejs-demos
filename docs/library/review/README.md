# A mathematical sketchbook for research

**Review record · 17 December 2026** · Start with the [recommended design and build order](../design.md) for the conclusions. This record preserves the alternatives and the investigation sequence. [Decision 1](#explicit-computation) is the agreed authoring direction.

[Decisions to challenge](decisions.md) · [Acceptance studies](studies.md) · [Counterexamples](probes.md) · [Independent review brief](handoff.md)

**[First review findings](findings.md)** document the objections and new reproductions. This revision advances branch selection, approximate differentials, observations without evaluators and interrupted work. The decision notes and original probes remain as reviewed. A fresh reviewer can start with the brief and leave the findings until after forming an independent judgment.

What should happen when I change one line of mathematics in a working picture?

Suppose I bend a catenoid into a helicoid, keeping the cut chart and its metric. A geodesic changes its image in space. Its chart trajectory survives the edit. Now suppose I continue a square root around the origin. The parameter comes back to its starting value and the answer changes sign. A library that discards every intermediate edit gets the first example right and the second one wrong.

We want a research mathematician or a coding agent to be able to express both experiments plainly, check the answers in a script and explain exactly which work was reused. This plan proposes how to get there. **The current task ends with design review. All implementation stages below are prospective.**

## What success looks like

Here is the cost of entry today. This [working example](../../../test/kit/saddle.ts) sets a standard future designs must meet.

```ts
import { surface, curve, lift } from 'kit/math'

const X = surface([-2, 2], [-1, 1], (u, v) => [u, v, u*v])
const c = curve([-1, 1], t => [t, t])
const p = lift(X, c).evaluate(0.5)       // (0.5, 0.5, 0.25)
```

A first sketch should still cost about this much. A second author should be able to ask about speed, geodesic curvature or deformation by adding the necessary structure. That author should be able to find out when a derivative is unavailable, which curve an approximation represents, and why two calculations disagree.

Three independent uses count equally.

* **Computation.** Solve, measure, inspect, save and reproduce a result without a renderer, DOM, UI, animation loop or sibling checkout.
* **Illustration.** Draw an existing object or dataset in a custom host. Use the original evaluator when available. A table of samples alone must also be useful, with its limitations visible.
* **Experiment.** Combine calculations and views. Change inputs without repeating unrelated work. Retain an earlier answer for comparison. Replay history when history matters.

The unit of progress will be a mathematical question answered through public imports, accompanied by an independent check, a case that breaks an attractive shortcut and an explanation another author can use. Some questions end in a numerical result. Some require a figure.

## Starting point and authority

This draft uses the working tree based on `54efaee`, including local additions for linear algebra, metrics, nonlinear solves and flows. A checkout of that commit alone omits important evidence. See the [snapshot check](handoff.md#check-the-snapshot).

| Question | Authority for this review |
| --- | --- |
| What can I import today? | [Package exports](../../../kit/package.json), [working guide](../../../kit/README.md), [public consumer tests](../../../test/kit/types/) and runtime behavior. Exported means available. Stability remains to be decided. |
| What did we previously intend? | [Architecture](../architecture.md), [core declarations and contracts](../core/README.md), [parameters](../parameters.md) and [infrastructure](../infrastructure.md). The declaration examples have an isolated compiler configuration. |
| What evidence do we have? | [Study inventory](../studies.md), topic notes, experiments, demos and tests. A working study can supply a counterexample without supplying a suitable public API. |
| What should we build next? | Follow the [recommended build order](../design.md#build) when work resumes. The [earlier roadmap](../roadmap.md) remains useful for gallery curation, performance, accessibility, handover and publication checks. |

Carry forward the repository, ordinary TypeScript, independently importable mathematics, explicit public entry points and the WebGPU/TSL direction for new Three.js work. Preserve the [native AD investment](../compiled-autodiff.md) for finite real formulas. Its benchmarks answer specific questions about local kernels. Other algorithms can use different backends behind checked boundaries.

The existing kit exports math, functions, continuation and Three.js drawings. The general operator and based-vector designs are experiments. Much of the useful discrete mathematics lives in demos. Shared live objects, a portable mesh API, a studio and reproducible figure recipes remain proposals. No package move or gallery replacement is assumed here.

## Proposed architecture

Think of the following as questions an author can ask at each boundary. A single small object can answer several of them.

| Boundary | What crosses it | What a consumer must be able to determine |
| --- | --- | --- |
| Definition | Rule, problem, domain, structures, mathematical choices | Which quantity is requested? Which coordinates, branch, gauge or marking define it? |
| Numerical preparation | Representation, discretization, method, workspace plan | Which approximation is intended? Which operations are available? What can be reused? |
| Calculation | Value or partial answer, local actions, numerical report | Which inputs produced it? How far did it get? What can be inferred from the evidence? |
| Observation | Path, field, measurement, projection, samples | What was held fixed? Can we query between samples? What identifies a selected point? |
| Drawing | Geometry, attributes, marks and presentation resources | Which source produced this feature? Which changes require new data? |

A calculation can itself yield another mathematical object. Solve a PDE once and receive a field. Evaluate the field at many probes or feed it to another operator. A numerical report accompanies the calculation without becoming an argument of the differential. A discrete mesh can be the original subject of a calculation, as in intrinsic geometry.

Keep three forms of dependency distinct. A formula graph describes arithmetic. A dependency graph tracks current inputs and cached answers. Ordered transitions describe evolution, continuation and mesh edits. Each may use the other two. Reducing all three to one graph is a proposal that would need to explain the opening example.

**The most consequential choice** is to agree on mathematical operations and observable laws before deciding how many TypeScript interfaces to share. Compare a common operator interface against small specialized protocols with adapters. Either can win. The [decision notes](decisions.md) describe what would change the recommendation.

<a id="explicit-computation"></a>
## Decision 1 · Explicit computation and reuse

**Accepted direction · 17 December 2026.** The author chooses when to perform a numerical calculation and explicitly shares the context and results that belong to the same experiment. This is an engineering choice. Exact constructor names and result types remain open.

Defining a problem can be cheap. Calling a solver, including a convenience constructor that promises a computed solution, performs the requested work at that call. A worker calculation can return a pending result. A retained solution answers ordinary queries over the interval or domain it covers without silently solving the original problem again. Further calculations such as integrating a field or solving a variational equation can have their own cost.

### Authoring rule for humans and agents

Create shared inputs once in the model. Pass the same coordinate domain, discretization, prepared operator or selected branch wherever its identity matters. Compute once per intended set of inputs and pass the retained answer to every observation or view that should agree. Repeating a solver call requests another calculation. Never rely on the library to recognize two equivalent calls.

For example, add `surface` to the math imports in the [working latitude model](../../../test/kit/types/latitude.ts) and use the following in place of its ray and trace definitions.

```ts
export const ray = g.geodesic(c.at(tau).point, guide.turn, 0.5)
export const trace = lift(sphere, ray.curve)
const plane = surface(sphere.domain, (u, v) => [u, v, 0])
export const inChart = lift(plane, ray.curve)
```

Both drawings share one integration. The plane shares the sphere's coordinate domain. The author can replace the display without replacing the trajectory. See also [one recording for three bodies and a shape sphere](../../../demos/figure-eight/model.ts).

For a PDE, keep the solved field outside the pointwise sampling callback. A new load may reuse the prepared operator but needs its own solution. For stable norm area, name the marking and finite fan, retain the calculation shared by the polygon and the area estimate, and request refinement explicitly. Preserve the old approximation for comparison. A jet of the finite area describes that cutoff.

Share owned results and stable definitions. Check the lifetime of borrowed buffers before keeping them. Give concurrent runs their own mutable workspace unless the method explicitly supports sharing. A single global context is unnecessary.

**Costs.** An eager solve may compute unused data. Authors must manage reuse, retention, stale inputs and the accuracy of intermediate results. Ask only for the endpoint when a history is unnecessary. An optional interactive layer can batch edits and schedule explicit calculations. Ordinary formula composition, interpolation and drawing can still evaluate pointwise on demand.

**Check.** In a two-view example, count one integration, zero new integrations after resampling or changing the display, and one new integration after changing the initial data and requesting a replacement. Verify the earlier retained result still answers the old question. Revisit automatic sharing only if repeated studies show that explicit reuse is hard to express or verify.

## Original investigation sequence

The [design recommendation](../design.md) now answers the open comparisons below. This section records how the review approached them.

Each stage has a stopping point. We can authorize a small baseline separately from choosing any shared interface. Later stages depend on what the comparisons reveal.

### 0 · Review the plan and settle the first experiments

1. Three independent reviewers have challenged the first draft. The [findings](findings.md) separate confirmed examples from risks identified by inspection.
2. Discuss the proposed defaults below. Where a choice depends on ergonomics or cost, specify a comparison in place of a permanent interface.
3. Record each decision as accepted, revised, deferred pending a named experiment, or rejected. Include a counterexample, cost, affected users and condition for reopening it.

**Stop when** we can say what a first change must preserve and what it must deliberately leave open. A disagreement about naming need not delay testing a mathematical law. A disagreement about which root a computation returns does.

#### Proposed defaults for discussion

* **A short call inherits explicit assumptions.** Allow direct evaluation of a local germ under a stated domain assumption. Require prescribed continuation when the path selects a sheet. Keep unverified correction available as a numerical search. Its residual alone cannot establish a branch.
* **An action names its mathematical target.** A transverse event supports local continuation of the selected root. Differentiating the first or fifth return also requires local stability of the selection rule. An iterative approximation to a linear action carries its own accuracy limitations.
* **A saved observation states what it can answer.** A triangle hit, a reconstructed field value and an evaluation of the original model can all differ. A calculation may expose any subset. A diagram can work entirely from saved data.
* **Processing history and presenting it have different costs.** Coalesce changes to current values. Preserve the required order of state transitions. Drop intermediate presentations freely when no observation is owed for those steps.

### 1 · Establish an executable baseline and repair observable inconsistencies

After authorization, split the work into independently reviewable changes. The first two can proceed while selection semantics are debated.

| Change | Candidate scope | Evidence for accepting it |
| --- | --- | --- |
| 1a · Backend behavior | [P2](probes.md#P2), invalid numerical trials | Both evaluators recover on the log example. Bad dimensions and unexpected exceptions still escape. |
| 1b · Storage and snapshots | [P3](probes.md#P3), [P5](probes.md#P5), field and solver reuse | Define supported aliases and capture lifetimes. Test overlapping ranges, independent retained answers, scale underflow and a saved right-hand side. |
| 1c · Selection and validity | P1 and [R1–R3](findings.md) | Independently test missed events, an ordinal jump despite complete detection, a change of sheet and apparent convergence outside the real domain. Agree on the claim each operation may make before changing its algorithm. |
| 1d · Baseline for views | R7–R8 and the interrupted worker scenario | Preserve both readings when interpolation differs. Demonstrate cached picking bounds, skipped mesh edits and failure recovery as focused fixtures. Fixes can stay within the studies. |

Inventory the exports and identify their supported use, experimental parts and known limits. Distinguish public behavior tests, study regressions, optional independent references and browser or GPU checks. Keep the existing strict portable build and Vite checks. Run the selected experiment tests alongside them where an architectural claim relies on those tests.

**Stop when** each inconsistency has a stated contract and a test that distinguishes the intended outcome from the observed failure. Report unsupported cases honestly. Do not require a whole new mathematical type system to fix a local failure.

### 2 · Compare ways of writing the same mathematics

Use the [latitude](../../../test/kit/types/latitude.ts), [eleven maps](../../../experiments/math/authoring/examples.ts) and [elliptic sensor](../../../experiments/math/operators/author.ts). First write the desired author-facing calculations side by side. Then, in isolated experiments, compare a general operator with inferred spaces against specialized values and explicit adapters. Include the intermediate option of sharing only checked local actions. Keep the kernels identical where possible.

Include a value-only callback, a based differential, a function-valued result, a one-direction variation, an implicit solution and a large local energy. Compare required annotations, accidental conversions the compiler or runtime catches, error messages, repeated work, allocations and cold versus warm cost. Have a fresh author change one question using the examples alone.

Run [R4–R7](findings.md) now. Include a moving probe at an interpolation edge, wrong point and covector roles, loose and tight iterative tolerances, a deliberately missed eigenmode and a saved field reconstructed after discarding its evaluator. Compare one seed against a full Jacobian on the three-input Hénon–Heiles example. A scalar shooting parameter cannot distinguish those costs.

**Stop when** we can choose the smallest shared contract that demonstrably improves at least two distinct problems and survives a counterexample. If neither design earns promotion, keep the existing public forms and document the bridge. Choose package boundaries only for operations ready to move.

### 3 · Complete three studies through the public boundary

[Study A](studies.md#A) tests coordinates, geometry and live edits. [Study B](studies.md#B) tests selected solutions, numerical evidence and history. [Study C](studies.md#C) tests fields, discretization and large linear actions.

Begin with the smallest case in each before polishing any one. Use the old implementations as references. Keep a minimal script and a custom-host view of the same calculation. Prototype scheduling locally from the start. Promote only the operations the studies can share.

Before adopting shared public update interfaces, force out-of-order mesh transfers and a worker failure with a newer request pending. Cancel a frame capture while another view advances. Compare replay and retained snapshots. Treat a transition with reversed orientation as a negative control for a local frame angle.

**Stop when** another author can make the prescribed mathematical change in each study, verify its invariant and reproduce its failure case. A dense demonstration alone cannot settle the operator design. A static scene alone cannot settle the live design.

### 4 · Extract the shared experiment and drawing machinery

Compare the three studies with [Falling triangles](../../../demos/falling-triangles/main.ts), [the interactive atlas](../chart-atlas.md) and [a GPU field](../../../demos/torus-pde/gpu.ts). Extract only what survives those comparisons. Priorities are source-preserving selections, portable sampled geometry, explicit state updates, shared reads, worker generations, disposal and saved recipes.

Exercise a numerical script, an existing custom renderer and two independently mounted views. Make one complete reproducible figure including a saved numerical result and a deterministic frame sequence. Run the [earlier quality checks](../roadmap.md#quality-checks-that-follow-every-study). Measure browser execution separately from bundling.

**Stop when** a restored figure agrees on named mathematical measurements, changing its appearance leaves the solve count unchanged, and canceling or disposing one view leaves the other usable. If a convenience studio is still useful, its responsibilities should now be concrete.

### 5 · Expand by mathematical need

The order from here is conditional. Large multiple shooting and implicit PDEs can justify sparse and matrix-free solvers. Metric embedding can justify constrained optimization and gauge handling. Long sensitive trajectories can justify adjoints, checkpointing and geometric methods. Monodromy and stable norms can justify additional precision and verified arithmetic. Require a representative problem, an independent reference, a cost or accuracy target and a failure case before committing to each backend.

Continue gallery migration by subject when a replacement meets the [handover criteria](../foundation-plan.md#how-an-old-demo-becomes-a-new-one). Preserve the original route and reference until then. Neither archive cleanup nor a tracing backend is on the critical path to a dependable solver.

## How to change course

Prefer an additive adapter while competing designs are being measured. Keep a reference path for numerical comparisons. If an abstraction makes a common sketch longer, hides a branch choice, materializes an unrequested dense object or creates a new dependency on the browser, identify the specific benefit that could justify the cost. Otherwise withdraw the abstraction.

The [recommended contracts](../design.md#contracts) answer the selection question raised by [R1–R3](findings.md). A correction locates a candidate. A branch or ordinal claim requires additional evidence or explicit hypotheses.
