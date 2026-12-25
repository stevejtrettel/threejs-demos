# Light paths

**Goal:** straight rays that meet balls, walls and implicit surfaces, then reflect, refract or scatter, in `kit/math/rays/`. Nine World scenes wait only for this. They hold about four ideas: marching by safe distances, mirrors, shadows, and scattering inside a ball.

Read the raytrace rows of the [worklist](../world-worklist.md) and errors 9 to 20 of the raytrace section in its [notes](../world-worklist-notes.md). World's version blends unit vectors without normalizing, counts reflection twice and loses a quarter of its paths. Take its scenes, not its formulas. Look at `demos/geodesic-billiards` and `kit/math/integrate` for how the kit already handles a bounce.

## Build

1. **Meeting a shape.** Exact roots for balls, planes and boxes. For a surface given by a kit formula, find the first crossing, and say plainly when a first crossing cannot be promised. Marching by a distance function, kept as its own idea because a scene is about it.
2. **What happens there.** Mirror reflection, Snell's law with total internal reflection, the exact Fresnel share, and diffuse scattering. Each is a small function of directions and a normal. Index and roughness mean what the physics says.
3. **A path.** Follow a ray through a scene until it leaves, is absorbed, or reaches a stated number of bounces, and report which. It returns points, so any drawing can use it.
4. **Chosen randomness.** Every random choice comes from a seeded generator the caller passes in, so a picture is the same twice.
5. **Straight rods and joints** in `kit/three/`, many paths in one draw call, showing the first part of each. Every scene here needs it, and mechanisms and partial sums will too.

Leave out images, materials systems and speed structures. This draws paths. It is not a renderer.

## Check

Energy and direction at a bounce, reversibility, Snell in both directions, the Fresnel share averaged over many rays, the stated mean free path measured, a ball lens against its focal length, grazing rays, and starting exactly on a surface. A billiard in an ellipse keeps its caustic for ten thousand bounces.

## Rebuild

`raytrace/single-pixel-two-paths`, `raytrace/onebounce-glass-multiple` and `raytrace/onebounce-sss-multiple`, each in a new demo folder.
