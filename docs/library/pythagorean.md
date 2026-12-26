# Free fall

[Demo](../../demos/pythagorean/main.ts) · [Model](../../demos/pythagorean/model.ts) · [Kit example](../../kit/guides.md#follow-a-close-pair) · [Checks](../../test/kit/pythagorean.test.mjs)

Press play to release the triangle. Press **7** to jump directly to the tightest pass. Drag across the main scene to scrub, or use the left and right arrows on the slider. Hold Shift for larger steps. **Display** lets you turn off slow motion or show the full paths.

## What is moving?

With $G=1$, place masses $3,4,5$ at $(1,3),(-2,-1),(1,-1)$ and release them from rest. The opposite sides have lengths $3,4,5$ respectively. The center of mass is at the origin. This study covers $0\le t\le20$. It makes no prediction about the eventual outcome.

For each pair let $q=q_j-q_i$. A rising zero of $q\cdot\dot q$ identifies a minimum of $|q|^2$. The [event finder](ode.md#which-events-can-we-find) locates these on the interpolated solution. The nine numbered buttons select minima with $|q|<0.3$. This cutoff is a viewing choice, independent of the integrator's switching rule.

## Three clocks

1. **Physical time** $t$ is the argument of the recorded trajectory and the value printed above the slider.
2. **Integration time** $s$ is local to one close encounter. The [switching stepper](../../kit/subjects/three-body/switching.ts) enters the pair chart when $r_{ij}/\min(r_{ik},r_{jk})<0.1$ and leaves above $0.2$. In the center-of-mass frame it evolves $q=z^2$ with $dt/ds=|z|^2$, keeping the third body's tidal force. See the [equations](../../kit/subjects/three-body/levi-civita-pair.ts) adapted from `choreographies@c93885a`. Each recorded step retains its native interpolant, the correct pair projection and the motion of the frame. A [bracketed Newton iteration](../../kit/subjects/three-body/physical-time.ts) recovers $s$ for new queries in $t$.
3. **Playback time** is a monotone function of $t$. At a pass with distance $d$ we use a time scale $\tau=\sqrt{d^3/(m_i+m_j)}$. With $x=(t-t_{\rm pass})/\tau$, a term proportional to $\arctan x$ slows the immediate turn. A second term proportional to $\operatorname{asinh} x$ extends the transition. The slider inverts this sum by bisection. Switching playback modes preserves the physical instant.

## Reading the drawing

The timeline marks Levi-Civita intervals with colored bands. Its label names the chart and masses used for the recorded step, including the incoming chart at an exact switch. These bands follow the display clock when slow motion changes. The bearing ring is an independent cue based on absolute separation.

The [main camera](../../demos/pythagorean/scene.ts) frames the whole recording once. Its center and scale stay fixed during playback, scrubbing and changes to trail visibility. The spheres shrink as they approach. A split ring indicates bearing when the separation gets too small to resolve. The bodies are point masses. The [lens](../../demos/pythagorean/lens.ts) translates with the closest pair's center of mass, without rotating the axes. It rescales to keep the current centers a constant distance apart. The numeric distance matters here. Thick strokes show the past and finer strokes show the future.

The sampler pins the pass times before refining each interval. It checks travel distance and deviation from the chord at the midpoint, with stricter tolerances at small separation. Both views use the same samples. Their spacing controls drawing accuracy. The marker positions come directly from the recorded trajectory.

## Numerical checks and limits

At absolute and relative tolerances $10^{-13}$ a direct run to 20 used 830 accepted steps and 18 chart changes. The energy drift at 20 was about $3.6\times10^{-11}$. Masses 4 and 5 reached a separation of about $0.000413825$ at $t=15.82992027$. Tightening both tolerances to $2\times10^{-14}$ shifted the nine measured times by at most $5\times10^{-11}$ in this run. These comparisons are empirical checks, not guaranteed error bounds.

Tests compare Cartesian and switching solutions at 10, check interpolation in both directions after solver reset and exercise a terminal event inside a regularized step. An isolated head-on pair continues on the returning branch of $q=z^2$. The inverse map can recover positions at $z=0$. The public full-state recorder still requires finite velocities and cannot evaluate an exact collision there. Triple collisions remain singular.
