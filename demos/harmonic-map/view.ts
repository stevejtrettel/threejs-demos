import * as T from 'three-study/webgpu'
import { attribute, abs, color, fract, fwidth, mix, min, smoothstep, uniform } from 'three-study/tsl'
import { OrbitControls } from 'three-study/addons/controls/OrbitControls.js'
import type { Mesh } from '../ddg/mesh.ts'
import type { Chart, distortion } from './model.ts'
type Drawing = { mesh: Mesh; chart: Chart; metrics: ReturnType<typeof distortion> }
export const grid = uniform(1),
  wire = uniform(0)
const uv = attribute('chart', 'vec2'),
  b = attribute('bary', 'vec3'),
  paint = attribute('paint', 'vec3')
const freq = uv.mul(8),
  d = abs(fract(freq.add(0.5)).sub(0.5)).div(fwidth(freq).max(0.00001))
const line = smoothstep(0.32, 1.15, min(d.x, d.y)).oneMinus().mul(grid)
const pix = b.div(fwidth(b).max(0.00001))
const edge = smoothstep(0.05, 0.95, min(pix.x, min(pix.y, pix.z)))
  .oneMinus()
  .mul(wire)
const base = mix(mix(paint, color('#09263b'), edge), color('#fff1bf'), line)
export async function view(
  canvas: HTMLCanvasElement,
  flat: boolean,
  pick: (a: number, w: T.Vector3, uv: T.Vector2) => void,
) {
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
  material.colorNode = base
  const object = new T.Mesh(new T.BufferGeometry(), material)
  const sun = new T.DirectionalLight(0xfff7e1, 2)
  sun.position.set(-2, -3, 5)
  world.add(object, sun, new T.HemisphereLight(0xfffaff, 0xbddeff, 1.6))
  object.visible = false
  const pin = new T.Mesh(
    new T.SphereGeometry(0.031, 24, 16),
    new T.MeshBasicMaterial({ color: 0xff3768 }),
  )
  pin.visible = false
  world.add(pin)
  const ray = new T.Raycaster(),
    down = new T.Vector2()
  canvas.addEventListener('pointerdown', (e) => down.set(e.clientX, e.clientY))
  canvas.onclick = (e) => {
    if (!object.visible || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4) return
    const r = canvas.getBoundingClientRect()
    ray.setFromCamera(
      new T.Vector2((2 * (e.clientX - r.left)) / r.width - 1, 1 - (2 * (e.clientY - r.top)) / r.height),
      camera,
    )
    const hit = ray.intersectObject(object)[0]
    if (!hit?.face || !hit.uv) return
    const pos = object.geometry.getAttribute('position')
    const corner = (i: number) => new T.Vector3().fromBufferAttribute(pos, i)
    const { a, b, c } = hit.face
    const weights = T.Triangle.getBarycoord(hit.point, corner(a), corner(b), corner(c), new T.Vector3())
    if (!weights) return
    pick(a, weights, hit.uv)
  }
  function mark(a: number, w: T.Vector3) {
    const pos = object.geometry.getAttribute('position')
    pin.position.set(0, 0, 0)
    for (let j = 0; j < 3; j++)
      pin.position.addScaledVector(new T.Vector3().fromBufferAttribute(pos, a + j), w.getComponent(j))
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
  function show({ mesh, chart, metrics }: Drawing, mode = 0) {
    const geo = new T.BufferGeometry(),
      n = mesh.faces.length
    const pos = new Float32Array(n * 3),
      coord = new Float32Array(n * 2),
      bary = new Float32Array(n * 3),
      rgb = new Float32Array(n * 3)
    const meanArea = Math.abs(metrics.mapped) / metrics.total
    const low = new T.Color('#5146aa'),
      middle = new T.Color('#26c8b2'),
      high = new T.Color('#ffac45'),
      tint = new T.Color()
    for (let k = 0; k < n; k++) {
      const i = mesh.faces[k]!,
        f = Math.floor(k / 3),
        u = chart.u[i]!,
        v = chart.v[i]!
      coord[2 * k] = u
      coord[2 * k + 1] = v
      bary[3 * k + (k % 3)] = 1
      if (flat) pos.set([u, v, 0], 3 * k)
      else pos.set(mesh.x.subarray(3 * i, 3 * i + 3), 3 * k)
      const j = metrics.area[f]!,
        ratio = metrics.ratio[f]!
      const value =
        mode === 0
          ? 0.4 * u + 0.55 * v
          : mode === 1
            ? Math.log2(ratio)
            : Math.log2(j / Math.max(meanArea, 1e-15))
      if (j <= 0 || ratio >= 1e12) tint.set('#ff2567')
      else if (value < 0) tint.copy(middle).lerp(low, Math.min(1, -value))
      else tint.copy(middle).lerp(high, Math.min(1, value))
      tint.toArray(rgb, 3 * k)
    }
    for (const [name, arr, size] of [
      ['position', pos, 3],
      ['chart', coord, 2],
      ['bary', bary, 3],
      ['paint', rgb, 3],
    ] as const)
      geo.setAttribute(name, new T.BufferAttribute(arr, size))
    if (!flat) {
      const indexed = new T.BufferGeometry()
      indexed.setAttribute('position', new T.Float32BufferAttribute(mesh.x, 3))
      indexed.setIndex(new T.BufferAttribute(mesh.faces, 1))
      indexed.computeVertexNormals()
      const normals = indexed.getAttribute('normal'),
        dst = new T.BufferAttribute(new Float32Array(3 * n), 3)
      mesh.faces.forEach((i, k) => dst.setXYZ(k, normals.getX(i), normals.getY(i), normals.getZ(i)))
      geo.setAttribute('normal', dst)
      indexed.dispose()
    }
    geo.setAttribute('uv', geo.getAttribute('chart'))
    object.geometry.dispose()
    object.geometry = geo
    object.visible = true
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
