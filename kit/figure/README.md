# Flat figures

A figure is **a window on the plane and a list of marks**. A mark is plain data: a curve, a region, points, a field of color or a label. Anything that depends on what is visible, such as axes or the graph of a function, is a function from the window to marks. That is the whole design.

```ts
import { area, axes, figure, graph, label, points, vertical } from 'kit/figure'

const f = (x: number) => Math.cos(x) + x / (1 + x * x)
const chart = figure(document.querySelector('#host')!, { x: [-10, 10], y: [-2, 2] })
let x = 3

function draw() {
  chart.draw([
    area(f, { from: 0, to: x }),
    axes({ x: 'x', y: 'y' }),
    graph(f),
    vertical(x, { role: 'muted' }),
    points([[x, f(x)]], { role: 'accent', size: 10 }),
    label('P', [x, f(x)]),
  ])
}
draw()

chart.grab({
  press: pointer => pointer.near([[x, f(x)]]),
  move: pointer => {
    x = pointer.at[0]
    draw()
  },
})
```

The first mark is at the back. Lists may be nested, and `[]` draws nothing. To change a picture, call `draw` again with the whole new list. The page is updated in place, so this is cheap enough to do while a slider moves. The figure fills its host element, so give the host a height. It redraws itself when the host changes size and when the reader zooms.

## The marks

| Mark                                | What it draws                                                                                                                                                            |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `curve(path, style?)`               | Points `[x, y]` joined in order. `null` lifts the pen. Also takes a curve from `kit/math`, a sampled path from `kit/paths`, or an array of several                       |
| `region(loop, style?)`              | The inside of a closed loop. Give several loops for holes                                                                                                                |
| `points(list, style?)`              | A dot at each point                                                                                                                                                      |
| `field(color, { every? })`          | `color(x, y)` returns `[r, g, b]` or `[r, g, b, a]`, each from 0 to 1, or `null` for clear, so [`phaseColor`](../math/complex/README.md) fits. One sample every 2 pixels |
| `label(text, at, { side?, role? })` | Words beside a point                                                                                                                                                     |

`style` and every other options object below can also hold the settings in [Color](#color), such as `role`. A point is `readonly [number, number]`, exported as the type `Pair`.

Label text can contain `x_1`, `x_{12}`, `e^{-t}` and Greek letters. A label looks for a side of its point that is clear of curves and other labels, and gets a thin leader line if it has to sit farther off. Set `side` to `'n'`, `'ne'` and so on, or `'over'`, to choose it yourself.

## What depends on the window

| Function                                            | What it draws                                                                                                   |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `graph(f, options?)`                                | y = f(x), sampled until it is smooth on the screen                                                              |
| `area(f, { base?, … })`                             | The area between f and `base`, which is 0, another height or another function                                   |
| `vertical(c, style?)`, `horizontal(c, style?)`      | The lines x = c and y = c                                                                                       |
| `line(point, direction, style?)`                    | The whole line. The tangent to a graph is `line([x, f(x)], [1, slope])`                                         |
| `arrows(list, { length?, anchor?, … })`             | An arrow for each `[point, vector]`, as long as the vector or `length` pixels long. [Guide](../three/arrows.md) |
| `contours(f, values, { every? })`                   | The curves f(x, y) = c for each c in the list                                                                   |
| `axes({ x?, y?, place?, grid?, xTicks?, yTicks? })` | Axes with names and round numbers. `place: 'edge'` keeps them at the sides. `grid` is `'x'`, `'y'` or `'xy'`    |

`graph` and `area` accept `from`, `to` and `pins`. The two ends may come in either order. Pins are values of x to sample exactly, for a feature too narrow to be found. Ticks can be a list such as `[[0, '0'], [2, 'a']]`, an empty list for none, or `multiplesOfPi(d)` for multiples of π/d, which thin out when more than 24 are in view.

Write your own in the same way. This marks the middle of whatever is visible:

```ts
import { points, type Window } from 'kit/figure'

const middle = (w: Window) => points([w.fromPixel([w.width / 2, w.height / 2])])
```

**Poles and gaps.** The pen lifts at a pole or a jump. It decides by splitting the interval down to rounding error, so a steep stroke in the picture means that the values in between were found.

**Nothing is dropped silently.** In a `curve` or `field`, `null` is a gap you chose. A color that is NaN throws. In a `graph`, choose the interval with `from` and `to`. A NaN, an infinite coordinate, a function from `kit/math` that says it has no value there, a point ≤ 0 on a logarithmic axis or a label without room is left out, and the figure says so in its corner and in `chart.problems`. `graph(Math.sqrt)` reports that it cannot be drawn for negative x. `graph(Math.sqrt, { from: 0 })` has nothing to report. Two things leave without a word: a label whose point is out of view, and a number on an axis that would touch another label or be cut off by the edge of the picture. If a drawing throws, the last picture stays.

## Color

Every mark has a role, and the look gives each role its color and widths.

| Role                                   | For                                                                                                            |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `curve`, `region`, `point`, `label`    | What each mark uses when you say nothing                                                                       |
| `accent`, `second`                     | What should stand out, and a second thing to compare. With `curve`, they stay distinct for color-blind readers |
| `muted`                                | What should stay in the background                                                                             |
| `axis`, `grid`, `number`, `background` | Used by the figure itself                                                                                      |

A mark can override its role. Lengths are in pixels.

| Setting            | For                                            | Default          |
| ------------------ | ---------------------------------------------- | ---------------- |
| `color`, `opacity` | Every mark but a field                         | From the role, 1 |
| `width`            | Curves and outlines                            | 2                |
| `dash: [6, 4]`     | Curves and outlines: drawn and skipped lengths | Solid            |
| `size`             | Diameter of points                             | 7                |
| `fill`             | Opacity of the inside of a region              | 0.2              |
| `outline: true`    | Draw the boundary of a region                  | `false`          |

To change a role everywhere, or to add one, pass a look:

```ts
figure(host, {
  x: [0, 1],
  y: [0, 1],
  look: { curve: { color: '#a8521f' }, orbit: { color: '#467300', size: 2 } },
})
```

## Dragging and picking

`press` says what is under the pointer and returns anything you like, such as an index, or `null` for nothing. `move` then receives that value at the press and at every movement. `press` is also asked while the mouse hovers, so it should only look.

`pointer.at` is the place in coordinates. `pointer.near(list, pixels = 14)` is the index of the nearest point within that many pixels, or `null`.

- To drag anywhere, let `press` return `true`.
- To choose a point with a click, set the choice in `move`.
- To take a vertical line x = c anywhere along it, test `pointer.near([[c, pointer.at[1]]])`.

## The window

`figure(host, options)` takes `x` and `y`, the intervals to show, and

| Option                                | Meaning                                                                                        |
| ------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `equal: true`                         | Keep circles round. One axis may show more than you asked for                                  |
| `log: 'x'`, `'y'` or `'xy'`           | Logarithmic axes                                                                               |
| `zoom: 'x'`, `'y'`, `'xy'` or `false` | The axes the reader can move. Both by default                                                  |
| `wheelNeedsKey: false`                | Zoom with the wheel alone. By default it needs Ctrl or ⌘, so a page can scroll past the figure |
| `onView(view)`                        | Called with `{ x, y }` when the reader moves the window. `setView` does not call it            |
| `title`, `look`                       | Words for a screen reader, and colors                                                          |

The reader drags empty space to move, or anywhere with Shift held. A double click or the 0 key returns. The arrow, + and − keys also work.

`chart.setView({ x?, y? })` shows another part of the plane, and a double click then returns there. Two figures share an axis when each passes its view on. With `home: false`, a double click in either one returns both to where they began. The margins are the same in every figure, so figures of equal width line up:

```ts
const top = figure(a, {
  x,
  y: [0, 1],
  onView: view => bottom.setView({ x: view.x }, { home: false }),
})
const bottom = figure(b, {
  x,
  y: [0, 9],
  onView: view => top.setView({ x: view.x }, { home: false }),
})
```

`chart.dispose()` removes the figure.

## Saving a picture

From a script, with no browser:

```ts
import { writeFileSync } from 'node:fs'
import { axes, graph, render } from 'kit/figure'

const { svg, problems } = render([axes(), graph(Math.tan)], {
  x: [-5, 5],
  y: [-4, 4],
  width: 480,
  height: 360,
})
if (problems.length) throw new Error(problems.join('\n'))
writeFileSync('tan.svg', svg)
```

`width` and `height` are the size of the whole picture. It keeps 54 pixels of the width and 36 of the height for numbers. `equal`, `log` and `look` work as they do for a figure. A drawing kept in its own file can be used by both a script and a page.

On a page, `chart.render()` returns the same for what is visible now. `chart.render({ width: 480, height: 360 })` chooses another size. The page and the file are written from the same list of shapes. For white paper, pass `look: { background: { color: 'white' } }`.

## Limits

- A graph is first sampled every 2 pixels, and contours every 4. Something narrower that touches no sample is missed. So is a contour where f touches the value without passing it, such as x² = 0. An oscillation much faster than the pixels is drawn as a solid band.
- Label widths are estimated from the letters, not measured from the font.
- A finger can drag and can scroll the page, but cannot pinch to zoom.
- Points and curves are written as SVG text. Pictures of 10,000 points redraw smoothly, and 100,000 take a noticeable part of a second each time.
- A mark is redrawn only if it is a new object or the window moved. Make a large one once and pass the same object again. Do not change its points in place.

Examples: [linear absorption](../../demos/linear-absorption-figure/main.ts), [outer stable norm](../../demos/stable-norm-outer-figure/main.ts), [Riemann sums](../../demos/riemann-sum-figure/main.ts).
