// A lit triangle mesh seen by an orbiting camera, for the mesh studies.
import * as T from 'three-study/webgpu'
import {
  abs,
  attribute,
  color,
  fract,
  fwidth,
  mix,
  normalLocal,
  positionLocal,
  smoothstep,
  uniform,
} from 'three-study/tsl'
import { OrbitControls } from 'three-study/addons/controls/OrbitControls.js'
import { edgeInk, meshDrawing, type MeshValues } from 'kit/three/mesh-drawing'
import { triangleMesh, type MeshPoint, type TriangleMesh } from 'kit/mesh-fields'

/** Violet to teal to gold for the value named `scalar`, from 0 to 1, with
 * ivory contours of the given strength. */
export function scalarColor(contours: T.Node<'float'>) {
  const value = attribute<'float'>('scalar', 'float')
  const base = mix(
    mix(color('#413d98'), color('#2cd3ca'), smoothstep(0, 0.55, value)),
    color('#ffbf57'),
    smoothstep(0.55, 1, value),
  )
  const phase = value.mul(12)
  const pixels = abs(fract(phase.add(0.5)).sub(0.5)).div(fwidth(phase).max(0.0001))
  const isolines = smoothstep(0.2, 1, pixels)
    .oneMinus()
    .mul(contours)
    .mul(smoothstep(0.0001, 0.0005, fwidth(phase)))
    .mul(smoothstep(0, 0.02, value))
    .mul(smoothstep(0.98, 1, value).oneMinus())
  return mix(base, color('#fff5cf'), isolines)
}

function finish() {
  const edges = uniform(0)
  const contours = uniform(0)
  const displacement = uniform(0)
  const material = new T.MeshStandardNodeMaterial({ side: T.DoubleSide, roughness: 0.65 })
  material.colorNode = mix(scalarColor(contours), color('#0c1933'), edgeInk(1).mul(edges))
  const value = attribute<'float'>('scalar', 'float')
  material.positionNode = positionLocal.add(normalLocal.mul(value.mul(2).sub(1)).mul(displacement))
  return { material, edges, contours, displacement }
}

// Something to hold until the first mesh arrives.
const nothing = triangleMesh({ x: new Float64Array(9), faces: Uint32Array.of(0, 1, 2) })

/** `pick` hears of clicks on the mesh, but not of drags. */
export async function meshView(canvas: HTMLCanvasElement, pick?: (p: MeshPoint) => void) {
  const renderer = new T.WebGPURenderer({ canvas, antialias: true, alpha: true })
  await renderer.init()
  renderer.setClearColor(0, 0)
  const world = new T.Scene()
  const key = new T.DirectionalLight(0xfff5e8, 2.1)
  key.position.set(2, -4, 6)
  world.add(key, new T.HemisphereLight(0xf5fbff, 0xccdbff, 1.65))

  const { material, edges, contours, displacement } = finish()
  const mesh = meshDrawing(nothing, { material, vertex: { scalar: new Float64Array(3) } })
  mesh.visible = false
  world.add(mesh)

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
  const events = controls as unknown as T.EventDispatcher<{ change: object }>
  events.addEventListener('change', render)

  function render() {
    const { clientWidth: w, clientHeight: h } = canvas
    if (!w || !h) return
    const r = 1.46 / Math.min(w, h)
    camera.right = w * r
    camera.left = -camera.right
    camera.top = h * r
    camera.bottom = -camera.top
    camera.updateProjectionMatrix()
    const ratio = Math.min(devicePixelRatio, 2)
    if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio)
    if (canvas.width !== Math.floor(w * ratio) || canvas.height !== Math.floor(h * ratio))
      renderer.setSize(w, h, false)
    renderer.render(world, camera)
  }
  new ResizeObserver(render).observe(canvas)

  const ray = new T.Raycaster()
  let down = [0, 0]
  canvas.onpointerdown = e => {
    down = [e.clientX, e.clientY]
  }
  canvas.onclick = e => {
    if (!mesh.visible || Math.hypot(e.clientX - down[0]!, e.clientY - down[1]!) > 4) return
    const box = canvas.getBoundingClientRect()
    const x = (2 * (e.clientX - box.left)) / box.width - 1
    const y = 1 - (2 * (e.clientY - box.top)) / box.height
    ray.setFromCamera(new T.Vector2(x, y), camera)
    const hit = ray.intersectObject(mesh, false)[0]
    if (hit) pick?.(mesh.readHit(hit))
  }

  return {
    world,
    camera,
    mesh,
    material,
    render,
    /** Color by the value named `scalar`, or give `mesh` your own material. */
    show(surface: TriangleMesh, values: MeshValues) {
      mesh.update(surface, values)
      mesh.visible = true
    },
    style(options: { edges?: boolean; contours?: boolean; displacement?: number }) {
      edges.value = options.edges ? 0.75 : 0
      contours.value = options.contours ? 0.8 : 0
      displacement.value = options.displacement ?? 0
      render()
    },
  }
}

/** A small bright ball on the surface. */
export function dot(radius: number, tint: T.ColorRepresentation) {
  return new T.Mesh(
    new T.SphereGeometry(radius, 24, 16),
    new T.MeshBasicNodeMaterial({ color: tint }),
  )
}

/** The corner of its triangle nearest to a point. */
export function nearestVertex(p: MeshPoint) {
  const { x, faces } = p.mesh.geometry()
  const at = new T.Vector3(...p.mesh.position(p))
  const corners = faces.subarray(3 * p.face, 3 * p.face + 3)
  const distance = (i: number) => at.distanceToSquared(new T.Vector3().fromArray(x, 3 * i))
  return Array.from(corners).sort((i, j) => distance(i) - distance(j))[0]!
}
