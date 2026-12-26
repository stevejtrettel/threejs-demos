# One system

**A proposal for Steve, 26 December 2026. Nothing here is decided or started.**

The goal is a beautiful engine that can make all of Steve's math graphics, easily, for him and for agents. The mathematics is in good shape. The parts were built and reviewed one at a time, and they do not yet read or fit as one library. This page says what to agree on, what to change, and in what order.

## What the reading found

Five fresh readers each took the whole library with one question. I read the design documents and about two fifths of the code, and ran the claims that matter most here.

- **It works.** Someone new made three graphics with it, each about 40 to 55 lines, all running on the first try. Ten programs that cross several modules all ran, and 34 of their 281 lines were glue.
- **The way in is hidden.** That same newcomer read about 15,000 words before learning how to start. No guide mentions the demo page, which is what makes this easy. The main README of the repository recommends the old `App`, and the design page opens with a `kit/studio` that was never built.
- **The seams are where computed things become pictures.** Points come in three forms, geodesics in three systems, and shapes in space are drawn in two dialects.
- **Some mixtures are silently wrong.** Two Hopf modules order the four coordinates differently. Complex colors run from 0 to 1 and figure colors from 0 to 255.

## The shape

Four layers. Each uses only the ones above it.

| Layer | Holds |
| --- | --- |
| **Mathematics** | Numbers and formulas. Spaces, maps and metrics. Groups. Flows. Surfaces, meshes and fields. Knows nothing of drawing. |
| **Subjects** | Work on one question: stable norms, the three-body problem, light cones. Uses the mathematics. Nothing in the library depends on it. |
| **Drawing** | One list of things to draw, in the plane and in space. |
| **Page** | Holds a graphic together: pictures, controls, motion, undo, phones. The way in. |

## Seven agreements

### 1. A point is a plain list of numbers, and a curve is anything with a domain and `evaluate(t)`

Today a point can be `[x, y, z]`, a `Vec3`, or a `Float64Array`. A geodesic from `kit/math/motion` cannot go into `tube` without conversion.

*Why it is so.* `Vec3` came first, from `math-lib`, so that dense sampling could write into shared storage. Later modules chose plain lists because they can be saved and sent to workers. The Lie group report left the choice to Steve.

*Proposal.* Functions return plain lists, of any dimension, so a curve can live in S³. Drawings and `lift` accept all three forms. The `Vec3` views stay inside the sampling code, where they earn their speed. Only 4 of the 84 demos that use the library build a `Vec3` themselves.

*Cost.* `p.add(q)` becomes `add(p, q)`. Choosing the position out of a longer state stays explicit, because a state is not a point.

### 2. One metric and one geodesic

There are three systems, and they agree to about 10⁻¹⁰: `metric` with an angle and a distance, `geodesicProblem` from a connection, and `metricOn` in any dimension.

*Why it is so.* The first is fast, needs only derivatives, and gives transport, curvature and focal points. The third needs a formula, and gives any dimension and signature.

*Proposal.* Unify what the author sees, and keep both calculations. Every metric has `at(p)` and `geodesic(p, v, to)`, and every geodesic can be drawn. Metrics on surfaces add launch by angle, transport, curvature and focal points. A connection that comes from no metric keeps its own launch.

### 3. One convention for S³

Unit quaternions as in `SU2`, one projection, and one parameter on a fiber. The picture that the older Hopf code draws becomes a named projection, so `hopf-links` and `pinkall` look the same.

### 4. One way to draw

`kit/figure` describes a picture by plain data: `graph`, `curve`, `points`. The page does the same in space, with its own `tube`, `sheet`, `rods`, `arrows` and `boxes`. `kit/three` has the same names with other arguments, as objects that you update yourself.

*Proposal.* The descriptions move into the library, with one signature each, such as `tube(curve, { radius, color })`. The updating objects stay underneath for custom work, and all of them change with `update`. The page's own instancing code goes, and `rods` moves onto the code that `boxes` and `arrows` share. That also repairs nearly vertical rods, which can miss their joints. Colors run from 0 to 1 everywhere. A place where a function has no value leaves a gap in every kind of picture, and the picture says so.

### 5. One word, one meaning

Seventeen names mean different things in different modules. The main ones:

| Now | Proposal |
| --- | --- |
| `solve` for an ODE, and for a prepared problem | `integrate` for the ODE |
| `prepare` for a formula, and for a problem | `compile` for the formula |
| `Space` for coordinates, and for storage | `Layout` for storage, as [design.md](../design.md) decided |
| `Chart` for a rectangle, and for a piece of an implicit surface | another name for the second |
| `show` meaning "draw this" and "draw the first n" | `update` and `showFirst` |

`arrows` in the plane and in space stay the same word, because they are the same idea.

### 6. One way to say it stopped

There are at least six. Use the one that `design.md` chose: `kind` is `complete`, `partial` or `failed`, with a reason. `requireComplete` then works on everything, including recordings. Bad input still throws.

### 7. One voice

One formatter, run once in a commit of its own. Functions a person can take in at a glance. The best modules, `lie`, `special`, `complex` and `mesh`, set the standard. The mid-December core gets the most work: `taylor.ts`, `flow.ts`, `continuation`, `geometry`, `trails.ts`.

## What moves and what goes

- **To subjects:** `stable-norm`, `three-body` with `regularize`, and `light-cone`.
- **Back to their demos:** `free-fall` and `coordinate-view`, which serve one demo each.
- **Delete:** surface snapshots. Only tests use them, though the README presents them, so this needs Steve's word.
- **Stays though little used:** standard mathematics such as SVD and Legendre functions.
- **Untouched:** `src/` and the older demos, as an archive. The main README says so.

## The way in

The page moves into the library as `kit/page`. Its reviewer would wait, because the look is not chosen. I would move it now and keep the look as one replaceable part, because the page is the first thing anyone needs.

The front README becomes one page: what this is, a template of about ten lines that runs, a table of pictures, a table of mathematics, and how to check a graphic. Everything else is linked from it.

## Order

1. Formatting alone.
2. Points, curves, names and results.
3. Metrics, geodesics and S³.
4. Drawing, then the page.
5. Move the subjects, and write the front README.
6. **The test:** fresh agents make ten new graphics from that README alone, spread across Steve's mathematics. Steve judges whether they are beautiful.

Each step ends with every test passing and the demos type-checked. New names change their users in the same commit, with no old spelling left behind. No new mathematics goes in before step 6.

## What comes after

Three gaps matter most, in this order.

1. **Spaces with models.** Sⁿ, Eⁿ and Hⁿ with their isometries, mirrors included, and one geometry seen in several models. World had this in its collision code. The groups refuse mirrors today, so triangle tilings cannot be written.
2. **Formulas on the GPU.** The formula language has twelve operations and could be translated for shaders. This serves large ensembles and smooth color pictures.
3. **Stills and films** for publication.

Agreement 1 already allows curves in S³, so the first gap needs no second redesign.

## Where this could be wrong

- **Unifying too much.** The readers prefer single forms, and some of these differences were deliberate. Where two calculations differ in speed or in what they need, this keeps both and joins only the interface.
- **Descriptions may be too slow or too narrow** for scenes with their own shaders or thousands of moving parts. That is why the updating objects stay.
- **Speed.** Plain lists make garbage. Measure moving sheets and tubes before and after step 2, and stop if they slow down.
- **The newcomer was an agent**, and the same kind that wrote the library. A person may stumble elsewhere.

## Decisions for Steve

1. Points as plain lists, instead of objects with methods.
2. The page as the standard way to make a graphic, inside the library.
3. Subjects kept apart from the core, and surface snapshots deleted.
