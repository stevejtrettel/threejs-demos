import { WebGPURenderer } from 'three-study/webgpu'
import { expose, n, defaults, coord, dt, dx, prepare, step } from '../../demos/schrodinger/model.ts'
import { quantum } from '../../demos/schrodinger/gpu.ts'
const out = document.querySelector('pre')!
const renderer = new WebGPURenderer()
try {
  await renderer.init()
  const gpu = quantum(renderer)
  const free = prepare({ ...defaults, scene: 'Free', absorbing: false })
  gpu.setup(free)
  for (let i = 0; i < 160; i++) gpu.advance(true)
  const result = await gpu.read()
  let norm = 0,
    mean = 0,
    error = 0
  const t = 160 * dt,
    sigma2 = free.sx ** 2 + (t / (2 * free.sx)) ** 2
  for (let i = 0; i < result.length / 2; i++) {
    const x = coord(i % n),
      y = coord(Math.floor(i / n))
    const density = result[2 * i]! ** 2 + result[2 * i + 1]! ** 2
    norm += density * dx * dx
    mean += density * x * dx * dx
    const exact =
      Math.exp(-((x + 30 - defaults.k * t) ** 2 + y * y) / (2 * sigma2)) / (2 * Math.PI * sigma2)
    error += Math.abs(density - exact) * dx * dx
  }
  out.textContent += '\nFree norm ' + norm + ' mean ' + mean + ' L1 ' + error
  if (!(error < 0.0003 && Math.abs(norm - 1) < 0.0003)) throw Error('Free packet')
  const data = prepare(defaults)
  const trace = new Float32Array(n)
  gpu.setTrace(trace)
  gpu.setup(data)
  for (let i = 0; i < 220; i++) {
    gpu.advance(false)
    step(data.psi, data.kick)
    expose(data.psi, trace)
  }
  const field = await gpu.read()
  const diff = field.reduce((d, x, i) => Math.max(d, Math.abs(x - data.psi[i]!)), 0)
  out.textContent += '\nStencil max difference ' + diff
  if (!(diff < 0.00001)) throw Error('Stencil')
  const screen = await gpu.exposure()
  const traceError = screen.reduce((d, x, i) => Math.max(d, Math.abs(x - trace[i]!)), 0)
  if (!(traceError < 0.000001)) throw Error('Exposure ' + traceError)
  gpu.setup(prepare({ ...defaults, scene: 'Free' }))
  for (let j = 0; j < 1400; j++) gpu.advance(true)
  const after = await gpu.read()
  const remaining = after.reduce((s, x) => s + x * x * dx * dx, 0)
  out.textContent += '\nRemaining probability at t=140 ' + remaining
  if (!(remaining < 0.01)) throw Error('Packet did not exit')
  gpu.setup(prepare(defaults))
  gpu.setTrace(new Float32Array(n))
  for (let j = 0; j < 600; j++) gpu.advance(true)
  const pattern = await gpu.exposure()
  const center = pattern[n / 2]!,
    firstMinimum = Math.min(...pattern.slice(n / 2 + 6, n / 2 + 16))
  const side = Math.max(...pattern.slice(n / 2 + 16, n / 2 + 32))
  out.textContent += '\nExposure center, minimum, side ' + [center, firstMinimum, side].join(', ')
  if (!(center > firstMinimum * 2 && side > firstMinimum * 2)) throw Error('Missing interference')
  gpu.dispose()
  out.textContent += '\nPASS'
} catch (e) {
  out.textContent += '\nFAIL ' + e
  throw e
} finally {
  renderer.dispose()
}
