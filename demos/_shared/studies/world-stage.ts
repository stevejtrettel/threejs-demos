// The camera, lights and tone mapping of the original World scenes, so that a
// rebuilt scene can be compared with its original picture by picture.
import * as T from 'three-study/webgpu'
import { abs, atan, clamp, float, mix, mod, pow, sin, vec3 } from 'three-study/tsl'
import { OrbitControls } from 'three-study/addons/controls/OrbitControls.js'

type Lamp = readonly [
  position: readonly [number, number, number],
  size: readonly [number, number, number],
]

const lamps: readonly Lamp[] = [
  [
    [5, 0, 0],
    [0.1, 1, 1],
  ],
  [
    [0, 5, 0],
    [1, 0.1, 1],
  ],
  [
    [2, 1, 5],
    [1.5, 2, 0.1],
  ],
  [
    [-2, -1, -5],
    [1.5, 2, 0.1],
  ],
]

/** A dark box lit from its center, with glowing panels on its walls to reflect. */
function room(panels: readonly Lamp[]) {
  const scene = new T.Scene()
  const walls = new T.Mesh(
    new T.BoxGeometry(10, 10, 10),
    new T.MeshStandardMaterial({ color: 0x292b36, side: T.BackSide }),
  )
  scene.add(walls, new T.PointLight(0xffffff, 40 * Math.PI))
  for (const [position, size] of panels) {
    const panel = new T.Mesh(
      new T.BoxGeometry(...size),
      new T.MeshLambertMaterial({ emissive: 0xffffff, emissiveIntensity: 3 }),
    )
    panel.position.set(...position)
    scene.add(panel)
  }
  return scene
}

export async function worldStage() {
  document.body.style.margin = '0'
  const renderer = new T.WebGPURenderer({ antialias: true })
  await renderer.init()
  renderer.toneMapping = T.ACESFilmicToneMapping
  document.body.append(renderer.domElement)

  const reflections = new T.PMREMGenerator(renderer)
  const scene = new T.Scene()
  scene.background = reflections.fromScene(room([]), 0.01, 1, 100).texture
  scene.environment = reflections.fromScene(room(lamps), 0.01, 1, 100).texture
  scene.environmentIntensity = 3
  scene.add(new T.AmbientLight(0xffffff, 0.8), new T.DirectionalLight(0xffffff, 3.5))

  const camera = new T.PerspectiveCamera(55, 1, 0.1, 200)
  camera.position.set(2, 4, 8)
  const controls = new OrbitControls(
    camera as unknown as ConstructorParameters<typeof OrbitControls>[0],
    renderer.domElement,
  )

  function resize() {
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.setSize(innerWidth, innerHeight)
  }
  addEventListener('resize', resize)
  resize()

  /** Call update with the time in seconds before each frame. */
  function start(update: (seconds: number) => void) {
    renderer.setAnimationLoop((milliseconds: number) => {
      update(milliseconds / 1000)
      controls.update()
      renderer.render(scene, camera)
    })
  }
  return { scene, camera, start }
}

/** Glossy, two-sided, as in the originals. */
export function glossy(color: T.Node<'vec3'>) {
  const material = new T.MeshPhysicalNodeMaterial({
    roughness: 0.2,
    clearcoat: 1,
    side: T.DoubleSide,
  })
  material.colorNode = color
  return material
}

/** World's hsb2rgb, a smoothed hue wheel due to Iñigo Quilez. */
export function hsb(
  hue: T.Node<'float'>,
  saturation: T.Node<'float'>,
  brightness: T.Node<'float'>,
) {
  const wheel = clamp(abs(mod(hue.mul(6).add(vec3(0, 4, 2)), 6).sub(3)).sub(1), 0, 1)
  const smooth = wheel.mul(wheel).mul(wheel.mul(-2).add(3))
  return mix(vec3(1), smooth, saturation).mul(brightness)
}

/** Colors a signed height from blue below zero to red above, with bright contour lines. */
export function signedHeight(height: T.Node<'float'>) {
  const k = atan(height).mul(2 / Math.PI)
  const contours = pow(abs(sin(k.mul(20))), 30)
    .mul(0.15)
    .add(0.9)
  return hsb(float(0.3).sub(k.mul(0.5)), float(0.6), contours.mul(0.5))
}
