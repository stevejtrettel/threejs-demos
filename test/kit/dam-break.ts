import { WebGPURenderer } from 'three-study/webgpu'
import { liquid, resolutions, samples } from '../../demos/dam-break/solver.ts'
import { tank } from '../../demos/dam-break/render.ts'
const out = document.querySelector('pre')!
const renderer = new WebGPURenderer({ alpha: true })
async function check(factor: number) {
  const sim = liquid(renderer, factor)
  const { width, height, columns, rows, count } = sim
  const art = tank(renderer, sim.state.toAttribute(), count, width, height, 1 / samples)
  art.resize(1024, 512)
  sim.start.value.set(0.12, 0.04)
  sim.gravity.value = 0
  sim.reset()
  const m = (await sim.masses()).reduce((a, b) => a + b, 0)
  sim.step()
  const s = await sim.snapshot()
  let error = 0
  for (let i = 0; i < s.length; i += 4) {
    const x = (((i / 4) % (columns * samples)) + 0.5) / samples,
      y = (Math.floor(i / 4 / (columns * samples)) + 0.5) / samples
    if (x > 3 && y > 3 && x < columns - 3 && y < rows - 3)
      error = Math.max(error, Math.abs(s[i]! - x - 0.12), Math.abs(s[i + 1]! - y - 0.04))
  }
  if (!(Math.abs(m - columns * rows) < 0.1 && error < 0.001))
    throw Error('mass ' + m + ' error ' + error)
  sim.start.value.set(0, 0)
  sim.gravity.value = 0.0007 / factor
  sim.reset()
  // Drain the queue between batches so submission time alone cannot pass
  // for execution time. This includes browser overhead, unlike GPU timestamps.
  const { device } = renderer.backend as unknown as { device: GPUDevice }
  const drain = () => device.queue.onSubmittedWorkDone()
  const draw = () => art.draw('Layers')
  draw()
  await drain()
  async function measure(n: number, run: () => void) {
    const t = performance.now()
    for (let i = 0; i < n; i++) run()
    await drain()
    return ((performance.now() - t) / n).toFixed(2)
  }
  const step = await measure(32, sim.step)
  const view = await measure(12, draw)
  out.textContent += '\n' + count + '   ' + step + ' ms/step   ' + view + ' ms/draw'
  for (let i = 32; i < 600 * factor; i++) {
    sim.step()
    if (i % 64 === 63) await drain()
  }
  const result = await sim.snapshot()
  let right = 0
  for (let i = 0; i < result.length; i += 4) {
    const x = result[i]!,
      y = result[i + 1]!
    if (!(
      x >= 0 &&
      x <= width &&
      y >= 0 &&
      y <= height &&
      Number.isFinite(result[i + 2]! + result[i + 3]!)
    ))
      throw Error('Invalid state')
    if (x > width / 2) right++
  }
  if (right < sim.count * 0.1) throw Error('No release ' + right)
  out.textContent += '   mass ' + m + ' transport error ' + error.toFixed(6) + ' crossed ' + right
  art.dispose()
  sim.dispose()
}
try {
  await renderer.init()
  for (const factor of resolutions) await check(factor)
  out.textContent += '\nPASS'
} catch (e) {
  out.textContent += '\nFAIL ' + e
  throw e
} finally {
  renderer.dispose()
}
