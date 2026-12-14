# Writing three familiar illustrations

[Core design](README.md) · [Three type-checked sketches](authoring.ts) · [Numerical conventions](contracts.md)

The test for the proposed language is how much of the mathematics you can recognize when you open a piece a year later. These sketches isolate the calculations from three existing demonstrations. They are design examples. The numbers below come from the original equations and the existing RK4 stepper.

## A point in two pictures

In `World/worlds/vcalc/parametricSurfaceAnimation` you put the same colored coordinate lines on a rectangle and a surface. The crucial feature is that you can point to one crossing and see where it goes.

```ts
const D = chart([0, 2*PI], [-6.75, 3.75])
const waves = live.surfaceFamily(D, { amplitude: 1 }, ({ amplitude }) =>
  surface(D, (u, v) => {
    const r = 2 + amplitude*sin(v)
    return [r*cos(u), r*sin(u), v]
  }))

const ring = chartCurve(D.u, D, u => [u, v0])
const meridian = chartCurve(D.v, D, v => [u0, v])
const circle = live.lift(waves, ring)
const profile = live.lift(waves, meridian)
```

The two chart curves explain the picture. Their lifts cross at `waves.evaluate(u0,v0)` through every deformation. A draggable probe should own $(u_0,v_0)$ in chart coordinates. When displaying a normalized slider, convert once at the UI boundary. A change to the visible window should leave the selected point fixed unless following a fraction of the window is the intended lesson.

The original uniforms use normalized coordinates, the shader uses the physical domain, and the controls exchange two axis names. Here the formula uses $z$ for height. Map that axis to the camera convention when drawing. I chose $2\pi$ for the intended full turn. The source uses 6.29, which leaves a gap of about 0.02044 at radius 3. Keep the parameter rectangle cut in this illustration even when its end positions agree.

**Keep** the familiar `surface` construction inside a family. It accepts the same normal and derivative rules as a static example. The two coordinate curves also work as ordinary inputs to a domain plot. A general equation editor can come later.

## A gradient that looks right at the wrong speed

The [dual-view demo](../../../demos/vector-field-dual-view/main.ts) uses 25 launches and two pictures per launch. Its descent lives in the flat coordinate plane. The first draft could take a gradient and integrate a geodesic, but it had no operation to follow a vector field.

```ts
const hill = graph(f)
const descent = gradient(f, euclideanMetric(f.domain)).scale(-1)
const path = integralCurve(descent, { start, from: 0, to: 1 })
const below = lift(plane, path)
const above = lift(hill, path)
```

One launch produces one solution. Change the metric to `inducedMetric(hill)` and ask the same question again. For the unscaled graph, write $p=(f_u,f_v)^T$. Its metric is $I+pp^T$. The two descent fields in chart coordinates are

$$
-p \qquad\text{and}\qquad -(I+pp^T)^{-1}p=-\frac{p}{1+\|p\|^2}.
$$

They trace the same oriented curves up to reparameterization. A static streamline plot can conceal choosing the wrong metric. Put a moving bead on each and compare their positions at the same time.

For $f(u,v)=\cos u+\cos v$ start at $(\pi/2,\pi/2)$. Both paths remain on $u=v=q$. Separating variables gives independent clocks.

| Metric | Time to reach $q$ | $q$ after one unit of time |
| --- | --- | ---: |
| Flat | $\log\tan(q/2)$ | 2.43656581 |
| Graph | $\log\tan(q/2)-2\cos q$ | 1.90614034 |

I checked these values using [RK4](../../../src/math/ode/steppers.ts) at step 0.02. For an even clearer classroom comparison, stop both beads at $q=3\pi/4$. Their arrival times differ by exactly $\sqrt2$.

**Add** `graph` and `integralCurve`. The longer [sketch](authoring.ts) uses `traceIntegralCurve` for launches that may reach the boundary. It models one instant of the animation. A future live scalar family should commit phase and frequency together and solve at most 25 times for 50 drawings. Animating a family of frozen fields and integrating one time-dependent equation are different experiments.

## One torus, three pictures

The [torus comparison](../../../demos/torus-geodesics-compare/main.ts) shows straight angular lines in a square, rolls them onto a torus and compares them with geodesics of the induced metric. The existing implementation uses chart bounds of $\pm 10^4$ so a moving point can wind freely.

```ts
const angles = chart([0, tau], [0, tau], { periodic: [true, true] })
const g = metric(angles, (_, psi) => [(3 + cos(psi))**2, 0, 1])

const straight = geodesic(euclideanMetric(angles), initial)
const bent = geodesic(g, initial)
const rolled = lift(torus, straight)
const intrinsic = lift(torus, bent)
```

Launch from $(0,0)$ with velocity $(\cos(0.7)/4,\sin(0.7))$. The induced speed is one at launch. Use those same coordinate components in both problems. Normalizing again in the flat metric would change their initial synchronization.

After 44 time units the straight path reaches approximately $(8.41326,28.34558)$. It has crossed one full turn in the first coordinate and four in the second. Store these continuous values. Only the square marker asks for `angles.representative(phi,psi)`. Split the square trace at every crossing, including multiple crossings between display samples. An endpoint jump heuristic can miss a complete turn.

For the induced geodesic, Clairaut's constant is $c=(3+\cos\psi)^2\dot\phi=4\cos(0.7)$. Unit speed implies $|\psi|\le\arccos(c-3)\approx 1.511393$ on this branch. These invariants make a stronger test than matching the final silhouette.

| RK4 step over 44 time units | Maximum error in squared speed | Maximum absolute drift in $c$ |
| ---: | ---: | ---: |
| 0.1 | $4.96\times10^{-8}$ | $1.95\times10^{-7}$ |
| 0.05 | $3.15\times10^{-9}$ | $1.08\times10^{-8}$ |
| 0.025 | $1.98\times10^{-10}$ | $6.35\times10^{-10}$ |

I used the existing stepper with the analytic equations $\ddot\phi=2\sin\psi\,\dot\phi\dot\psi/(3+\cos\psi)$ and $\ddot\psi=-(3+\cos\psi)\sin\psi\,\dot\phi^2$. The original demo computes its derivatives through a manifold. The table supplies a reference for the future implementation.

**Separate** the domain's periodicity from the drawing's seam choice. A periodic problem can be drawn as a cut square or a joined torus. An ordinary rectangular domain stays bounded.

## What to keep small

The [Clifford torus](README.md#3-distinguish-a-change-to-the-problem-from-a-change-to-its-picture) raised one more issue. The first sketch required adapting a patch to a map, composing it, then reconstructing a surface by hand. The extra closure obscured the chain rule. With `const display = compose(projection,T)` the output is already a patch on the same chart. The compiler rejects a projection with the wrong input dimension.

I would keep `lift(X,c)` for curves, `compose(F,X)` for projections and `graph(f)` for heights. Each says what the mathematician is doing. Avoid adding a special class for a coordinate ring, a gradient trajectory on a graph or a rolled geodesic. The examples above already express those constructions.
