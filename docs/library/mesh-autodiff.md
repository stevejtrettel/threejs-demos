# Reverse mode for a mesh energy

[Function design](function-design.md) · [Earlier Rose comparison](compiled-autodiff.md) · [Mesh operators](ddg.md) · [Reproduce](#reproduce)

**Design decision.** Give sums of local functions a place in the library. Compile one element's value and pullback, then accumulate contributions at shared indices. Keep the indices and mesh size as data. For an optimizer that can perform many steps before returning to JavaScript, Rose is also competitive.

## One scalar from 122,886 inputs

Use the [existing mesh study](../../demos/ddg/mesh.ts) to subdivide an icosahedron. Apply a nonuniform deformation to break radial symmetry. Hold the triangle list fixed and differentiate the total area with respect to every Cartesian coordinate of every vertex. For an element t let Pₜ select its nine coordinates from x. Then

$$
A(a,b,c)=\tfrac12\|(b-a)\times(c-a)\|,\qquad
E(x)=\sum_t A(P_t x),\qquad
dE_x=\sum_t P_t^*\, dA_{P_t x}.
$$

The pullback of a selection adds each component back to its original slot. If six faces meet at a vertex, all six contributions matter. A scalar output gives the reverse pass a seed of 1. The reported gradient is the covector's component array in Euclidean coordinates. An area-weighted motion of the surface would additionally need an inverse mass or another metric.

### Where the original strategy breaks

The [unrolled control](../../experiments/math/autodiff/mesh-energy.ts) builds one expression graph for the entire mesh. At only 486 variables its value and gradient have 20,821 nodes and generate 2,182,574 bytes of JS. At 1,926 variables the primal fits and constructing the reverse graph exceeds the experiment's 50,000-node budget. At 7,686 even the primal exceeds it. This is a guard on the builder, including temporary nodes, not a mathematical limit.

The [element sum](../../kit/math/functions/element-sum.ts) uses **73 nodes for the triangle and its pullback at every resolution**. The generated loop is 8,261 bytes. It loads coordinates directly by index and adds the nine derivatives into the output without allocating vectors or keeping a tape for the mesh. The same emitter works on an edge energy with one scalar per vertex. Its input is any fixed-size scalar formula with a whole number of vertex blocks.

```ts
// Build time, with trusted definitions. Save the source as area.mjs.
const source = emitElementSum(triangleArea(), 3)
```

```ts
// Application. Each successive triple in faces selects one triangle.
import prepareArea from './area.mjs'
const evaluate = prepareArea(x.length, faces)
const gradient = new Float64Array(x.length)
const area = evaluate(x, gradient)
```

The local derivative uses our existing reverse transform. Selection, summation and their pullbacks are explicit rules in the emitter. This exploits the known locality of the problem. It does not infer a sparse structure from an arbitrary callback. Keep connectivity fixed during use, supply separate buffers and reprepare on topology changes. Runtime remains linear in the number of faces plus vertices for fixed element size. Positions, indices and the returned gradient still require linear storage.

## Energy and full gradient returned to JavaScript

All times are **microseconds per evaluation**, including gradient initialization and assembly. Each row uses the same deformed geometry and output layout. Smaller is faster.

| Active coordinates | Triangles | Handwritten | JS per triangle | JS generated loop | Rose whole mesh |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 126 | 80 | 0.51 | 1.87 | 1.38 | 3.29 |
| 486 | 320 | 2.15 | 7.61 | 5.43 | 12.16 |
| 1,926 | 1,280 | 8.50 | 30.08 | 21.49 | 47.70 |
| 7,686 | 5,120 | 34.76 | 120.74 | 86.74 | 189.97 |
| 30,726 | 20,480 | 139.32 | 480.96 | 348.38 | 760.91 |
| 122,886 | 81,920 | 558.04 | 1,931.29 | 1,389.79 | 3,194.58 |

- **Handwritten** uses a [direct cross-product derivative](../../experiments/math/autodiff/mesh-checks.mjs) and a single pass over faces. It sets a useful performance target.
- **JS per triangle** calls a generated local function on each face and reuses two small scratch arrays. The generated loop removes these copies while preserving finite checks on the local arithmetic. It saved 28% on the largest mesh.
- **Rose whole mesh** uses [one compiled sum and one global VJP](../../experiments/math/autodiff/rose-mesh.mjs) per evaluation. No JS call per face. The public wrapper encodes positions and discrete indices, decodes the gradient and copies it to the requested buffer. JS can read the original buffers directly. This is an end-to-end comparison for a JS consumer, not a measure of isolated arithmetic throughput.

On the largest mesh the generated loop took **1.39 ms**, about 2.3× faster than Rose and 2.5× slower than handwritten. The five process medians ranged from 1.386 to 1.395 ms for JS and 3.165 to 3.224 ms for Rose. Returning the input coordinates unchanged through a Rose function with the same input and output types took 1.96 ms. This control shows how costly the boundary can be. Subtracting the times would not isolate pure Wasm arithmetic.

**Preparation.** After module import, building the generated loop and running a single triangle took 0.55 ms once. At 122,886 coordinates binding the indices and running a first evaluation took another 2.36 ms. Preparing Rose for that size and evaluating once took 15.08 ms, including construction of its index buffers and compilation. Meshes ran in increasing order, so later measurements benefit from warm code. The generated source can be reused at other sizes. Rose's vector types here are size-specific.

## Eight optimization steps before returning

Can Rose benefit from keeping gradients inside Wasm? As a control, take eight steps x ← x − 0.01 dE in Euclidean coordinates. Compare the final positions against the handwritten iteration to absolute tolerance 10⁻¹² and verify that the area decreased. This is a throughput experiment. A free surface can collapse under area minimization. There are no constraints, line search or mass normalization here.

| Coordinates | Generated JS | Rose, 8 calls | Rose, 1 call | Grouped Wasm memory |
| ---: | ---: | ---: | ---: | ---: |
| 1,926 | 0.194 ms | 0.423 ms | 0.180 ms | 2.44 MiB |
| 7,686 | 0.782 ms | 1.690 ms | 0.730 ms | 9.75 MiB |
| 30,726 | 3.000 ms | 6.386 ms | 2.893 ms | 38.81 MiB |

The grouped program composes eight fixed steps, returning just the final coordinates. It had a small median advantage over JS. At 30,726 coordinates the timing ranges overlapped. The grouped Wasm memory was about eight times the 4.94 MiB for a single evaluation at this size. These are allocated linear memory sizes from WebAssembly.Memory, excluding JS objects and compiler memory. They are not peak process memory. A loop that reused storage might improve this tradeoff.

**Implication for authors.** A JS solver that needs a fresh derivative after every line search trial is well served by a generated element loop. For an entire optimization running in one backend, benchmark the whole solve before deciding. These results concern one local objective. Dense all-pairs interactions, sparse implicit solves and global geometric constraints deserve separate studies.

## Correctness

The [checks](../../experiments/math/autodiff/mesh-checks.mjs) independently rebuild the cotangent stiffness K at the current positions using the DDG implementation. Compare each coordinate column of the gradient to Kx. This identity uses the stiffness itself, without the inverse vertex masses used for curvature. The maximum error over methods and sizes, measured as the infinity norm of the error divided by the infinity norm of the reference gradient, was 2.05 × 10⁻¹⁴. The harness also checks total area, translation invariance and x·dE = 2E.

[Tests](../../experiments/math/autodiff/mesh.test.mjs) include a torus, changed positions on a fixed topology, a small whole-graph comparison, centered differences across a step sweep, invalid indices, aliased buffers and degenerate triangles. The JS formula fails on a zero cross product when differentiating the norm. Near degeneracies require a geometric conditioning test. The benchmark assumes valid meshes for Rose.

## Reproduce

Node 26.13.1 on Darwin arm64, Rose 0.4.10. For each configuration take the median over five fresh Node processes. Within each process rotate method order, discard three warmup rounds and take the median of nine rounds. Each round uses at least two evaluations and approximately 100,000 or more face visits. Vary the first coordinate slightly and consume both the scalar and gradient. The descent table uses a separate set of runs with the extra control enabled. Setup excludes dependency installation and module loading. Browser and GPU behavior remain unmeasured.

```sh
node_modules/.bin/tsc -p experiments/math/autodiff
node --test experiments/math/autodiff/*.test.mjs
trial=$(mktemp -d)
npm install --prefix "$trial" --ignore-scripts --no-audit --no-fund rose@0.4.10
for i in 1 2 3 4 5; do
  node experiments/math/autodiff/compare-mesh.mjs "$trial" > "$trial/mesh-$i.json" || break
  node experiments/math/autodiff/compare-mesh.mjs "$trial" --descent > "$trial/descent-$i.json" || break
done
```

The [benchmark](../../experiments/math/autodiff/compare-mesh.mjs) writes one JSON report per invocation. The rows give times ending in Us in microseconds, setup fields ending in Ms in milliseconds, and memory in bytes. The unrolled section records graph sizes and where the construction budget stopped the attempt.
