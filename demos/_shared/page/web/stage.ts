/** A camera, studio light and shadows for one picture in space. */
import * as T from 'three-study/webgpu'
import { OrbitControls } from 'three-study/addons/controls/OrbitControls.js'
import { HDRLoader } from 'three-study/addons/loaders/HDRLoader.js'
import studio from '../../../../assets/hdri/studio.hdr?url'
import type { Point3 } from './marks.ts'

export interface StageOptions {
  /** The axis that points up on the screen. 'z' by default. */
  up?: 'y' | 'z'
  /** The ball that should fill the picture. 1.5 about the origin by default. */
  radius?: number
  center?: Point3
  /** The direction of the camera, seen from the center. */
  from?: Point3
  /** Height of a floor that only receives shadows. None by default. */
  floor?: number
}

export async function makeStage(canvas: HTMLCanvasElement, options: StageOptions, invalidate: () => void) {
  const { up = 'z', radius = 1.5, floor } = options
  const from = options.from ?? (up === 'z' ? [2, -4, 2.3] : [2, 2.3, 4])
  const center = new T.Vector3(...options.center ?? [0, 0, 0])

  const renderer = new T.WebGPURenderer({ canvas, antialias: true, alpha: true })
  const [, light] = await Promise.all([renderer.init(), new HDRLoader().loadAsync(studio)])
  renderer.setClearColor(0, 0)
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.82
  renderer.shadowMap.enabled = true

  const scene = new T.Scene()
  light.mapping = T.EquirectangularReflectionMapping
  // These addons are typed against the older three.
  scene.environment = light as unknown as T.Texture
  scene.environmentIntensity = 0.42
  if (up === 'z') scene.environmentRotation.set(Math.PI/2, 0, 0.4)

  /** A point given as right, away from the camera and up, in units of the radius. */
  function placed(right: number, away: number, height: number) {
    const direction = up === 'z' ? [right, away, height] as const : [right, height, -away] as const
    return new T.Vector3(...direction).multiplyScalar(radius).add(center)
  }
  const key = new T.DirectionalLight(0xfff1d9, 2.6)
  key.position.copy(placed(-2, -1.4, 4))
  key.castShadow = true
  key.shadow.mapSize.setScalar(2048)
  key.shadow.radius = 5
  key.shadow.normalBias = 0.006*radius
  key.shadow.bias = -0.0002
  const reach = 1.7*radius
  Object.assign(key.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.5*radius, far: 9*radius })
  const rim = new T.DirectionalLight(0xc5ecff, 1.3)
  rim.position.copy(placed(1, 3, 1))
  const sky = new T.HemisphereLight(0xe3faff, 0xffe4bd, 0.6)
  sky.position.copy(placed(0, 0, 1)).sub(center)
  for (const lamp of [key, rim]) {
    lamp.target.position.copy(center)
    scene.add(lamp, lamp.target)
  }
  scene.add(sky)
  if (floor !== undefined) {
    const ground = new T.Mesh(new T.PlaneGeometry(12*radius, 12*radius), new T.ShadowNodeMaterial({ opacity: 0.2, color: 0x1a2a33 }))
    ground.position.copy(center)
    if (up === 'z') ground.position.z = floor
    else {
      ground.position.y = floor
      ground.rotation.x = -Math.PI/2
    }
    ground.receiveShadow = true
    scene.add(ground)
  }

  const camera = new T.PerspectiveCamera(26, 1, 0.02*radius, 100*radius)
  if (up === 'z') camera.up.set(0, 0, 1)
  camera.position.set(...from as Point3).setLength(5.6*radius).add(center)
  const orbit = new OrbitControls(camera as unknown as ConstructorParameters<typeof OrbitControls>[0], canvas)
  orbit.enablePan = false
  orbit.target.set(center.x, center.y, center.z)
  orbit.update()
  // The typings for these addons leave out the base class.
  const events = orbit as unknown as T.EventDispatcher<{ change: object }> & { dispose(): void }
  events.addEventListener('change', invalidate)
  orbit.saveState()

  const observer = new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = canvas
    if (!width || !height) return
    renderer.setPixelRatio(Math.min(2, devicePixelRatio))
    renderer.setSize(width, height, false)
    camera.aspect = width/height
    camera.zoom = Math.min(1, width/height)      // a tall picture shows as much across as a square one
    camera.updateProjectionMatrix()
    invalidate()
  })
  observer.observe(canvas)

  return {
    renderer, scene, camera, orbit,
    render: () => { renderer.render(scene, camera) },
    resetView: () => orbit.reset(),
    dispose() {
      observer.disconnect()
      events.dispose()
      light.dispose()
      renderer.dispose()
    },
  }
}
