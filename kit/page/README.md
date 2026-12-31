# The page

It holds a graphic together: pictures in space, flat figures, controls, dragging, motion and undo. [Why it is built this way](../../docs/library/library-work/reports/page.md).

You write what depends on what. The page keeps it in agreement, and **the whole page changes or none of it does**. If any part fails, everything stays at the last settings that worked and the page says which part failed and why.

```ts
import { axes, graph, line, points } from 'kit/figure'
import { page } from 'kit/page'

const p = page({ title: 'A tangent line', about: 'Drag the point, or let it run.' })
const f = p.formula('f(x) =', 'sin(a x)', ['x', 'a'])
const a = p.slider('a', { min: 0.5, max: 4, value: 1 })
const x = p.state('x', [], () => 0.7)

const slope = p.step('slope', [f, a, x], (f, a, x) => (f(x + 1e-5, a) - f(x - 1e-5, a)) / 2e-5)
p.readout('Slope', [slope], slope => slope.toFixed(4))
p.motion('Move the point', x, [], (x, dt) => (x > 4 ? -4 : x + dt), { running: false })

const chart = p.chart({ x: [-4, 4], y: [-2, 2] })
chart.draw('chart', [f, a, x, slope], (f, a, x, slope) => [
  axes({ x: 'x', y: 'y' }),
  graph(x => f(x, a)),
  line([x, f(x, a)], [1, slope], { role: 'accent' }),
  points([[x, f(x, a)]], { size: 12 }),
])
chart.grab(x, {
  press: (pointer, x) => pointer.near([[x, f.value(x, a.value)]]),
  move: pointer => pointer.at[0],
})
```

```sh
npm run dev                       # lists the demos. One is a folder in demos/ with a main.ts
npm run test:page                 # a few seconds
npm run check:kit                 # types and layout of the code
```

**You never write** the wiring for resizing, redrawing when the view turns, undo, starting again, or the layout on a phone. Everything named below comes from `kit/page`, which needs a browser. Keep the mathematics in a `model.ts` of its own, without it, so that a test can run in Node.

`page({ title, about?, notes? })` makes the page. `notes` is HTML behind a button called “The mathematics”. Use `<h2>`, `<p>` and `<div class="formula">`.

## Two rules

1. **List what you read.** A function that the page calls by itself (a step, a drawing, a readout, the start of a state, a motion) receives the values in its list, in that order, and nothing else. Reading another value with `.value` is an error. A function called because the reader did something (`button`, `press`, `move`) runs at one moment, so it may read any `.value`.
2. **Return new values. Never change old ones.** Undo works by putting old values back. A short list of numbers equal to the last one, or the same object, lets everything after it rest.

## Values

Every value has `.value`, what the page shows now. A control or a state also has `.set(next)` and `.change(present => next)`. Always give a new list or object: a change made inside the present one is not noticed.

| Call                                                             | What it makes                                                                                                                                                    |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `p.slider(label, { min, max, value, step?, format? })`           | A number. Anything that sets it is brought within the limits                                                                                                     |
| `p.slider(label, { of, read, write, min, max, step?, format? })` | A slider for one number of a state: `read(state)` finds it and `write(state, number)` returns the next state. Returns nothing. The state may also move by itself |
| `p.choice(label, options, first?)`                               | One of a few words or numbers, as buttons. The first by default                                                                                                  |
| `p.choice(label, options, { of, read, write })`                  | Buttons that change a state: `read(state)` returns the option that describes it, or `null`, and `write(state, option)` the next state. Returns nothing           |
| `p.formula(label, text, names)`                                  | A typed function of the named variables: `f(1, 2)`. Knows `+ - * / ^`, `2x`, `x y`, `pi`, `e` and `sin cos tan atan sinh cosh tanh exp log ln sqrt abs`          |
| `p.step(label, inputs, (...values) => answer)`                   | A value worked out from others, at once. A promise is refused                                                                                                    |
| `p.state(label, inputs, (...values) => start, { carry? })`       | A value with a past. It is dragged, changed by buttons, or moves                                                                                                 |

**When an input of a state changes, the state starts again**, unless you give `carry(old, now, before)`. It returns what survives. `now` and `before` are the lists of input values, so you can see which one changed: `carry: (old, [radius], [radiusBefore]) => …`. If it throws, the page keeps the old state and says why. List only what the start depends on. What only the motion needs goes in the list of the motion.

## Changing them

| Call                                                                           | What it does                                                                                                                                                                                                                                                                                                                                     |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `p.motion(label, state, inputs, (state, dt, ...values) => next, { running? })` | Moves a state or a slider by itself, with a button ▶ that starts and stops it. `dt` is in seconds, at most 0.05. Running from the beginning unless `running: false`. Returns `{ running, start(), stop(), advance(dt) }`. The rule may call `stop()` to end its own run. `advance` moves it once, running or not. In a button, starting or advancing it belongs to the button's undo |
| `p.button(label, () => …)`                                                     | Whatever it changes is one edit. If the page cannot follow, no state changes                                                                                                                                                                                                                                                                     |
| `chart.grab(value, { press, move })`, `space.grab(value, { press, move })`     | Lets the reader drag a value                                                                                                                                                                                                                                                                                                                     |
| `p.undo()`, `p.redo()`, `p.reset()`                                            | There are always buttons for these, and ⌘Z. “Start again” puts every value and view back, and can be undone                                                                                                                                                                                                                                      |

**Grabbing.** `press(pointer, present)` says what is under the pointer. It returns anything you like, called the grip, or `null` for nothing. It is also asked while the pointer hovers, so it should only look. `move(pointer, present, grip)` returns the next value, at the press and at every movement, or `present` to change nothing. A click is a press that never moved. **Taking hold of a value stops its motion**, also with a slider. If two things on one picture could be taken, the `grab` written first wins. A press that takes nothing turns the camera or moves the chart.

To take something without a jump, let the grip be the offset from the pointer to its center. To choose between several things, return an index, or `{ index, offset }` for both. An index of 0 is a grip. `move` keeps a slider's own value within its limits. A number inside a state is yours to limit.

**One undo** is a whole drag, a whole slider movement, an arrow key held down, one button, or one run. It covers sliders. Undo stops the motion of what it brings back, and passes over settings that were refused. What merely follows a change goes back with it and keeps moving.

Return `true` from `press` only if the whole picture may be taken. On a phone a finger could then not scroll past it.

## Showing them

| Call                                                                        | What it does                                                                                                                                                                     |
| --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `p.readout(label, inputs, (...values) => words)`                            | A number or words beside the controls. `null` shows a dash                                                                                                                       |
| `p.chart({ x, y, caption?, share?, height?, … })`                           | A flat chart. The other options are those of a [kit figure](../figure/README.md#the-window), such as `equal`, `log`, `zoom` and `look`                                           |
| `chart.draw(label, inputs, (...values) => marks)`                           | Once for each chart. A list of [marks from `kit/figure`](../figure/README.md), the first at the back                                                                             |
| `chart.window(label, inputs, (...values) => ({ x?, y? }))`                  | Lets the visible part depend on values                                                                                                                                           |
| `await p.space({ up?, radius?, center?, from?, floor?, caption?, share? })` | A picture in space. `radius` and `center` are the ball that should fill it, `from` is the direction of the camera, `floor` a height that catches shadows. `up` is `'z'` or `'y'` |
| `space.draw(label, inputs, (...values) => marks)`                           | As often as you like. Marks from the next table, Three.js objects, nested lists, or `null`                                                                                       |
| `p.panel({ caption?, share? })`                                             | An empty element beside the charts, for something of your own                                                                                                                    |
| `p.show(label, inputs, (...values) => { … })`                               | Puts values on something of your own: an element, a shader uniform, a Three.js object. If the page has to go back, it is called again with the earlier values                    |

**Bright and dark.** Every page has both: add `?look=dark` to the address. All the colors are in [schemes.ts](look/schemes.ts), one entry for each scheme with the same names, and the page, the charts and what is in space read them there. A thing with a role follows by itself. For a shader, `palette` from `kit/page` is the scheme of the page that is open, such as `palette.plus`. For a color that the scheme does not have, give one for each:

```ts
const { tile, other } = inScheme({
  bright: { tile: '#9fb8c4', other: '#f4efe4' },
  dark: { tile: '#2c3e4a', other: '#4d6675' },
})
```

A space with nothing beside it fills the window.

Charts stand in a column beside a space, or in a row without one. `share` is the width relative to the others: 1 for a chart and 2 for a space. In a column it is the height. `height` is the most pixels a chart may take, 560 if you say nothing, and on a phone every chart is about 300 high. `caption` is plain text. With `equal: true` a chart may show more than you asked for. Make an expensive mark for a chart in a step of its own, and it is redrawn only when that step changes. A page may hold several spaces. The light is set for the first view of each, so `from` may point anywhere. A chart also has `figure`, and a space has `scene`, `camera`, `renderer` and `orbit`.

### Marks in space

A mark says what to draw: the data, then the options.

```ts
space.draw('knot', [knot, spot], (knot, spot) => [
  tube(knot, { radius: 0.05, color: 'teal', closed: true }),
  ball(knot.evaluate(spot), { radius: 0.1, color: '#d9481c' }),
])
```

| Mark                     | What it draws                                                                                                  | Its own options                                                                   |
| ------------------------ | -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `tube(curve)`            | A smooth tube around any curve in space                                                                        | `radius`, a number or a function of the parameter, `segments`, `sides`, `closed`                                           |
| `sheet(surface)`         | A surface: `surface([u0, u1], [v0, v1], (u, v) => [x, y, z])`                                                  | `samples: [129, 129]`, `grid: [8, 4]` for lines on it                             |
| `rods(paths)`            | Straight rods through the points of each path. A pair of points is one rod, and `null` in a path lifts the pen | `radius`, `joint` for the balls at the points                                     |
| `arrows(list)`           | An arrow for each `[point, vector]`                                                                            | `radius`, `length` to make them equal, `anchor: 'middle'`                         |
| `balls(points)`          | Many small balls                                                                                               | `radius`                                                                          |
| `ball(point)`            | One large, smooth ball                                                                                         | `radius`, `turn`, a unit quaternion as in [`SU2`](../math/lie/README.md)          |
| `boxes(pairs)`           | A box for each pair of opposite corners                                                                        |                                                                                   |
| `disks(list)`            | A solid disk for each `[center of a face, center of the other, radius]`                                        |                                                                                   |
| `mesh(triangles)`        | A triangle mesh from [`kit/mesh-fields`](../mesh/README.md)                                                    | `vertex`, `corner`, `triangle`: [values for a material](../three/mesh-drawing.md) |
| `turned(mark, R)` | The same mark, turned about the origin by a rotation from [`SO3`](../math/lie/README.md) | |
| `moved(mark, [x, y, z])` | The same mark, shifted                                                                                         |                                                                                   |

- **`role`** says what the thing is for, and the look decides the rest. The names are those of a [flat figure](../figure/README.md#color), so a thing has one color in a chart and in space.

  | Role | For |
  | --- | --- |
  | `surface`, `curve`, `point` | What a sheet, box or mesh, a tube or rods, and balls use when you say nothing |
  | `accent` | What matters most: what is held, moves or was chosen. Arrows use it when you say nothing |
  | `second` | What to compare it with |
  | `outline` | An edge, or a line on something colored |
  | `muted` | What stays in the background |
  | `body` | A solid object that moves |

- **`veil: true`** makes any of them something to see through.
- **To color a surface by numbers**, make its material with `material(role, { back, value, marked, grid, checks })`, outside the drawing. Each may be left out. `back` is the role of the other side. The rest are nodes from `three-study/tsl`. `value`, from −1 to 1, uses the two colors for below and above zero. `marked`, from 0 to 1, fills in what is inside something that matters. `grid` draws a line wherever one of two coordinates is a whole number, so `uv().mul(vec2(12, 6))` makes 12 by 6 cells, and `checks` also darkens every other one. [A bending catenoid](../../demos/bending-catenoid/main.ts) uses two of them. For anything else set the `colorNode`, where `materialColor` is the color of the role.
- **Use a color or material of your own** only for a thing that is that color, such as a globe or metal. Then give no role.
- **`color`** is any CSS color. In a list it may be a function of the index: `color: k => palette[k]`.
- **`material`** is a Three.js material. Make it once, outside the drawing. `paint(color, { opacity, roughness, bothSides })` makes one in the style of the library, and less than full `opacity` is glass, which casts no shadow. To color a surface or tube by its coordinates, set the `colorNode` of a `paint()`, as in [the kit's guide](../three/README.md#color-and-picking).
- **In every list, `null` is an item left out.** A coordinate that is NaN is a mistake, and names the item that has it.
- **Where a curve or surface has no value there is a gap**, and the caption says so. A formula has no value where it divides by zero, and a function of your own where it returns NaN.
- A surface from a [formula](../three/README.md#choose-how-to-write-the-surface) has exact normals.

Each mark takes the same arguments as the drawing of the same name in [`kit/three`](../three/README.md), which is the Three.js object itself. The page keeps the object and updates it when the values change. `mark(make, ['color'])` turns a drawing of your own, with `update` and `dispose`, into a mark.

### The pointer

| In a chart                                                                     | In space                                                                                                        |
| ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| `pointer.at`, the place `[x, y]`, kept inside the window                       | `pointer.hit`, the first thing drawn there, or `null` over nothing                                              |
| `pointer.near(points, pixels = 14)`, the index of the nearest point, or `null` | The same, for points in space. It also finds a point hidden behind something                                    |
|                                                                                | `pointer.on(name)`, the hit on one drawing, whatever is in front of it. `null` if that is not under the pointer |
|                                                                                | `pointer.onPlane(normal, through = [0, 0, 0])`, a point or `null`                                               |
|                                                                                | `pointer.onSphere(center, radius)`, a point. The nearest one if the pointer is off the sphere                   |
|                                                                                | `pointer.beside(point)`, in the plane through that point that faces the camera                                  |
|                                                                                | `pointer.ray`, a Three.js ray                                                                                   |

A `hit` is `{ name, point, index, chart }`. `name` is the label of the drawing, `index` the number of the ball, arrow, box or path of rods in its list, and `chart` the coordinates `[u, v]` on a sheet. The last two are `null` when they make no sense.

Something dragged along a surface hides the surface under it, so take it with `hit` and move it with `on`:

```ts
space.grab(spot, {
  press: pointer => (pointer.hit?.name === 'spot' ? true : null),
  move: (pointer, spot) => pointer.on('torus')?.chart ?? spot,
})
```

## When something fails

Throw `new RangeError('the curve is singular')` in a step to say that these settings have no answer. The page writes “curve: the curve is singular.”

- **A control keeps what was asked for** and turns red. A slider or choice for part of a state does not. Every picture and number stays with the last settings that worked, and motion waits. Until then buttons and drags can change nothing, unless they put it right.
- **A state goes back** to what the page shows, when the drag or the button ends. After a drag that is the last place that worked. A motion that runs into a failure stops there.
- **NaN is always a failure**, in a step, a mark or a readout. Infinity is allowed in a step and nowhere else. If something is absent on purpose, return `null`. Inside `graph(f)` and the other marks that depend on the window, the kit's figure leaves such points out and says so in its corner.
- Any error other than a RangeError also goes to the console, where it can be traced.

The label of a step stands in front of its message, so give it a name the reader knows. A chart keeps the pointer inside its window, so leave room for what should be refused.

In the console, `demo.find('a').value` reads a control, state or step by its label, and `demo.find('a').set(2)` changes it.

## A path that is kept

A trail belongs in the state, so that undo rewinds it. `extend` and `jump` from `kit/paths` do this:

| Call                                            | What it does                                                                                                                                                                                          |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `extend(trail, point, { gap, along?, limit? })` | The list of points with one more, and enough points on the way that none are farther apart than `gap`. A point closer than `gap` to the last is left out. `along(t)` is the way there for t from 0 to 1, a straight line by default. Keeps the last 4000 |
| `jump(trail, point)`                            | Jumps to a point without drawing the way. Many jumps in a row leave only the last                                                                                                                     |

Begin with `[point]`. The type is `Trail<Triple>`, a list of points and `null`. Points may have any number of coordinates, so a path on a surface can be kept in chart coordinates. Draw it with `rods([trail])`, or with `curve(trail)` in a chart.

## Demos to read

[Projective plane](../../demos/projective-plane/main.ts) has a space, a chart and two things to drag. [A surface of revolution](../../demos/surface-of-revolution/main.ts) was written from this page alone, and moves a number up and down. [Curvature and torsion](../../demos/curvature-torsion/main.ts) has two charts and pulls on their graphs. [Choreographies](../../demos/choreographies/main.ts) uses a panel and a material that changes in time. [Rolling home](../../demos/rolling-home/main.ts) has a path that matters. [Two roads to eᶻ](../../demos/complex-exponential/main.ts) has only charts.

## Changing how it looks

The appearance is kept apart from everything above. The colors are in [schemes.ts](look/schemes.ts), and what a role is made of in [roles.ts](look/roles.ts). [studio.ts](look/studio.ts) has light and shadow in space, [page.css](look/page.css) the page, and [paint.ts](../three/paint.ts) the usual finish. A demo that gives roles and no colors follows every change.

For now `?style=plaster` in the address shows a second way to light and finish what is in space, to choose from.
