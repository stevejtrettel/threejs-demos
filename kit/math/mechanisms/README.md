# Mechanisms

Straight bars and joints on any graph, in the plane or in space: motion, dragging, singular poses, and the curvature of the space of poses. Import from `kit/math/mechanisms`.

Four unit rods hang in a chain between two pins:

```ts
import { drag, dynamics, gaussCurvature, mechanism } from 'kit/math/mechanisms'

const rods = mechanism({
  points: [
    [0, 0],
    [0, -1],
    [1.5, -1.5],
    [3, -1],
    [3, 0],
  ], // a rough drawing
  pins: [0, 4], // joints 0 and 4 stay fixed
  bars: [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 4],
  ], // pairs of joints
  lengths: [1, 1, 1, 1], // so the drawing is corrected
})

const law = dynamics(rods, { step: 0.01, gravity: [0, -1] })
const run = law.run(law.launch(rods.start), 10) // released from rest, for time 10
run.kind // 'complete'
rods.joints(run.at(4.2).pose) // five points [x, y] at time 4.2

const moved = drag(rods, rods.start, 2, [1.3, -1]) // bring joint 2 to (1.3, −1)
moved.kind // 'complete': the joint is there, and moved.pose is the pose
gaussCurvature(rods, rods.start) // the poses form a surface
```

**A pose is one list of coordinates:** joint 0, then joint 1, and so on, pins included. A velocity has the same layout. Its entries at pins are ignored. `rods.joints(pose)` splits a pose into points. Poses, velocities and states are `Float64Array`s. Coordinate k of joint j is entry `d*j + k`, where the dimension d is 2 or 3, as many as the points have.

## Building one

`mechanism(graph, options)` takes the graphs of [`experiments/math/linkages`](../../../experiments/math/linkages/examples.ts) unchanged.

- Without `lengths`, the points are the starting pose and give each bar its length. With them, the points are a first guess. `rods.start` is the pose found, and it throws if there is none nearby.
- `rods.assemble(points)` corrects any other drawing. Use it to choose a different assembly of the same bars. It promises nothing about which nearby pose it finds.
- `jointMass` (default 1) and `barMass` (default 0) are a number for all, or a list. A bar's mass is spread evenly along it.
- Bars that cross are not joined, and pass through each other.
- Which bars are independent is decided at `rods.start`. If another assembly of the same bars is of a different `kind`, build a second mechanism with that pose as its points.
- To mark a point on a bar, brace it with a joint **off the line**. Three joints in line with a bar between each pair do not work. That shape is `'locked'`, and a run refuses to move it. For the middle M of a rod from A to B, add a joint C to the side and use the bars AM, MB, AC, CB and MC.

In space, rigid bodies need bracing in space too. A flat piece of triangles can fold.

## Motion

`dynamics(mechanism, { step, gravity, damping, order })` describes the law. Only `step` is required. Gravity is an acceleration, zero by default, as is `damping`. The `order` is 2 or 4, by default 2. To choose a step, halve it and compare. Then:

- `law.launch(pose, velocity, speed)` makes a state. It keeps the part of the velocity that the bars allow. Leave out the velocity to start at rest. Give a speed, measured in the kinetic metric, to rescale. **A state is a pose followed by its velocity**, not by momenta as in [`kit/math/motion`](../motion/README.md), and events see the same.
- `law.run(state, time, { events, maxSteps })` follows it from time 0. Run backward with a negative time. Continue from `run.y`, the last state. In an animation, call `state = law.run(state, 1/60).y` on every frame, and look at `status`.
- `law.energy(state)` is kinetic plus potential energy, so `law.energy(run.y) - law.energy(start)` is the error of an undamped run.

```ts
// Time the swings of joint 2 by its crossings of the line x = 1.5, moving right.
const middle = {
  name: 'middle',
  g: (_t: number, state: Float64Array) => state[2 * 2]! - 1.5,
  direction: 1 as const,
}
const swings = law.run(law.launch(rods.start, [0, 0, 1, 0, 1, 0, 1, 0, 0, 0]), 20, {
  events: [middle],
})
swings.events.map(event => event.t)
```

A run is `'complete'` if it reached the time asked for, or a terminal [event](../motion/README.md#running-and-reading-a-system) before it, `run.endedBy`. Otherwise it is `'partial'`, or `'failed'` if it never moved, for one of these reasons:

| `run.reason`     | Meaning                                                                    |
| ---------------- | -------------------------------------------------------------------------- |
| `'singular'`     | The bars became dependent. See [below](#singular-poses).                   |
| `'locked'`       | A bar would have to stretch                                                |
| `'tooManySteps'` | More steps than `maxSteps`, 100,000 by default, or more halvings than that |
| `'stepTooSmall'` | The step is lost in rounding                                               |

In every case `run.t` and `run.y` are the last good time and state, and `run.at(t)` gives `{ pose, velocity, state }` up to there. `run.events` lists the events found. At the end of each step the bars have their lengths to rounding. Between steps `run.at` uses a cubic, which misses them by about step⁴. That is fine for drawing. To drag or measure curvature from such a pose, correct it first with `rods.assemble(rods.joints(pose))`. The last state `run.y` needs no correction, even where an event stopped the run.

Without gravity or damping, motion is a **geodesic** on the space of poses with the kinetic metric. At speed 1, time is arc length.

**The method** is RATTLE, which is second order. `order: 4` is more accurate at five times the cost. Both are symplectic, so energy errors stay bounded instead of growing. Near a singular pose, and where a step is too long to be sure of the way, steps are cut in half, and `run.halvings` counts this. Then the energy can wander slowly. If it is not 0 and energy matters, use a smaller step.

**Damping** is a force of −`damping` times the momentum. Free motion then follows the same path as without it, more slowly, and its energy decays as exp(−2 · `damping` · t). Friction in the hinges would be more physical, but would change the path.

## Dragging

`drag(mechanism, pose, joint, target)` brings a joint toward a point and returns `{ pose, gap, status }`, where `gap` is the distance left.

- The joint only gets closer, and the result is on the same branch. The mechanism could really be moved there. [Why](step.md).
- `status` is `'arrived'`, or `'edge'` where no small motion brings it closer. That is the nearest reachable point only locally. It can also be `'singular'`, `'locked'`, or `'unfinished'` when it ran out of steps. Then drag again from the new pose.
- An arm pulled straight back along itself has to bend one way or the other. `drag` picks one. Both are on the same branch.
- A pinned joint throws.

## Singular poses

Where the bars are dependent, two motions can cross, and the bars do not say which to follow. **The mechanism stops there and says so.** It never chooses for you. A run stops within a step of it, with status `'singular'`, and so does a drag. Launching from a singular pose throws `SingularPose`.

```ts
const flat = mechanism({
  // a parallelogram, lying flat
  points: [
    [0, 0],
    [1, 0],
    [3, 0],
    [2, 0],
  ],
  pins: [0, 3],
  bars: [
    [0, 1],
    [1, 2],
    [2, 3],
  ],
})
flat.inspect(flat.start).kind // 'crossing'
```

| `kind`        | Meaning                                                                                                                                                  |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `'regular'`   | Independent bars                                                                                                                                         |
| `'redundant'` | Dependent bars, but every motion keeps them all to second order. Motion works, and refuses if a bar would stretch after all.                             |
| `'rigid'`     | Nothing moves, even to first order                                                                                                                       |
| `'locked'`    | The shape can start to change, but nothing passes to second order. So the shape is rigid. It is refused even where it could swing or tumble as one body. |
| `'crossing'`  | The shapes nearby form a quadratic cone                                                                                                                  |
| `'undecided'` | Dependent bars, and this test cannot tell. Look for joints in line, or start from another pose.                                                          |

At a crossing, or where it cannot tell, the mechanism is refused.

`inspect` also returns the `rank`, the first-order `motions` and the self-`stresses`, one number for each bar. After a run stops, `inspect(pose, 0.05)` treats nearly dependent bars as dependent, and so describes the singular pose nearby. If it says `'regular'`, the run stopped too far away. Use a smaller step.

`mechanism.at(pose).margin` measures the distance from a singular pose. A single bar has 1. Below `smallestMargin`, an option of `mechanism` that is 0.001 by default, a pose counts as singular, and `at` throws a `SingularPose` with the margin in it. Margins shrink as bars are added, so with many bars you may need to lower it.

## The space of poses

Near a regular pose, the poses form a surface of some dimension with the kinetic metric. No coordinates are needed.

- `motions(mechanism, pose)` is an orthonormal basis of its tangent space.
- `gaussCurvature(mechanism, pose)` needs two degrees of freedom. `sectionalCurvature(mechanism, pose, v, w)` works for any two or more.
- `secondForm(mechanism, pose, v, w)` is its second fundamental form. `secondForm(…, v, v)` is the acceleration of free motion.
- Curvature throws for a velocity that stretches a bar, and `Locked` at a locked pose. Project other velocities first.
- `mechanism.inner(v, w)` is the metric, and `mechanism.at(pose).project(v)` the allowed part of a velocity.

## Large mechanisms

The matrix solved at each step has a row for each bar, and is mostly zeros when only the joints have mass. The sparse factorization uses that. Bars with mass make it full. Then about a hundred bars is a practical limit for animation.

## Not here

Joints moved by a motor, sliding joints, friction in hinges, collisions, the ways out of a crossing, and a locked shape tumbling as one body.

[Tests](../../../test/kit/mechanisms.test.mjs) · Demos: [geodesics of four rods](../../../demos/four-rod-geodesics/model.ts) and [Bricard's octahedron](../../../demos/bricard-octahedron/model.ts)
