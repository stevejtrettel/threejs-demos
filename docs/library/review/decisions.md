# Decisions to challenge

[Plan](README.md) · [Studies](studies.md) · [Observed counterexamples](probes.md)

Each proposal separates what the mathematics requires from a choice about software. The alternatives are live options. Identifiers let reviewers disagree about one claim without accepting the rest of the design.

## D1 · What belongs to a space?

**Constraint.** Coordinate dimension alone cannot establish compatibility. A point, a displacement and a covector can have identical storage and different transformation laws. An abstract space need not have a preferred chart, basis, inner product or finite dimension.

**Proposal.** Distinguish mathematical objects, coordinate conventions, domains of validity and storage layouts. At the checked authoring boundary, give a named coordinate convention an identity. Let several patches, metrics and paths use it. Allow different validity regions within that convention. Bind a formula to its declared coordinates or require an explicit assertion when interpreting unbound numbers. Retain the short free tuple curve. Validate before entering dense loops, where flat arrays remain appropriate.

For based objects, record the base point and representation used for a local calculation. A tangent pushes forward under a coordinate change. A covector on the destination pulls back. Across a regular overlap with Jacobian $J$, check $g_A=J^Tg_BJ$. Object identity is a cheap guard within a model. Restoring a model needs explicit reconstruction of shared references and coordinate conventions. Equal labels or rounded positions cannot establish that two branches coincide.

**Alternative.** Let attaching any formula to a chart be the one explicit assertion. Then explain why this is safer or easier to read than creating the formula with the chart's coordinates. Compare the [shared chart experiment](../../../experiments/math/surface-curves/designs.ts) with [based vectors](../../../experiments/math/spaces/chart.ts) and [probe P4](probes.md#P4).

**Unsettled.** Is the current rectangular `Chart` best kept as a convenience? Test an unwrapped torus trajectory, two overlapping sphere charts, a self-intersection and an oblique marked lattice before generalizing. Mathematical identification, grid connectivity and texture cuts can vary independently.

## D2 · Which functions share an interface?

**Constraint.** Composition needs a meaningful intermediate value. Where differentiation makes sense, local actions obey the chain rule and dual pairing

$$
\langle \alpha,DF_x v\rangle=\langle DF_x^*\alpha,v\rangle.
$$

For a discrete field with an $L^2$ mass matrix $M$, a coordinate differential $dE$ yields the metric gradient $M^{-1}dE$. For a map between weighted coordinate spaces the adjoint is $M_X^{-1}A^T M_Y$. A pullback alone requires no metric.

**Proposal.** Share the operation names and laws first. Permit plain callbacks, explicit formulas and solver-backed operations. Treat value, directional variation, pullback, full Jacobian and jet propagation as separately requestable capabilities. Advertise what is supported and distinguish an absent rule from a point where a rule fails. Dense conversion should have an explicit scope or work limit. Keep numerical differencing an explicit estimate with steps and boundary policy. Preserve the whole incoming jet for higher-order composition.

A constructor can promise a cheap value but an expensive differential. A field returned by a solve can be callable on its interpolation domain. Its variation can itself be a field. A load acting on that variation can be a different kind of value. For an $L^2$ equivalence class, point evaluation generally has no intrinsic meaning. Ask what space a probe really acts on.

**Competing designs.** In one version use a common operator with spaces that infer their variation and dual types, as in [operators](../../../experiments/math/operators/operator.ts). In the other keep [coordinate maps](../../../kit/math/functions/maps.ts), curves, patches and solution operators specialized. Write adapters only where compositions occur. Test whether a user can compose a material family, PDE solve and observation without knowing the internal type parameters. Count the adapters and casts each version needs. A third possibility is a shared protocol for local actions only.

**Decision rule.** Reject a design that silently expands a large Jacobian, requires all maps to be differentiable, or requires authors of an ordinary sketch to specify dual types. If the two versions are otherwise comparable, prefer fewer concepts at the call site. This last criterion is an authoring preference.

## D3 · What is a numerical answer?

**Constraint.** A solution set can be multivalued. A local inverse needs a selected branch. At a repeated eigenvalue an isolated invariant subspace may be distinguished while an ordered basis is arbitrary. A value enclosure alone gives no enclosure for the derivative.

**Proposal.** Name the mathematical problem and its selection data separately from numerical settings and warm starts. An initial branch, chosen marking, phase condition or prescribed path can be mathematical input. An initial guess is only an implementation detail when a different guess cannot silently change the intended answer.

Separate three uses of the same model.

| Use | Promise |
| --- | --- |
| Quick evaluation | Obtain the requested value or raise a recognizable failure under documented assumptions. |
| Inspectable calculation | Retain the attained answer, inputs or recipe, method, work, termination and evidence appropriate to the question. A partial answer states its actual domain. |
| Independent verification | Recompute with a changed resolution, method, invariant or verifier. Compare the same observable on the same selected branch. |

At a local linearization, bind the value and actions to the same selected solution and input snapshot. Record whether the differential describes the smooth model, a fixed discretization, an interpolant or an iteration. E.g. differentiating a converged implicit equation uses $R_y\,\delta y=-R_p\,\delta p$. Differentiating five Newton steps can answer a different question. The forward and dual solves can reuse one factorization.

Reports belong outside differentiable coordinates. A successful stopping test, a residual, a refinement estimate and an arithmetic certificate support different claims. Give a certificate its exact proposition, hypotheses, covered inputs and verifier. Keep unresolved regions and budgets visible. The [stable-norm approximants](../operators.md) and [complex path proof](../../../experiments/math/monodromy/proof.ts) should both fit.

**Alternative.** Keep the short call and the full report entirely separate. Challenge the proposal with a scalar formula evaluated millions of times. Which evidence can be recorded once per run? Which must survive at each observation? Compare a thin shared envelope to operation-specific results. Preserve the low cost of ordinary arithmetic.

## D4 · How much consistency can a solver promise?

**Constraint.** An arbitrary continuous event cannot have all its zeros identified from finitely many samples. State accuracy, root location inside a bracket, transversality and the ordinal identity of a crossing are separate questions.

**Proposal.** A request specifies a physical selection rule and search policy. The answer describes what was detected, including direction convention, horizon and any assumptions supporting the selection. A joint calculation should let a caller retain the same accepted solution for its value, event, variations and optional replay. If independent runs disagree on identity, surface the discrepancy to the comparing caller. A solver with insufficient evidence may only promise the kth *detected* crossing. Preserve useful prefixes and distinguish unsupported claims from solver breakdown.

Compare two policies on [P1](probes.md#P1). One retains a joint solve whenever actions are needed. The other fixes a reference state history and integrates variations against it. The latter needs separate control of variation and interpolation error. Neither strategy establishes a first physical return by itself. A specialized problem may supply a separation bound, a validated search or an independent count. Ask what the default `atEvent` map can promise without such evidence.

**Failure contract.** Distinguish invalid requests and programming errors, classified evaluation failures, unavailable operations, and incomplete numerical runs. A consumer decides what it can recover from. For example, backtracking may reject a domain trial, sampling may mark a known hole, and a solve may return its last accepted state. Unexpected callback exceptions should escape. A faster backend must preserve these distinctions. [P2](probes.md#P2) makes the consequences observable.

## D5 · What may be retained or overwritten?

**Constraint.** A saved calculation must still answer the question at its original inputs. Mutable captured state can invalidate that promise even if every output array is copied.

**Proposal.** Distinguish an owned result, a view into caller storage and scratch valid for a documented interval. State whether simultaneous or recursive use requires a new evaluator. Reject unsupported overlapping ranges at checked boundaries, including different subarrays of one buffer. A hot internal kernel may assume a precondition already checked by its caller. Failed writes to scratch may leave it unspecified. A published result must remain internally consistent.

A static definition can require that callbacks have stable captures. For a changing model, construct the definition from a snapshot or document a shorter lifetime. When retaining an evaluated path, distinguish velocities from the governing equation, stored velocities and derivatives of the numerical interpolant. For mutable geometry, decide explicitly which consumers borrow the latest revision and which retain a copy.

**Alternative.** Expose short-lived results tied to an evaluator revision and refuse stale reads. Compare this with copying for a long trajectory and a repeated mesh energy. Make [P3 and P5](probes.md#P3) impossible to misinterpret under either contract. Measure retained bytes as well as allocations per call.

## D6 · Which structure does an operation need?

**Constraint.** A differentiable immersion induces a metric from its first derivative and an ambient metric. A metric along a curve suffices for length. Transport needs a connection. A torsion-free metric connection can be derived with appropriate regularity. A geodesic can be specified by a spray. Curvature and Jacobi fields require more information in general.

**Proposal.** Allow authors to provide only the structure needed by the operation. Preserve the specialized [oriented surface frame](../../../kit/math/surface-geometry.ts) for unit-speed rays, transport and focusing. Offer a path to length without demanding curvature, a choice of initial speed for time-parametrized geodesics, and transport along a stationary interval without requiring invertible arc length. Keep indefinite signature, orientation and the choice of clock explicit where they matter. Avoid inventing a unique connection for a general space.

Likewise distinguish a linear action, its dual, a preconditioner, an exact solve and an approximate inverse. Support a stored matrix and a matrix-free operation where each is meaningful. Preserve input and output conventions, null modes, norms, scales and tolerance choices. Compare [continuation row selection](../../../kit/math/continuation/rows.ts) with [dense least squares](../../../kit/math/linear/qr.ts) before sharing numerical kernels. They have different obligations on dependent equations.

**Alternative.** Keep independent functions for each operation until two representations demand the same interface. Test on [A and C](studies.md). Resist representing every useful structure as a mandatory method on a space.

## D7 · What happens when an input changes?

**Constraint.** A state determined by current inputs can be recomputed on demand. A lift along a path depends on ordered data. Even coincident endpoints can conceal distinct histories.

**Proposal.** Implement the [batch and invalidation semantics](../parameters.md#batch-semantics) first for pure dependencies only. Allow shared independent inputs as well as convenient object-owned knobs. Publish a consistent revision, mark affected descendants stale, recompute demanded branches once and discard late completions by input generation. Keep previous good results visibly associated with their original inputs on failure. An active differentiation argument, an editable parameter and a construction-time constant are different roles.

Give state changes an explicit order, reset policy and replay boundary. A batch can coalesce display edits. It can only coalesce evolution when a documented equivalence justifies it. A worker may skip displaying intermediate results while still processing the required transitions. A stored path can itself be one immutable input to a pure calculation.

**Alternative.** Replay a pure function of the entire input history, optionally with checkpoints. Compare its cost, cancellation behavior and reproducibility with a mutable session on [B](studies.md#B) and adaptive remeshing. Choose the smallest common mechanism after the comparison.

## D8 · What connects a figure to the mathematics?

**Constraint.** A sample records a resolution. A triangulation supplies incidence. A discrete field has a support, interpolation convention and possibly a measure. Positions in the rendered picture can lose information about all three.

**Proposal.** Preserve topology, metric, realization, field location and source identity independently when relevant. A topology edit can move packed records and also require transfer between mathematical spaces. State the transfer policy, error and conserved quantities. A pick can retain a chart point, a trajectory and time, or a mesh revision, face and barycentric coordinates. When that identity ceases to exist, explicitly transfer or invalidate it. Never silently attach to a new occupant of an array slot.

Support a fast direct path from a regular surface to GPU attributes, and an explicit path from portable samples or discrete geometry to drawings. A path with gaps needs separate runs. Preserve intentional seams and report unresolved intervals where finite endpoint tests cannot rule out a pole. Allow plots and diagrams in SVG or Canvas alongside Three.js. Choose a GPU numerical evaluator only after checking the same mathematical quantity, precision, synchronization cost and readback requirements.

**Alternative.** Use one mesh representation everywhere. Test its memory and update cost on a deforming cut sheet, corner UV seams, intrinsic flips, linked chart strokes and a field that stays resident on the GPU. A common interchange format may suffice without a common execution layout.
