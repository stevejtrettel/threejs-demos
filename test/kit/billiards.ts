import { WebGPURenderer } from 'three-study/webgpu'
import { billiards, ds } from '../../demos/geodesic-billiards/flow.ts'
import { board } from '../../demos/geodesic-boards/model.ts'
import { geodesic } from 'kit/math'
const output = document.querySelector('pre')!
async function check() {
  const renderer = new WebGPURenderer()
  await renderer.init()
  const sim = billiards(renderer)
  sim.source.value.set(-2.4, -1.1)
  sim.spread.value = 0
  sim.angle.value = 0.3
  sim.terrain('plane')
  sim.initialize(1)
  sim.advance(400)
  const plane = await sim.read(1)
  const fold = (x: number, a: number) => a - Math.abs(((x + a) % (4 * a)) - 2 * a)
  const error = Math.hypot(
    plane[0]! - fold(-2.4 + 10 * Math.cos(0.3), 3.7),
    plane[1]! - fold(-1.1 + 10 * Math.sin(0.3), 2.6),
  )
  sim.terrain('ridge')
  sim.initialize(1)
  sim.advance(120)
  const ridge = await sim.read(1)
  const model = board('ridge')
  const ray = geodesic(model.frame, [-2.4, -1.1], 0.3, 3)
  const ref = ray.trajectory.evaluate(120 * ds)
  const deviation = Math.hypot(ref[0]! - ridge[0]!, ref[1]! - ridge[1]!)
  sim.fan.value = 2 * Math.PI
  sim.initialize(128)
  for (let i = 0; i < 8; i++) sim.advance(100)
  const data = await sim.read(128)
  let speed = 0
  for (let i = 0; i < data.length; i += 4) {
    const x = data[i]!,
      y = data[i + 1]!,
      u = data[i + 2]!,
      v = data[i + 3]!
    if (Math.abs(x) > 3.70001 || Math.abs(y) > 2.60001) throw new Error('Escaped')
    const g = model.frame(x, y)
    speed = Math.max(speed, Math.abs(1 - Math.hypot(g.A * u + g.B * v, g.C * v)))
  }
  sim.fan.value = 0
  sim.spread.value = 0
  sim.terrain('plane')
  sim.lifetime.value = 4
  sim.initialize(64)
  sim.advance(5)
  const fresh = await sim.read(64)
  for (let i = 0; i < fresh.length; i += 4) {
    if (Math.hypot(fresh[i]! + 2.4, fresh[i + 1]! + 1.1) > 0.051)
      throw new Error('Lifetime exceeded')
  }
  sim.lifetime.value = 0
  sim.fan.value = (0.01 * Math.PI) / 180
  sim.initialize(512)
  const narrow = await sim.read(512)
  const angles = new Set<number>()
  for (let i = 0; i < narrow.length; i += 4) {
    const a = Math.atan2(narrow[i + 3]!, narrow[i + 2]!)
    if (Math.abs(a - 0.3) > (0.00501 * Math.PI) / 180) throw new Error('Fan too wide')
    angles.add(a)
  }
  if (angles.size < 300) throw new Error('Lost angular resolution')
  output.textContent =
    (error < 0.0001 && deviation < 0.003 && speed < 0.00001 ? 'PASS' : 'FAIL') +
    ' plane ' +
    error +
    ' ridge ' +
    deviation +
    ' speed ' +
    speed +
    ' distinct directions ' +
    angles.size
  sim.dispose()
  renderer.dispose()
}
check().catch(e => {
  output.textContent = 'FAIL ' + e
})
