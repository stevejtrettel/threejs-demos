# The first authoring API

[Library plan](README.md) · [Architecture](architecture.md) · [First illustration](first-study.md)

**Proposed for review.** [Static curves, surfaces, lifts and grids](../../kit/README.md) now run. The live, drawing, studio and UI imports below are design sketches.

## Start with an equation

```ts
import { surface } from 'kit/math'
import { sheet } from 'kit/three'
import { studio } from 'kit/studio'

const saddle = surface([-2, 2], [-2, 2], (u, v) => [u, v, u * v])
const view = await studio({ up: 'z', mode: 'light', palette: 'Lagoon' })
view.add(sheet(saddle, { grid: [12, 12] }))
```

For a numerical calculation, keep just the math import and the saddle definition. The result has a rectangular domain, takes two scalar arguments and returns a point in three-space. The author can call `saddle.evaluate(1, 2)` in Node and get a vector with components $(1,2,2)$.

A sketch needs good defaults. Grid counts describe visible subdivisions. Sampling counts describe distinct parameter samples. Increasing mesh resolution should leave the ink in the same places. Try [changing the metric](language.md) or [cutting the saddle and drawing its rim](geometry.md) with that same equation.

## Give the family its angle

The one choice I would settle first is **who owns a changing quantity**. The surface family owns its angle. A selected coordinate pair belongs to a probe. The view owns a camera. Two views can show the same deformation while looking at different points.

```ts
import { chart, chartCurve, surface } from 'kit/math'
import { surfaceFamily, lift } from 'kit/math/live'
import { sheet, tube } from 'kit/three'
import { studio } from 'kit/studio'
import { scrubber } from 'kit/ui'
import { point, normal } from './model.ts'

const U = [-Math.PI, Math.PI] as const
const V = [-1.5, 1.5] as const

const D = chart(U, V)
const X = surfaceFamily(D, { angle: 0 }, ({ angle }, domain) =>
  surface(domain, (u, v) => point(u, v, angle), { normal })
)
const waist = chartCurve(U, D, u => [u, 0])
const geodesic = lift(X, waist)

const view = await studio({ up: 'z', mode: 'light', palette: 'Lagoon' })
view.add(sheet(X, { samples: [241, 121], grid: [24, 12] }))
view.add(tube(geodesic, { radius: 0.036, color: 'curve' }))
view.mount(scrubber(X.params, 'angle', {
  min: 0, max: Math.PI / 2, display: 'degrees'
}))
```

Here [point and normal](../../demos/associate-family/model.ts) are the actual equations in the working study. The [checked example](core/examples.ts) shares one chart between the family and its waist. The author writes the lift once. A slider, keyframe or test changes the same angle in radians.

```ts
X.params.set('angle', Math.PI / 4)
const end = geodesic.evaluate(Math.PI)
```

The expected point is $(-1/\sqrt{2},0,\pi/\sqrt{2})$. That read must work immediately, including in a script without a renderer. Changing the angle replaces the current formula behind a stable family object. It never replaces the object held by the lift or the drawing.

The optional entry point `kit/math/live` combines pure maps with `kit/params`. Neither foundational module imports the other. For two static inputs, `lift` from `kit/math` composes maps. The live version used here tracks input changes and delegates to the same operation. Both results have the same evaluation contract. A drawing can subscribe when its source advertises changes. It can also draw a static source once.

## Let an application own the frame

```ts
const patch = sheet(X, { material: myMaterial })
scene.add(patch)
X.params.set('angle', Math.PI / 3)
patch.update()
renderer.render(scene, camera)
scene.remove(patch)
patch.dispose()
```

A drawing is an ordinary Three.js object with explicit update and disposal methods. It is ready to render on construction. The optional studio calls those methods for drawings it owns. A supplied material stays with its caller. Disposing one view releases its subscriptions and GPU resources. The family, lifted curve and any other views remain usable.

## What work does an edit cause?

| Edit | Recompute | Preserve |
| --- | --- | --- |
| Change the associate angle | Positions, lifted curve, probe foot, bounds and angle-dependent shading | Domain, sample coordinates, connectivity, mesh objects and buffer storage |
| Drag a normal arrow | Selected coordinates, foot and direction | Surface and curve buffers |
| Change the palette | Material uniforms, ink and UI colors | Mathematical samples and camera |
| Orbit | Camera and camera-dependent passes | All sampled math |
| Change sample counts | Grid plan, vertex buffers and indices | Formula, parameter values, selected coordinates and visible grid count |

The [cascading parameters design](parameters.md) specifies the update rules. Parameter writes invalidate derived work. Reading a derived value brings it up to date. Repeated writes before a frame cause one final drawing update unless the caller explicitly requests intermediate results. A batch lets several related edits become visible together. Test a shared source feeding two branches that meet again at one consumer.

The associate family has extra structure. Its endpoint arrays can be blended, and the normal is constant at fixed coordinates. Keep this shortcut local until another example needs it. A generic sheet must recompute normals when its shape changes unless the author supplies stronger information.

## Check the design against the linked circles

In the [Hopf study](../../demos/radiance-study/fibers.ts), separate the exact circle from three choices the artist made. The drawing selects 42 fibers, varies thickness to preserve space between strands and gives selected strands a gold finish. A numerical test should be able to evaluate just one circle without constructing a tube or allocating a GPU buffer.

For $a=\cos\eta$ and $b=\sin\eta$, take the unscaled circle before rotation about the vertical axis.

```ts
function fiber(eta: number) {
  const a = Math.cos(eta), b = Math.sin(eta)
  return curve([0, 2 * Math.PI], t => [
    Math.cos(t), (Math.sin(t) + b) / a, b * Math.cos(t) / a
  ])
}
```

For $0<\eta<\pi/2$ its center is $(0,b/a,0)$ and radius is $1/a$. Rotation by a phase gives another fiber. The drawing applies a common scale to frame the family. Test radius and closure before applying that scale. Preserve a single batched mesh for the finished sculpture. The drawing layer should accept custom geometry and TSL materials directly.

A second important difference is topology. These tubes should close at the seam. The associate-family waist must remain cut even at the instant its endpoints coincide. Make closure a drawing or sampling choice with an open default. A distance threshold cannot decide it.

## First implementation boundary

1. Follow the [first build plan](foundation-plan.md) for the needed domain, vector and map code and its tests. Verify the saddle and the lifted waist of the associate family. Review the result before beginning step 2.
2. Add object-owned parameters and a lifted curve. Check immediate reads, batching, invalidation, two independent viewers and teardown. Run the associate-family invariant checks through the new API.
3. Draw the sheet and lifted tube in an ordinary WebGPURenderer scene. Verify that a palette edit leaves every position untouched and an angle edit preserves buffer identity. Compare against the current illustration at 0°, 45° and 90°.
4. Add the optional studio and scrubber around that same scene. Try the same drawings in a caller-owned scene again. Keep the linked-circle renderer as the lighting reference.

Defer a general family of tube batches, an animation editor and a universal material abstraction. Each needs a second concrete use before its interface is clear.
