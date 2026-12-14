import { WebGPURenderer } from 'three-study/webgpu'
import { fluid } from '../../demos/pressure-flow/gpu.ts'
const r = new WebGPURenderer(),
  out = document.querySelector('pre')!
try {
  await r.init()
  const sim = fluid(r)
  for (let i = 0; i < 3; i++) {
    let last = Infinity
    for (const k of [1, 16, 50]) {
      sim.reset(i)
      sim.force.value.set(42, 65, 1, 0)
      sim.step(k)
      const [a, b] = await sim.diagnostic()
      out.textContent += '\n' + i + ' ' + 2 * k + ' iterations ' + a + ' → ' + b
      if (!(a > 0 && b < a && b < last)) throw Error('projection')
      last = b
    }
    sim.force.value.set(0, 0, 0, 0)
    for (let j = 0; j < 80; j++) sim.step(16)
    const [, b] = await sim.diagnostic()
    if (!(b < 0.01)) throw Error('divergence ' + b)
  }
  out.textContent += '\nPASS'
} catch (e) {
  out.textContent += '\nFAIL ' + e
  throw e
} finally {
  r.dispose()
}
