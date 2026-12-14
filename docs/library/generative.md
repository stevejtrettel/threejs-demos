# Generative mathematics

[Equation-solving sequence](equations.md) · Implicit geometry, inverse rays and continuation

[Design index](README.md) · [Numerical methods](numerics.md) · [Geometry](geometry.md) · [Build sequence](roadmap.md)

**Proposal for discussion.** Start with one question an author might ask. Can I move an initial condition through a close encounter, see the path change, follow a particular event and export the same moment at high resolution? What should the library take responsibility for along the way?

The [light cone](light-cone.md) already separates accuracy along a ray from spacing between rays. Three-body dynamics gives us a second case where we need to make several independent choices.

## Four independent decisions about resolution

| Decision | Example in a three-body study | What to check |
| --- | --- | --- |
| How accurately do we solve one initial condition? | Choose coordinates, time variable, integration method and tolerances. | Compare physical states and event times under tighter tolerances and a second formulation. |
| Where do we need another initial condition? | Refine a family of releases near a change in which body escapes. | Repeat with offset seeds. Keep undecided cases visible when the observation time runs out. |
| How much geometry draws one solution well? | Add trail vertices near tight turns. Pin the exact samples designated by the event finder. | Halve the allowed chord error in the final camera. Verify that all pinned events survive. |
| Which instants should the viewer see? | Play physical time, slow down at a close pass, or make a still at the third syzygy. | Seek to the same physical instant from either direction at different frame rates. Compare all linked views. |

One quality slider could eventually choose presets for these decisions. Keep the four controls independently accessible. For example, a large print may need denser line work with exactly the same initial conditions and trajectories.

## Study 1 · A close encounter

**Working study.** [Free fall](pythagorean.md) implements the main view, pair lens, slow motion and recording. The diagnostic view remains a design idea.

Start three bodies from rest at the corners of a 3–4–5 triangle. Show the whole motion and a small view moving with the closest pair. Let the viewer drag through closest approach. In a diagnostic view, show the active pair, the physical clock and the accepted integration steps. Keep the physical clock visible during slow motion.

### What to bring over

The TypeScript implementation in `choreographies@c93885a` has three useful ways to compute the same motion. Plain Cartesian DOP853 is a comparison. Switching Levi-Civita regularization treats an isolated close pair. The Lemaître formulation regularizes all three binary collisions together and gives us an independent choice of coordinates for cross-checks. Neither regularization resolves a triple collision.

In `src/regularize/switching.ts` the chosen pair is determined by

$$\rho_{ij}=\frac{r_{ij}}{\min(r_{ik},r_{jk})}.$$

Enter the close-pair chart below 0.1 and leave above 0.2. The separation of the thresholds prevents rapid switching. The decision depends on relative distances, so a small nearly equilateral triangle stays Cartesian. Reconsider the chart after each accepted step. Retain the previous chart long enough to evaluate events inside that step.

For the active pair, `levi-civita-pair.ts` writes the planar relative position as $q=z^2$ and advances a clock with $dt/ds=|z|^2$. The third body's influence remains in the equations. The integrator already in [the kit](../../kit/math/integrate/dop853.ts) is an eighth-order adaptive DOP853 with dense output. Compare the two implementations before choosing any optimizations.

**The reusable piece is the ability to ask for a solution at physical time.** A solver may internally change coordinates, dimension and clock. Locating a time inside a regularized step requires solving $t(s)=t_\ast$. In `physical-time.ts` a bracket protects Newton iteration when the clock rate goes to zero. The same distinction arises when asking for a point by arc length. Keep the time conversion with the solution. A drawing should have no knowledge of Levi-Civita coordinates.

Keep the Newtonian force law, the pair criterion and energy constraint in the three-body module. At an exact binary collision a position can be meaningful while Cartesian velocity is singular. Let a position query succeed independently of a velocity query. Make the convention for continuing through collision explicit. Never interpolate a finite velocity across the singularity for an arrow or readout.

### A baseline we can reproduce

Measured with Node 26.13.1, masses $(3,4,5)$, initial positions $(1,3),(-2,-1),(1,-1)$, all velocities zero. Use absolute and relative tolerances $10^{-13}$, land at $t=10$, then continue to $20$. The last column is $|E(20)-E(0)|$.

| Method | Accepted steps to 10 | Total to 20 | Chart switches | Final energy drift |
| --- | ---: | ---: | ---: | ---: |
| Cartesian DOP853, both current kit and choreography versions | 905 | 1,754 | 0 | $1.23\times10^{-8}$ |
| Switching DOP853 in `choreographies` | 433 | 834 | 18 | $3.53\times10^{-11}$ |

These observations apply to this run. Step counts omit the cost of changing coordinates and inverting the clock. Small energy drift alone cannot establish trajectory accuracy. Compare against `test/switching.test.ts` for the initial data and forward and backward collision tests. Add independent checks of closest separation, its time, moving center of mass and sensitivity to switch thresholds. Compare states away from collisions in physical coordinates. Measure wall time separately.

**Retention experiment.** [One motion, many pictures](trajectory/README.md) compares interpolation choices and proposes keeping native dense steps for short motions. Compare long recordings with sparse checkpoints and a sampled trail before choosing a policy for long runs. Record memory, seek latency and physical error.

## Study 2 · From one orbit to a family

Show a figure-eight choreography beside its shape sphere. Each collinear configuration crosses the equator. Mark which body is in the middle. Clicking any crossing should take both views to that instant. Place the six crossings of one period on the timeline, counting the shared endpoint once.

1. **Events.** Locate a zero of signed area on the continuous step approximation. Give the event a time, direction, state and identity. Check two crossings inside a single step, a crossing exactly at a step boundary and reverse time. A grazing contact needs a separate detection policy. See the [backward events experiment](checks.md#backward-events).
2. **Return maps.** Let the next crossing define a map. In the coordinates of `choreographies/src/sections/figure-eight.ts` the sixth return fixes the reference figure eight. Perturb the initial condition and draw its successive returns. A failure to return by a deadline is a useful result.
3. **Inverse problems.** Ask which initial conditions produce a closed orbit. For a second example, `src/refine/brake-orbit.ts` searches for another instant of rest, so time reversal completes the orbit. Verify closure in the original state variables and report the residual and period. A rank-deficient symmetric case needs its own treatment.
4. **Continuation.** Follow one solution as a mass varies. Use the previous solution to predict the next and correct it numerically. Try a fold where using the mass itself as parameter breaks down. Decide how to identify a branch and when to offer continuation by arc length in solution space.

The proposed common operations are locating an event, composing a return map, solving a residual equation and following a branch. Each should earn its place in another example. A geodesic returning to a section or connecting two selected points would exercise all four.

## Study 3 · A geodesic board

Release a fan from a draggable point. Compare a plane, a round sphere and a variable-curvature surface. Show individual geodesics, a moving front at common distance and the separation of nearby rays. This is a second test for ideas from the light cone.

- **Differentiate a family.** Compare adjacent solutions with a variational equation. On a sphere of radius $R$, a unit-speed fan differentiated with respect to launch angle gives a Jacobi field with magnitude $R|\sin(s/R)|$. Check the first positive zero at $\pi R$ and the plane's linear growth. A small gap between rays near focus can coexist with a decisive change in orientation.
- **Change charts.** Trace through a coordinate pole and a periodic seam. Compare in the ambient space against a known great circle. A failed chart, a true boundary and a conjugate point should have different consequences for the drawing.
- **Preserve the source of a point.** A click where paths overlap must be able to select a particular launch direction and distance. Store those coordinates through subdivision, clipping and drawing. Verify that the selected ray survives a change in resolution.
- **Decide when to connect.** Two neighboring launches may reach different boundaries, or meet at a genuine focus and then separate. Use one example of each. A gap score decides where to investigate further. The mathematical model decides whether to join, split, stop or leave the result unresolved.

## Questions that span all three pictures

| Question | Experiment before designing an API |
| --- | --- |
| Can a generative piece keep its identity while refining? | Assign color and random variation from a stable seed and source coordinates. Double the budget and reverse worker completion order. Existing members should retain their choices. Keep a selected parameter even when it falls between new samples. |
| Can fine detail appear without flicker? | Compare a fixed mesh over a short motion, adaptive subdivision with separate split and merge thresholds, and a coarse preview followed by refinement. Check for popping, cracks, sliding grids and stale results after a drag. |
| Can we refine a two-dimensional domain? | Explore a plane of three-body initial conditions. Compare center and edge probes with corner-only tests on a known narrow island. Check shared edges on adjacent cells of different depths. A finite search can miss islands. Preserve a map of unresolved cells. |
| Can an author trust what a color means? | Color a trajectory by speed, distance or a signed residual. Use the same value in the legend, probe and export. Compare fixed scales across frames and both themes. Provide an unlit quantitative view where lighting would obscure the reading. |
| Can a still be regenerated? | Save the equations' revision, inputs, seed, method, tolerances, time, camera and appearance. Recreate the same selected event in a fresh process. Test appearance edits for zero new integrations. |

## Equation-solving study · How many rays reach a point?

Revisit the local December 12 project `~/Documents/Codex/2026-12-12/t/outputs/anatomy-of-a-caustic` at `ba35627`. Use the experiments as independent benchmarks. Start with `docs/survey.md`, `docs/continuation.md` and `docs/connections.md`.

For a smooth landing map F from a mirror patch to a screen, link the launch grid, its critical curve det DF = 0, the image of that curve and the preimages of a draggable screen point. Track the sign of each regular Jacobian. At an ordinary fold, a pair of opposite signs appears or disappears. Keep the computed geometry independent of the brightness estimate.

Compare three questions. Can Newton recover one path? Can pseudo-arclength continuation follow a connected family through a fold? Can a subdivision search account for disconnected components and explicitly mark unresolved cells? The source project's hidden-loop experiment reports six paths, only five recovered from 64 deterministic starts. Reproduce the comparison with a fresh implementation before using it as a regression check.

## Suggested order

First settle what an author can ask of one trajectory. Use Burrau for close encounters and the figure eight for events. Next use the geodesic board to see which operations transfer to a different geometry. Then return to orbit families for inverse problems, continuation and adaptive sampling of a two-dimensional parameter space.

Leave the API names, the caching strategy and any general chart framework open until these examples expose the costs. Keep each new implementation and its fixtures inside this repository. The sibling projects remain comparison sources.
