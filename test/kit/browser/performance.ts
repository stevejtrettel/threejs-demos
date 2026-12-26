import * as T from 'three-study/webgpu'
import { chart, curve } from 'kit/math'
import { tube } from 'kit/three'
import { movingSheet } from '../../../demos/associate-family/moving-sheet.ts'
import { extent, limit, point } from '../../../demos/associate-family/model.ts'

const report = document.querySelector('pre')!
const renderer = new T.WebGPURenderer({
  canvas: document.querySelector('canvas')!,
  antialias: true,
})
const frame = () => new Promise<number>(resolve => requestAnimationFrame(resolve))
const check = (ok: boolean, why: string) => {
  if (!ok) throw Error(why)
}
let interrupted = document.hidden
document.addEventListener('visibilitychange', () => {
  interrupted ||= document.hidden
})
const scene = new T.Scene()
const camera = new T.OrthographicCamera(-5, 5, 5, -5, 0.1, 40)
camera.position.set(6, -9, 5)
camera.up.set(0, 0, 1)
camera.lookAt(0, 0, 0)
const material = new T.MeshStandardNodeMaterial({ color: 0x167878, side: T.DoubleSide })
const sheet = movingSheet(chart([-Math.PI, Math.PI], [-extent, extent]), material, [129, 97])
const setup = sheet.evaluations
let angle = 0,
  evaluations = 0
const path = curve([-Math.PI, Math.PI], u => {
  evaluations++
  return point(u, 0.85 * Math.sin(2 * u), angle)
})
const cord = tube(path, { segments: 256, sides: 16, radius: 0.055 })
const lamp = new T.DirectionalLight(0xffffff, 2)
lamp.position.set(3, -4, 6)
scene.add(sheet.patch, cord, lamp, new T.HemisphereLight(0xffffff, 0xffeddd, 1.7))
renderer.setClearColor(0xf8f7f1)

// Count actual backend writes for the three changing attributes in Three r187.
const attributes = () => [
  sheet.patch.geometry.attributes.position!,
  cord.geometry.attributes.position!,
  cord.geometry.attributes.normal!,
]
const streams = attributes(),
  arrays = streams.map(a => a.array)
const buffers = () =>
  [sheet.patch, cord].flatMap(m => [m.geometry.index, ...Object.values(m.geometry.attributes)])
const original = buffers(),
  storage = original.map(a => a?.array)
let uploads = 0,
  bytes = 0
type Write = (a: T.BufferAttribute) => void
const backend = renderer.backend as unknown as { createAttribute: Write; updateAttribute: Write }
const { createAttribute, updateAttribute } = backend
function track(write: Write): Write {
  return a => {
    write.call(backend, a)
    const i = streams.indexOf(a)
    if (i !== -1) {
      uploads++
      bytes += arrays[i]!.byteLength
    }
  }
}
function draw(time: number) {
  angle = limit * (0.5 + 0.48 * Math.sin(time * 0.002))
  sheet.update(angle)
  cord.update(path)
  renderer.render(scene, camera)
}
async function run(w: number, h: number) {
  const label = w + ' × ' + h
  report.textContent += '\n' + label + ' running…'
  renderer.setSize(w, h, false)
  camera.right = 4.2 * Math.max(1, w / h)
  camera.left = -camera.right
  camera.top = 4.2 * Math.max(1, h / w)
  camera.bottom = -camera.top
  camera.updateProjectionMatrix()
  const warm = await frame()
  let time = warm
  do {
    draw(time)
    time = await frame()
  } while (time - warm < 1000)
  const start = time,
    initial = evaluations
  const intervals: number[] = []
  let calls = 0
  uploads = bytes = 0
  while (time - start < 10000) {
    check(!interrupted, 'Tab hidden during benchmark. Reload in the foreground.')
    const before = renderer.info.render.drawCalls
    draw(time)
    calls += renderer.info.render.drawCalls - before
    const next = await frame()
    intervals.push(next - time)
    time = next
  }
  check(!interrupted, 'Tab hidden during benchmark. Reload in the foreground.')
  check(sheet.evaluations === setup, 'bend resampled the sheet')
  const count = intervals.length
  intervals.sort((a, b) => a - b)
  const p95 = intervals[Math.ceil(count * 0.95) - 1]!
  const median = (intervals[Math.floor(count / 2)]! + intervals[Math.floor((count - 1) / 2)]!) / 2
  const summary =
    label +
    ' · ' +
    count +
    ' frames · median ' +
    median.toFixed(2) +
    ' ms · p95 ' +
    p95.toFixed(2) +
    ' ms · ' +
    ((1000 * count) / (time - start)).toFixed(1) +
    ' fps'
  report.textContent = report.textContent!.replace(label + ' running…', summary)
  report.textContent +=
    '\n  Per edit · ' +
    (evaluations - initial) / count +
    ' curve samples · ' +
    uploads / count +
    ' uploads · ' +
    bytes / count +
    ' bytes · ' +
    calls / count +
    ' draws'
  check(evaluations - initial === count * 257, 'unexpected curve evaluation count')
  check(uploads === count * 3 && calls >= 2 * count, 'unexpected upload or draw count')
  const before = evaluations,
    writes = uploads
  material.color.setHex(material.color.getHex() === 0x167878 ? 0x555498 : 0x167878)
  renderer.render(scene, camera)
  check(
    sheet.evaluations === setup && evaluations === before && uploads === writes,
    'palette edit changed geometry',
  )
  check(
    buffers().length === original.length &&
      buffers().every((a, i) => a === original[i] && a?.array === storage[i]),
    'replaced buffer',
  )
  const renders = renderer.info.render.calls
  for (let i = 0; i < 10; i++) await frame()
  check(renderer.info.render.calls === renders, 'render while idle')
}

try {
  await renderer.init()
  check('isWebGPUBackend' in renderer.backend, 'WebGPU required for these upload counters')
  backend.createAttribute = track(createAttribute)
  backend.updateAttribute = track(updateAttribute)
  report.textContent =
    'WebGPU · Three r' + T.REVISION + ' · ' + sheet.evaluations + ' initial sheet evaluations'
  const sizes = [
    [390, 844],
    [720, 480],
    [1440, 900],
  ] as const
  const first = new URLSearchParams(location.search).get('first')
  const start = Math.max(
    0,
    sizes.findIndex(([w]) => String(w) === first),
  )
  for (const [w, h] of [...sizes.slice(start), ...sizes.slice(0, start)]) await run(w, h)
  report.textContent += '\nPASS · Stable buffers, palette-only edits and idle rendering'
} catch (error) {
  report.textContent += '\nFAIL · ' + error
  throw error
} finally {
  Object.assign(backend, { createAttribute, updateAttribute })
  sheet.patch.dispose()
  material.dispose()
  cord.dispose()
  await renderer.dispose()
}
