# Straight rods and joints

`rods` draws polygonal paths: light paths, partial sums, linkages. Each segment is a straight cylinder and each point a ball. Corners stay sharp, and repeated points are allowed. For smooth curves use `tube`.

```ts
import { rods } from 'kit/three'

const paths = [
  [
    [0, 0, 0],
    [1, 0, 0],
    [1, 1, 0],
    [1, 1, 1],
  ],
  [
    [0, 0, 2],
    [0, 1, 2],
  ],
] as const
const drawing = rods(paths, { radius: 0.03, joint: 0.06, color: k => ['gold', 'skyblue'][k]! })
scene.add(drawing)

drawing.showFirst(1.5) // the first rod of each path, and half of the second
drawing.showFirst(Infinity) // everything
drawing.update(others) // other paths, as many as you like
drawing.dispose()
```

However many paths there are, this takes two draw calls, one for the cylinders and one for the balls.

| Option     | Meaning                                                                           |
| ---------- | --------------------------------------------------------------------------------- |
| `radius`   | Radius of the rods. Default 0.025.                                                |
| `joint`    | Radius of the balls. Defaults to `radius`, which rounds the corners off neatly.   |
| `color`    | One color, or a function of the path's index. It is read again at each `update`.  |
| `material` | Your own Three.js material. It is multiplied by the color, and you dispose of it. |

- **`showFirst(n)`** keeps the first n rods of every path. A path with fewer is shown whole. To grow paths at a steady pace, pass a number that increases with time. After an `update` the same n still applies.
- **`update(paths)`** may change the number of paths and their lengths. It rewrites every rod, which is cheap for thousands of them.
- `null` instead of a point lifts the pen, and `null` instead of a path leaves it out. `itemAt(hit)` is the number of the path that a `Raycaster` hit.
- For shadows, set `castShadow` on `drawing.children`. It survives updates.
