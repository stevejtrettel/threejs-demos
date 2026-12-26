# One orbit and its shape sphere

[Demo](../../demos/figure-eight/main.ts) · [Model](../../demos/figure-eight/model.ts) · [Three-body equations](../../kit/subjects/three-body/planar.ts) · [Checks](../../test/kit/figure-eight.test.mjs)

Press **1**, then **4**. The three bodies lie on different lines, but body 3 is in the middle both times. The labeled triangles have exactly the same shape. Play forward from each alignment and watch which hemisphere the point enters.

Drag a mass to scrub. Turn the sphere by dragging or using the arrow keys. A second click on a colored equatorial point selects its other visit. **Display** changes palette, shading and the connecting triangle. **H** isolates the orbit, **R** resets the view and **C** changes shading.

## Which solution?

The state contains three planar positions followed by their velocities, all in body order. With $G=1$ and $m_i=1/3$,

$$
\ddot q_i=\sum_{j\ne i}m_j\frac{q_j-q_i}{\lVert q_j-q_i\rVert^3}.
$$

We use the collinear initial data from `choreographies@c93885a`, `src/sections/figure-eight.ts`. At time zero the bodies are at $(-a,0),(a,0),(0,0)$ with velocities $-v/2,-v/2,v$. Thus the kinetic energy is $|v|^2/4$ and the potential energy is $-5/(18a)$. Setting the total energy to $-1/2$ determines $a$. The supplied velocity and period are numerical data. The demo checks closure in all twelve coordinates before looping.

The signed area is $A=\tfrac12(q_2-q_1)\wedge(q_3-q_1)$. We ask the integrator for crossings of $A=0$ with its derivative computed from the velocities. We include the initial alignment explicitly and discard a possible roundoff copy at the end of the period. The [event finder](ode.md#which-events-can-we-find) has limits. The expected spacing $T/6$ is a check on this particular orbit.

## What does the sphere remember?

For masses $a,b,c$, write the planar positions as complex numbers. Form the mass-weighted Jacobi vectors

$$
u=\sqrt{\frac{ab}{a+b}}(q_1-q_2),\qquad
v=\sqrt{\frac{c(a+b)}{a+b+c}}\left(q_3-\frac{a q_1+b q_2}{a+b}\right).
$$

The normalized Hopf map gives

$$
s=\frac{(|u|^2-|v|^2,\ 2\operatorname{Re}(u\bar v),\ 2\operatorname{Im}(u\bar v))}
{|u|^2+|v|^2}.
$$

Translation cancels in the differences, common rotation cancels in the product and scaling cancels in the ratio. The third coordinate has the sign of $A$. Reflection reverses that sign. On this orbit $s(t+T/2)=(s_1(t),s_2(t),-s_3(t))$, so we draw the entire period. The dashed portions are on the far side of the sphere. Only the three equatorial markers can be shared between halves.

## What gets recomputed?

[Recording](trajectory/README.md) retains one period of Cartesian DOP853 interpolation. A frame reads one state into a reusable buffer. The triangle, the bodies and the shape marker all use that state. The [WebGPU scene](../../demos/figure-eight/scene.ts) uses a single tube because $q_i(t)=q_1(t-(i-1)T/3)$ modulo the period. Its longitudinal coordinate is normalized orbit time. TSL changes the trail width and color with playback phase and direction. The [canvas diagram](../../demos/figure-eight/globe.ts) projects a separate set of samples onto a rotatable sphere.

The tests check the phase relation, symmetry, area derivative, center of mass, total momentum, energy and angular momentum. This is a collision-free example. For close approaches, a switching solver will also need to retain each local chart and its map back to physical time.
