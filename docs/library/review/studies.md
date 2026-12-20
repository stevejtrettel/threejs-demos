# Three studies that can reject the architecture

[Plan](README.md) · [Decisions](decisions.md) · [Existing mathematical inventory](../studies.md)

These are proposed acceptance studies. Several constituent calculations already run. The work is to connect them through public imports and see where the design fails. Start with the first experiment in each section. The extensions earn their place when the smaller problem leaves a decision open.

For each, keep a short mathematical source, a script with independent checks, a drawing with a replaceable host, a failed or ambiguous case, and a table of work done after edits. Record inputs, scale, method, precision and version. Justify tolerances with conditioning, exact answers or a refinement study. Preserve an intentionally wrong comparison to show that the check discriminates.

<a id="A"></a>
## A · Is the same curve still a geodesic?

[Working study and measurements](../saddle-geodesic.md) · [Public API regression tests](../../../test/kit/saddle-geodesic.test.mjs)

**First experiment.** On $X(u,v)=(u,v,uv)$, compare the chart diagonal and the geodesic from the origin with initial velocity $(1,1)$. Draw both on a plane and on the saddle. Their parameterizations disagree. Compare at equal arc length, then change velocity to $(1,2)$, then keep the drawing and change the metric to the flat one.

* Check symmetry and [the exact clock](../language.md#a-check-someone-could-do-at-the-blackboard) $s(u(t))=\sqrt2 t$. For the altered velocity check $(v-2u)/t^3\to2$. Verify the range where the signal is larger than numerical error. An implementation returning a straight coordinate line fails.
* Compare ordinary value-only authoring, supplied derivatives and [the formula adapter](../../../kit/math/functions/surface.ts). A missing derivative must remain visible. Test equal-sized incompatible coordinate conventions before solving.
* Compare the [unit-speed frame formulation](../../../kit/math/geodesics.ts) with an independently parametrized solution. Test a stationary interval for length and transport separately from inverse arc length. Report which domains must cover intermediate solver stages.

**Edit experiment.** [Working study and measurements](../associate-geodesic.md) · [Regression tests](../../../test/kit/associate-geodesic.test.mjs)

Use the [associate family](../first-study.md) with its independent analytic metric on a fixed cut. Choose initial data in chart coordinates and a common interior interval. Start with both views current. Count actual calls, uploads and buffer replacements.

| Edit | Required work | Work that should stay at zero |
| --- | --- | --- |
| Bend angle | Update immersion, lifted curve and drawing | Intrinsic solves |
| Initial chart velocity | One solve shared across both views | Sheet sampling |
| Both in one batch | First read reflects both edits | Solves at intermediate inputs |
| Palette | Update appearance | Position writes and solves |
| Probe position | Evaluate the requested point and normal | Global resampling |
| Sampling resolution | Rebuild affected samples and buffers | Mathematical solves |

Repeat with a change that genuinely alters the induced metric. An implementation that always suppresses solves must fail. Preserve an earlier curve and verify it after a later edit. If an implementation uses the immersion to derive the metric, recomputation is legitimate unless invariance is separately supplied.

**Extension.** On the [Clifford torus](../core/README.md), compare $E=1/2$ upstairs with $3\pm2\sqrt2$ in the stereographic picture. Move the projection while retaining the intrinsic path. Test winding, chart cuts and unwrapped coordinates. Then change to an oblique [marked lattice](../torus-lattice.md). Check joined incidence independently of duplicated render vertices.

<a id="B"></a>
## B · Which return did we differentiate?

[Working studies and measurements](../shooting.md) · [Flow regressions](../../../test/kit/flow.test.mjs) · [Analytic comparisons](../../../experiments/math/flows/examples.test.mjs)

**First experiment.** Use [Kepler at the fifth apocenter](../../../experiments/math/flows/examples.test.mjs) and [the moving endpoint diagram](../../../demos/moving-apocenter/main.ts). For unit gravitational parameter, initial position $(1,0)$ and velocity $(0,s)$ with $1<s<\sqrt2$, put $a=(2-s^2)^{-1}$. Check $T=9\pi a^{3/2}$ and $T'=27\pi s a^{5/2}$.

For a section $g(t,y)=0$ and a fixed-time variation $w$, with no direct parameter term in $g$, compare

$$
\delta T=-\frac{g_y w}{g_t+g_y f},\qquad
\delta y=w+f\,\delta T.
$$

Check the differentiated section equation, fresh perturbed solves and cancellation of the vertical variation at the moving endpoint. Track the selected crossing while varying event resolution separately from ODE tolerance. Include [P1](probes.md#P1), a shortened horizon, a near-grazing event and reverse traversal. A nonzero slope alone cannot identify an ordinal crossing.

**Shooting experiment.** Solve the [Van der Pol fixed point](../shooting.md). Compare the transverse multiplier with the exponential of integrated divergence and independently replay the orbit at tighter settings. Retain the accepted shot for observation. Count separate integrations, rejected trials, state dimension and retained bytes. Test whether asking for one directional variation requires forming every column.

**History experiment.** Continue a root of $z^2=w$ around zero. Collapsing the loop to its endpoint loses a sign. Reverse the path and check recovery. Then compare the two orders of [cubic generator loops](../complex-monodromy.md). At the shared endpoint the selected roots differ even though their first derivatives agree. Save and restore enough information to distinguish them. Force an incomplete transport, then verify that the interface offers a usable prefix and declines to assert a final permutation.

**Extension.** Continue the [Hénon–Heiles family](../../../demos/periodic-orbits/model.ts). Separate the energy column from the fixed-energy return matrix. Challenge single shooting with [multiple shooting](../../../experiments/math/surface-curves/multiple.ts). Use regularized three-body replay to test the distinction between physical time and internal clocks.

<a id="C"></a>
## C · Which field did the solver return?

[Square-grid study and measurements](../field-sensor.md) · [Public API regressions](../../../test/kit/field-sensor.test.mjs) · [Shared solver checks](../../../test/kit/laplacian.test.mjs)

**First experiment.** On the unit square with zero Dirichlet data solve $-\nabla\cdot(\kappa\nabla u)=f$ for positive conductivity. For $\kappa=1$, take $u=\sin(\pi x)\sin(\pi y)$ and $f=2\pi^2u$. Compare the sampled continuum solution with the numerical solution. Separately manufacture a discrete right-hand side from a known coefficient vector to isolate solver error.

* Compare the [grid operator](../../../demos/laplacian/grid.ts), an iterative method and the [sine inverse](../../../demos/laplacian/sine.ts) where applicable. Report the true residual, observable error and refinement trend separately.
* Vary material, load and probe independently. For $A u=b$, check $A\delta u=\delta b-(\delta A)u$. For a fixed sensor $c$, solve $A^T\lambda=c$ and compare $\lambda^T(\delta b-(\delta A)u)$ against both forward variation and fresh solves. Include the $h^2$ source scaling in the [existing discretization](../../../experiments/math/operators/elliptic.ts).
* Move the probe as well. Compare the field variation and the spatial differential contribution. At an interpolation edge preserve the value while reporting the ambiguity of the normal derivative.
* Ten thousand observations of one solved field should require one base solve. Record setup, subsequent solve and measurement separately. Changing only the right-hand side can reuse the prepared operator. Changing coefficients requires refreshing numerical data. Changing the mask can invalidate indexing and symbolic structure.

**Second representation.** On a closed triangulated sphere, use heat diffusion with a specified mass matrix and the same field observation and linear action concepts. Check constants and the mass integral. Compare against decay of a coordinate function on the smooth unit sphere, $e^{-2t}x$, refining time and space independently. A closed Poisson problem also requires a compatibility condition and a gauge.

**Edit experiment.** On a [changing mesh](../half-edge.md#adaptive-remeshing), compare interpolation and conservative transfer. Preserve or explicitly invalidate a selected face and its barycentric coordinates. Measure field error, mass, triangle quality and transfer cost separately. Better triangles can carry a worse approximation. Reject a same-sized field from an unrelated discretization.

**Extension.** Split a repeated [drum eigenvalue](../spectrum.md). Change the basis within the cluster and compare the mass-orthogonal projector, the predicted splitting and the measured subspace. Separate residual accuracy from evidence that the requested low modes were found.

## Shared release exercise

Give a fresh author one study with only public imports and its guide. Ask for a mathematical substitution, a changed view and an independent check. Record required lookups, annotations, conversions, private imports and failure messages. Preserve the small version beside the optimized one.

For presentation, run a static frame and a moving example. Check a late worker completion after an edit, cancellation during export, two independent instances, resizing and repeated teardown. Compare CPU and GPU results on identical inputs where both are available. Record storage and accumulation precision, synchronization and transfer time separately from drawing. A successful build cannot establish visual or numerical agreement.

For reproduction, save the mathematical definition or source identifier, input data, selected branch or history, discretization, method, tolerances, precision, seed and relevant versions. Separately save projection, samples, camera, palette, timeline and capture settings. Reconstruct one measurement before comparing images. State what kind of agreement is expected on a different device.
