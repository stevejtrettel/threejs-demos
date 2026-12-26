# Boxes and disks

`boxes` draws the bars of a sum, slabs, or the cells of a grid. `disks` draws the slices of a solid of revolution. Both take a list, and the list may have any length at each update.

Twelve bars under a graph, blue above the axis and red below:

```ts
import { partition, riemannSum, samplePoint } from 'kit/math'
import { boxes, type Box } from 'kit/three'

const f = (x: number) => Math.cos(x)
let parts = partition([-5, 5], 12)
const height = (k: number) => f(samplePoint(parts[k]!))
const bars = () =>
  parts.map(([left, right], k): Box => [
    [left, 0, 0],
    [right, height(k), 1],
  ])

const drawing = boxes(bars(), { color: k => (height(k) < 0 ? 'tomato' : 'steelblue') })
scene.add(drawing)
riemannSum(f, parts) // the signed area of the bars

parts = partition([-5, 5], 200) // when a slider moves
drawing.update(bars())
```

A **box** is two opposite corners, in either order, with sides parallel to the axes. You compute the corners, so a bar may stand anywhere and point along any axis. A height of zero gives a flat box.

A **disk** is the centers of its two faces and its radius. It may face in any direction. Here is a ball cut into 20 disks:

```ts
import { disks, type Disk } from 'kit/three'

const slices = partition([-1, 1], 20).map((part): Disk => {
  const x = samplePoint(part)
  return [[part[0], 0, 0], [part[1], 0, 0], Math.sqrt(1 - x * x)]
})
scene.add(disks(slices))
```

## Both drawings

|                        | Meaning                                                                                                            |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `color`                | One color, in any form Three.js accepts, or a function of the index in the list. It is read again at each `update` |
| `material`             | Your own Three.js material. It is multiplied by the color, and you dispose of it                                   |
| `drawing.update(list)` | Draw another list. The buffers are kept unless the list is longer than any before                                  |
| `drawing.dispose()`    | Free everything. Updating after that throws                                                                        |

- **One draw call** for the whole list.
- **A mistake is safe.** If a coordinate is NaN or infinite, `update` throws an error that gives the index, and the drawing stays as it was. So does a color that is missing or misspelled, a negative radius, or a disk whose two faces coincide. If f has no value somewhere, leave that bar out of the list. Decide this from x and not from the height: next to a pole the height is finite and enormous.
- **Your functions run when you call them.** The drawing keeps no function but `color`, so it never computes a height behind your back.
- **Picking.** A hit from a `Raycaster` on `drawing` has an `instanceId`, which is the index in the list.
- **Shadows.** Set `castShadow` on each of `drawing.children`, which are the instanced meshes. It survives updates.
- **Which way is up.** Coordinates are drawn as they are, and in Three.js y points up. If your heights are along z, put the drawing in a group and set `group.rotation.x = -Math.PI/2`. Exchanging two coordinates instead shows a mirror image.
- **Edges.** The default material of a box darkens its edges. They fade when a face is only a few pixels wide. In your own node material, `gridInk(uv())` from `kit/three` is 1 on the edges and 0 inside.

## Sums

These are plain functions in `kit/math`. They know nothing of the drawing.

|                               |                                                                                                                                                                     |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `partition([a, b], n)`        | n equal parts, each `[left, right]`. Neighbors share an edge exactly. An edge that should be a whole number is exactly whole, and if b = −a the middle is exactly 0 |
| `samplePoint(part, rule?)`    | The `'left'`, `'midpoint'` or `'right'` of a part. The midpoint if you say nothing                                                                                  |
| `riemannSum(f, parts, rule?)` | The sum of f times width. The parts may be unequal. If f is NaN or infinite at a sample point, so is the sum                                                        |

## In the plane

[Flat figures](../figure/README.md) need nothing new for bars. A `region` takes a list of loops:

```ts
region(
  parts.map(([left, right], k) => [
    [left, 0],
    [right, 0],
    [right, height(k)],
    [left, height(k)],
  ]),
  { outline: true },
)
```

Give one region for each color. Loops in one region must not overlap, because a place inside two of them counts as outside.

## Examples

[One volume, three ways](../../demos/fubini-boxes/main.ts) · [Slicing a solid](../../demos/disk-slices/main.ts) · [A hundred sums](../../demos/riemann-convergence/main.ts)
