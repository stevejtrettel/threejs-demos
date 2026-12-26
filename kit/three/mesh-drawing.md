# Draw a triangle mesh

```ts
import { DoubleSide, MeshPhysicalNodeMaterial } from 'three-study/webgpu'
import { color, mix } from 'three-study/tsl'
import { edgeInk, fieldColor, meshDrawing } from 'kit/three'

const material = new MeshPhysicalNodeMaterial({ roughness: 0.4, side: DoubleSide })
const heat = fieldColor('temperature', {
  range: [0, 2],
  palette: [
    [26, 61, 108],
    [247, 244, 224],
    [160, 46, 44],
  ],
})
material.colorNode = mix(heat, color('black'), edgeInk(1))

const drawing = meshDrawing(mesh, { material, vertex: { temperature: u } })
scene.add(drawing)
```

`mesh` is a `TriangleMesh` and `u` a field on it. `scene` is an ordinary lit scene from `three-study/webgpu`.

- **`vertex`** names values at the vertices: a field, or a `Float64Array` with 1 to 4 numbers per vertex. **`corner`** names arrays with 1 to 4 numbers for each corner of each triangle, in the order of the face list. Use corners for values that jump across an edge, such as a chart with a seam. **`triangle`** names arrays with 1 to 4 numbers per triangle, constant on each.
- **In the material**, read a value with `attribute('temperature', 'float')` from `three-study/tsl`, or `'vec2'` and so on. `fieldColor` colors one number on a scale. `edgeInk(width)` is 1 on the edges and 0 elsewhere, for lines of that width in pixels.
- **`drawing.update(next, { vertex, corner, triangle })`** draws another mesh. A new mesh starts with no values, so name them all. On the same mesh it changes only the values you name, and is several times faster. A new mesh moves the drawing to that mesh's place, so to move a drawing yourself, put it in a `Group` and move that.
- **`drawing.readHit(hit)`** turns a hit from a Three.js `Raycaster` into a point of the mesh, so `u.evaluate(drawing.readHit(hit))` reads the field there. Read it before the next `show`.
- **`drawing.dispose()`** frees its buffers. Call `material.dispose()` yourself when no drawing uses it.

Import from `kit/three/mesh-drawing` for a page that must not load the mathematics.

## Which drawing?

| You have                                         | Use                                                        |
| ------------------------------------------------ | ---------------------------------------------------------- |
| A surface given by a function of two variables   | [`sheet`](README.md), which has exact normals and can move |
| A computed or saved mesh, with your own material | `meshDrawing`                                              |
| A field whose colors a reader should measure     | `fieldSheet` from `kit/three/field`, below                 |

`fieldSheet(u, { range, palette })` is a mesh drawing with a material already made: unlit and without tone mapping, so one color always means one value. `update(v)` draws another field, on the same mesh or a new one, and `recolor({ range, palette })` changes the colors. It disposes its own material.

Each triangle has its own three corners. Values can then jump and edges can be found, at about twice the memory of shared vertices. Normals are averaged over the triangles at each vertex, so a sharp crease looks rounded.
