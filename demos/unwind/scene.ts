import * as T from 'three-study/webgpu'
import { extent } from '../associate-family/model.ts'
import { drawing } from './drawing.ts'

export async function createScene(
  canvas: HTMLCanvasElement,
  signal: AbortSignal,
  invalidate: () => void,
) {
  const renderer = new T.WebGPURenderer({ canvas, alpha: true, antialias: true })
  renderer.setClearColor(0, 0)
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  await renderer.init()
  canvas.dataset.backend = 'isWebGPUBackend' in renderer.backend ? 'WebGPU' : 'WebGL 2'
  const scene = new T.Scene()
  const view = new T.PerspectiveCamera(24, 1, 0.1, 50)
  const key = new T.DirectionalLight(0xffedd8, 2.75)
  key.position.set(-5, -4, 8)
  key.castShadow = true
  key.shadow.autoUpdate = false
  key.shadow.mapSize.setScalar(1536)
  Object.assign(key.shadow.camera, {
    left: -4.5,
    right: 4.5,
    top: 4.5,
    bottom: -4.5,
    near: 5,
    far: 16,
  })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.bias = -0.00025
  key.shadow.normalBias = 0.012
  key.shadow.radius = 8
  key.shadow.intensity = 0.8
  const rim = new T.DirectionalLight(0xd2eeff, 1.7)
  rim.position.set(3, 2, 1)
  const fill = new T.HemisphereLight(0xf7f5ff, 0xffdfc3, 1.23)
  fill.position.set(0, 0, 1)
  const art = drawing()
  scene.add(art.group, key, rim, fill)

  // Keep a fixed scale through all three views. Roll the camera so the axis
  // runs along the diagonal of the available space.
  const eye = new T.Vector3(-0.29, -1, 0.48).normalize()
  const up = new T.Vector3(0, 0, 1).applyAxisAngle(eye, -0.77)
  view.quaternion.setFromRotationMatrix(new T.Matrix4().lookAt(eye, new T.Vector3(), up))
  const initial = view.quaternion.clone()
  let zoom = 1,
    width = 1,
    height = 1,
    clean = false
  function render() {
    const compact = width < 810 || width / height <= 1.16
    const short = height < 500
    // The full sweep extends from -.524 to .438 horizontally and -.38 to
    // .485 vertically in units of span. Reserve space for both ends at once.
    const span = clean
      ? Math.min(width * 0.92, height * 0.96)
      : short
        ? Math.min(width * 0.74, height - 86)
        : compact
          ? Math.min(width * 0.93, (height - (height < 710 ? 348 : 430)) / 0.88)
          : Math.min(width * 0.61, height * 0.82)
    const x = clean || compact || short ? 0.5 + (0.04 * span) / width : 0.65
    const y =
      clean || short
        ? 0.5 - (0.05 * span) / height
        : compact
          ? 0.5 - ((height < 710 ? 43 : 49) + 0.05 * span) / height
          : 0.43
    const distance = 21
    view.position.set(0, 0, distance).applyQuaternion(view.quaternion)
    view.zoom =
      (zoom * 2 * distance * Math.tan((view.fov * Math.PI) / 360) * span) / (7.45 * height)
    view.setViewOffset(width, height, (0.5 - x) * width, (0.5 - y) * height, width, height)
    renderer.render(scene, view)
  }
  function resize() {
    width = Math.max(1, canvas.clientWidth)
    height = Math.max(1, canvas.clientHeight)
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.sqrt(4200000 / (width * height))))
    renderer.setSize(width, height, false)
    invalidate()
  }
  function reset() {
    zoom = 1
    view.quaternion.copy(initial)
    invalidate()
  }
  function turn(x: number, y: number) {
    view.rotateY(-x * 0.007)
    view.rotateX(-y * 0.007)
    invalidate()
  }
  function scale(ratio: number) {
    zoom = T.MathUtils.clamp(zoom * ratio, 0.5, 3)
    invalidate()
  }

  const ray = new T.Raycaster()
  const pointers = new Map<number, T.Vector2>()
  let probing = false
  function pick(p: T.Vector2) {
    const box = canvas.getBoundingClientRect()
    ray.setFromCamera(
      new T.Vector2((2 * (p.x - box.left)) / width - 1, 1 - (2 * (p.y - box.top)) / height),
      view,
    )
    const uv = ray.intersectObject(art.patch, false)[0]?.uv
    if (!uv) return false
    art.probe((2 * uv.x - 1) * Math.PI, (2 * uv.y - 1) * extent)
    invalidate()
    return true
  }
  canvas.addEventListener(
    'pointerdown',
    e => {
      canvas.setPointerCapture(e.pointerId)
      const p = new T.Vector2(e.clientX, e.clientY)
      pointers.set(e.pointerId, p)
      probing = pointers.size === 1 && art.pin.visible && pick(p)
    },
    { signal },
  )
  canvas.addEventListener(
    'pointermove',
    e => {
      const prev = pointers.get(e.pointerId)
      if (!prev) return
      const next = new T.Vector2(e.clientX, e.clientY)
      const other = [...pointers.values()].find(p => p !== prev)
      if (other) scale(next.distanceTo(other) / Math.max(1, prev.distanceTo(other)))
      else if (probing) pick(next)
      else turn(next.x - prev.x, next.y - prev.y)
      prev.copy(next)
    },
    { signal },
  )
  canvas.addEventListener('lostpointercapture', e => pointers.delete(e.pointerId), { signal })
  canvas.addEventListener(
    'wheel',
    e => {
      e.preventDefault()
      scale(Math.exp(-0.001 * e.deltaY))
    },
    { signal, passive: false },
  )
  canvas.addEventListener(
    'keydown',
    e => {
      const x = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')
      const y = Number(e.key === 'ArrowUp') - Number(e.key === 'ArrowDown')
      if (!x && !y) return
      e.preventDefault()
      if (art.pin.visible) {
        art.nudge(x * 0.05, y * 0.05)
        invalidate()
      } else turn(x * 10, -y * 10)
    },
    { signal },
  )
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()
  return {
    render,
    reset,
    style: art.style,
    setClean(value: boolean) {
      clean = value
      invalidate()
    },
    update(theta: number) {
      art.update(theta)
      key.shadow.needsUpdate = true
    },
    dispose() {
      observer.disconnect()
      art.dispose()
      key.shadow.dispose()
      renderer.dispose()
    },
  }
}
