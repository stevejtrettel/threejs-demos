# PDE studies

These studies keep their solvers local to the demos. GPU fields use Three.js WebGPU. The drum and one-dimensional comparisons use Canvas 2D. CPU tests run separately in Node.

## Heat flow

Open [Heat flow](../../demos/heat/main.ts) at `/demos/heat/`. Choose **Edge**, then **Heat** for a map. Replay with each boundary. Cold sides drain heat. Insulation preserves total heat, as does the periodic square where heat reappears on the opposite side. Use Heat or Cool to paint, even while paused. Surface displays the same field as height. Only switching from GPU to CPU requires reading the field back during an interactive session.

The [CPU calculation](../../demos/heat/model.ts) and [TSL passes](../../demos/heat/gpu.ts) use the same cell-centered five-point stencil on a unit square. Let $h=1/160$, $S$ denote the sum of the four adjacent samples, and $r=κΔt/h^2$. A missing neighbor across a face takes the center value for insulation, its negative for a zero-temperature face or the opposite sample for periodicity.

- Forward Euler computes $u+r(S-4u)$ with $κ=0.0015$ and $Δt=1/256$. Here $r=0.15$. Even a corner with two negative ghost samples has nonnegative center weight $1-6r$. Pairs of steps return the result to the buffer used for drawing.
- Backward Euler sets $Δt=1/32$ and $r=1.2$. The unknown field $v$ satisfies $(1+4r)v=u+rS(v)$. Freeze $u$, start at $v_0=u$, and make 64 simultaneous updates $v_{j+1}=(u+rS(v_j))/(1+4r)$. The difference between iterates contracts in maximum norm by at most $4r/(1+4r)$. This fixed iteration budget is approximate. The larger timestep is useful for learning stability and carries temporal error and a substantial iteration cost.

Choose **Mode** for a separable test on insulated or periodic sides. The initial departure from ½ is $½\cos(4πx)\cos(4πy)$. The exact continuum amplitude decays by $\exp(-32π^2κt)$. [Node tests](../../test/kit/heat.test.mjs) check this solution, the discrete amplification factor, heat balance and the backward Euler residual. [WebGPU checks](../../test/kit/heat.html) compare all cells after painting, 192 explicit steps and one implicit solve for each boundary.

## Walk on Spheres

Open [Walk on Spheres](../../demos/walk-on-spheres/main.ts) at `/demos/walk-on-spheres/`. In the plane the spheres are circles. Click the ring to start a walk. The field is the harmonic measure of the inner boundary. The mean value property lets a walk jump uniformly to the circumference of the largest disk centered at its current point. Average the terminal boundary values to estimate the solution to the Dirichlet problem.

The [CPU probe](../../demos/walk-on-spheres/model.ts) averages 4,096 walks at the requested location. The [GPU](../../demos/walk-on-spheres/gpu.ts) accumulates up to 512 walks at each of 256 × 256 locations with a counter per location, sample and jump. The grid samples the picture. The walks take continuous positions and use exact distances to circles. Both implementations stop within 0.0005 of the nearest wall or after 128 jumps. Assigning the nearer wall then introduces a small bias. The Error view includes interpolation error between samples.

The map $w=(z-a)/(1-az)$ sends the two circles to $|w|=1$ and $|w|=0.36$. The exact solution is $\log|w|/\log(0.36)$. [Node checks](../../test/kit/walk-on-spheres.test.mjs) exercise the geometry and hitting probabilities. [WebGPU checks](../../test/kit/walk-on-spheres.html) measure RMS error and bias on concentric and eccentric domains at 8 and 128 samples.

## Classical waves

Open [Wave lab](../../demos/waves/main.ts) at `/demos/waves/`. The first view shows 600 simulated steps of a driven double slit. Replay starts from rest. Compare Single and Double in Intensity, then switch to Pulse and compare fixed and absorbing edges. Click a flat view to add an initially stationary bump. Rotate the surface to see the signed displacement.

The [CPU](../../demos/waves/model.ts) and [GPU](../../demos/waves/gpu.ts) solvers use centered differences in time for a scalar wave. Each site retains the current and previous displacement. In the visible domain with Courant number $C=cΔt/h=0.65$, undivided Laplacian $L$ and source increment $F$, the update is

$$ u^{n+1} = 2u^n - u^{n-1} + C^2 L u^n + F^n. $$

The five-point stencil has axial weights 1 and center −4. The older WaveEqn-DoubleSlit nine-point stencil uses axial weights ½, diagonals ¼ and center −3. The slit barrier always has zero displacement. Fixed edges pin the visible perimeter to zero. Absorbing edges extend the 320 × 240 view with 32 hidden cells on each side.

The exterior uses a discretization of the two-dimensional second-order perfectly matched layer in [Grote and Sim](https://arxiv.org/abs/1001.0319). Dimensionless damping coefficients $s_x,s_y$ rise cubically from zero to 0.65 in the two directions. The update adds the divergence of two auxiliary face fluxes to $L$, replaces the center coefficient 2 by $2-s_xs_y$, multiplies the previous value by $1-g$ and divides the result by $1+g$, with $g=(s_x+s_y)/2$. Each face integrates its auxiliary equation by the trapezoidal rule. The flux history travels with the field during CPU/GPU switches. Switching the boundary setting discards exterior history. A finite, discretized layer can still reflect, especially for grazing waves. The line source is additive, with a smooth startup ramp. Wavelength is nominal because discrete propagation is dispersive.

[Drawing](../../demos/waves/drawing.ts) reads the same state for the signed field, height plot and intensity. Intensity uses an exponential moving average of squared displacement with weight 0.016 per step. The plotted brightness is nonlinear. It is a proxy for monochromatic intensity and lacks directional energy flux information.

[Node tests](../../test/kit/waves.test.mjs) check discrete standing-wave frequencies, echoes from each edge against a centered pulse over 230 steps, slit symmetry and transmission. [WebGPU checks](../../test/kit/waves.html) compare all state components after 400 steps on both stencils with and without the exterior layer.

## Quantum waves

Open [Quantum waves](../../demos/schrodinger/main.ts) at `/demos/schrodinger/`. The **Slits** experiment opens 380 steps into a run. Replay launches the packet from the left. **Free** isolates dispersion and **Tunnel** uses a width-one rectangular barrier. The displayed energy is the kinetic energy of the central momentum. A finite packet has a momentum distribution, so transmission below the nominal threshold can include an above-barrier component.

The [model](../../demos/schrodinger/model.ts) solves $i∂_tψ=-Δψ/2+Vψ$ with $ℏ=m=1$. The periodic square has side 128, spacing 0.5 and timestep 0.1. The two halves of the potential kick use $\exp[-(iV+W)Δt/2]$. Absorbing edges use the Manolopoulos complex potential profile from the sibling quantum lab with width 12 and design parameter 0.2. The displayed field crops these margins in both modes. There is no renormalization after launch.

- [FFT](../../demos/schrodinger/gpu.ts) uses a radix-two Stockham transform in workgroup memory. Each row and column has its own group of 128 threads. The two forward transforms apply the separable factors $\exp(-ik_j^2Δt/2)$ and the inverse transforms each divide by 256.
- Stencil splits the five-point kinetic operator into disjoint pairs along each axis. For a pair, preserve the sum and rotate the complex difference by $-Δt/h^2$. Half an even step, a full odd step and half an even step yield a symmetric approximation. This preserves probability in exact arithmetic without absorption. CPU and GPU implement this same scheme. Solver switches preserve the current complex field and exposure. Replay from identical starting conditions to compare dispersion.

The [drawing](../../demos/schrodinger/drawing.ts) uses hue for phase and amplitude for surface height. The screen integrates $|ψ|^2$ over time at $x=24.25$. It is a passive exposure measurement, distinct from a current or a single-particle detector. The GPU returns only the screen profile during ordinary playback.

[Node tests](../../test/kit/schrodinger.test.mjs) check group velocity, norm and barrier transmission. [GPU tests](../../test/kit/schrodinger.html) check analytic free spreading, CPU agreement, screen accumulation, packet exit and the double-slit central maximum and first minimum.

### Schrödinger references

The older ComputeMaterial projects WaveEqn-DoubleSlit, schrodinger-double-slit and schrodinger3DPlot-doubleslit contain a nine-point Laplacian and examples of alternating real and imaginary updates. The sibling claudeslop/quantum lab includes a staggered finite-difference solver, split-operator propagation, a complex absorbing potential and a double-slit screen integrating probability current. A useful future comparison would track reflected, transmitted and absorbed probability. A cold heat boundary and a wave absorber have different mathematical roles.

## Gray–Scott · /demos/gray-scott/

The two concentrations share a periodic 256² vec2 buffer. A pair of forward Euler passes always returns ownership to the same buffer for painting and display. The nine-point Laplacian uses axial weight 4/6 and diagonal weight 1/6. Switch to relief to inspect the same evolving state. Presets include 1,200 steps of growth. The browser check at /test/kit/gray-scott.html compares all three recipes against CPU steps before checking the mature patterns.

## Pressure projection · /demos/pressure-flow/

Velocity lives on the positive faces of a periodic MAC grid. Each pass has one job (transport, viscosity, divergence, pressure iterations, gradient subtraction, tracer advection). Pressure is warm-started. The remainders shown in the demo are measured from GPU buffers every twelve steps. This is an approximate projection with dissipative semi-Lagrangian transport. Tracers are passive and run even while hidden. The browser check compares 2, 32 and 100 iterations after an identical impulse.

## Intrinsic fields · /demos/torus-pde/

The periodic grid has 256 × 96 unique sites. Both display meshes duplicate seam vertices but read the same storage entries. Four coefficients per latitude suffice for a conservative Laplace–Beltrami stencil. The flat comparison holds the longitudinal scale factor constant. Heat uses area-weighted conservation as its invariant. Check all six combinations in /test/kit/torus-pde.html.

## Dirichlet drums · /demos/drum-modes/

Cut or fill a 56² mask. A worker compacts active sites, factors a banded positive definite matrix, then finds up to twelve modes by oversampled inverse iteration and a Rayleigh–Ritz rotation. The residual measures the discrete eigenproblem. Curved edges have staircase error and near-degenerate pairs may rotate. Strike uses a truncated modal expansion. Sand visualizes nodal proximity, with no grain dynamics. Tests cover the square spectrum, holes, orthogonality and tiny masks.

## Absorbing layers · /demos/absorbing-layers/

This is a separate split-pressure experiment for a single transverse Fourier mode. It exposes the layer hidden in a normal wave demo. The wave study uses auxiliary fluxes in two dimensions. Here, pressure and velocity are staggered, and matching the normal damping rates implements the stretch. An extended reference run separates numerical spreading from reflection. The measurement is a peak amplitude ratio over a finite time window at one probe. Zero damping must recover the wall.

### Complex absorbing potential comparison

Select Quantum in the absorber study to compare a step and a graded imaginary potential with a fixed wall. Both use the same maximum strength. The ramp power in the mathematics panel controls both experiments. A Crank–Nicolson midpoint solve reuses complex tridiagonal pivots. The probe records the modulus of the difference from a reference packet on an extended grid. This is an amplitude measurement. A probability budget would need integration of density or flux.

## Numerical methods · /demos/numerical-methods/

Each grid is evaluated at the same physical time. Heat uses forward Euler and a direct tridiagonal backward Euler solve. The periodic comparisons sum the same fifteen Fourier modes with different phase laws. The wave study uses the leapfrog dispersion relation and the quantum study isolates spatial discretization by evolving both Hamiltonians exactly in time. The refinement panel estimates order from the two finest grids for the gold curve. Plotted RMS errors saturate outside 10⁻⁶ to 1. The tests check the linear system, unstable forward stepping and measured convergence.

## What the studies share

The controls and plot primitives live in [studies](../../demos/_shared/studies/). These are the boundaries worth testing before moving mathematical code into the library.

| Question | Example to keep working | Check |
| --- | --- | --- |
| Where does a sample live? | [Pressure flow](../../demos/pressure-flow/gpu.ts) packs two face velocities and two centered dyes into one vector. They need different backtraces. | The composed divergence and gradient reproduce the pressure stencil. |
| What does a cell weigh? | [Torus](../../demos/torus-pde/model.ts) stores shared face fluxes through latitude coefficients. | Weighted heat survives the step. A plain sum need not. |
| Which parts belong to a view? | [Gray–Scott](../../demos/gray-scott/main.ts) reads one chemical state as a map or relief. The torus uses two meshes for one field. | Changing the view preserves time and samples. |
| When must we rebuild? | [Drums](../../demos/drum-modes/model.ts) factor once per mask. [Quantum absorption](../../demos/absorbing-layers/quantum.ts) factors once per potential and timestep. | A strike reuses the modes. A cut invalidates them. |
| Which observable matters? | [Methods](../../demos/numerical-methods/model.ts) compares simultaneous fields. [Layers](../../demos/absorbing-layers/model.ts) compares time histories at a probe. | Report the norm, reference, time window and grid together. |

Keep clocks explicit. A Jacobi iteration, a physical step, a pair of storage passes and an animation frame are four different operations. The studies currently choose their own schedules. A future shared runner should be tested against paused editing, a warm start, a replay at matched time and a worker result arriving after a second edit.
