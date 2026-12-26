# Arrows

`arrows` draws many arrows from a list. There is one for space in `kit/three` and one for the plane in `kit/figure`. In both, an arrow is **a point and the vector to draw there**.

A magnetic field around a wire, on a grid of points:

```ts
import { arrows, type Arrow } from 'kit/three'

const steps = [-2, -1, 1, 2]
const points = steps.flatMap(x => steps.flatMap(y => [-1, 0, 1].map(z => [x, y, z] as const)))
const field = (current: number) =>
  points.map(([x, y, z]): Arrow => {
    const s = current / (x * x + y * y)
    return [
      [x, y, z],
      [-s * y, s * x, 0],
    ]
  })

const drawing = arrows(field(1), { anchor: 'middle' })
scene.add(drawing)
drawing.update(field(0.5)) // each frame, if you like
```

And in a flat figure:

```ts
import { arrows, axes, figure, type Arrow } from 'kit/figure'

const chart = figure(host, { x: [-3, 3], y: [-3, 3], equal: true })
const lattice = [-2, -1, 0, 1, 2].flatMap(x => [-2, -1, 0, 1, 2].map(y => [x, y] as const))
const spin = lattice.map(([x, y]): Arrow => [
  [x, y],
  [-y, x],
])
chart.draw([axes(), arrows(spin, { length: 18, anchor: 'middle', role: 'muted' })])
```

## Options

|           | In space                                                                                  | In the plane                                                                                 |
| --------- | ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `length`  | Draw every arrow this long, in the units of the scene                                     | The same, in pixels                                                                          |
| `anchor`  | `'tail'` or `'middle'`: what sits at the point. The tail if you say nothing               | The same                                                                                     |
| Thickness | `radius` of the shaft, 0.02 if you say nothing. The head is 2.5 times as wide             | `width` in pixels                                                                            |
| Color     | `color` is one color, or a function of the index in the list, read again at each `update` | `role`, `color` and `opacity`, one for the whole list. Draw several lists for several colors |
| Material  | `material`, multiplied by the color. You dispose of it                                    |                                                                                              |

**True or equal lengths.** Without `length`, an arrow is as long as its vector and its tip is exactly at the point plus the vector. In space the tail is rounded by a ball centered at the point. With `length`, only the direction shows. For anything between, scale the vectors yourself before drawing. This makes the longest one 0.5:

```ts
const longest = Math.max(...list.map(([, v]) => Math.hypot(...v)))
drawing.update(
  list.map(([p, v]): Arrow => [
    p,
    [(0.5 * v[0]) / longest, (0.5 * v[1]) / longest, (0.5 * v[2]) / longest],
  ]),
)
```

Options are fixed when the drawing is made. To offer both kinds, make two drawings and switch `visible`. In a flat figure, draw the new list.

## Zero, tiny and missing vectors

- **A zero vector is a dot,** also with equal lengths. It has no direction, so none is made up.
- **A short arrow is a small arrow.** In space, below 10.5 times the radius the whole arrow shrinks, so that the head never gets longer than the vector. In a field with a wide range of true lengths this can be most of them. Choose a smaller `radius`, or equal lengths.
- **Rounding errors have a direction.** A vector that should be zero but was computed as 10⁻¹⁷ is not zero. With equal lengths it is drawn in full, pointing anywhere. The pendulum's field (y, −sin x) is an example at x = π. Set such vectors to zero yourself, with a tolerance that suits your field: `Math.hypot(...v) < 1e-12 ? [0, 0] : v`.
- **A missing vector is reported.** In space, a coordinate that is NaN or infinite makes `update` throw an error with the index, and the drawing stays as it was. Leave out the points where the field is undefined. In a figure, that arrow is left out, and the figure says so in its corner and in `problems`, as for every other mark.

## In space

`drawing.update(list)` takes a list of any length and keeps its buffers unless the list is longer than any before. `drawing.dispose()` frees everything. All arrows together take three draw calls. For shadows, set `castShadow` on each of `drawing.children`, which are the shafts, the heads and the balls. The `instanceId` of a `Raycaster`'s hit is the index in the list.

Coordinates are drawn as they are, and in Three.js y points up. For a plane with z upward, put the drawing in a group and set `group.rotation.x = -Math.PI/2`.

## In the plane

Heads keep their shape and size on the screen when the reader zooms. On axes of different scales, an arrow points the way the graph of a curve with that velocity would go. Logarithmic axes throw, because a straight arrow is not straight there.

`length` is in pixels, so to fill the cells of a grid ask the window how large they are. Here `list` stands on a grid with the given `spacing`:

```ts
import type { Window } from 'kit/figure'

const filled = (window: Window) => {
  const cell = window.toPixel([spacing, 0])[0] - window.toPixel([0, 0])[0]
  return arrows(list, { length: 0.8 * cell, anchor: 'middle' })
}
chart.draw([axes(), filled])
```

## Examples

[Steepest descent](../../demos/steepest-descent/main.ts) in space · [Predators and prey](../../demos/lotka-volterra/main.ts) in the plane
