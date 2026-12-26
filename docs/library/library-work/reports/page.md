# The page: report

**`demos/_shared/page/` holds a picture in space and any number of flat figures.** The five World scenes are rebuilt on it, with a third fewer lines and nothing left of the wiring they repeated. [README for authors](../../../../demos/_shared/page/README.md) · [the first report](demo-page.md), on how the page answers the critic of the prototype.

```sh
npm run dev          # then choose a demo by name
npm run test:page
```

## The five scenes

Lines of `main.ts` and `style.css` together. Every `model.ts` and `check.mjs` is unchanged, and all five checks pass.

| Demo | Before | After | What went |
| --- | ---: | ---: | --- |
| `choreographies` | 211 | 144 | Page layout, two media queries, resizing, disposal of the old tube |
| `projective-plane` | 177 | 114 | The look, the solid and glass switch, spheres, the slider set from code |
| `curvature-torsion` | 218 | 121 | Arrows, spheres, solving and redrawing by hand, the phone layout |
| `torus-matrices` | 239 | 166 | The phone layout, matching the buttons to the matrix |
| `complex-exponential` | 143 | 97 | Redrawing by hand, and the timer of the swing |
| **Together** | **988** | **642** | |

**What got clearer.** Each line now says what a picture depends on. In the old versions one function redrew everything on every frame, with `invalidate` called wherever something changed. Undo, starting again and dragging by touch came for free in all five.

**What did not.** The curve colored by torsion still reaches into the vertices of a tube, as before. `choreographies` keeps its own atlas of 345 buttons and 30 lines of CSS. Two motions keep a number outside the page's values, the direction of the cut and the time of the swing, because a slider or `z` has no room for it. Undo does not see these.

**What is different to look at.** The scenes are on paper, in the page's one look. The dark theme, its switch and the button that hides the controls are gone. The stage is a rectangle beside the figures, so a large scene is cut at its edge, where the old one ran under the text. I compared the same settings side by side: shapes, colors and graphs agree.

## The three ranked pieces from [World batch one](world-one.md)

1. **The wiring.** The page redraws when something changes, when the view turns and when a size changes. A slider can be set from code, `Start again` puts back every value and view as one undo, and **taking hold of a value stops its motion**. Before, a held value moved on at the release. Three of the five scenes had written the other rule by hand, and they were right.
2. **Figures with their own style.** The page sets nothing on `svg`. It overrides two of the kit's figure styles, a least height and a focus ring after a click.
3. **Phones.** One column that scrolls. The picture in space stays in view at the top, so you see what a slider or a graph does to it.

Of the smaller pieces I built what these demos use: `ball`, `balls`, `arrows`, `tube`, `moved` and buttons that describe a state. Fitting a curve to the stage is one line in each of two demos, so it stayed there.

The earlier examples became ordinary demos: `tangent-line` (the README's own example), `rolling-home`, `volume-by-slices`, `krawczyk-box` and `torus-point`. The undo demo has done its work and is gone.

## How I know

- 37 page tests. New ones cover starting again, what undo does while something plays, and stopping a motion by hand.
- A script drove headless Chromium through all five at 1280 × 800 with the mouse and at 390 × 844 with touch events. It used every slider, button and choice and dragged in every figure. It checked the values after each step, and the console was silent. I looked at pictures of all of them at both sizes, and did the same more briefly with the other demos.
- **Touch found a real bug.** A finger pulling a graph up lost it halfway, because the browser took over to scroll. The mouse never showed it.
- `npm run check:kit` now also checks the page and its demos. It passes, and so do all 872 kit tests, unchanged.

## The fresh author

A subagent with only the README wrote [a surface of revolution](../../../../demos/surface-of-revolution/main.ts): a graph with five points to pull, the surface it makes, and a circle to drag on it. `main.ts` has 81 lines. Its first version passed the types, ran, and was never edited. It opened no source file. It found four things, now fixed:

- Undo stayed grey for one frame after a change, and on the loaded machine a quick click was lost.
- A row of buttons turned red though a drag in the picture was to blame.
- The README did not say how to take one of several things without a jump, or that a number inside a state must be limited by the author.
- The name of a step is shown to the reader. The README now says so.

As before, it is the same kind of model as I am.

## What is weak

- Touch was simulated. No one has held a phone. Safari and Firefox are untried, and so are two fingers on the stage.
- On a phone you must scroll by the figures or controls, because the stage takes every finger that lands on it.
- `krawczyk-box` uses the older mathematics in `src/`, which does not pass the strict type check, so only the ordinary one covers it.
- The browser script is not in the repository, because it depends on a Chromium that happens to be on this Mac.
- Changes I still want in the kit are in the [first report](demo-page.md#changes-i-want-in-the-kit). To them I add a tube colored by a function of its parameter.

## For Steve

One question: do you miss the dark page? The choice of a look waits, as you decided, so all five scenes are now on paper. Four of them used to open in the dark.
