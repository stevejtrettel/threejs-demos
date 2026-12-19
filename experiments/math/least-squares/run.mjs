import { flex, ranging } from './examples.ts'

for (const name of ['bricard', 'locked', 'generic']) {
  const { rank, modes } = flex(name)
  console.log(name, { rank, modes: modes.length, obstruction: modes[0]?.obstruction })
}
const { locate, system, truth } = ranging()
const fit = locate([0.5, 0, 1])
console.log('Six ranges', { point: [...fit.point], distanceToTruth: fit.point.sub(truth).norm(),
  residual: fit.residual, stationarity: fit.stationarity, steps: fit.iterations })
for (const z of [1, 1e-9, 0]) {
  const { jacobian: J } = system(Float64Array.of(1, 0, z))
  console.log('Height', z, 'ranks at rtol 1e-8 and 1e-12', J.rank({ rtol: 1e-8 }), J.rank({ rtol: 1e-12 }))
}
