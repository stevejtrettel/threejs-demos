# Numerical methods a mathematician can inspect

[Design index](README.md) · [Mathematical language](language.md) · [Source checks](checks.md)

**Proposal.** A beautiful motion is weak evidence for a numerical method. Someone should be able to stop the motion, reproduce the computation in Node and ask how accurate a measurement is.

## Put the mathematical inputs first

The first implementation is available as [`new Dop853(system, options)` and `solve`](ode.md). The broader interfaces below remain proposals.

Keep the construction families from `math-lib`. Add explicit time and the ability to inspect one integration step from `choreographies`. The author chooses an equation and a method before choosing how to record a trajectory.

```ts
const method = rk4(field, { step: 1 / 240 })
const adaptive = dop853(system, { rtol: 1e-10, atol: 1e-12 })
const verlet = velocityVerlet(kinetic, potential, { step: 1 / 240 })
const midpoint = implicitMidpoint(H, { step: 1 / 240, solveTolerance: 1e-12 })
```

These are proposed spellings and example settings. No one set of tolerances works for every system. Distinguish absolute from relative error and allow component scales. A variable representing an angle and another representing an astronomical distance rarely warrant the same absolute tolerance.

| Input | Know before choosing |
| --- | --- |
| Autonomous vector field | Can be evaluated as $f(y)$ and adapted to $f(t,y)$ by ignoring time |
| Time-dependent system | Pass stage times explicitly, including during dense interpolation and event evaluation |
| Separable Hamiltonian | Supply compatible kinetic and potential pieces for the splitting being used |
| General Hamiltonian | Supply the symplectic structure and $H$. An implicit step may fail to converge |
| Second-order geometry | Encode a point and tangent vector in a chart. The connection supplies the acceleration |

The metric of a coupled linkage may depend on configuration. A kinetic energy involving that mass matrix generally cannot be split into a function of momentum alone and a potential. Keep the fast Verlet recipe specific to inputs it supports.

### Three questions to ask of one method

```ts
const end = flow(method, initial, { from: 0, to: 10 })
const run = solve(method, initial, { from: 0, to: 10, sampleAt: times })
const cursor = method.start(initial, { time: 0, direction: 1 })
```

- `flow` retains the final state and diagnostics. `solve` retains the requested samples and events. Both are conveniences over a cursor. The initial value is borrowed for the call and copied into the run.
- A cursor owns working buffers. Its current state is a borrowed view. `step(limit)` tries to publish one accepted step toward the limit and returns a status. A failed attempt leaves the last accepted time and state intact. Record right-hand-side calls, accepted and rejected attempts, and the last available error estimate.
- Make capabilities visible. Only a cursor with dense output offers interpolation within the last accepted step. Arbitrary-time evaluation of a retained solution needs stored interpolants, an explicit interpolation rule or a replay policy. A polyline sampled for drawing does not silently become the numerical solution.
- Fixed-step methods may take a shortened terminal step when explicitly requested. Keep constant-step geometric runs on their integration lattice by default. A request for a frame between steps must leave subsequent steps unchanged. Refuse an unsupported sampling policy before running.

This reconciles a real difference. `math-lib`’s `Integrator.step(state, dt)` mutates caller storage and `integrate` saves every step. The `choreographies` stepper owns its state, decides when it has made progress and can interpolate. Preserve fixed-step methods as kernels and wrap them in sessions where needed. A pure equation can be shared. Two simultaneous runs need separate mutable workspaces.

## Time, stops and events

A measured event belongs to the continuous trajectory approximation. Detect it before decimation for the display.

1. Accept a step and record its interval in the direction of travel. Look for crossings on that interval, excluding the entry endpoint and including the exit. Count a starting zero separately only when requested.
2. Evaluate the event on dense output when available. Report physical time, an owned state, direction along travel and the event name. A backward run returns events in traversal order. Record the sign convention in saved results.
3. A sign change at the endpoints brackets at least one root for a continuous event. Same-sign endpoints can hide several. Endpoint slopes can help find a pair. Tangencies, discontinuities and arbitrarily oscillatory functions require additional hypotheses or a different detector. Expose the detector used.
4. A terminal event truncates the reported solution at the event. Store the terminal reason. A boundary exit, a requested finish and a solver failure are distinct outcomes.

**A case to port first.** For $y'=0$ take one step from 1 to 0 with $g(t)=(t-1/4)(t-3/4)$. The answer is $3/4$ then $1/4$, with directions $-1,+1$. The [same input gave different answers](checks.md#backward-events) in two of the current projects. Keep it as a regression test alongside a harmonic oscillator and a root exactly at a step endpoint.

**A case to keep separate.** In `choreographies/src/regularize/physical-time.ts` a regularized trajectory advances an internal parameter $s$. At a collision $dt/ds$ can vanish. Locating a requested physical time by dividing by that rate is unreliable. Let that method own its time conversion. The animation loop requests a physical time and receives a state or an explicit failure. It never solves the conversion itself.

## How a field gets a derivative

| Situation | Policy |
| --- | --- |
| Supplied analytic derivative | Use it and verify against an independent formula or a step study at representative points |
| Composition with known derivatives | Apply the chain rule and preserve which ingredients are numerical |
| Smooth interior point | Offer centered differences with a scale-aware step per coordinate. Record the actual steps |
| Endpoint or periodic seam | Use a supported one-sided stencil or wrap through the declared identification. Never evaluate through an unrelated cut |
| Singular chart, invalid point, failed projection | Return a classified failure with the offending point. An alternate chart can retry it |
| Derivative of a numerical solution | Prefer its governing equation when valid. Differentiating a display spline answers a different question |

Use a signed boundary function where possible. For a positive-side chart convention, `valid(p) > 0` means inside. For a cutter the retained region is `field(p) <= level`. Keep these names distinct. Require a finite result before packing GPU data. Record where a fallback was used. An imprecise curvature estimate may be worth plotting if the reader knows its provenance.

## What the numbers mean

Attach diagnostics to a computation or sampled field, outside the scalar loop. Keep the values usable as ordinary numbers. A trace should say which inputs, method, tolerance, derivative source and termination produced it. A plot of a field should name the quantity, basis when relevant, units, range and treatment of invalid samples.

- **Formula.** An analytic expression is known. Its floating-point evaluation still rounds.
- **Estimate.** Report a residual, step estimate, refinement difference or independently measured error, labeled by kind. A small residual alone need not imply a nearby root.
- **Enclosure.** Require arithmetic and hypotheses that support inclusion. [Interval.ts](../../src/math/interval/Interval.ts) explicitly uses ordinary rounding. The [Krawczyk visualizer](../../src/math/certify/krawczyk.ts) is excellent teaching material. A successful floating-point picture cannot establish a publication-grade certificate.

## What qualifies a port

| Problem | Independent check | Failure worth catching |
| --- | --- | --- |
| $f(u,v)=u+v$ in a scaled flat metric | Verify $g(\nabla f,w)=df(w)$ on a basis | Confusing partials with gradient |
| Sphere of radius 2 | $K=1/4$, outward $H=-1/2$, geodesic circle of radius $\pi/2$ about the north pole has height $\sqrt2$ | Reversed orientation or a spurious principal direction at an umbilic |
| [Saddle geodesic](language.md#a-check-someone-could-do-at-the-blackboard) | Verify diagonal symmetry and the arc length as a function of time, then change the initial direction | Tracing the correct locus at the wrong speed |
| Smooth finite-time RK4 run | Compare endpoint errors for $h,h/2,h/4$ against an exact solution. Expect ratios near 16 in the asymptotic regime | An order regression hidden by a single generous tolerance |
| Hamiltonian trajectory | Compare several step sizes, the relevant conserved quantities and reversibility when applicable | Exchanging $p$ and velocity in nontrivial coordinates |
| Chaotic orbit | Compare a well-resolved interval or stable event classification, with an independent higher-precision reference for sensitive claims | Mistaking exact agreement with a saved movie for correctness |

Follow `choreographies/docs/decisions/2026-12-02-verification-standard.md`. Record how each bound was selected. Include a deliberately wrong case that the check detects. A saved output is a useful regression fixture. Mark it as such.

**First implementation.** Use the analytic saddle, one boundary-aware numerical derivative, one geodesic and an event in both time directions. Carry over the existing method tests before optimizing. Defer the choice of a universal solver registry. The methods already have different mathematical requirements.
