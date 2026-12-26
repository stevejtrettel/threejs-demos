# The page: review

**Merge without these parts:** `dispose` on the page, a chart and a space. They are already removed on the branch. I would write the next demo on this page tomorrow.

[The module](../../../../demos/_shared/page/README.md) · [its report](page.md)

The rule at its center, that the whole page changes or none of it does, held against everything I tried. What broke was at the edges: which changes make one undo, and what browsers do with sliders and text fields.

## Attacks that worked

Each is fixed in a commit of its own. Those marked with a star have a test that failed before.

| What happened | Now |
| --- | --- |
| ★ **Typing a letter in a formula and deleting it switched off undo and “Start again” for good.** The browser sends no `change` for text that ends as it began, so the page thought it was still held | Leaving the field ends the edit |
| ★ A button that set a value and started its motion made two undos in the wrong order. Undoing twice went to a value that came later | One undo |
| ★ A button that called `advance` could not be undone | One undo |
| ★ A button that read a value half way and then failed left half of its work | All or nothing. A drag still ends at the last place that worked |
| ★ A button that threw after starting a motion left it running | It is stopped again |
| ★ With two fingers, changing a value while it was held gave undos in the wrong order | It belongs to the hold |
| ★ A slider from 0 to 2π with the default step stopped at 6.25 | It reaches 2π exactly |
| ★ Holding an arrow key made an undo for each repeat | One |
| “Start again” replaced the window of a chart that `chart.window` had worked out by the one first asked for | It goes back to the computed one |
| ★ “Start again” left an unreadable formula standing | It is cleared |
| A second finger lifted from a chart ended the drag of the first | It does not |
| On a phone held sideways the pictures shrank to a few pixels | They keep 280 pixels and the page scrolls |
| ★ A step that returned a promise passed it on as its answer | Refused, with a reason |
| A picture in space that failed to load said “Loading…” for ever | It says why |

The four without a star have no automatic test. I saw the computed window and the sideways phone fail in the browser, and then work. I found the second finger and the endless “Loading…” by reading, and checked only the repaired versions, the fingers with made-up events.

## Attacks that failed

- Errors in a step, a mark or a drawing part-way through an update. Sheets and tubes also stay whole when their function throws, because the kit works out a new shape before it changes the old.
- 240 updates of a sheet and a tube: the count of geometries, buffers and textures on the graphics card did not move.
- Values set far outside a slider, motion into a failure, and undo during and after a run, in `complex-exponential` and `projective-plane`.
- 375 × 812: nothing is wider than the screen in `torus-matrices` and `projective-plane`.
- Ten small breaks in the code. The tests caught eight. I added tests for the other two: a button pressed during a run, and a state that leaves the limits of its slider.
- **Calculations that finish out of order cannot happen**, because every step answers at once. The price is that a slow step freezes the page.

As a trial I wrote a new graphic, Hopf circles on a torus with the point of the sphere to drag. It took about 25 lines, was right the first time, and looked good. I had read the source by then, so this is weaker evidence than the report's fresh author.

## Is it the right thing, in the right place?

**Yes to the first.** An author writes values, what depends on them, and pictures. Undo, failure and the phone come free.

**It should stay in `demos/_shared` for now.** It carries a look, a layout and a light, and the choice of looks is still open. `core/` knows nothing of a browser or of Three.js. That half could join the kit when something other than a demo page needs it.

**What would not fit a clean whole library:**

1. **`rods`, `tube` and `sheet` exist twice**, here and in `kit/three`, with different arguments. `rods` differs most: pairs of points here, whole paths there. The kit should own the drawing, and the page only the description. `mesh`, `balls`, `arrows` and `boxes` have no plain counterpart in `kit/three`, and belong there.
2. **`lift` means two things.** Here it raises the pen of a trail. In `kit/math` it carries a path to a surface.
3. **`slider` and `choice` each have two forms**, one that returns a value and one that returns nothing. A name of its own for the second would be easier to read.
4. `stage.ts` is a good general stage for space, usable without a page. It is hidden here.

I changed none of these, since they are the interface.

## What remains weak

- A long calculation in the background has no home. If its answer is put into a state, that makes an undo of its own.
- Undo does not see a number kept outside the page's values, such as the direction of the cut in `projective-plane`.
- The camera and the points in a chart cannot be moved by the keyboard. Sliders and buttons can.
- No real phone, Safari or Firefox. I did not use every control of the five scenes again.
- The chart, the layout and the space have no automatic test. The controls now have one, on a stand-in for the browser.

## Final checks

Page tests: 49 of 49. Kit tests in three shards: 249, 324 and 299, together 872, none failing. `npm run check:kit` passes, and so do the `check.mjs` of the five scenes.
