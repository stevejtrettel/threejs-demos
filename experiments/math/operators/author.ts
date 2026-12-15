// One authoring test from analytic formulas to a PDE measurement. Each
// numerical callback owns scratch. The formula is built once per family.
import {
  scalar as expression,
  space as coordinates,
  partial,
  taylor,
  real,
  makeJet,
  composeJets,
  type NumericalMap,
  prepare,
  type Formula,
} from 'kit/math/functions'
import { medium, square, one, zero, type Field, type Functional } from './elliptic.ts'
import { compose, operator, scalar, space } from './operator.ts'

export const parameters = coordinates('parameter, x, y', 3)
export const fields = space<Field, Field, Functional>('sampleable scalar fields', (dual, direction) =>
  dual(direction),
)

// Bind the first coordinate, leaving the other two free. Differentiating
// this map varies the parameter while the spatial location stays fixed.
export function family(f: Formula) {
  if (f.source !== parameters || f.target.size !== 1)
    throw new TypeError('Expected a scalar family on (p,x,y)')
  const value = prepare(f),
    derivative = prepare(partial(f, 0))
  function bind(p: number, run: typeof value): Field {
    const point = Float64Array.of(p, 0, 0),
      out = new Float64Array(1)
    return (x, y) => {
      point[1] = x
      point[2] = y
      run(point, out)
      return out[0]!
    }
  }
  return operator(
    scalar,
    fields,
    (p) => bind(p, value),
    (p) => {
      const slope = bind(p, derivative)
      return {
        value: bind(p, value),
        push: (dp) => (x, y) => dp * slope(x, y),
        pull: (dual) => dual(slope),
      }
    },
  )
}

export function fixedSource(f: Field) {
  return operator(
    fields,
    medium,
    (k) => ({ k, f }),
    (k) => ({ value: { k, f }, push: (dk) => ({ k: dk, f: zero }), pull: (c) => c.k }),
  )
}

export function experiment(n: number) {
  const grid = square(n)
  const law = expression(parameters, (p, x, y) => p.mul(x).mul(y).exp())
  const conductivity = family(law)
  const materials = compose(fixedSource(one), conductivity)
  const temperature = compose(grid.solve, materials)
  const sensor = grid.observe([
    { x: 0.312, y: 0.46, weight: 0.7 },
    { x: 0.578, y: 0.793, weight: 0.3 },
  ])
  const response = compose(sensor, temperature)
  const reading: NumericalMap = {
    source: real,
    target: real,
    run(x, out) {
      out[0] = response(x[0]!)
    },
    linearize(x) {
      const L = response.linearize(x[0]!)
      return {
        value: Float64Array.of(L.value),
        push(v, out) {
          out[0] = L.push(v[0]!)
        },
        pull(w, out) {
          out[0] = L.pull(w[0]!)
        },
      }
    },
    pushJet(input) {
      const p = input.value[0]!
      // One Taylor evaluation supplies all orders at each edge midpoint.
      const plan = taylor(law, input.order, 'path'),
        stride = plan.size
      const data = new Float64Array(plan.inputSize)
      data[0] = p
      data[1] = 1
      const values = grid
        .solveSeries(
          input.order,
          (x, y, out) => {
            data[stride] = x
            data[2 * stride] = y
            plan.run(data, out)
          },
          one,
        )
        .map((u) => sensor(u))
      return composeJets(
        makeJet(real, real, [p], input.order, (j) => [values[j]!]),
        input,
      )
    },
  }
  return { grid, conductivity, temperature, sensor, response, reading }
}
