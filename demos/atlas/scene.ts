import * as T from 'three-study/webgpu'
import {
  positionLocal,
  attribute,
  uniform,
  smoothstep,
  color,
  mix,
  min,
  fwidth,
} from 'three-study/tsl'
import { OrbitControls } from 'three-study/addons/controls/OrbitControls.js'
import { shift, dot, type Chart, type V } from './solve.ts'
import type { Face } from './mesh.ts'

export async function scene(canvas: HTMLCanvasElement, dirty: () => void) {
  const renderer = new T.WebGPURenderer({ canvas, alpha: true, antialias: true })
  await renderer.init()
  renderer.setClearColor(0, 0)
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 30)
  camera.up.set(0, 0, 1)
  camera.position.set(4, -6, 5)
  const controls = new OrbitControls(
    camera as unknown as ConstructorParameters<typeof OrbitControls>[0],
    canvas,
  )
  controls.enablePan = false
  controls.minZoom = 0.6
  controls.maxZoom = 6
  ;(controls as unknown as T.EventDispatcher<{ change: {} }>).addEventListener('change', dirty)
  const world = new T.Scene()
  const key = new T.DirectionalLight(0xfff5dc, 2.4)
  key.position.set(4, -2, 6)
  const back = new T.DirectionalLight(0xaffaff, 2)
  back.position.set(-4, 3, 1)
  world.add(key, back, new T.HemisphereLight(0xf1faff, 0xc6a6dd, 1.3))
  const material = new T.MeshStandardNodeMaterial({ side: T.DoubleSide, roughness: 0.47 })
  const front = uniform(0),
    edge = uniform(1)
  const bary = attribute('bary', 'vec3'),
    order = attribute('order', 'float')
  const d = bary.div(fwidth(bary).max(0.000001))
  const line = smoothstep(0.05, 1.08, min(d.x, min(d.y, d.z)))
    .oneMinus()
    .mul(edge)
  const age = front.sub(order)
  const base = mix(color('#2d71a0'), color('#50dfc8'), order.oneMinus())
  const tint = mix(color('#ffb748'), base, smoothstep(0, 0.09, age))
  const cut = uniform(2)
  const depth = cut.sub(positionLocal.z)
  material.maskNode = depth.greaterThanEqual(0)
  const rim = smoothstep(0.001, 0.012, depth).oneMinus()
  material.colorNode = mix(mix(tint, color('#092e47'), line.mul(0.87)), color('#ffb352'), rim)
  let halfHeight = 1
  const surface = new T.Mesh(new T.BufferGeometry(), material)
  world.add(surface)
  let ends: number[] = []
  function build(
    charts: Chart[],
    faces: Face[],
    dual: V[],
    project: (p: V) => V,
    mode: number,
    fixedRadius?: number,
  ) {
    const n = charts.length
    const sites = charts.map(c => c.p)
    const points = mode === 0 ? [...sites, ...dual] : sites
    const xyz = points.map(p => new T.Vector3().fromArray(project(p)))
    const box = new T.Box3().setFromPoints(xyz)
    const center = fixedRadius ? new T.Vector3() : box.getCenter(new T.Vector3())
    const scale = 0.94 / (fixedRadius ?? Math.max(...xyz.map(p => p.distanceTo(center))))
    xyz.forEach(p => p.sub(center).multiplyScalar(scale))
    halfHeight = ((box.max.z - box.min.z) * scale) / 2
    // Share normals across cells, but keep independent edge coordinates for ink.
    const triangles: { ids: Face; at: number }[] = []
    if (mode === 0) {
      const around = charts.map(() => [] as number[])
      faces.forEach((face, j) => {
        for (const i of face) around[i]!.push(n + j)
      })
      around.forEach((ring, i) => {
        const {
          p,
          frame: [u, v],
        } = charts[i]!
        const angle = (j: number) => {
          const d = shift(points[j]!, p, -1)
          return Math.atan2(dot(d, v), dot(d, u))
        }
        ring.sort((a, b) => angle(a) - angle(b))
        for (let k = 0; k < ring.length; k++)
          triangles.push({ ids: [i, ring[k]!, ring[(k + 1) % ring.length]!], at: i })
      })
    } else {
      for (const ids of faces) triangles.push({ ids, at: Math.max(...ids) })
      triangles.sort((a, b) => a.at - b.at)
    }
    const normals = xyz.map(() => new T.Vector3())
    for (const { ids } of triangles) {
      const [a, b, c] = ids
      const normal = xyz[b]!.clone().sub(xyz[a]!).cross(xyz[c]!.clone().sub(xyz[a]!))
      for (const j of ids) normals[j]!.add(normal)
    }
    normals.forEach(v => v.normalize())
    const position: number[] = [],
      normal: number[] = [],
      bary: number[] = [],
      order: number[] = []
    ends = Array(n + 1).fill(0)
    for (const { ids, at } of triangles) {
      ids.forEach((id, k) => {
        position.push(...xyz[id]!.toArray())
        normal.push(...normals[id]!.toArray())
        bary.push(+(k === 0), mode === 0 ? 1 : +(k === 1), mode === 0 ? 1 : +(k === 2))
        order.push(at / n)
      })
      ends[at + 1]! += 3
    }
    for (let i = 1; i <= n; i++) ends[i]! += ends[i - 1]!
    surface.geometry.dispose()
    const g = (surface.geometry = new T.BufferGeometry())
    for (const [key, data] of Object.entries({ position, normal, bary, order }))
      g.setAttribute(key, new T.Float32BufferAttribute(data, key === 'order' ? 1 : 3))
    edge.value = mode === 2 ? 0 : 1
  }
  function draw(count: number, slice: number) {
    cut.value = slice === 0 ? 2 : halfHeight * (1 - 2 * slice)
    const size = Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 2))
    if (size !== canvas.width || canvas.height !== size) renderer.setSize(size, size, false)
    surface.geometry.setDrawRange(0, ends[count]!)
    front.value = count === ends.length - 1 ? 1.1 : count / (ends.length - 1)
    renderer.render(world, camera)
  }
  return { build, draw }
}
