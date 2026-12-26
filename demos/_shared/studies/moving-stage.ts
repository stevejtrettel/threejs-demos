// A camera, soft light and a floor for one surface that changes shape.
import * as T from 'three-study/webgpu'
import { OrbitControls } from 'three-study/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three-study/addons/environments/RoomEnvironment.js'

export async function movingStage(
  canvas: HTMLCanvasElement,
  options: { eye: T.Vector3Tuple; floor: number },
) {
  const renderer = new T.WebGPURenderer({ canvas, antialias: true, alpha: true })
  await renderer.init()
  renderer.setClearColor(0, 0)
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap

  const scene = new T.Scene()
  const generator = new T.PMREMGenerator(renderer)
  // These addons are typed against the older three.
  scene.environment = generator.fromScene(new RoomEnvironment() as unknown as T.Scene, 0.04).texture
  scene.environmentIntensity = 0.5
  generator.dispose()

  const key = new T.DirectionalLight(0xfff3df, 2.6)
  key.position.set(4, 11, 6)
  key.castShadow = true
  key.shadow.mapSize.setScalar(2048)
  key.shadow.normalBias = 0.03
  key.shadow.radius = 5
  Object.assign(key.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 30 })
  const floor = new T.Mesh(new T.PlaneGeometry(60, 60), new T.ShadowNodeMaterial({ opacity: 0.38 }))
  floor.rotation.x = -Math.PI / 2
  floor.position.y = options.floor
  floor.receiveShadow = true
  scene.add(key, floor)

  const camera = new T.PerspectiveCamera(32, 1, 0.1, 100)
  camera.position.set(...options.eye)
  const controls = new OrbitControls(
    camera as unknown as ConstructorParameters<typeof OrbitControls>[0],
    canvas,
  )
  controls.enablePan = false
  controls.minDistance = 3
  controls.maxDistance = 30
  controls.saveState()
  const events = controls as unknown as T.EventDispatcher<{ change: object }>

  // Draw over the whole window, behind the page, so that a surface running off
  // to infinity is not cut at the edge of its frame. The frame still sets the
  // center and the scale.
  const frame = canvas.parentElement!
  frame.style.zIndex = '-1'
  Object.assign(canvas.style, { position: 'absolute', maxWidth: 'none' })
  let shape = ''
  function fit() {
    const { left, top, width, height } = frame.getBoundingClientRect()
    const next = [left, top, width, height, innerWidth, innerHeight, devicePixelRatio].join()
    if (next === shape) return
    shape = next
    Object.assign(canvas.style, {
      left: -left + 'px',
      top: -top + 'px',
      width: innerWidth + 'px',
      height: innerHeight + 'px',
    })
    // Fade out under the text beside the frame.
    canvas.style.maskImage =
      left < 200
        ? 'none'
        : `linear-gradient(to right, transparent ${0.6 * left}px, black ${left}px)`
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.setSize(innerWidth, innerHeight, false)
    camera.aspect = width / height
    camera.setViewOffset(width, height, -left, -top, innerWidth, innerHeight)
  }

  function render() {
    fit()
    controls.update()
    renderer.render(scene, camera)
  }
  return {
    scene,
    render,
    resetView: () => controls.reset(),
    onOrbit: (redraw: () => void) => events.addEventListener('change', redraw),
  }
}
