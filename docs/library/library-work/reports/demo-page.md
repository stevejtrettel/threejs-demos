# The demo page: first report

**The page has since moved to `demos/_shared/page/`. Read [the newer report](page.md) first.** This one says how the page answers the critic of the prototype. Its links to `experiments/page/` and `?demo=` no longer work, and the option `undoSliders` is gone.

**`experiments/page/` is a second, clean version of the page that holds a demo together.** It is an experiment and not part of the kit. [Every call, on one page](../../../../experiments/page/README.md) · [tests](../../../../test/page)

```sh
npx vite --config experiments/page/vite.config.ts     # http://localhost:5226
```

1. `?demo=undo` shows the same small demo twice. On the left undo covers sliders, on the right it does not.
2. `?demo=iterated` was the prototype's worst moment. Drag the lower left corner to x < 0 and type `log(x) + y`.
3. `?demo=rolling` and `?demo=krawczyk` are the critic's other two demos, rewritten.
4. `?demo=tangent` is the example in the README, and `?demo=torus-point` was [written by a fresh subagent](#the-fresh-author) from the README alone.

## How it works

A page is a list of controls, states and steps, in the order you wrote them. Every change goes to what is *wanted*. The page then works out every step and drawing for the wanted values, and shows them only if all of them succeed. Otherwise it puts back any drawing already made and keeps the last wanted values that worked. That is Steve's rule about failure, and it is about sixty lines, in [`settle.ts`](../../../../experiments/page/core/settle.ts).

Three things follow from it.

- **A control shows what you asked for. A picture shows what the page has.** A slider in a bad place stays there in red. A dragged point has nothing to show a bad place with, so it goes back at the release.
- **Undo puts old values back.** It never calculates. Undoing a slider also returns, exactly, any state that the slider restarted.
- **Everything else waits** while the page cannot follow a control. Motion stops, and buttons and drags change nothing unless they put it right. Undo passes over settings that were refused.

**Why the prototype was built differently.** As far as I can tell from its code, each step kept its own last good answer so that a slow background task would not hold up the rest of the page. The same machinery then handled failure. This page has no background tasks, so nothing needs it.

**The other design I considered** checks every number before drawing and never takes a drawing back. That is not enough. A sheet or a graph calls the author's function while it is being drawn, so it can fail then. Drawing again from the earlier description costs nothing until something fails.

## The critic's points

| Point | Now |
| --- | --- |
| **1.** NaN passes in silence | A step, mark, readout or control refuses it and names the item: “image K(X): the second end of box 0 is at (NaN, 0, 0)”. `null` is absent on purpose |
| **2.** Sliders leave their limits | Whatever sets a slider is brought within them. A state that leaves the limits of its slider by itself is an error |
| Changing an input empties the history | It stays. Tested with and without sliders in undo |
| Undo jumps over a run | A run is an undo of its own, and undo stops what it brings back |
| `carry` cannot tell which input changed | It receives the inputs now and before |
| A slider cannot show a value that moves | `p.slider(label, { of: state, read, write, … })`. `krawczyk` has its radius slider again |
| A failed `carry` restarts in silence | The page keeps the state and says why |
| **3.** A failed page shows two problems | One set of values everywhere, readouts included |
| **4.** Charts have no numbers, text or hiding | They are `kit/figure`. `chart.window` lets the range depend on values |
| **5.** Nothing says what exists | One page of calls |
| `trail` records pictures | Removed. `extend` keeps a path in the state and fills in long moves along the true way |
| Run/Stop copied by hand | `p.motion` makes the button |
| Raycasting inside `press` | `pointer.hit` gives the drawing, the number of the item, and the chart point on a sheet |
| Two ways to drag | One, `grab`, the same in a chart and in space |
| Reading an unlisted input: two rules | One. What the page calls by itself must list it. What the reader causes may read anything |
| `advance` does nothing when paused | It moves once, running or not |
| Formula errors only in a tooltip | Written beside the box. `xy` and `ln(x)` are now read |
| The message covers the introduction. No sign of loading | It has its own line. Both the page and a space say “Loading…” |
| `Object.assign(window, …)` in every demo | Gone. `demo.find('radius')` in the console |
| A ball with an orientation, a smooth sphere | `ball(center, radius, color, { turn })` |

**What remains.** A typed formula still has no derivative. There are no labels in space. Turning the view by hand and copying the camera into the code is still not possible. `sin x` without parentheses is refused, with a message that says so. GPU fields and large data are untested, as they were for the critic.

## What I kept, changed and dropped

**Kept:** steps with explicit lists, in file order. Whatever `press` returns is the grip. One gesture is one undo. Holding something pauses its time. Marks as descriptions that refill their objects. Equal answers let later steps rest. The light and the look.

**Changed:** undo belongs to the page and not to each state, because a slider and the state it restarts must go back together. Motion is declared apart from the state, with its own list. That is how a speed can change without restarting anything. Commands are gone, since a button can simply change a value.

**Dropped, and what it would take to have them again:**

- **Background tasks**, with families of them. The prototype's tested rule let some of the page run ahead of a slow answer. That is at odds with a page that changes as a whole. The natural version here works out the whole page for one set of values in the background and shows it when complete. Then everything moves at the speed of the slowest part. This is a decision, so I left it.
- **Saving and reopening.** The page knows all its values, so it is short. It needs a rule for states that are not plain data.
- **Throwing** a thing by letting go while it moves, reusing answers item by item in a list, `shift` drags, and saving a picture. No demo here needed them.

## How I know

- The ten numbered traps are ten [tests](../../../../experiments/page/tests/traps.test.ts), and all pass.
- 400 random pages with steps that refuse some values, each given 40 random slider moves, state changes and undos, always show what a plain function of the last working values gives. 600 random sessions of drags, sliders and runs are undone to the start and redone exactly.
- **The random tests found two mistakes in my undo**, both about states changed while the page was failing. I also broke the core in eleven ways. The tests caught nine, and I added tests that catch the other two.
- The volume agrees with the exact 8.799592. Rolling around a latitude is the limit of short great circles, to second order.
- I used every demo in the built-in browser, with real mouse drags of points and sliders, in charts and in space.
- Time for one change, with everything it redraws but not the GPU: 0.1 ms for the box in `krawczyk`, 6 ms for its center with 400 interval tests, 2.5 ms for the slice in `iterated`, 9 ms for its region, 0.3 ms for the rolling ball. The critic measured 0.2, 8 to 11, 2 to 3 and 16 to 28 for the first four. The machine was shared, so read these as sizes only.

**Not checked:** touch, a long run in a visible window, Safari and Firefox. The browser pane was often throttled, so I cannot say that motion is smooth.

## The fresh author

A subagent wrote a [linked torus and chart](../../../../experiments/page/demos/torus-point.ts) with only the README. The first version passed the types and ran. It found these, all now fixed:

- **A ball dragged along a surface hides the surface**, so `pointer.hit` was useless in `move`. It wrote 25 lines of ray marching to get around that. I added `pointer.on('torus')`, and then took those lines out of its demo.
- Undo could land on a refused setting.
- Many jumps piled up in a trail. `lift` now keeps only the last. I removed its workaround for this too.
- Two sentences of a message ran together, and the README left about ten small questions open.

It is the same kind of model as I am, so this says little about how a person would fare.

## Changes I want in the kit

- `figure.grab` should say when the reader lets go. I listen for the browser's own event on its element.
- `kit/three` could offer the chart point of a hit on a `sheet`. Its README gives the formula, and I copied it.
- If the marks in space are liked, `web/marks.ts` belongs beside `sheet`.

**An error in an existing demo.** The critic found that `demos/certify-krawczyk` tells the reader “the box is too small to contain the root” in cases where the root is inside. The rewritten demo says “K(X) slips out”. I left the original alone.

## For Steve to decide

1. **Should undo cover sliders?** Open `?demo=undo`. I would keep it on. A slider often restarts something, and then undo is the only way back to the lost work. It is `undoSliders` in `page({ … })`.
2. **May part of a page run ahead of a slow calculation?** Background tasks wait on this.
