# Drawing in space

Each function makes a Three.js object from mathematical data. Add it to any scene from `three-study/webgpu`. **On a [page](../page/README.md) you rarely need these:** its marks have the same names and arguments, and it updates and frees the objects for you.

| Drawing                              | Data                                                                                |
| ------------------------------------ | ----------------------------------------------------------------------------------- |
| `tube(curve)`                        | Any curve in space                                                                  |
| [`sheet(surface)`](#sheets-that-move) | A surface                                                                           |
| [`rods(paths)`](rods.md)             | Lists of points to join by straight rods                                            |
| [`arrows(list)`](arrows.md)          | `[point, vector]` pairs                                                             |
| `balls(points)`, `ball(point)`       | Many small balls, or one large one that may turn                                    |
| [`boxes(pairs)`, `disks(list)`](boxes.md) | Opposite corners, or two faces and a radius                                    |
| [`meshDrawing(mesh)`](mesh-drawing.md) | A triangle mesh, with values on it                                                |

**All of them work alike.** The second argument holds the options. `color` is one color, or in a list also a function of the index. `material` is your own, and yours to dispose of. `drawing.update(data)` shows other data in the same object, and `update(data, { color })` recolors it. `drawing.dispose()` frees it. In a list, `null` leaves an item out, and `itemAt(hit)` is the number of the item that a `Raycaster` hit. Where a curve or surface has no value there is a gap, listed in `drawing.issues`.

`paint(color, { opacity, roughness, bothSides })` is the material that all of them use when you give none.

## Sheets that move

`sheet` draws a surface. `update` gives the drawing a new shape. For still sheets and tubes see [the kit's main guide](../guides.md#draw-a-sheet-and-a-tube).

A torus whose tube breathes:

```ts
import { chart } from 'kit/math'
import { formula, space, surfaceFromFormula } from 'kit/math/functions'
import { sheet } from 'kit/three'

const turn = chart([0, 2 * Math.PI], [0, 2 * Math.PI])
const angles = space('two angles', 2)
const xyz = space('space', 3)

function torus(r: number) {
  return surfaceFromFormula(
    turn,
    formula(angles, xyz, (u, v) => {
      const ring = v.cos().mul(r).add(2) // 2 + r cos v
      return [ring.mul(u.cos()), ring.mul(u.sin()), v.sin().mul(r)]
    }),
  )
}

const mesh = sheet(torus(0.5), { samples: [129, 65], grid: [24, 12] })
scene.add(mesh)

renderer.setAnimationLoop(milliseconds => {
  mesh.update(torus(0.5 + 0.2 * Math.sin(milliseconds / 1000)))
  renderer.render(scene, camera)
})
```

Write the surface as a function of its parameters, and pass `update` a new surface whenever a parameter changes. `scene`, `camera` and `renderer` are an ordinary lit scene from `three-study/webgpu`. `samples` counts points along u and v, ends included. `grid` counts the cells of the coordinate lines drawn on the default material.

### What update keeps and what it changes

- **Kept:** the mesh, its material, the number of samples, and the position, normal and texture coordinate buffers.
- **Changed:** positions, normals, holes, bounds, `mesh.issues` and `mesh.plan`. Ordinary Three.js picking and shadows follow.
- **Holes** open and close freely. A point where the surface is undefined removes the cells around it. In a formula, an undefined operation such as the square root of a negative number does this. In a plain function, return `NaN`. `mesh.issues` is a `Map` from the index of each missing point to the reason, so `mesh.issues.size` counts them.
- **The rectangle may change** too. The new surface is sampled over its own chart.
- **A mistake is safe.** If the new surface throws an ordinary error, the drawing stays as it was.
- Call `mesh.dispose()` when finished. Updating after that throws.

### Choose how to write the surface

| Surface                                                                            | Normals                     | Speed of `update`          |
| ---------------------------------------------------------------------------------- | --------------------------- | -------------------------- |
| `surfaceFromFormula(chart, formula(...))`                                          | Exact                       | Fastest                    |
| `surface(chart, (u, v) => [x, y, z])`, or two ranges in place of the chart         | Averaged from the triangles | Several times slower       |
| Your own surface with a `partials(u, v)` method returning `{ u: [...], v: [...] }` | Exact                       | Depends on your `partials` |

Use a formula when you can. Averaged normals leave a visible line where a closed surface meets itself, and they blur fine ripples. Formulas also evaluate the work that depends on only one variable once per row or column.

Formula arguments are expressions, so write `u.sin().mul(r)` and not `r*Math.sin(u)`. Ordinary numbers such as `r` are read when the formula is built. That is why the example builds a new formula for each frame. This is cheap.

The methods are `add`, `sub`, `mul`, `div`, `square`, `sqrt`, `reciprocal`, `sin`, `cos`, `exp`, `log`, `atan` and `y.atan2(x)`. The first four accept a number or another expression. See [the formula guide](../math/functions/README.md).

To cut a hole where the formula would otherwise be defined, pass a quantity through a square root and square it again. Here z = 1/(x² + y² − c) is kept only where the denominator is at least 0.1, which also stops it from running off to infinity:

```ts
const plane = space('plane', 2)
const spike = (c: number) =>
  surfaceFromFormula(
    chart([-1, 1], [-1, 1]),
    formula(plane, xyz, (x, y) => {
      const beyond = x
        .square()
        .add(y.square())
        .sub(c + 0.1)
        .sqrt() // undefined inside the hole
      return [x, y, beyond.square().add(0.1).reciprocal()]
    }),
  )
```

The hole follows the cells of the grid, so its rim is jagged. For a clean rim on screen, cut a little more with the material's `maskNode`.

When you have derivatives for a plain function, add them:

```ts
import { surface } from 'kit/math'

const graph = (a: number) => ({
  ...surface([-1, 1], [-1, 1], (x, y) => [x, y, a * x * y]),
  partials: (x: number, y: number) => ({ u: [1, 0, a * y], v: [0, 1, a * x] }) as const,
})
mesh.update(graph(0.5))
```

The normal points along ∂u × ∂v. Where the tangents vanish, as at the pole of a sphere, it is continued from the points next to it. A crease such as z = |x| gets the normal halfway between its two sides.

### Color and picking

Color belongs to the material. In a node material, `uv()` runs from 0 to 1 across the chart, so a pattern drawn with it travels with the surface. Change numbers through `uniform` values, with no need to touch the sheet.

```ts
import { MeshPhysicalNodeMaterial, DoubleSide } from 'three-study/webgpu'
import { cos, uniform, uv, vec3 } from 'three-study/tsl'

const waves = uniform(3)
const material = new MeshPhysicalNodeMaterial({ side: DoubleSide })
material.colorNode = vec3(
  cos(
    uv()
      .x.mul(2 * Math.PI)
      .mul(waves),
  )
    .mul(0.5)
    .add(0.5),
  0.4,
  0.6,
)
const mesh = sheet(torus(0.5), { material }) // you dispose of a material you supply
```

A hit from a Three.js `Raycaster` reports the same `uv`. The chart point it touched is

```ts
const { u, v } = mesh.plan.domain
const point = [u.a + hit.uv.x * (u.b - u.a), v.a + hit.uv.y * (v.b - v.a)]
```

Read the point before the next `update`. A hit describes the drawing it was cast on. Its triangle number means something else once the holes change, and its `uv` once the chart does. To follow a point as the surface moves, keep the chart point and evaluate the new surface there.

### Shadows

Set `mesh.castShadow = true` as usual. Three.js draws a shadow once per browser frame for each camera. If you update and render twice within one frame, for example when saving several stills, pass `camera.clone()` to the later renders. Otherwise they show the first shadow.

### Examples

[A Möbius strip with a round edge](../../demos/sudanese-mobius/model.ts) · [Unrolling the earth](../../demos/world-maps/model.ts) · [The sound of a flat torus](../../demos/flat-torus-modes/model.ts)
