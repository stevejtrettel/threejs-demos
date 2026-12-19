import { stress, observability, registration } from './examples.ts'

for (const name of ['bricard','locked','generic']) {
  const {rank, values, modes} = stress(name)
  console.log(name, { rank, smallest: values.at(-1), obstruction: modes[0]?.obstruction })
}
for (const height of [1, 1e-3, 1e-9, 0]) {
  const {sigma,weak,ranks} = observability(height)
  console.log({height, sigma, verticalComponent: Math.abs(weak.get(2)), ranks})
}
const {source, measured, rotation} = registration()
console.log('Registration', { determinant: rotation.det(),
  maxCoordinateError: Math.max(...source.mul(rotation).sub(measured).data.map(Math.abs)) })
