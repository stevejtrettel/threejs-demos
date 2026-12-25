# The demo page: report

**`experiments/page/` is a second, clean version of the page that holds a demo together.** It is an experiment and not part of the kit. [Every call, on one page](../../../../experiments/page/README.md) · [tests](../../../../experiments/page/tests)

```sh
npx vite --config experiments/page/vite.config.ts     # http://localhost:5226
```

1. `?demo=undo` shows the same small demo twice. On the left undo covers sliders, on the right it does not.
2. `?demo=iterated` was the prototype's worst moment. Drag the lower left corner to x < 0 and type `log(x) + y`.
3. `?demo=rolling` and `?demo=krawczyk` are the critic's other two demos, rewritten.
4. `?demo=tangent` is the example in the README, and `?demo=torus-point` was written by a fresh subagent from the README alone.

## How it works

A page is a list of controls, states and steps, in the order you wrote them. Every change goes to what is *wanted*. The page then works out every step and drawing for the wanted values, and shows them only if all of them succeed. Otherwise it puts back any drawing already made and keeps the last wanted values that worked. That is Steve's rule about failure, and it is about sixty lines, in [`settle.ts`](../../../../experiments/page/core/settle.ts).

Three things follow from it.

- **A control shows what you asked for. A picture shows what the page has.** A slider in a bad place stays there in red. A dragged point has nothing to show a bad place with, so it goes back at the release.
- **Undo puts old values back.** It never calculates. Undoing a slider also returns, exactly, any state that the slider restarted.
- **Time waits** while the page cannot follow a control.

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
- **The random tests found two mistakes in my undo**, both about states changed while the page was failing. I also broke the core in eleven ways. The tests caught nine, and I added tests for the other two.
- The volume agrees with the exact 8.799592. Rolling around a latitude is the limit of short great circles, to second order.
- I used every demo in the built-in browser, with real drags of points, sliders and corners in the charts and in space.
