# The plan

Agreed with Steve on 30 December 2026. This replaces every earlier plan in `docs/`, which stay as history. Steve chose the list below the same day.

**The goal.** A beautiful engine that can make all of Steve's math graphics, easily, for him and for agents.

**The rule.** Nothing new goes into the library unless one of the 25 graphics below needs it.

**Done** means that all 25 look right to Steve, and that each is short to read.

## Steps

1. **Safe and small.** Back up, clear the merged working folders, keep this one plan.
2. **Choose the 25.** Done. Everything else becomes an archive.
3. **Say what things are.** The page, its paper and fonts are those of the gallery pieces, from `demos/_gallery/house.ts`. In space a graphic says what each thing is for (a surface, what matters most, what to compare it with) and one place decides how that is drawn. Five graphics that differ as much as possible come first: 1, 12, 18, 22 and 25. Steve then chooses light, material and colors by looking at the five together. A graphic may always use a material of its own.
4. **Build the other 20 on `kit/page`.** When two need the same thing, it goes into the library. When the library has two ways to do something, one goes. The style can still change without rewriting them.
5. **Cut what is left.** About 12 places to import from instead of 28. What none of the 25 needs leaves the core.
6. **Finish.** Stills and films for publication, then a last test with a newcomer.

## The 25

Most come from the gallery pieces that Steve titled and captioned in December 2026. Each is here because it asks something different of the library.

**Page** means it is already built on the library's page, though not yet judged. **Ready** means the library has the mathematics, by reading and not by building. Otherwise the last column says what is missing.

| | Graphic | From | It makes the library do | State |
| ---: | --- | --- | --- | --- |
| | **Surfaces and curvature** | | | |
| 1 | Holonomy: an arrow carried around a loop | `holonomy-loop` | Draw freely on a surface, and transport | Page: `holonomy` |
| 2 | Curvature as a slider | `homogeneous-spaces/curvature-flow` | One geometry from hyperbolic to spherical | Page: `curvature-slider` |
| 3 | A catenoid bends into a helicoid | `associate-family` | A surface that moves with exact normals | Page: `bending-catenoid` |
| 4 | Spindle Earth | `spindle-earth` | Carry a picture on a surface | A picture on a surface |
| 5 | Hyperbolic necks tiled by pentagons | `spindle-earth` | Put a tiling on a surface | Ready |
| 6 | A flat torus folded from paper | `low-vertex-flat-tori` | Fold a mesh without stretching | Folding |
| | **The 3-sphere and topology** | | | |
| 7 | Rolling up a flat torus | `elliptic-curve-viz/hopf-unroll` | Hopf tori and their moduli | Page: `rolling-torus` |
| 8 | The belt trick | `dirac-belt-ribbon` | Paths of rotations, a ribbon | Page: `belt-trick` |
| 9 | The Milnor fibration | `variety-point-clouds` | Surfaces in S³ that pass through infinity | Drawing through infinity |
| 10 | Sliced glass: Boy's surface and the Klein bottle | `sliced-glass` | Cut a surface and leave the rest as glass | A moving cut in a material |
| | **Groups and tilings** | | | |
| 11 | Triangle groups | `coxeter-viz` | Mirrors, tilings, several models | Page: `reflection-tilings` |
| 12 | Honeycombs of hyperbolic space | `hyperbolic-polytopes` | Thousands of copies in curved space | Page: `honeycombs` |
| 13 | Kleinian limit sets | `limit-sets/kleinian-recipe` | Calculate every pixel on the graphics card | Pictures by pixel |
| 14 | A limit set crumpling in the 3-sphere | `limit-sets/ch2-ideal-triangle` | Complex hyperbolic groups, long fractal curves | Those groups |
| | **Algebra and research** | | | |
| 15 | Adding points on a torus | `elliptic-curve-viz/group-torus` | Lattices, ℘, two linked pictures | Page: `adding-points` |
| 16 | Toric pictures of curves | `toric-curve-cloud` | Curves in the projective plane | Projective curves |
| 17 | The stable norm over the space of tori | `stable-norm-landscape` | A research question from data to figure | Ready |
| | **Motion** | | | |
| 18 | Tumbling | `rigid-body-flip` | A rigid body beside its phase space | Page: `tumbling` |
| 19 | Configuration space of a linkage | `linkage-config-space` | Constraints, and a space of poses | Ready |
| 20 | Hénon–Heiles | `henon-heiles-section` | Many orbits, a section, a dense figure | Ready |
| 21 | Choreographies | World, `choreographies` | Accurate long orbits, an atlas | Page |
| 22 | The trace–determinant plane | `ode-gallery` | A teaching figure in the plane | Page: `trace-determinant` |
| | **Light and waves** | | | |
| 23 | Light cones near black holes | `lightfall` | Null geodesics, a surface with folds | Ready |
| 24 | Double slit | `claudeslop` | A wave equation on the graphics card | Simulation on the graphics card |
| | **Teaching** | | | |
| 25 | Volume by slices | World, `volume-by-slices` | A calculus picture that a student can change | Page |

**In reserve:** caustics on a pool floor · the critical strip of ζ · pluck anything (normal modes) · outer billiards · the magnetic pendulum · the Fermat quartic · woven surfaces.

**What the list leaves out.** Path tracing, which belongs to its own projects. Finite fields and thin groups in high dimension, which are close to research code. And the ten graphics by newcomers, in `ten-graphics`, which were a test. The cubic there is a start on 15.
