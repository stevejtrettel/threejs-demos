import * as T from 'three-study/webgpu'
import { OrbitControls } from 'three-study/addons/controls/OrbitControls.js'
import { curve } from 'kit/math'
import { tube } from 'kit/three'
import { cone, duration, horizon, photonSphere, source } from './model.ts'

const colors = ['#ffd27a', '#e8963a', '#c4513a']
const raysPerCone = 12
const segments = 500
const sides = 8

export async function scene(canvas: HTMLCanvasElement) {
  const renderer = new T.WebGPURenderer({ canvas, antialias: true, alpha: true })
  await renderer.init()
  renderer.setClearColor(0, 0)
  const world = new T.Scene()
  const camera = new T.PerspectiveCamera(38, 1, 0.1, 200)
  camera.position.set(-12, 12, 30)
  const controls = new OrbitControls(
    camera as unknown as ConstructorParameters<typeof OrbitControls>[0],
    canvas,
  )
  controls.target.set(-4, 0, 0)

  const light = new T.DirectionalLight(0xffffff, 3)
  light.position.set(-6, 10, 8)
  camera.add(light) // Rays stay lit from every side.
  world.add(camera, new T.HemisphereLight(0xdceaff, 0x33405a, 1.6))

  const ball = new T.SphereGeometry(1, 64, 32)
  const hole = new T.Mesh(ball, new T.MeshBasicMaterial({ color: 0x000000 }))
  hole.scale.setScalar(horizon)
  const glass = new T.Mesh(
    ball,
    new T.MeshStandardMaterial({
      color: 0x9fd0ff,
      transparent: true,
      opacity: 0.1,
      roughness: 0.2,
      depthWrite: false,
    }),
  )
  glass.scale.setScalar(photonSphere)
  const lamp = new T.Mesh(ball, new T.MeshBasicMaterial({ color: 0xfff3d0 }))
  lamp.scale.setScalar(0.16)
  lamp.position.set(...source)
  world.add(hole, glass, lamp)

  const materials = colors.map(color => new T.MeshStandardMaterial({ color, roughness: 0.45 }))
  let rays: { mesh: ReturnType<typeof tube>; reached: number }[] = []

  /** Draw three cones of light, each a little wider than the last. */
  function aimAt(aim: number) {
    for (const { mesh } of rays) {
      world.remove(mesh)
      mesh.dispose()
    }
    rays = materials.flatMap((material, k) =>
      cone(aim * (1 - 0.1 * k), raysPerCone).map(ray => {
        const path = curve([0, ray.t], t => {
          const [x, y, z] = ray.trajectory.evaluate(t)
          return [x!, y!, z!]
        })
        const mesh = tube(path, { radius: 0.035, segments, sides, material })
        world.add(mesh)
        return { mesh, reached: ray.t }
      }),
    )
    return rays.filter(ray => ray.reached < duration).length
  }

  /** Show how far the light has come by time t. */
  function draw(time: number) {
    for (const { mesh, reached } of rays) {
      const drawn = Math.round(segments * Math.min(1, time / reached))
      mesh.visible = drawn > 0
      mesh.geometry.setDrawRange(0, 6 * sides * drawn)
    }
    const { clientWidth: width, clientHeight: height } = canvas
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    controls.update()
    renderer.render(world, camera)
  }
  return { aimAt, draw, controls }
}
