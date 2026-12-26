import * as T from 'three-study'
import { OrbitControls } from 'three-study/addons/controls/OrbitControls.js'

/** A lit scene that turns with the pointer. draw() fits it to its canvas. */
export function stage(canvas: HTMLCanvasElement, position: readonly [number, number, number]) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true })
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(32, 1, 0.1, 100)
  camera.position.set(...position)
  // The addon's types name the older three.js, and lose what it inherits from
  // Controls. Vite gives it this one.
  const controls = new OrbitControls(
    camera as unknown as ConstructorParameters<typeof OrbitControls>[0],
    canvas,
  ) as OrbitControls & T.EventDispatcher<{ change: {} }> & { enabled: boolean }
  controls.enablePan = false
  const sun = new T.DirectionalLight('#fff3e0', 2.6)
  sun.position.set(-3, 5, 4)
  camera.add(sun)
  scene.add(camera, new T.HemisphereLight('#e6f1ff', '#26384c', 2))

  function draw() {
    const { clientWidth: width, clientHeight: height } = canvas
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    controls.update()
    renderer.render(scene, camera)
  }
  return { scene, camera, controls, draw }
}

export type Stage = ReturnType<typeof stage>
export type Point = readonly number[]

export interface LinkageStyle {
  pins: readonly number[]
  bar: number
  joint: number
}

/** Rods and balls. The joint meshes are listed in order, for picking. */
export function linkageDrawing(
  bars: readonly (readonly [number, number])[],
  count: number,
  style: LinkageStyle,
) {
  const group = new T.Group()
  const steel = new T.MeshStandardMaterial({ color: '#c3c9cf', metalness: 0.55, roughness: 0.35 })
  const red = new T.MeshStandardMaterial({ color: '#d2452d', roughness: 0.35 })
  const dark = new T.MeshStandardMaterial({ color: '#5b6b7a', roughness: 0.5 })
  const rod = new T.CylinderGeometry(style.bar, style.bar, 1, 16)
  const ball = new T.SphereGeometry(style.joint, 32, 20)
  const rods = bars.map(() => new T.Mesh(rod, steel))
  const joints = Array.from(
    { length: count },
    (_, i) => new T.Mesh(ball, style.pins.includes(i) ? dark : red),
  )
  group.add(...rods, ...joints)

  const up = new T.Vector3(0, 1, 0)
  const along = new T.Vector3()
  function place(points: readonly Point[]) {
    for (const [i, [x, y, z = 0]] of points.entries()) joints[i]!.position.set(x!, y!, z)
    for (const [e, [a, b]] of bars.entries()) {
      const from = joints[a]!.position
      const to = joints[b]!.position
      along.subVectors(to, from)
      rods[e]!.scale.y = along.length()
      rods[e]!.quaternion.setFromUnitVectors(up, along.normalize())
      rods[e]!.position.addVectors(from, to).multiplyScalar(0.5)
    }
  }
  return { group, joints, place }
}

/** A path as a row of beads. The oldest go first when it is full. */
export function beads(capacity: number, radius: number, color: string) {
  const mesh = new T.InstancedMesh(
    new T.SphereGeometry(radius, 8, 6),
    new T.MeshStandardMaterial({ color, roughness: 0.4 }),
    capacity,
  )
  mesh.frustumCulled = false
  mesh.count = 0
  const matrix = new T.Matrix4()
  let added = 0
  return {
    mesh,
    add([x, y, z = 0]: Point) {
      mesh.setMatrixAt(added % capacity, matrix.makeTranslation(x!, y!, z))
      mesh.instanceMatrix.needsUpdate = true
      added++
      mesh.count = Math.min(added, capacity)
    },
    clear() {
      added = mesh.count = 0
    },
  }
}

export interface Grab {
  /** What was pressed, or undefined to leave the pointer to the camera. */
  press(ray: T.Raycaster): T.Object3D | undefined
  /** The pointer moved. The point is in world space, on the plane facing the
   * camera through the object that was pressed. */
  move(object: T.Object3D, point: T.Vector3, ray: T.Raycaster): void
  release(): void
}

/** Let the pointer hold things. The camera does not turn meanwhile. */
export function grab(canvas: HTMLCanvasElement, { camera, controls }: Stage, action: Grab) {
  const ray = new T.Raycaster()
  const plane = new T.Plane()
  const point = new T.Vector3()
  let held: T.Object3D | undefined
  function aim(event: PointerEvent) {
    const box = canvas.getBoundingClientRect()
    const x = (2 * (event.clientX - box.left)) / box.width - 1
    const y = 1 - (2 * (event.clientY - box.top)) / box.height
    ray.setFromCamera(new T.Vector2(x, y), camera)
  }
  // Runs before the camera controls see the press.
  canvas.addEventListener(
    'pointerdown',
    event => {
      aim(event)
      held = action.press(ray)
      if (!held) return
      controls.enabled = false
      canvas.setPointerCapture(event.pointerId)
      plane.setFromNormalAndCoplanarPoint(
        camera.getWorldDirection(new T.Vector3()),
        held.getWorldPosition(point),
      )
    },
    { capture: true },
  )
  canvas.addEventListener('pointermove', event => {
    if (!held) return
    aim(event)
    if (ray.ray.intersectPlane(plane, point)) action.move(held, point, ray)
  })
  function end() {
    if (!held) return
    held = undefined
    controls.enabled = true
    action.release()
  }
  canvas.addEventListener('pointerup', end)
  canvas.addEventListener('pointercancel', end)
}
