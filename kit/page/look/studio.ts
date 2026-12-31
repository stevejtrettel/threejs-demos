/** How a picture in space looks: the light, the shadows and how bright colors come out. Together with
 * page.css, `paint` in kit/three and the look in kit/figure, this is all there is to the appearance
 * of a page. Change them here and every demo follows. */
import * as T from 'three-study/webgpu'
import { HDRLoader } from 'three-study/addons/loaders/HDRLoader.js'
import { look, style } from './look.ts'
import studio from '../../../assets/hdri/studio.hdr?url'

export interface Place {
  readonly up: 'y' | 'z'
  readonly center: T.Vector3
  readonly radius: number
  /** How far the first view is turned around the center from the usual one, in
   * radians. The light turns with it, so that every view starts well lit. */
  readonly turn: number
  /** Height of a floor that only receives shadows. */
  readonly floor: number | undefined
}

/** A renderer and a lit scene for what lies within a ball. */
export async function makeStudio(
  canvas: HTMLCanvasElement,
  { up, center, radius, turn, floor }: Place,
) {
  const renderer = new T.WebGPURenderer({ canvas, antialias: true, alpha: true })
  const [, light] = await Promise.all([renderer.init(), new HDRLoader().loadAsync(studio)])
  renderer.setClearColor(0, 0)
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = look === 'dark' ? 0.9 : 0.82
  renderer.shadowMap.enabled = true

  const scene = new T.Scene()
  light.mapping = T.EquirectangularReflectionMapping
  // These addons are typed against the older three.
  scene.environment = light as unknown as T.Texture
  scene.environmentIntensity = style.room
  const axis = up === 'z' ? new T.Vector3(0, 0, 1) : new T.Vector3(0, 1, 0)
  const surroundings = new T.Quaternion()
  if (up === 'z') surroundings.setFromEuler(new T.Euler(Math.PI / 2, 0, 0.4))
  surroundings.premultiply(new T.Quaternion().setFromAxisAngle(axis, turn))
  scene.environmentRotation.setFromQuaternion(surroundings)

  /** A point given as right, away from the camera and up, in units of the radius. */
  function placed(right: number, away: number, height: number) {
    const direction =
      up === 'z' ? ([right, away, height] as const) : ([right, height, -away] as const)
    return new T.Vector3(...direction).applyAxisAngle(axis, turn).multiplyScalar(radius).add(center)
  }
  const key = new T.DirectionalLight(0xfff1d9, style.lamp.strength)
  const [right, away, height] = style.lamp.from
  key.position.copy(placed(right, away, height))
  key.castShadow = true
  key.shadow.mapSize.setScalar(2048)
  key.shadow.radius = 16 // a soft edge
  // Enough that a flat sheet does not throw streaks of shadow on itself.
  key.shadow.normalBias = 0.03 * radius
  key.shadow.bias = -0.002
  const reach = 1.7 * radius
  Object.assign(key.shadow.camera, {
    left: -reach,
    right: reach,
    top: reach,
    bottom: -reach,
    near: 0.5 * radius,
    far: 9 * radius,
  })
  const rim = new T.DirectionalLight(0xc5ecff, style.rim)
  rim.position.copy(placed(1, 3, 1))
  const sky = new T.HemisphereLight(0xe3faff, 0xffe4bd, style.sky)
  sky.position.copy(placed(0, 0, 1)).sub(center)
  for (const lamp of [key, rim]) {
    lamp.target.position.copy(center)
    scene.add(lamp, lamp.target)
  }
  scene.add(sky)
  if (floor !== undefined) {
    const ground = new T.Mesh(
      new T.PlaneGeometry(12 * radius, 12 * radius),
      new T.ShadowNodeMaterial(
        look === 'dark' ? { opacity: 0.55, color: 0x000000 } : { opacity: 0.13, color: 0x2a2420 },
      ),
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
