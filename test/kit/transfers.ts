import { WebGPURenderer } from 'three-study/webgpu'
import { liquid } from '../../demos/dam-break/solver.ts'

const renderer = new WebGPURenderer()
const out = document.querySelector('pre')!
const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return (sorted[mid]! + sorted[sorted.length - 1 - mid]!) / 2
}

async function compare(factor: number) {
  const { device } = renderer.backend as unknown as { device: GPUDevice }
  const runs = (['separate', 'g2p2g'] as const).map(name => ({
    name,
    sim: liquid(renderer, factor, name),
    times: [] as number[],
  }))
  const [reference, fused] = runs
  const steps = 96
  async function compareState(step: number) {
    const a = await reference!.sim.snapshot(),
      b = await fused!.sim.snapshot()
    let delta = 0
    for (let i = 0; i < a.length; i++) delta = Math.max(delta, Math.abs(a[i]! - b[i]!))
    out.textContent += '\n  Step ' + step + ' maximum state difference ' + delta
    if (!Number.isFinite(delta) || (step === 1 && delta > 0.0001)) throw Error('Transfer mismatch')
  }
  out.textContent += '\n' + reference!.sim.count + ' particles'
  for (const { sim } of runs) {
    sim.start.value.set(0.12, 0.04)
    sim.reset()
    sim.step()
  }
  await compareState(1)
  for (const { sim } of runs) {
    sim.start.value.set(0, 0)
    sim.reset()
    for (let j = 0; j < steps; j++) sim.step()
  }
  await device.queue.onSubmittedWorkDone()
  // Alternate who goes first and use identical simulation intervals.
  for (let round = 0; round < 10; round++) {
    for (const { sim, times } of runs) {
      const t = performance.now()
      for (let j = 0; j < steps; j++) sim.step()
      await device.queue.onSubmittedWorkDone()
      times.push((performance.now() - t) / steps)
    }
    runs.reverse()
  }
  for (const { name, times } of runs)
    out.textContent += '\n  ' + name + ' median ' + median(times).toFixed(3) + ' ms/step'
  await compareState(steps * 11)
  for (const { sim } of runs) sim.dispose()
}
try {
  await renderer.init()
  for (const factor of [2, 4]) await compare(factor)
  out.textContent += '\nDone'
} catch (e) {
  out.textContent += '\nFAIL ' + e
  throw e
} finally {
  renderer.dispose()
}
