// node experiments/math/authoring/run.mjs
import { examples, inspect, curvedPaths, mixedPartials, peakSensitivity } from './examples.ts'
import { jet } from 'kit/math/functions'
const round = (x) => Number(x.toPrecision(8))
const rows = examples().map(([name, f, x, v]) => {
  const { value, slope, second, quadratic } = inspect(f, x, v)
  return {
    name,
    inputs: x.length,
    value: round(value),
    'D[v]': round(slope),
    'D²[v,v]': round(second),
    't² coefficient': round(quadratic),
  }
})
console.table(rows)
const { slope, integrations } = peakSensitivity()
const J = jet(slope, [1.1], 5)
console.log('Fifth maximum as launch speed varies', {
  dH_dT: J.value[0],
  d_ds_dH_dT: J.partial(1)[0],
  integrations: integrations(),
})
const { coordinateLine, intrinsic } = curvedPaths()
console.log('Sphere height, second derivatives', {
  coordinateLine: coordinateLine.partial(2)[0],
  geodesic: intrinsic.partial(2)[0],
})
console.log('exp(xy), powers (2,2)', mixedPartials())
