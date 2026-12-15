// Compilation tests for the public study vocabulary. No solve at import.
import { experiment } from './author.ts'
import { type GridField, type Load, one } from './elliptic.ts'
import { compose } from './operator.ts'
export function check() {
  const { temperature, sensor, grid } = experiment(16)
  const T = temperature.linearize(0.3)
  const u: GridField = T.value
  const du: GridField = T.push(1)
  const alpha: Load = sensor.linearize(u).pull(1)
  const response: number = T.pull(alpha)
  const rate: number = alpha(du)
  const measured: number = compose(sensor, temperature)(0.3)
  // @ts-expect-error A sampled field cannot seed a pullback in place of a load.
  T.pull(u)
  // @ts-expect-error An arbitrary function needs explicit interpolation first.
  sensor(one)
  // @ts-expect-error A scalar observation cannot feed an inverse on nodal fields.
  compose(grid.inverse(one), sensor)
  return { rate, response, measured }
}
