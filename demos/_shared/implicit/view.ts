import * as T from 'three-study/webgpu'
import { attribute, color, fwidth, min, mix, smoothstep, uniform } from 'three-study/tsl'
import { OrbitControls } from 'three-study/addons/controls/OrbitControls.js'

/** What a worker sends back: a mesh ready to draw and the facts about it. */
export interface Drawing {
  x: Float64Array
  faces: Uint32Array
  normals: Float64Array
  /** One number per vertex, from 0 to 1, choosing its color. */
  tone: Float64Array
  /** Closed vertex loops drawn as gold tubes. */
  rims: number[][]
  /** Points drawn as gold beads. */
  beads: Float64Array[]
}

export async function surfaceView(
  canvas: HTMLCanvasElement,
  eye: [number, number, number],
  low: string,
  high: string,
) {
  const renderer = new T.WebGPURenderer({ canvas, antialias: true, alpha: true })
  await renderer.init()
  renderer.setClearColor(0, 0)
  const camera = new T.PerspectiveCamera(32, 1, 0.1, 100)
  camera.up.set(0, 0, 1)
  camera.position.set(...eye)
  const controls = new OrbitControls(
    camera as unknown as ConstructorParameters<typeof OrbitControls>[0],
    canvas,
  )
  controls.enablePan = false

  const world = new T.Scene()
  // The lights move with the camera, so every side can be read.
  const key = new T.DirectionalLight(0xfff4e4, 2.1)
  key.position.set(-2, 3, 4)
  const fill = new T.DirectionalLight(0xcfe2ff, 0.7)
  fill.position.set(4, -1, 2)
  camera.add(key, key.target, fill, fill.target)
  world.add(camera, new T.HemisphereLight(0xffffff, 0xb9b2cc, 1.25))

  const edges = uniform(0)
  const corner = attribute<'vec3'>('corner', 'vec3')
  const pixels = corner.div(fwidth(corner).max(1e-6))
  const line = smoothstep(0.1, 1, min(pixels.x, min(pixels.y, pixels.z))).oneMinus()
  const base = mix(color(low), color(high), attribute<'float'>('tone', 'float'))
  const material = new T.MeshStandardNodeMaterial({ side: T.DoubleSide, roughness: 0.5 })
  material.colorNode = mix(base, color('#10202e'), line.mul(edges))
  const mesh = new T.Mesh(new T.BufferGeometry(), material)
  const gold = new T.MeshStandardNodeMaterial({ color: 0xffbe55, roughness: 0.35 })
  const marks = new T.Group()
  world.add(mesh, marks)

  function render() {
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (!width || !height) return
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.setSize(width, height, false)
    renderer.render(world, camera)
  }
  ;(controls as unknown as T.EventDispatcher<{ change: {} }>).addEventListener('change', render)
  new ResizeObserver(render).observe(canvas)

  function show({ x, faces, normals, tone, rims, beads }: Drawing) {
    // Corners are not shared, so that each can carry its place in its triangle.
    const spread = (data: Float64Array, size: number) => {
      const out = new Float32Array(size * faces.length)
      faces.forEach((vertex, i) => {
        for (let k = 0; k < size; k++) out[size * i + k] = data[size * vertex + k]!
      })
      return new T.BufferAttribute(out, size)
    }
    const corners = Float32Array.from(
      { length: 3 * faces.length },
      (_, i) => +(i % 3 === Math.floor(i / 3) % 3),
    )
    mesh.geometry.dispose()
    mesh.geometry = new T.BufferGeometry()
      .setAttribute('position', spread(x, 3))
      .setAttribute('normal', spread(normals, 3))
      .setAttribute('tone', spread(tone, 1))
      .setAttribute('corner', new T.BufferAttribute(corners, 3))

    for (const child of marks.children) (child as T.Mesh).geometry.dispose()
    marks.clear()
    for (const rim of rims) {
      const loop = new T.CatmullRomCurve3(
        rim.map(i => new T.Vector3().fromArray(x, 3 * i)),
        true,
      )
      marks.add(new T.Mesh(new T.TubeGeometry(loop, 3 * rim.length, 0.008, 8, true), gold))
    }
    for (const bead of beads) {
      const ball = new T.Mesh(new T.SphereGeometry(0.022, 20, 14), gold)
      ball.position.fromArray(Array.from(bead))
      marks.add(ball)
    }
    render()
  }

  return {
    show,
    showEdges(on: boolean) {
      edges.value = on ? 0.7 : 0
      render()
    },
  }
}
