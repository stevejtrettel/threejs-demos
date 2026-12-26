import { prepare, solve, requireComplete } from 'kit/math/problems'
import { backwardEulerHeat, sample } from 'kit/mesh'
import { unitSphere, evolve, error } from './model.ts'
import { patch, flip } from './edit.ts'

console.log('Space refinement, t=0.4, 16 backward Euler steps')
for (const level of [0, 1, 2, 3, 4]) {
  const S = unitSphere(level)
  const { spaceError, totalError, drift, report } = evolve(S, 0.4, 16)
  console.log({
    vertices: S.mesh.vertices,
    spaceError,
    totalError,
    drift,
    residual: report.maxResidual,
  })
}
const S = unitSphere(2)
const initial = sample(S.mesh, x => 1 + x)
console.log('Time refinement, t=0.4, 162 vertices')
let previous
for (const steps of [1, 2, 4, 8, 16, 32, 64, 128]) {
  const { field, timeError, totalError } = evolve(S, 0.4, steps)
  console.log({ steps, timeError, totalError, successive: previous && error(S, field, previous) })
  previous = field
}
console.log('Timings for initial field 1 + x, 162 vertices, 16 steps')
const run = method => requireComplete(solve({ initial, steps: 16 }, method))
function measure(label, repeats, f) {
  for (let i = 0; i < 4; i++) f()
  const start = performance.now()
  for (let i = 0; i < repeats; i++) f()
  console.log(label, (performance.now() - start) / repeats, 'ms per call')
}
const method = () => prepare(S, backwardEulerHeat({ dt: 0.4 / 16 }))
const B = method(),
  u = run(B),
  face = patch(S),
  edit = flip(S, face)
console.log({ workspaceBytes: B.workspaceBytes, fieldBytes: u.coefficients().byteLength })
measure('Sphere + assembly', 50, () => unitSphere(2))
measure('Prepare on assembled mesh', 500, method)
measure('16 steps with same preparation', 100, () => run(B))
measure('Flip + assembly', 50, () => flip(S, face))
for (const policy of ['interpolate', 'conserve']) {
  measure(policy, 1000, () => edit.transfer(u, policy))
}

console.log('Default interactive transfer, initial field x, 162 vertices, 16 steps')
const { field } = evolve(S, 0.4, 16)
const interpolated = edit.transfer(field, 'interpolate')
for (const policy of ['interpolate', 'conserve']) {
  const v = edit.transfer(field, policy)
  console.log({
    policy,
    drift: edit.after.integral(v) - S.integral(field),
    change: error(edit.after, v, interpolated),
  })
}
