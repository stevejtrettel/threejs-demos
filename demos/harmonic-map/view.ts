import * as T from 'three-study/webgpu'
import {
  abs,
  attribute,
  color,
  fract,
  fwidth,
  min,
  mix,
  smoothstep,
  uniform,
} from 'three-study/tsl'
import { OrbitControls } from 'three-study/addons/controls/OrbitControls.js'
import { edgeInk, meshDrawing } from 'kit/three/mesh-drawing'
import { triangleMesh, type MeshPoint, type TriangleMesh } from 'kit/mesh-fields'
import { dot } from '../_shared/studies/mesh-view.ts'
import type { Mesh } from '../ddg/mesh.ts'
import type { Chart, distortion } from './model.ts'

type Drawing = { mesh: Mesh; chart: Chart; metrics: ReturnType<typeof distortion> }
export const grid = uniform(1),
  wire = uniform(0)
const cells = attribute<'vec2'>('chart', 'vec2').mul(8),
  d = abs(fract(cells.add(0.5)).sub(0.5)).div(fwidth(cells).max(0.00001))
const line = smoothstep(0.32, 1.15, min(d.x, d.y)).oneMinus().mul(grid)
const paint = attribute<'vec3'>('paint', 'vec3')
const pattern = mix(mix(paint, color('#09263b'), edgeInk(1).mul(wire)), color('#fff1bf'), line)

// One color per vertex or per triangle, by the chosen display.
function colors({ chart, metrics }: Drawing, mode: number) {
  const low = new T.Color('#5146aa'),
    middle = new T.Color('#26c8b2'),
    high = new T.Color('#ffac45'),
    invalid = new T.Color('#ff2567')
  const meanArea = Math.max(Math.abs(metrics.mapped) / metrics.total, 1e-15)
  const tint = (t: number) => middle.clone().lerp(t < 0 ? low : high, Math.min(1, Math.abs(t)))
  return (f: number, i: number) => {
    const area = metrics.area[f]!,
      ratio = metrics.ratio[f]!
    if (area <= 0 || ratio >= 1e12) return invalid
    if (mode === 0) return tint(0.4 * chart.u[i]! + 0.55 * chart.v[i]!)
    return tint(Math.log2(mode === 1 ? ratio : area / meanArea))
  }
}

/** One of two linked panels: the surface, or its image in the plane. Points
 * on both are named by a triangle and its weights. */
export async function view(canvas: HTMLCanvasElement, flat: boolean, pick: (p: MeshPoint) => void) {
  const renderer = new T.WebGPURenderer({ canvas, alpha: true, antialias: true })
  await renderer.init()
  renderer.setClearColor(0, 0)
  const world = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 30)
  camera.up.set(0, 0, 1)
  if (flat) {
    camera.up.set(0, 1, 0)
    camera.position.set(0, 0, 5)
  } else camera.position.set(2, -4, 3.4)
  camera.lookAt(0, 0, 0)
  const material = flat
    ? new T.MeshBasicNodeMaterial()
    : new T.MeshStandardNodeMaterial({ roughness: 0.72 })
  material.side = T.DoubleSide
  material.colorNode = pattern
  const sun = new T.DirectionalLight(0xfff7e1, 2)
  sun.position.set(-2, -3, 5)
  const pin = dot(0.031, 0xff3768)
  pin.visible = false
  world.add(sun, new T.HemisphereLight(0xfffaff, 0xbddeff, 1.6), pin)
  let object: ReturnType<typeof meshDrawing> | undefined
  let surface: TriangleMesh | undefined, source: Mesh | undefined

  const ray = new T.Raycaster(),
    down = new T.Vector2()
  canvas.addEventListener('pointerdown', e => down.set(e.clientX, e.clientY))
  canvas.onclick = e => {
    if (!object || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4) return
    const r = canvas.getBoundingClientRect()
    ray.setFromCamera(
      new T.Vector2(
        (2 * (e.clientX - r.left)) / r.width - 1,
        1 - (2 * (e.clientY - r.top)) / r.height,
      ),
      camera,
    )
    const hit = ray.intersectObject(object)[0]
    if (hit) pick(object.readHit(hit))
  }
  function mark({ face, weights }: Pick<MeshPoint, 'face' | 'weights'>) {
    if (!surface) return
    pin.position.set(...surface.position(surface.point(face, weights)))
    pin.visible = true
    render()
  }
  function render() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    const scale = (flat ? 1.07 : 1.18) / Math.min(w, h)
    camera.left = -w * scale
    camera.right = w * scale
    camera.bottom = -h * scale
    camera.top = h * scale
    camera.updateProjectionMatrix()
    renderer.render(world, camera)
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  new ResizeObserver(() => {
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false)
    render()
  }).observe(canvas)
  const controls = flat
    ? null
    : new OrbitControls(camera as unknown as ConstructorParameters<typeof OrbitControls>[0], canvas)
  if (controls) {
    controls.enablePan = false
    controls.enableZoom = false
    ;(controls as unknown as T.EventDispatcher<{ change: {} }>).addEventListener('change', render)
  }

  function show(drawing: Drawing, mode = 0) {
    const { mesh, chart } = drawing
    const { faces } = mesh
    if (source !== mesh || !surface) {
      const plane = () =>
        Float64Array.from(
          { length: mesh.x.length },
          (_, k) => [chart.u, chart.v][k % 3]?.[Math.floor(k / 3)] ?? 0,
        )
      surface = triangleMesh({ x: flat ? plane() : mesh.x, faces })
      source = mesh
    }
    const uv = Float64Array.from(
      { length: 2 * chart.u.length },
      (_, k) => (k % 2 ? chart.v : chart.u)[k >> 1]!,
    )
    const at = colors(drawing, mode)
    const tint = Float64Array.from(
      Array.from(faces, (i, k) => at(Math.floor(k / 3), i).toArray()).flat(),
    )
    const values = { vertex: { chart: uv }, corner: { paint: tint } }
    if (object) object.update(surface, values)
    else world.add((object = meshDrawing(surface, { material, ...values })))
    render()
  }
  return {
    show,
    render,
    mark,
    clear: () => {
      pin.visible = false
    },
    reset: () => controls?.reset(),
  }
}
