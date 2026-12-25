# Figures: report

**`kit/figure` works, with three demos rebuilt on it.** [README](../../../../kit/figure/README.md) · [tests](../../../../test/kit/figure.test.mjs)

```ts
const chart = figure(host, { x: [-10, 10], y: [-2, 2] })
chart.draw([area(f, { from: 0, to: x }), axes({ x: 'x', y: 'y' }), graph(f), vertical(x), points([[x, f(x)]])])
chart.grab({ press: p => p.near([[x, f(x)]]), move: p => { x = p.at[0]; draw() } })
```

Everything the eleven World scenes need from a graph figure is in those lines: axes, a graph with breaks, a filled area, a point to drag and a line at x.

## Why it is built this way

**The study** drew on a page with its own steps and state. The kit has neither, and its rule is that the author decides when to compute. So a figure here only receives a drawing. I kept the study's settled idea, marks and functions of the window, and its reasons for SVG and for picking in pixels.

**The kit's nearest relative** is `tube`, which returns an object with `update(curve)`. My second design followed it: `const c = chart.curve(path)`, then `c.update(next)`. It makes the author keep a handle for each mark, add and remove marks as things change, and manage their order. With `draw(list)`, the list is the whole picture and its order. I chose that. The saving that handles would give comes back another way: a mark that is the same object keeps its shape.

**The demos.** `oscillator-linear-absorption` used a 3D scene because that was the house way to get sliders and resizing. `stable-norm-outer` used Canvas because it has no 3D. World drew graphs as lit tubes on purpose, as objects on a board. The rebuilt Riemann sum is a flat teaching picture, not a copy of that scene. World's block showing the partial sum became a second graph.

## What works, and how I know

| Claim | Evidence |
| --- | --- |
| Poles and jumps break, steep rises do not | tan, 1/x at 200 positions of the pole, floor, atan(10⁶x) |
| Graphs are accurate | Within 0.2 pixel between samples, also zoomed by 10⁸ and on log axes |
| Areas are right | Three integrals from calculus, to 10⁻⁴ or better |
| Contours are right | Circles to 10⁻⁴. None drawn along a pole or a jump |
| NaN is reported and not drawn | Curves, regions, points, graphs, areas, contours, log axes |
| Labels avoid curves and each other | 33 positions on a sine curve, and a crowd of 60 |
| Fields are valid PNG | Read back by `pngjs` |
| Three main colors stay distinct for protan, deutan and tritan vision | Simulated with the matrices of Machado and others (2009). Main text has contrast of at least 4.5 |
| The export matches the screen | In Chrome at a whole-number size, two demos are identical in every pixel value. The Riemann sum differs in 361 of 5.6 million values. At a fractional size, 96 of about 2.9 million values differ by more than 8 of 255, in scattered spots |
| Dragging, zooming and linked axes | Real mouse, wheel and touch events in headless Chrome |
| The rebuilt outer polygon agrees with the original page | Outer area to four decimals, at four cutoffs in both modes |

I broke the code in eight places, one at a time. The tests caught seven. The eighth, joining contours in a saddle cell, passed, so I added a test that now catches it.

The full suite passes: 550 tests, 519 existing and unchanged and 31 new. `npm run check:kit` and `tsc -p kit/figure` pass.

## What the fresh reader found

A subagent with only the README drew Newton's method and a pendulum portrait on the first run. It found one fault, now fixed: a value of exactly 0 on a logarithmic axis vanished without a report. It also listed settings the README did not explain, and I added them.

## Left out

- Pinch zoom on a touch screen, TeX, a legend and arrowheads.
- Bars, stems and arrows for values off the picture. Each is a few lines from `region` or `curve`.
- The study's faster way of writing dots. With 100,000 dots mine takes about three times as long as the study's, measured side by side. A Hénon–Heiles section would notice.
- Safari, Firefox and a visible window were not tried. The browser checks were scripts of mine and are not in the repository.

## What surprised me

- The study's sampler passed 20 million evaluations of sin(1/x) without finishing. Mine stops after 500 in each first interval.
- The study's contours draw a false line along a pole, because the sign changes there. Mine bisect each crossing.
- After a deep zoom, long numbers on the y axis would lose their first digits at the edge and read as other numbers. They now move inside.

## Changes wanted in existing files

1. `package.json`: add `&& tsc -p kit/figure` to `check:kit`. Until then **`check:kit` does not look at this folder**. I ran that command separately and it passes.
2. `scripts/check-kit-imports.mjs`: add `'figure'` to `roots`, and let it read `kit/paths` by changing `root === 'geometry' && readers.has(name)` to `(root === 'geometry' || root === 'figure') && readers.has(name)`. Only `figure.ts` and `pointer.ts` use the browser. The rest runs in Node.
3. `kit/README.md`: a row in the table of guides.
4. `demos/stable-norm-outer-figure` uses `demos/_shared`. After the merge it could use `kit/math/stable-norm`.

## Only Steve can decide

1. The default colors: blue, orange-red and teal on the warm paper of the flat demos.
2. Whether `graph(Math.sqrt)` should mention the missing half every time. I kept it, because silence is how wrong pictures get believed.
