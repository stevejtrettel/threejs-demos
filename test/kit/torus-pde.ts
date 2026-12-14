import { WebGPURenderer } from 'three-study/webgpu'
import { surface } from '../../demos/torus-pde/gpu.ts'
import { initial, step, metric } from '../../demos/torus-pde/model.ts'
const r = new WebGPURenderer(),
  out = document.querySelector('pre')!
try {
  await r.init()
  const sim = surface(r)
  for (const flat of [false, true])
    for (let k = 0; k < 3; k++) {
      sim.reset(k, flat)
      sim.advance(10)
      let a = initial(k)
      for (let i = 0; i < 20; i++) a = step(a, metric(flat), k)
      const b = await sim.read(),
        err = b.reduce((s, x, i) => Math.max(s, Math.abs(x - a[i]!)), 0)
      out.textContent += '\n' + flat + ' ' + k + ' error ' + err
      if (!(err < 0.0001)) throw Error('metric mismatch')
    }
  out.textContent += '\nPASS'
} catch (e) {
  out.textContent += '\nFAIL ' + e
  throw e
} finally {
  r.dispose()
}
