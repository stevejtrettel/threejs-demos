# Functions and automatic differentiation

Import from `kit/math/functions`. This first implementation uses real coordinates, Float64 buffers and pure TypeScript. No external AD runtime is required. The [public tests](../../../test/kit/functions.test.mjs) exercise the examples and the [design notes](../../../docs/library/function-design.md) explain the tradeoffs.

[Local solutions and monodromy](../continuation/README.md) adds branch-dependent numerical maps and holomorphic inverse jets.

**[Authoring across eleven examples](../../../docs/library/authoring-functions.md)** · Run `node experiments/math/authoring/run.mjs` for formulas, Kepler motion, a fifth maximum, an elliptic sensor, a stable-norm polygon, linkage branches, complex roots and a mesh.

## Define a piece once

```ts
import { chart, grid, sample, surfaceGeometry } from 'kit/math'
import {
  real, space, formula, scalar, compose, evaluate, linearize, jet,
  differential, surfaceFromFormula,
} from 'kit/math/functions'

const uv = space('saddle coordinates', 2)
const xyz = space('position', 3)
const X = formula(uv, xyz, (u,v) => [u,v,u.mul(v)])
const c = formula(real, uv, t => [t,t.square()])
const Y = compose(X, c)
const height = scalar(xyz, (_x,_y,z) => z)

evaluate(Y, [2])                                 // [2,4,8]
evaluate(differential(compose(height,X)), [2,4]) // [4,2]

const L = linearize(X, [2,4])
L.push([1,4])       // [1,4,12]
L.pull([0,0,1])     // [4,2]

const j = jet(Y, [2], 3)
j.value              // [2,4,8]
j.coefficient(2)     // [0,1,6]
j.partial(2)         // [0,2,12]
j.atOffset([1])      // [3,9,27]

const D = chart([-2,2], [-4,4])
const patch = surfaceFromFormula(D,X)
const data = sample(patch, grid(D,{samples:[81,81]}))
const K = surfaceGeometry(patch.partials(0,0)).K  // -1
```

The formula lives in a coordinate space. The surface adapter restricts sampling and partials to the chart D. It computes second derivatives only when requested. A value can exist where derivatives fail, for example the square root at zero.

Use the same space object at a join. Two named planes of dimension two may mean different things. Insert the coordinate change explicitly. The package checks space identity when composing or stacking maps and dimensions at buffer boundaries. The caller is responsible for the basis of a raw seed.

## What can be composed?

- `formula(source,target,build)` runs the builder once on symbolic inputs. Return an array. `scalar(source,build)` takes one scalar result. Use `add`, `sub`, `mul`, `div`, `square`, `sqrt`, `reciprocal`, `sin`, `cos`, `exp`, `log` and `x.constant(c)`. Numbers captured by a builder are fixed at construction. Pass changing parameters as coordinates. Loops over static indices work. JavaScript conditionals on symbolic values cannot express runtime branches.
- `compose(g,f)` evaluates f first. Two formulas yield a formula. A `NumericalMap` can provide ordinary arithmetic in `run(x,out)` and optionally supply its own `linearize(x)` returning a value, push and pull. Mixed composition uses these rules. See the [implicit Kepler solve](../../../experiments/math/autodiff/examples.ts). A missing rule makes linearization unavailable. Numerical maps can supply a Taylor rule through `pushJet`. Symbolic transforms require formulas.
- `stack(f,g,...)` concatenates formula outputs at a common input. `partial(f,i)` differentiates along zero-based coordinate i. `jacobian(f)` returns a formula with row-major output. `differential(f)` for a scalar field gives covector components. A metric is required to turn these into a gradient vector. `valueAndGradient(f)` packs the scalar followed by the same components.
- `action(f,'push')`, `action(f,'pull')` and `hessianAction(f)` are formulas accepting the point followed by the seed. The last computes the coordinate Hessian applied to a direction for a scalar f. Pass true as the third argument to action to return the value followed by the action, useful for variational equations.
- `composeJets(outer,inner)` substitutes increments at exactly matching centers and keeps the lower order. Prefer `jet(compose(g,f),x,k)` when both definitions are available. For a multi-index α, coefficients are partials divided by the product of the component factorials. A partial beyond the computed order throws. No convergence radius is implied.

## Differentiate a map and keep composing

`partial(f, i)` returns a map on the original source with the original target. Formulas keep their symbolic graph. For a numerical map the value uses a push along coordinate i or a first-order series. A first-order rule alone gives a value-only derivative map. Further differentiation requires a Taylor rule on f. A k-jet of the derivative consumes order k+1.

For a one-dimensional source, shift the coefficients by one and multiply by the original degree before substituting the incoming jet. For several coordinates, extract the coefficient of t in f(X(u) + t eᵢ). This works even when X′(0) vanishes. The extra variable counts toward the jet budget.

The numerical partial's reusable linearization takes one full second jet and retains its required columns. Above the full-jet limit of 128 inputs, use `series(partial(f,i), x, v, k)` for directional work. The derived map then omits `linearize`. See the [moving maximum example](../../../docs/library/authoring-functions.md#differentiate-the-measurement-again).

## Taylor operations on formulas and numerical maps

- `jet(f,x,k)` returns the full expansion at x. The coordinate count per output is binomial(n+k,k) in n variables.
- `series(f,x,v,k)` expands f(x+tv) at t = 0. Each output has k+1 coefficients.
- `pushJet(f,input)` propagates a general input jet, including curvature and mixed terms. Its target must be f's source. The number of independent variables follows the input even across large intermediate spaces.
- `makeJet(source,target,point,k,coefficient)` constructs a snapshot. The callback returns an array of ordinary Taylor coefficients for one multi-index, including the value at the all-zero index. See [two displacements of a mesh](../../../docs/library/authoring-functions.md#many-inputs-few-directions).

A numerical rule `pushJet(input)` must preserve the input source, center and order and return the declared target. Value-only maps supply order zero. A linearization supplies first order. Higher requests fail if a required Taylor rule is missing. Solver-specific rules can impose stricter order limits. See the [mixed composition tests](../../../test/kit/mixed-jets.test.mjs).

## Reuse work

| Workload | Prepare once | Per evaluation |
| --- | --- | --- |
| Many positions | `const run = prepare(X)` | `run(x,out)` |
| Several directions per point | `const at = prepareLinearization(X)` | `const L = at(x)`, then `L.push(v,out)` or `L.pull(w,out)` |
| Many expansions | `const plan = taylor(X,k)` | `plan.at(x)` or `plan.run(x,out)` |
| Indexed scalar energy as a map | `const f = elementEnergy(local,width,source,indices)` | `linearize(f,x).pull([1])` or `series(f,x,v,k)` |
| One input curve | `const plan = taylor(X,k,'path')` | Give each input its own block of k+1 ordinary series coefficients. |
| Indexed energies | `const bind = elementSum(energy,width)` | `const run = bind(x.length,indices)`, then `const total = run(x,gradient)` |

Use Float64Array for the prepared paths. A Taylor output contains one block per component. Read `plan.size` and `plan.slot(...alpha)` for the stride and offset. Each snapshot owns its results. Prepared scratch is local to one evaluator, so give simultaneous evaluations separate instances. For an indexed sum, width is the number of coordinates per vertex. Supply fixed Uint32Array connectivity and separate input and gradient buffers.

The default evaluator interprets a prepared graph. The fast timings in the [compiled study](../../../docs/library/compiled-autodiff.md) and [mesh study](../../../docs/library/mesh-autodiff.md) use generated modules. At build time write `emit(f)` or `emitElementSum(energy,width)` to an ES module and import the default export in place of `prepare(f)` or `elementSum(energy,width)`. Generate only from trusted formulas. Runtime compilation and Vite integration are outside this first release.

The current implementation has finite budgets for graph size, coefficient storage and composition. For large objectives exploit local structure. For one direction use an action or a path series. Domain checks catch nonfinite arithmetic but do not certify smoothness or conditioning.
