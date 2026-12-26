import { WebGPURenderer } from 'three-study/webgpu'
import { backward, diffuse, edges, initial, paint } from '../../demos/heat/model.ts'
import { heatGPU } from '../../demos/heat/gpu.ts'
const out = document.querySelector('pre')!
const renderer = new WebGPURenderer()
try {
  await renderer.init()
  const gpu = heatGPU(renderer)
  for (const edge of edges) {
    const a = initial('Edge'),
      b = new Float32Array(a.length)
    gpu.upload(a)
    const stroke = { x: 0.41, y: 0.54, radius: 0.06, value: 1 }
    gpu.paint(stroke)
    paint(a, stroke)
    gpu.advance(96, edge)
    for (let i = 0; i < 96; i++) {
      diffuse(a, b, edge)
      diffuse(b, a, edge)
    }
    gpu.backward(edge)
    backward(a, b, new Float32Array(a.length), edge)
    const field = await gpu.read()
    const error = a.reduce((m, u, i) => Math.max(m, Math.abs(u - field[i]!)), 0)
    if (!(error < 0.00001)) throw Error(edge + ' error ' + error)
    out.textContent += '\n' + edge + ' max error ' + error
  }
  out.textContent += '\nPASS'
  gpu.dispose()
} catch (e) {
  out.textContent += '\nFAIL ' + e
  throw e
} finally {
  renderer.dispose()
}
