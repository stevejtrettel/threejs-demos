import * as T from 'three-study'
import { environment, type Environment } from '../_shared/studies/lighting'
import type { Palette, Finish } from '../_shared/studies/palettes'
import { makeSurface } from './surface'
import { extent } from './model'

export function createScene(
  canvas: HTMLCanvasElement,
  signal: AbortSignal,
  status: (message: string) => void,
) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false })
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.03
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(24, 1, 0.1, 80)
  const key = new T.DirectionalLight(0xfff3df, 2.0)
  key.position.set(-4, -3, 7)
  key.castShadow = true
  key.shadow.mapSize.setScalar(1536)
  Object.assign(key.shadow.camera, {
    left: -4.5,
    right: 4.5,
    top: 4.5,
    bottom: -4.5,
    near: 2,
    far: 16,
  })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.bias = -0.00032
  key.shadow.normalBias = 0.018
  key.shadow.radius = 4
  key.shadow.intensity = 0.6
  const rim = new T.DirectionalLight(0xc0eaff, 1.4)
  rim.position.set(4, 1, 3)
  const surface = makeSurface()
  scene.add(key, rim, surface.group)

  const home = { azimuth: 4.75, elevation: 0.4, roll: -0.87, zoom: 1 }
  // Compose rotations in camera space so horizontal drags always move
  // horizontally, even with the initial diagonal composition.
  const back = new T.Vector3().setFromSphericalCoords(1, Math.PI / 2 - home.elevation, 0)
  back.set(back.z * Math.cos(home.azimuth), back.z * Math.sin(home.azimuth), back.y)
  const up = new T.Vector3(0, 0, 1).applyAxisAngle(back, -home.roll)
  const initial = new T.Quaternion().setFromRotationMatrix(
    new T.Matrix4().lookAt(back, new T.Vector3(), up),
  )
  camera.quaternion.copy(initial)
  let zoom = home.zoom
  let width = 1,
    height = 1,
    clean = false
  let angle = -1,
    u = -1.48,
    v = 0.53
  let frame = 0
  const surroundings = environment(renderer, scene, initial, invalidate, signal, status)
  function render(exporting = false) {
    // One scale for the entire motion, with a clear strip for the controls.
    const short = height < 520,
      portrait = width < 760 && !short
    const compact = short || portrait
    const centered = clean || exporting
    const x = centered ? 0.52 : compact ? 0.53 : 0.64
    const y = centered ? 0.52 : short ? 0.47 : portrait ? 0.524 : 0.464
    const span = centered
      ? Math.min(height, width) * 0.94
      : portrait
        ? Math.min(height - (height > 700 ? 320 : 270), width * 0.98)
        : short
          ? Math.min(Math.max(0.45 * height, height - 112), width * 0.92)
          : Math.min(height * 0.795, height - 163, width * 0.614)
    const distance = 19
    camera.position.set(0, 0, distance).applyQuaternion(camera.quaternion)
    camera.zoom =
      (zoom * ((2 * distance * Math.tan((camera.fov * Math.PI) / 360)) / 7.5) * span) / height
    camera.setViewOffset(width, height, (0.5 - x) * width, (0.5 - y) * height, width, height)
    surroundings.center.set(x, 1 - y)
    renderer.render(scene, camera)
  }
  function invalidate() {
    if (!frame)
      frame = requestAnimationFrame(() => {
        frame = 0
        render()
      })
  }
  function resize() {
    width = Math.max(1, canvas.clientWidth)
    height = Math.max(1, canvas.clientHeight)
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.setSize(width, height, false)
    invalidate()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()

  function setAngle(value: number) {
    if (value === angle) return
    angle = value
    surface.update(angle)
    surface.probe(u, v, angle)
    renderer.shadowMap.needsUpdate = true
    invalidate()
  }
  function display(
    state: Environment & {
      palette: Palette
      finish: Finish
      grid: boolean
      curve: boolean
      probe: boolean
      hidden: boolean
      chord: boolean
    },
  ) {
    const { dark, grid, curve, probe, hidden, chord, palette, finish } = state
    clean = hidden
    surroundings.apply(state)
    surface.appearance(palette, finish, grid)
    rim.intensity = dark ? 2.5 : 1.4
    surface.curve.visible = curve
    surface.arrow.visible = probe
    surface.chord.visible = chord
    surface.chord.material.color.set(dark ? 0xf9f3d9 : 0x162b32)
    renderer.shadowMap.needsUpdate = true
    invalidate()
  }
  function reset() {
    camera.quaternion.copy(initial)
    zoom = home.zoom
    invalidate()
  }

  const ray = new T.Raycaster()
  function pick(e: PointerEvent) {
    const rect = canvas.getBoundingClientRect()
    ray.setFromCamera(
      new T.Vector2(
        (2 * (e.clientX - rect.left)) / width - 1,
        1 - (2 * (e.clientY - rect.top)) / height,
      ),
      camera,
    )
    const uv = ray.intersectObject(surface.mesh, false)[0]?.uv
    if (!uv) return false
    u = (uv.x - 0.5) * 2 * Math.PI
    v = (uv.y - 0.5) * 2 * extent
    surface.probe(u, v, angle)
    invalidate()
    return true
  }
  const pointers = new Map<number, T.Vector2>()
  let probing = false
  canvas.addEventListener(
    'pointerdown',
    e => {
      canvas.setPointerCapture(e.pointerId)
      pointers.set(e.pointerId, new T.Vector2(e.clientX, e.clientY))
      probing = pointers.size === 1 && surface.arrow.visible && pick(e)
    },
    { signal },
  )
  canvas.addEventListener(
    'pointermove',
    e => {
      const pos = pointers.get(e.pointerId)
      if (!pos) return
      const next = new T.Vector2(e.clientX, e.clientY)
      if (pointers.size === 2) {
        const other = [...pointers.values()].find(p => p !== pos)!
        zoom = T.MathUtils.clamp(
          (zoom * Math.max(1, next.distanceTo(other))) / Math.max(1, pos.distanceTo(other)),
          0.55,
          4,
        )
      } else if (probing) {
        pick(e)
      } else {
        camera.rotateY((pos.x - next.x) * 0.008)
        camera.rotateX((pos.y - next.y) * 0.008)
      }
      pos.copy(next)
      invalidate()
    },
    { signal },
  )
  canvas.addEventListener('lostpointercapture', e => pointers.delete(e.pointerId), { signal })
  canvas.addEventListener(
    'wheel',
    e => {
      e.preventDefault()
      zoom = T.MathUtils.clamp(zoom * Math.exp(-0.001 * e.deltaY), 0.55, 4)
      invalidate()
    },
    { signal, passive: false },
  )
  canvas.addEventListener('dblclick', reset, { signal })
  canvas.addEventListener(
    'keydown',
    e => {
      const x = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')
      const y = Number(e.key === 'ArrowUp') - Number(e.key === 'ArrowDown')
      if (!x && !y) return
      e.preventDefault()
      if (surface.arrow.visible) {
        u = T.MathUtils.clamp(u + 0.05 * x, -Math.PI, Math.PI)
        v = T.MathUtils.clamp(v + 0.05 * y, -extent, extent)
        surface.probe(u, v, angle)
      } else {
        camera.rotateY(-0.1 * x)
        camera.rotateX(0.1 * y)
      }
      invalidate()
    },
    { signal },
  )

  function save() {
    const ratio = renderer.getPixelRatio()
    renderer.setPixelRatio(Math.min(3, 3200 / Math.max(width, height)))
    const name = `associate-${((angle * 180) / Math.PI).toFixed(1)}.png`
    render(true)
    canvas.toBlob(blob => {
      if (!blob) return
      const link = document.createElement('a')
      link.href = URL.createObjectURL(blob)
      link.download = name
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 1000)
    })
    renderer.setPixelRatio(ratio)
    invalidate()
  }

  signal.addEventListener('abort', () => {
    cancelAnimationFrame(frame)
    observer.disconnect()
    const resources = new Set<T.BufferGeometry | T.Material>()
    scene.traverse(o => {
      if (o instanceof T.Mesh || o instanceof T.Line) {
        resources.add(o.geometry)
        resources.add(o.material)
      }
    })
    key.shadow.dispose()
    surface.skin.sky.texture.dispose()
    surface.skin.cap.matcap?.dispose()
    resources.add(surface.skin.cap)
    resources.add(surface.skin.material)
    resources.forEach(r => r.dispose())
    renderer.dispose()
  })
  return { setAngle, display, reset, save }
}
