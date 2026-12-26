import { WebGPURenderer } from 'three-study/webgpu'
import { defaults, pad, drive, plate, step, pulse } from '../../demos/waves/model.ts'
import { waveGPU } from '../../demos/waves/gpu.ts'
const out = document.querySelector('pre')!
const renderer = new WebGPURenderer()
try {
  await renderer.init()
  const gpu = waveGPU(renderer)
  for (const nine of [false, true])
    for (const absorbing of [true, false]) {
      const mask = plate({ ...defaults, absorbing })
      const a = new Float32Array(mask.length),
        b = new Float32Array(mask.length)
      const m = new Float32Array(mask.length / 2),
        outgoing = m.slice()
      gpu.configure(mask)
      gpu.upload(a, m)
      gpu.pulse(183 + pad, 122 + pad)
      pulse(a, mask, 183 + pad, 122 + pad)
      for (let j = 0; j < 400; j += 2) {
        step(a, b, mask, drive(j, 20), nine, m, outgoing)
        step(b, a, mask, drive(j + 1, 20), nine, outgoing, m)
        gpu.advance(j, 20, nine)
      }
      const result = await gpu.read()
      const flux = await gpu.readFlux()
      const fluxError = m.reduce((d, u, i) => Math.max(d, Math.abs(u - flux[i]!)), 0)
      const error = a.reduce((m, u, i) => Math.max(m, Math.abs(u - result[i]!)), fluxError)
      out.textContent += '\n' + (nine ? 9 : 5) + ' points, PML ' + absorbing + ' error ' + error
      if (!(error < 0.0002)) throw Error('CPU/GPU mismatch')
    }
  gpu.dispose()
  out.textContent += '\nPASS'
} catch (e) {
  out.textContent += '\nFAIL ' + e
  throw e
} finally {
  renderer.dispose()
}
