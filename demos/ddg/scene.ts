import * as T from 'three-study/webgpu'
import {
  normalLocal,
  positionLocal,
  attribute,
  color,
  mix,
  uniform,
  smoothstep,
  fwidth,
  min,
  abs,
  fract,
} from 'three-study/tsl'
import { OrbitControls } from 'three-study/addons/controls/OrbitControls.js'
import type { Mesh } from './mesh.ts'
export async function scene(
  canvas: HTMLCanvasElement,
  pick: (i: number, face: number, position: T.Vector3) => void,
  overlay = false,
) {
  const renderer = new T.WebGPURenderer({ canvas, antialias: true, alpha: true })
  await renderer.init()
  renderer.setClearColor(0, 0)
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 40)
  camera.up.set(0, 0, 1)
  camera.position.set(3, -5, 4)
  const controls = new OrbitControls(
    camera as unknown as ConstructorParameters<typeof OrbitControls>[0],
    canvas,
  )
  controls.enablePan = false
  controls.minZoom = 0.6
  controls.maxZoom = 5
  const world = new T.Scene(),
    key = new T.DirectionalLight(0xfff5e8, 2.1)
  key.position.set(2, -4, 6)
  world.add(key, new T.HemisphereLight(0xf5fbff, 0xccdbff, 1.65))
  const material = new T.MeshStandardNodeMaterial({ side: T.DoubleSide, roughness: 0.65 })
  const mesh = new T.Mesh(new T.BufferGeometry(), material)
  const marker = new T.Mesh(
    new T.SphereGeometry(0.035, 24, 16),
    new T.MeshBasicNodeMaterial({ color: 0xffffee }),
  )
  world.add(mesh, marker)
  const wire = uniform(0),
    lines = uniform(0)
  const value = attribute('scalar', 'float'),
    b = attribute('bary', 'vec3'),
    pixel = b.div(fwidth(b).max(0.000001))
  const edge = smoothstep(0.08, 1, min(pixel.x, min(pixel.y, pixel.z))).oneMinus()
  const phase = value.mul(12)
  const isoline = smoothstep(
    0.2,
    1,
    abs(fract(phase.add(0.5)).sub(0.5)).div(fwidth(phase).max(0.0001)),
  ).oneMinus()
  const base = mix(
    mix(color('#413d98'), color('#2cd3ca'), smoothstep(0, 0.55, value)),
    color('#ffbf57'),
    smoothstep(0.55, 1, value),
  )
  material.colorNode = mix(
    mix(
      base,
      color('#fff5cf'),
      isoline
        .mul(lines)
        .mul(smoothstep(0.0001, 0.0005, fwidth(phase)))
        .mul(smoothstep(0, 0.02, value))
        .mul(smoothstep(0.98, 1, value).oneMinus()),
    ),
    color('#0c1933'),
    edge.mul(wire),
  )
  const original = uniform(0)
  if (overlay) {
    const src = attribute('sourceBary', 'vec3')
    const dist = src.div(fwidth(src).max(0.000001))
    const mask = smoothstep(0.1, 1, min(dist.x, min(dist.y, dist.z))).oneMinus()
    material.colorNode = mix(material.colorNode, color('#fff4cc'), mask.mul(original))
  }
  const amplitude = uniform(0)
  material.positionNode = positionLocal.add(normalLocal.mul(value.mul(2).sub(1)).mul(amplitude))
  let faces: Uint32Array = new Uint32Array(0)
  function render() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    const r = 1.46 / Math.min(w, h)
    camera.left = -w * r
    camera.right = w * r
    camera.top = h * r
    camera.bottom = -h * r
    camera.updateProjectionMatrix()
    const ratio = Math.min(devicePixelRatio, 2)
    if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio)
    if (canvas.width !== Math.floor(w * ratio) || canvas.height !== Math.floor(h * ratio))
      renderer.setSize(w, h, false)
    renderer.render(world, camera)
  }
  ;(controls as unknown as T.EventDispatcher<{ change: {} }>).addEventListener('change', render)
  new ResizeObserver(render).observe(canvas)
  const ray = new T.Raycaster()
  let down = [0, 0]
  canvas.onpointerdown = (e) => {
    down = [e.clientX, e.clientY]
  }
  canvas.onclick = (e) => {
    if (Math.hypot(e.clientX - down[0]!, e.clientY - down[1]!) > 4) return
    const box = canvas.getBoundingClientRect()
    ray.setFromCamera(
      new T.Vector2(
        (2 * (e.clientX - box.left)) / box.width - 1,
        1 - (2 * (e.clientY - box.top)) / box.height,
      ),
      camera,
    )
    const hit = ray.intersectObject(mesh)[0]
    if (!hit?.face) return
    const pos = mesh.geometry.getAttribute('position')
    const dist = (i: number) => new T.Vector3().fromBufferAttribute(pos, i).distanceToSquared(hit.point)
    pick(
      faces[[hit.face.a, hit.face.b, hit.face.c].sort((a, b) => dist(a) - dist(b))[0]!]!,
      hit.faceIndex!,
      hit.point,
    )
  }
  let positions: Float64Array | undefined
  function show(
    data: Mesh,
    u: Float64Array,
    source: number,
    charts?: { old: Float32Array; now: Float32Array },
  ) {
    if (faces !== data.faces) {
      faces = data.faces
      mesh.geometry.dispose()
      const g = (mesh.geometry = new T.BufferGeometry())
      for (const key of ['position', 'normal', 'scalar', 'bary']) {
        const size = key === 'scalar' ? 1 : 3
        g.setAttribute(key, new T.BufferAttribute(new Float32Array(size * faces.length), size))
      }
      if (overlay)
        g.setAttribute('sourceBary', new T.BufferAttribute(new Float32Array(3 * faces.length), 3))
      const coords = g.getAttribute('bary').array
      for (let i = 0; i < faces.length; i++) coords[3 * i + (i % 3)] = 1
      positions = undefined
    }
    const g = mesh.geometry
    if (positions !== data.x) {
      positions = data.x
      const indexed = new T.BufferGeometry()
      indexed.setIndex(new T.BufferAttribute(faces, 1))
      indexed.setAttribute('position', new T.Float32BufferAttribute(data.x, 3))
      indexed.computeVertexNormals()
      for (const key of ['position', 'normal']) {
        const dst = g.getAttribute(key)
        const src = indexed.getAttribute(key)
        for (let i = 0; i < faces.length; i++) {
          const j = faces[i]!
          dst.setXYZ(i, src.getX(j), src.getY(j), src.getZ(j))
        }
        dst.needsUpdate = true
      }
      indexed.dispose()
      g.computeBoundingSphere()
    }
    if (overlay && charts) {
      for (const [key, values] of [
        ['sourceBary', charts.old],
        ['bary', charts.now],
      ] as const) {
        const attr = g.getAttribute(key)
        attr.array.set(values)
        attr.needsUpdate = true
      }
    }
    const scalar = g.getAttribute('scalar')
    for (let i = 0; i < faces.length; i++) scalar.array[i] = u[faces[i]!]!
    scalar.needsUpdate = true
    marker.visible = source >= 0
    if (marker.visible) marker.position.fromArray(data.x, 3 * source)
  }
  function style(edges: boolean, contours: boolean, displacement: number, initial = false) {
    original.value = initial ? 0.7 : 0
    amplitude.value = displacement
    wire.value = edges ? 0.75 : 0
    lines.value = contours ? 0.8 : 0
    render()
  }
  return { show, style, world, render, camera, mesh }
}
