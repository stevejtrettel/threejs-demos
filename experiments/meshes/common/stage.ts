import * as T from 'three-study/webgpu'
import { OrbitControls } from 'three-study/addons/controls/OrbitControls.js'

/** A lit scene seen by an orbiting camera, redrawn only when asked.
 * The view keeps the ball |x| ≤ radius inside the canvas. */
export async function stage(canvas: HTMLCanvasElement, radius = 1.2) {
  const renderer = new T.WebGPURenderer({ canvas, antialias: true, alpha: true })
  await renderer.init()
  const scene = new T.Scene()
  const sun = new T.DirectionalLight(0xfff5e8, 2.4)
  sun.position.set(2, -4, 6)
  scene.add(sun, new T.HemisphereLight(0xf5fbff, 0xccdbff, 1.6))

  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 40)
  camera.up.set(0, 0, 1)
  camera.position.set(3, -5, 4)
  const controls = new OrbitControls(camera as never, canvas)
  controls.enablePan = false
  ;(controls as unknown as T.EventDispatcher<{ change: {} }>).addEventListener('change', render)

  function render() {
    renderer.render(scene, camera)
  }
  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas
    if (!width || !height) return
    const unit = radius / Math.min(width, height)
    camera.right = unit * width
    camera.left = -camera.right
    camera.top = unit * height
    camera.bottom = -camera.top
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.setSize(width, height, false)
    render()
  }
  new ResizeObserver(resize).observe(canvas)

  /** Report the point under a click. A drag turns the surface instead. */
  function onClick(object: T.Object3D, hit: (hit: T.Intersection) => void) {
    const ray = new T.Raycaster()
    let start = [0, 0]
    canvas.addEventListener('pointerdown', e => { start = [e.clientX, e.clientY] })
    canvas.addEventListener('click', e => {
      if (Math.hypot(e.clientX - start[0]!, e.clientY - start[1]!) > 4) return
      const box = canvas.getBoundingClientRect()
      const x = 2 * (e.clientX - box.left) / box.width - 1
      const y = 1 - 2 * (e.clientY - box.top) / box.height
      ray.setFromCamera(new T.Vector2(x, y), camera)
      const nearest = ray.intersectObject(object, false)[0]
      if (nearest) hit(nearest)
    })
  }
  return { scene, camera, render, onClick }
}

const up = new T.Vector3(0, 1, 0)

/** A thin rod between two points, to mark an edge. */
export function rod(radius: number, color: T.ColorRepresentation) {
  const mesh = new T.Mesh(new T.CylinderGeometry(1, 1, 1, 12), new T.MeshBasicNodeMaterial({ color }))
  function place(a: readonly number[], b: readonly number[]) {
    const from = new T.Vector3().fromArray(a)
    const along = new T.Vector3().fromArray(b).sub(from)
    mesh.position.copy(from).addScaledVector(along, 0.5)
    mesh.scale.set(radius, along.length(), radius)
    mesh.quaternion.setFromUnitVectors(up, along.normalize())
  }
  return Object.assign(mesh, { place })
}

/** A small dot, hidden until it is placed. */
export function dot(radius: number, color: T.ColorRepresentation) {
  const mesh = new T.Mesh(new T.SphereGeometry(radius, 24, 16), new T.MeshBasicNodeMaterial({ color }))
  mesh.visible = false
  function place(p: readonly number[]) {
    mesh.position.fromArray(p)
    mesh.visible = true
  }
  return Object.assign(mesh, { place })
}
