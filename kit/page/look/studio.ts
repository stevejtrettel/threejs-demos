/** How a picture in space looks: the light, the shadows and how bright colors come out. Together with
 * page.css, `paint` in kit/three and the look in kit/figure, this is all there is to the appearance
 * of a page. Change them here and every demo follows. */
import * as T from 'three-study/webgpu'
import { HDRLoader } from 'three-study/addons/loaders/HDRLoader.js'
import studio from '../../../assets/hdri/studio.hdr?url'

export interface Place {
  readonly up: 'y' | 'z'
  readonly center: T.Vector3
  readonly radius: number
  /** Height of a floor that only receives shadows. */
  readonly floor: number | undefined
}

/** A renderer and a lit scene for what lies within a ball. */
export async function makeStudio(canvas: HTMLCanvasElement, { up, center, radius, floor }: Place) {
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
  if (up === 'z') scene.environmentRotation.set(Math.PI / 2, 0, 0.4)

  /** A point given as right, away from the camera and up, in units of the radius. */
  function placed(right: number, away: number, height: number) {
    const direction =
      up === 'z' ? ([right, away, height] as const) : ([right, height, -away] as const)
    return new T.Vector3(...direction).multiplyScalar(radius).add(center)
  }
  const key = new T.DirectionalLight(0xfff1d9, 2.6)
  key.position.copy(placed(-2, -1.4, 4))
  key.castShadow = true
  key.shadow.mapSize.setScalar(2048)
  key.shadow.radius = 5
  key.shadow.normalBias = 0.006 * radius
  key.shadow.bias = -0.0002
  const reach = 1.7 * radius
  Object.assign(key.shadow.camera, {
    left: -reach,
    right: reach,
    top: reach,
    bottom: -reach,
    near: 0.5 * radius,
    far: 9 * radius,
  })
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
    const ground = new T.Mesh(
      new T.PlaneGeometry(12 * radius, 12 * radius),
      new T.ShadowNodeMaterial({ opacity: 0.2, color: 0x1a2a33 }),
    )
    ground.position.copy(center)
    if (up === 'z') ground.position.z = floor
    else {
      ground.position.y = floor
      ground.rotation.x = -Math.PI / 2
    }
    ground.receiveShadow = true
    scene.add(ground)
  }
  return { renderer, scene }
}
