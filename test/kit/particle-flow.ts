import { abc, dt as abcStep } from '../../demos/abc-flow/flow.ts'
import { pendulums, energy } from '../../demos/double-pendulum/flow.ts'
import { trailBuffer } from '../../demos/_shared/studies/trails.ts'
import { WebGPURenderer } from 'three-study/webgpu'
import { vec3, vec4 } from 'three-study/tsl'
import { particleFlow } from '../../demos/_shared/studies/particleFlow.ts'
import { flow } from '../../demos/lorenz/flow.ts'

const output = document.querySelector('pre')!
async function run() {
  const renderer = new WebGPURenderer()
  await renderer.init()
  if (!('isWebGPUBackend' in renderer.backend)) throw new Error('WebGPU required')
  // x increases by one. y identifies the case and w counts releases.
  const trails = trailBuffer(3, 6)
  const solver = particleFlow(renderer, {
    capacity: 3,
    trails: { buffer: trails },
    step: p => p.add(vec3(1, 0, 0)),
    release: (i, g) => vec4(0, i.toFloat(), 0, g.toFloat()),
    respawn: {
      inside: p => p.y.notEqual(0).or(p.x.lessThan(3)),
      slow: p => p.y.equal(1).or(p.y.equal(2).and(p.x.notEqual(2))),
      consecutiveSteps: 4,
    },
  })
  async function expect(expected: number[]) {
    const result = new Float32Array(await renderer.getArrayBufferAsync(solver.state.value))
    if (expected.some((n, i) => result[i] !== n))
      throw new Error('Expected ' + expected + ' got ' + result)
  }
  solver.initialize(3)
  solver.advance(3)
  await expect([0, 0, 0, 1, 3, 1, 0, 0, 3, 2, 0, 0])
  solver.advance(2)
  await expect([2, 0, 0, 1, 1, 1, 0, 1, 5, 2, 0, 0])
  solver.advance(2)
  const final = [1, 0, 0, 2, 3, 1, 0, 1, 1, 2, 0, 1]
  await expect(final)
  solver.initialize(3)
  solver.advance(7)
  await expect(final)
  const trace = await trails.readHead(renderer, 3)
  if (trace[3] !== 1 || trace[7] !== 3 || trace[11] !== 1) throw new Error('Trail age ' + trace)
  solver.initialize(3)
  solver.advance(7, false)
  await expect([7, 0, 0, 0, 7, 1, 0, 0, 7, 2, 0, 0])
  solver.dispose()
  const lorenz = flow(renderer)
  const error = await lorenz.check()
  const counts = []
  for (const [rho, radius, speed] of [
    [40, 32, 0],
    [14, 0, 5],
  ] as const) {
    lorenz.boundary.value = radius
    lorenz.threshold.value = speed
    lorenz.initialize(128, 1)
    const initial = await lorenz.read(128)
    lorenz.advance(1600, rho)
    const result = await lorenz.read(128)
    const changed = result.filter((x, i) => i % 4 === 3 && x !== initial[i]).length
    if (!changed || !result.every(Number.isFinite))
      throw new Error('Bad Lorenz release at rho=' + rho)
    counts.push(changed)
    lorenz.initialize(128, 1)
    for (let j = 0; j < 8; j++) lorenz.advance(200, rho)
    const replay = await lorenz.read(128)
    if (!result.every((x, i) => x === replay[i])) throw new Error('Replay mismatch at rho=' + rho)
  }
  const shear = abc(renderer)
  shear.b.value = shear.c.value = 0
  shear.initialize(64)
  const samples = async () =>
    new Float32Array(await renderer.getArrayBufferAsync(shear.state.value, null, 0, 64 * 16))
  const box = await samples()
  shear.advance(400)
  const end = await samples()
  const tails = await shear.trails.readHead(renderer, 64)
  const wrap = (x: number) => Math.atan2(Math.sin(x), Math.cos(x))
  let worst = 0,
    cuts = 0
  for (let i = 0; i < box.length; i += 4) {
    const z = box[i + 2]!
    worst = Math.max(
      worst,
      Math.abs(wrap(box[i]! + 400 * abcStep * Math.sin(z) - end[i]!)),
      Math.abs(wrap(box[i + 1]! + 400 * abcStep * Math.cos(z) - end[i + 1]!)),
      Math.abs(z - end[i + 2]!),
    )
    for (let j = i; j < i + 3; j++)
      if (tails[j] !== end[j]) throw new Error('History must preserve solver coordinates')
    if (tails[i + 3]! < 128) cuts++
  }
  if (!(worst < 0.001 && cuts > 0 && cuts < 64))
    throw new Error('ABC shear error ' + worst + ' cuts ' + cuts)
  shear.dispose()
  const ensemble = pendulums(renderer)
  ensemble.initial.value.set(2.1, -0.52)
  ensemble.initialize(32)
  const initial = await ensemble.read(32)
  for (let i = 0; i < 10; i++) ensemble.advance(100)
  const finalStates = await ensemble.read(32)
  let drift = 0
  for (let i = 0; i < initial.length; i += 4) {
    const before = energy(Array.from(initial.slice(i, i + 4)))
    const after = energy(Array.from(finalStates.slice(i, i + 4)))
    drift = Math.max(drift, Math.abs(before - after))
  }
  if (!(drift < 0.001)) throw new Error('Pendulum drift ' + drift)
  ensemble.dispose()
  output.textContent =
    'PASS: ABC shear error ' +
    worst +
    ' cuts ' +
    cuts +
    ' pendulum drift ' +
    drift +
    '; boundary, settling, interrupted streak, batch invariance, replay, disabled rules. Lorenz error ' +
    error +
    ' changed labels per 128 (escape, slow): ' +
    counts
  lorenz.dispose()
  renderer.dispose()
}
run().catch(error => {
  output.textContent = 'FAIL: ' + error
  console.error(error)
})
