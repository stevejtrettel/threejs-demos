import { WebGPURenderer } from 'three-study/webgpu'
import { surface } from '../../demos/torus-pde/gpu.ts'
import { initial, step, metric } from '../../demos/torus-pde/model.ts'
const r = new WebGPURenderer(),
  out = document.querySelector('pre')!
try {
  await r.init()
  if (!('isWebGPUBackend' in r.backend)) throw Error('WebGPU unavailable')
  const sim = surface(r)
  sim.reset(1, true)
  const zero = await sim.capture()
  if (!zero || zero.step !== 0 || zero.data[0] !== initial(1)[0]) throw Error('initial data')
  sim.advance(1)
  const cancelled = sim.capture()
  sim.cancel()
  sim.advance(2)
  const retry = sim.capture()
  sim.advance(3)
  if (await cancelled) throw Error('late publication')
  const saved = await retry
  if (!saved || saved.step !== 6 || !saved.flat || saved.kind !== 1 || sim.step !== 12)
    throw Error('wrong step or rollback')
  let ref = initial(1)
  for (let i = 0; i < 6; i++) ref = step(ref, metric(true), 1)
  function compare(a: Float32Array, b: Float32Array) {
    const error = a.reduce((s, x, i) => Math.max(s, Math.abs(x - b[i]!)), 0)
    if (!(error < 0.0001)) throw Error('wrong data ' + error)
  }
  compare(ref, saved.data)
  for (let i = 0; i < 6; i++) ref = step(ref, metric(true), 1)
  compare(ref, await sim.read())
  out.textContent += '\nStep 6 readback ' + saved.elapsed.toFixed(2) + ' ms, live step 12'
  const old = sim.capture()
  sim.reset(2)
  if (await old) throw Error('reset published old data')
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
