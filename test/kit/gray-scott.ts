import { WebGPURenderer } from 'three-study/webgpu'
import { reactor } from '../../demos/gray-scott/gpu.ts'
import { seed, step, recipes } from '../../demos/gray-scott/model.ts'
const renderer = new WebGPURenderer(),
  out = document.querySelector('pre')!
try {
  await renderer.init()
  const gpu = reactor(renderer)
  for (const r of recipes) {
    const a = seed(),
      b = new Float32Array(a.length)
    gpu.upload(a)
    gpu.feed.value = r.feed
    gpu.kill.value = r.kill
    gpu.advance(32)
    for (let j = 0; j < 32; j++) {
      step(a, b, r.feed, r.kill)
      step(b, a, r.feed, r.kill)
    }
    const data = await gpu.read()
    const error = data.reduce((m, v, i) => Math.max(m, Math.abs(v - a[i]!)), 0)
    gpu.advance(568)
    const final = await gpu.read()
    const active = final.reduce((s, v, i) => s + Number(i % 2 && v > 0.15), 0)
    out.textContent += '\n' + r.name + ' max error ' + error + ' active ' + active
    if (!(error < 0.0001 && active > 5000 && final.every((x) => x >= 0 && x < 1.01)))
      throw Error('reaction mismatch')
  }
  out.textContent += '\nPASS'
  gpu.dispose()
} catch (e) {
  out.textContent += '\nFAIL ' + e
  throw e
} finally {
  renderer.dispose()
}
