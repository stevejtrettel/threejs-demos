/** The camera of one picture in space, and turning it. */
import * as T from 'three-study/webgpu'
import { OrbitControls } from 'three-study/addons/controls/OrbitControls.js'
import type { Triple } from 'kit/math'
import { makeStudio } from '../look/studio.ts'

export interface StageOptions {
  /** The axis that points up on the screen. 'z' by default. */
  up?: 'y' | 'z'
  /** The ball that should fill the picture. 1.5 about the origin by default. */
  radius?: number
  center?: Triple
  /** The direction of the camera, seen from the center. */
  from?: Triple
  /** Height of a floor that only receives shadows. None by default. */
  floor?: number
}

export async function makeStage(
  canvas: HTMLCanvasElement,
  options: StageOptions,
  invalidate: () => void,
) {
  const { up = 'z', radius = 1.5, floor } = options
  const usual: Triple = up === 'z' ? [2, -4, 2.3] : [2, 2.3, 4]
  const from = options.from ?? usual
  const center = new T.Vector3(...(options.center ?? [0, 0, 0]))

  // The angle around the vertical, from the usual view to this one.
  const angleOf = ([x, y, z]: Triple) => (up === 'z' ? Math.atan2(y, x) : Math.atan2(-z, x))
  const turn = angleOf(from) - angleOf(usual)
  const { renderer, scene } = await makeStudio(canvas, { up, center, radius, turn, floor })

  const camera = new T.PerspectiveCamera(26, 1, 0.02 * radius, 100 * radius)
  if (up === 'z') camera.up.set(0, 0, 1)
  camera.position
    .set(...from)
    .setLength(5.6 * radius)
    .add(center)
  const orbit = new OrbitControls(
    camera as unknown as ConstructorParameters<typeof OrbitControls>[0],
    canvas,
  )
  orbit.enablePan = false
  orbit.target.set(center.x, center.y, center.z)
  orbit.update()
  // The typings for these addons leave out the base class.
  const events = orbit as unknown as T.EventDispatcher<{ change: object }>
  events.addEventListener('change', invalidate)
  orbit.saveState()

  const observer = new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = canvas
    if (!width || !height) return
    renderer.setPixelRatio(Math.min(2, devicePixelRatio))
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.zoom = Math.min(1, width / height) // a tall picture shows as much across as a square one
    camera.updateProjectionMatrix()
    invalidate()
  })
  observer.observe(canvas)

  return {
    renderer,
    scene,
    camera,
    orbit,
    render: () => {
      renderer.render(scene, camera)
    },
    resetView: () => orbit.reset(),
  }
}
