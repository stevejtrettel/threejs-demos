import * as T from 'three-study/webgpu'
import { uv, fract, fwidth, min, smoothstep, normalView, color, mix } from 'three-study/tsl'
import { OrbitControls } from 'three-study/addons/controls/OrbitControls.js'
import type { model } from './models.ts'
import type { Sample, V } from './trace.ts'

// The glass sheets are illustrative. Their UV grids have no role in tracing.
function sheet(tint: string) {
  const geometry = new T.PlaneGeometry(1, 1, 128, 80)
  const material = new T.MeshBasicNodeMaterial({
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
  })
  const grid = uv().mul(12)
  const d = fract(grid.add(0.5)).sub(0.5).abs().div(fwidth(grid).max(0.00001))
  const line = smoothstep(0.1, 1.05, min(d.x, d.y)).oneMinus()
  const rim = normalView.z.abs().oneMinus().pow(3)
  material.colorNode = mix(color(tint), color('#ffffff'), line.mul(0.22).add(rim.mul(0.26)))
  material.opacityNode = line.mul(0.3).add(rim.mul(0.36)).add(0.145)
  return new T.Mesh(geometry, material)
}
export async function scene(canvas: HTMLCanvasElement) {
  const renderer = new T.WebGPURenderer({ canvas, alpha: true, antialias: true })
  await renderer.init()
  renderer.setClearColor(0, 0)
  const world = new T.Scene(),
    camera = new T.OrthographicCamera(-2, 2, 2, -2, 0.01, 100)
  camera.up.set(0, 0, 1)
  const controls = new OrbitControls(
    camera as unknown as ConstructorParameters<typeof OrbitControls>[0],
    canvas,
  )
  controls.enablePan = false
  controls.minZoom = 0.45
  controls.maxZoom = 9
  function reset() {
    camera.position.set(3, -6, 3)
    camera.zoom = 1
    camera.updateProjectionMatrix()
    controls.update()
  }
  reset()
  const sheets = [sheet('#27d7d6'), sheet('#a58bff')]
  const key = new T.DirectionalLight(0xfff3df, 2.6)
  key.position.set(3, -4, 7)
  world.add(...sheets, key, new T.HemisphereLight(0xffffff, 0x866181, 1.55))
  const bead = new T.Mesh(
    new T.SphereGeometry(1, 40, 24),
    new T.MeshStandardMaterial({ color: 0xfff9df, roughness: 0.24, emissive: 0x77705a }),
  )
  const curve = new T.Mesh(
    new T.BufferGeometry(),
    new T.MeshStandardMaterial({ color: 0xffb134, roughness: 0.3, emissive: 0x9d4600 }),
  )
  const arrows = [0x5bfff1, 0xc4a3ff, 0xffc45e].map(
    (c) => new T.ArrowHelper(new T.Vector3(0, 0, 1), new T.Vector3(), 1, c),
  )
  const rings = new T.Group()
  const markerGeometry = new T.TorusGeometry(0.05, 0.008, 10, 40)
  const markerMaterial = new T.MeshBasicMaterial({ color: 0xfffbdf })
  world.add(curve, bead, ...arrows, rings)
  let span = 2
  function build(m: ReturnType<typeof model>, samples: Sample[], closed: boolean, events: number[]) {
    span = m.radius
    sheets.forEach(({ geometry }, i) => {
      const { position, uv } = geometry.attributes
      for (let j = 0; j < position!.count; j++)
        position!.setXYZ(j, ...m.patches[i!]!(uv!.getX(j), uv!.getY(j)))
      position!.needsUpdate = true
      geometry.computeVertexNormals()
      geometry.computeBoundingSphere()
    })
    // Each ring of the tube sits on an accepted sample, even at adaptive steps.
    class OrderedCurve extends T.Curve<T.Vector3> {
      constructor() {
        super()
      }
    }
    const path = new OrderedCurve()
    const sample = (t: number) => samples[Math.round(t * (samples.length - 1))]!
    path.getPointAt = (t) => new T.Vector3(...sample(t).p)
    path.getTangentAt = (t) => new T.Vector3(...sample(t).t)
    curve.geometry.dispose()
    curve.geometry = new T.TubeGeometry(path, samples.length - 1, 0.014 * span, 16, closed)
    bead.scale.setScalar(0.043 * span)
    rings.clear()
    for (const index of events) {
      const ring = new T.Mesh(markerGeometry, markerMaterial)
      ring.position.set(...samples[index]!.p)
      ring.scale.setScalar(span)
      rings.add(ring)
    }
  }
  function draw(point: V, vectors: V[], visible: boolean[]) {
    const w = Math.max(1, canvas.clientWidth),
      h = Math.max(1, canvas.clientHeight)
    const ratio = Math.min(devicePixelRatio, 2)
    if (canvas.width !== Math.floor(w * ratio) || canvas.height !== Math.floor(h * ratio)) {
      renderer.setSize(Math.floor(w * ratio), Math.floor(h * ratio), false)
    }
    const size = span * 1.4
    camera.top = size * Math.max(1, h / w)
    camera.right = size * Math.max(1, w / h)
    camera.bottom = -camera.top
    camera.left = -camera.right
    camera.updateProjectionMatrix()
    controls.update()
    bead.position.set(...point)
    for (const ring of rings.children) ring.quaternion.copy(camera.quaternion)
    sheets.forEach((s, i) => (s.visible = visible[i]!))
    arrows.forEach((arrow, i) => {
      arrow.visible = !!vectors[i]
      if (!arrow.visible) return
      arrow.position.copy(bead.position)
      arrow.setDirection(new T.Vector3(...vectors[i]!).normalize())
      arrow.setLength(0.43 * span, 0.08 * span, 0.04 * span)
    })
    renderer.render(world, camera)
  }
  const onChange = (fn: () => void) =>
    (controls as unknown as T.EventDispatcher<{ change: {} }>).addEventListener('change', fn)
  return { build, draw, reset, onChange }
}
