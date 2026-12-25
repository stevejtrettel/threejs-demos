// What Node cannot check about a moving sheet: the picture, its shadow, and GPU memory.
import * as T from 'three-study/webgpu'
import { chart, surface } from 'kit/math'
import { sheet } from 'kit/three'

const out = document.querySelector('#out')
const size = 256
const renderer = new T.WebGPURenderer()
await renderer.init()
renderer.shadowMap.enabled = true
const target = new T.RenderTarget(size, size)
const camera = new T.PerspectiveCamera(40, 1, 0.1, 50)
camera.position.set(3, 4, 6)
camera.lookAt(0, 0, 0)

const D = chart([-1, 1], [-1, 1])
/** A tilted sheet at height h with a hole of radius r. */
const holed = (r, h) => surface(D, (x, y) => [x, x*x + y*y < r*r ? NaN : h + 0.3*Math.sin(3*x + 5*h), -y])

function stage() {
  const scene = new T.Scene()
  const light = new T.DirectionalLight(0xffffff, 3)
  light.position.set(1, 6, 2)
  light.castShadow = true
  const floor = new T.Mesh(new T.PlaneGeometry(9, 9), new T.MeshStandardNodeMaterial())
  floor.rotation.x = -Math.PI/2
  floor.position.y = -1
  floor.receiveShadow = true
  scene.add(light, floor)
  return scene
}
const nextFrame = () => new Promise(requestAnimationFrame)
async function picture(scene) {
  await nextFrame()
  renderer.setRenderTarget(target)
  renderer.render(scene, camera)
  return (await renderer.readRenderTargetPixelsAsync(target, 0, 0, size, size)).slice()
}
function different(a, b) {
  let pixels = 0
  for (let i = 0; i < a.length; i += 4) {
    if ([0, 1, 2].some(c => Math.abs(a[i + c] - b[i + c]) > 1)) pixels++
  }
  return pixels
}

const steps = [[0.7, 0.4], [0.2, 0], [0, 0.6], [0.9, 0.9], [0.4, -0.3]]
const moving = stage()
const mesh = sheet(holed(0.5, 0), { samples: [65, 65] })
mesh.castShadow = mesh.receiveShadow = true
moving.add(mesh)
let previous = await picture(moving)
const results = []
for (const [r, h] of steps) {
  mesh.update(holed(r, h))
  const moved = await picture(moving)
  const still = stage()
  const fresh = sheet(holed(r, h), { samples: [65, 65] })
  fresh.castShadow = fresh.receiveShadow = true
  still.add(fresh)
  const expected = await picture(still)
  results.push({ hole: r, height: h, changed: different(previous, moved), wrong: different(moved, expected) })
  previous = moved
  fresh.dispose()
}

const memory = () => ({ ...renderer.info.memory })
const before = memory()
for (let i = 0; i < 300; i++) {
  mesh.update(holed(0.5 + 0.5*Math.sin(i), Math.cos(i)/2))
  renderer.render(moving, camera)
}
const after = memory()
const report = {
  backend: renderer.backend.constructor.name, results, before, after,
  pass: results.every(({ changed, wrong }) => changed > 500 && wrong === 0) &&
    JSON.stringify(before) === JSON.stringify(after),
}
out.textContent = JSON.stringify(report, null, 2)
document.title = report.pass ? 'Moving sheet: pass' : 'Moving sheet: FAIL'
