import * as T from 'three-study/webgpu'
import { HDRLoader } from 'three-study/addons/loaders/HDRLoader.js'
import studio from '../../assets/hdri/studio.hdr?url'
import type { Palette } from '../_shared/studies/palettes.ts'
import { sculpture } from './sculpture.ts'
import { tableShadow } from './shadow.ts'

export async function scene(
  canvas: HTMLCanvasElement,
  select: (i: number) => void,
  invalidate: () => void,
) {
  const renderer = new T.WebGPURenderer({ canvas, alpha: true, antialias: true })
  renderer.setClearColor(0, 0)
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const [, hdr] = await Promise.all([renderer.init(), new HDRLoader().loadAsync(studio)])
  canvas.dataset.backend = 'isWebGPUBackend' in renderer.backend ? 'WebGPU' : 'WebGL 2'
  const world = new T.Scene()
  hdr.mapping = T.EquirectangularReflectionMapping
  world.environment = hdr
  world.environmentRotation.set(Math.PI / 2, 0, 0.7)
  const key = new T.DirectionalLight(0xffefd6, 3.5)
  key.position.set(-4, -3, 6)
  key.castShadow = true
  key.shadow.mapSize.setScalar(1536)
  key.shadow.radius = 5
  key.shadow.normalBias = 0.007
  key.shadow.bias = -0.00012
  Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 4, far: 13 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.autoUpdate = false
  const back = new T.DirectionalLight(0xbde7ff, 2.65)
  back.position.set(3, 5, 3)
  const bounce = new T.HemisphereLight(0xd5f7ff, 0xffdfbc, 0.4)
  bounce.position.set(0, 0, 1)
  const stand = new T.Group()
  const art = sculpture()
  // Display the chart's y-axis vertically, leaving the mathematics untouched.
  art.group.rotation.x = Math.PI / 2
  const floor = tableShadow()
  stand.add(art.group)
  world.add(key, back, bounce, stand, floor.plane)
  const camera = new T.PerspectiveCamera(28, 1, 0.1, 50)
  camera.up.set(0, 0, 1)
  camera.position.set(0, -12, 3.65)
  camera.lookAt(0, 0, 0)
  const home = new T.Quaternion().setFromEuler(new T.Euler(0.53, -0.25, -0.45))
  let width = 1,
    height = 1,
    zoom = 1,
    dirty = true
  let realistic = true
  function reset() {
    stand.quaternion.copy(home)
    dirty = true
    zoom = 1
    invalidate()
  }
  function resize() {
    width = Math.max(1, canvas.clientWidth)
    height = Math.max(1, canvas.clientHeight)
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.sqrt(4400000 / (width * height))))
    renderer.setSize(width, height, false)
    invalidate()
  }
  function draw(rotation: number, clean: boolean) {
    if (dirty || art.group.rotation.y !== rotation) {
      art.group.rotation.y = rotation
      if (realistic) {
        floor.update(art.group)
        key.shadow.needsUpdate = true
      }
      dirty = false
    }
    const short = height < 500
    const compact = width < 820 || width / height <= 1.12
    const x = clean ? 0.5 : short ? 0.6 : compact ? 0.5 : 0.643
    const y = clean ? 0.485 : short ? 0.44 : compact ? 0.5 - 54 / height : 0.448
    const span = clean
      ? Math.min(width, height) * 0.91
      : short
        ? Math.min(width * 0.6, height * 0.69)
        : compact
          ? Math.min(width * 0.93, height - (height < 710 ? 300 : 365))
          : Math.min(width * 0.608, height * 0.765)
    camera.zoom =
      (zoom * camera.position.length() * Math.tan((camera.fov * Math.PI) / 360) * span) /
      (height * 2.65)
    camera.setViewOffset(width, height, (0.5 - x) * width, (0.5 - y) * height, width, height)
    renderer.render(world, camera)
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  function orbit(dx: number, dy: number) {
    const turn = new T.Quaternion().setFromEuler(new T.Euler(0.007 * dy, 0.007 * dx, 0))
    stand.quaternion.premultiply(
      camera.quaternion.clone().multiply(turn).multiply(camera.quaternion.clone().invert()),
    )
    dirty = true
    invalidate()
  }
  function scale(value: number) {
    zoom = T.MathUtils.clamp(zoom * value, 0.5, 3)
    invalidate()
  }
  const ray = new T.Raycaster()
  function pick(e: PointerEvent) {
    const b = canvas.getBoundingClientRect()
    ray.setFromCamera(
      new T.Vector2((2 * (e.clientX - b.left)) / width - 1, 1 - (2 * (e.clientY - b.top)) / height),
      camera,
    )
    const hit = ray.intersectObjects(
      art.group.children.filter(m => m.visible),
      false,
    )[0]
    if (hit) select(art.group.children.indexOf(hit.object))
  }
  const pointers = new Map<number, T.Vector2>()
  let moved = 0
  canvas.onpointerdown = e => {
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, new T.Vector2(e.clientX, e.clientY))
    moved = pointers.size === 1 ? 0 : 10
  }
  canvas.onpointermove = e => {
    const p = pointers.get(e.pointerId)
    if (!p) return
    const q = new T.Vector2(e.clientX, e.clientY)
    const other = [...pointers.values()].find(v => v !== p)
    moved += p.distanceTo(q)
    if (other) scale(q.distanceTo(other) / Math.max(1, p.distanceTo(other)))
    else if (moved > 4) orbit(q.x - p.x, q.y - p.y)
    p.copy(q)
  }
  canvas.onpointerup = e => {
    if (moved <= 4) pick(e)
  }
  canvas.onlostpointercapture = e => pointers.delete(e.pointerId)
  canvas.onwheel = e => {
    e.preventDefault()
    scale(Math.exp(-e.deltaY * 0.001))
  }
  canvas.onkeydown = e => {
    const x = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')
    const y = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp')
    if (x || y) {
      e.preventDefault()
      orbit(12 * x, 12 * y)
    }
  }
  resize()
  reset()
  return {
    reset,
    draw,
    setGrid: art.setGrid,
    shape(points: Parameters<typeof art.shape>[0]) {
      art.shape(points)
      floor.sample(points)
      dirty = true
    },
    paint(palette: Palette, dark: boolean, count: number, selected: number, illustrated: boolean) {
      const useStudio = !illustrated
      if (realistic !== useStudio) {
        realistic = useStudio
        floor.plane.visible = key.castShadow = realistic
        world.environment = realistic ? hdr : null
        renderer.toneMapping = realistic ? T.ACESFilmicToneMapping : T.NoToneMapping
        dirty = true
      }
      renderer.toneMappingExposure = dark ? 0.8 : 0.9
      world.environmentIntensity = dark ? 0.32 : 0.48
      floor.plane.material.color.set(dark ? 0x000308 : 0x172031)
      floor.plane.material.opacity = dark ? 0.72 : 0.34
      return art.paint(palette, count, selected, illustrated)
    },
    dispose() {
      observer.disconnect()
      art.dispose()
      floor.dispose()
      key.shadow.dispose()
      hdr.dispose()
      renderer.dispose()
    },
  }
}
