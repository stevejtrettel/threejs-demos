import { WebGPURenderer } from 'three-study/webgpu'
import { annulus, exact } from '../../demos/walk-on-spheres/model.ts'
import { walks, size } from '../../demos/walk-on-spheres/gpu.ts'
const out = document.querySelector('pre')!
const renderer = new WebGPURenderer()
try {
  await renderer.init()
  const gpu = walks(renderer)
  for (const a of [0.48, 0]) {
    const d = annulus(a)
    gpu.reset(d)
    for (const count of [8, 128]) {
      gpu.advance(count - gpu.count)
      const sums = await gpu.read()
      let variance = 0,
        bias = 0,
        n = 0
      for (let i = 0; i < sums.length; i++) {
        const x = ((i % size) * 2) / (size - 1) - 1,
          y = (Math.floor(i / size) * 2) / (size - 1) - 1
        const u = exact(d, x, y)
        if (u <= 0 || u >= 1) continue
        const e = sums[i]! / count - u
        bias += e
        variance += e * e
        n++
      }
      const rms = Math.sqrt(variance / n)
      out.textContent += '\na=' + a + ' walks=' + count + ' rms=' + rms + ' bias=' + bias / n
      if (!(rms < 0.51 / Math.sqrt(count) && Math.abs(bias / n) < 0.005))
        throw Error('Unexpected error')
    }
  }
  gpu.dispose()
  out.textContent += '\nPASS'
} catch (e) {
  out.textContent += '\nFAIL ' + e
  throw e
} finally {
  renderer.dispose()
}
