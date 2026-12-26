import * as T from 'three-study'
import { environment, litSphere, type Lighting } from '../_shared/studies/lighting'
import type { Finish, Palette } from '../_shared/studies/palettes'
import { makeRoom, softShadows, shadowDepth, shadowWidth } from './room'

class Trefoil extends T.Curve<T.Vector3> {
  constructor() {
    super()
  }
  getPoint(t: number, out = new T.Vector3()) {
    const a = t * Math.PI * 2
    return out
      .set(Math.sin(a) + 2 * Math.sin(2 * a), 2 * Math.cos(2 * a) - Math.cos(a), Math.sin(3 * a))
      .multiplyScalar(0.6)
  }
}

export type Look = {
  palette: Palette
  dark: boolean
  finish: Finish
  lighting: Lighting
  direction: number
  height: number
  radius: number
  rotation: number
  walls: boolean
  floor: boolean
  reflect: boolean
  image?: File | undefined
}

export function createStudio(
  canvas: HTMLCanvasElement,
  signal: AbortSignal,
  status: (s: string) => void,
) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true })
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.BasicShadowMap
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(33, 1, 0.1, 50)
  camera.position.set(-3.3, 3.45, 10)
  camera.lookAt(0, 2, 0)
  const env = environment(renderer, scene, new T.Quaternion(), invalidate, signal, status)
  const { floor, side, wall, plaster, contacts } = makeRoom()
  const sun = new T.DirectionalLight(0xfff2e4, 4.2)
  sun.castShadow = true
  sun.target.position.y = 1.8
  sun.shadow.mapSize.setScalar(1536)
  const half = shadowWidth / 2
  Object.assign(sun.shadow.camera, {
    left: -half,
    right: half,
    top: half,
    bottom: -half,
    near: 0.1,
    far: shadowDepth + 0.1,
  })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias = -0.00035
  sun.shadow.normalBias = 0.014
  const rim = new T.DirectionalLight(0xc3e2ff, 1.7)
  rim.position.set(3, 3, -3)
  const fill = new T.HemisphereLight(0xe2ebff, 0xffddbf, 0.44)
  scene.add(sun, sun.target, rim, fill, wall, side, floor)

  const glaze = new T.MeshPhysicalMaterial({ vertexColors: true })
  glaze.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <shadowmap_pars_fragment>',
      softShadows,
    )
  }
  const cap = new T.MeshMatcapMaterial({ vertexColors: true, matcap: litSphere() })
  const tube = new T.TubeGeometry(new Trefoil(), 480, 0.325, 64, true)
  const points = tube.getAttribute('position')
  // Approximate solid angle of the other strands. The knot is rigid, so
  // this needs computing only once, even as the sculpture turns.
  const normals = tube.getAttribute('normal')
  const path = tube.parameters.path
  const samples = path.getSpacedPoints(96).slice(0, -1)
  const strip = (0.65 * path.getLength()) / samples.length
  const visibility = new Float32Array(points.count)
  const n = new T.Vector3(),
    p = new T.Vector3(),
    delta = new T.Vector3()
  for (let i = 0; i < points.count; ++i) {
    p.fromBufferAttribute(points, i)
    n.fromBufferAttribute(normals, i)
    let occlusion = 0
    for (const sample of samples) {
      delta.subVectors(sample, p)
      occlusion += Math.max(0, delta.dot(n)) / delta.lengthSq() ** 1.5
    }
    visibility[i] = Math.exp((-1.7 * occlusion * strip) / Math.PI)
  }
  const colors = new T.BufferAttribute(new Float32Array(3 * points.count), 3)
  tube.setAttribute('color', colors)
  const knot = new T.Mesh<T.TubeGeometry, T.Material>(tube, glaze)
  knot.position.y = 1.94
  knot.rotation.y = -0.12
  knot.receiveShadow = true
  const sphere = new T.SphereGeometry(1, 96, 64)
  const gold = new T.Mesh(
    sphere,
    new T.MeshStandardMaterial({ color: 0xffc173, metalness: 0.95, roughness: 0.15 }),
  )
  gold.scale.setScalar(0.44)
  gold.position.set(-2.28, 0.44, 1.05)
  const porcelain = new T.Mesh(
    sphere,
    new T.MeshStandardMaterial({ color: 0xf8f1df, roughness: 0.48 }),
  )
  porcelain.position.set(1.85, 0.32, 1.05)
  porcelain.scale.setScalar(0.32)
  for (const object of [knot, gold, porcelain]) {
    object.castShadow = true
    scene.add(object)
  }
  gold.material.shadowSide = porcelain.material.shadowSide = T.FrontSide

  // Optional six-face capture at the gold sphere, independent of distant IBL.
  const target = new T.WebGLCubeRenderTarget(128, { type: T.HalfFloatType })
  const probe = new T.CubeCamera(0.05, 40, target)
  probe.position.copy(gold.position)
  let frame = 0,
    running = false,
    last = 0,
    capture = false
  function invalidate() {
    if (!frame) frame = requestAnimationFrame(draw)
  }
  function draw(now: number) {
    frame = 0
    if (running) {
      knot.rotation.y += Math.min(60, now - last) * 0.0005
      last = now
      invalidate()
    }
    if (capture) {
      gold.visible = false
      probe.update(renderer, scene)
      gold.visible = true
    }
    renderer.render(scene, camera)
  }

  let previous: Palette | undefined
  function apply(s: Look) {
    env.apply({ ...s, backdrop: 'plain', blur: 0, strength: 0.48 })
    plaster.color.set(s.dark ? 0x1d2632 : 0xd2d1cc)
    rim.intensity = s.dark ? 1.35 : 0.8
    fill.intensity = s.lighting === 'none' ? 0.55 : 0.12
    sun.position
      .setFromSphericalCoords(
        11,
        T.MathUtils.degToRad(90 - s.height),
        T.MathUtils.degToRad(s.direction),
      )
      .add(sun.target.position)
    sun.shadow.radius = (Math.tan(T.MathUtils.degToRad(s.radius)) * shadowDepth) / shadowWidth
    wall.receiveShadow = side.receiveShadow = s.walls
    floor.receiveShadow = s.floor
    contacts.value = Number(s.floor)
    capture = s.reflect
    const map = capture ? target.texture : null
    if (map !== gold.material.envMap) {
      gold.material.envMap = map
      gold.material.needsUpdate = true
    }
    if (previous !== s.palette) {
      const [a, b, c] = s.palette.stops.map(hex => new T.Color(hex))
      const rgb = new T.Color()
      for (let i = 0; i < points.count; ++i) {
        const t = T.MathUtils.clamp((points.getY(i) + 1.5 + points.getX(i) * 0.45) / 3.5, 0, 1)
        if (t < 0.5) rgb.lerpColors(a!, b!, 2 * t)
        else rgb.lerpColors(b!, c!, 2 * t - 1)
        rgb.multiplyScalar(visibility[i]!)
        colors.setXYZ(i, rgb.r, rgb.g, rgb.b)
      }
      colors.needsUpdate = true
      previous = s.palette
    }
    knot.material = s.finish === 'matcap' ? cap : glaze
    glaze.metalness = s.finish === 'metal' ? 0.94 : 0.04
    glaze.roughness = s.finish === 'satin' ? 0.85 : s.finish === 'enamel' ? 0.26 : 0.14
    glaze.clearcoat = s.finish === 'enamel' ? 0.84 : 0
    glaze.clearcoatRoughness = 0.135
    invalidate()
  }
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    const reserve = w >= 820 ? 338 : 0
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.setSize(w, h, false)
    camera.zoom = Math.min(0.91, ((w - reserve) / h) * 0.96)
    camera.setViewOffset(w, h, reserve / 2 + (reserve ? 0.025 * w : 0), 0.009 * h, w, h)
    invalidate()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()
  signal.addEventListener('abort', () => {
    cancelAnimationFrame(frame)
    observer.disconnect()
    for (const resource of [
      plaster,
      floor.geometry,
      tube,
      glaze,
      cap,
      cap.matcap,
      sphere,
      gold.material,
      porcelain.material,
      target,
      sun.shadow,
      renderer,
    ])
      resource?.dispose()
  })
  return {
    apply,
    play(value: boolean) {
      running = value
      last = performance.now()
      invalidate()
    },
    turn(delta: number) {
      knot.rotation.y += delta
      invalidate()
    },
    reset() {
      knot.rotation.y = -0.12
      invalidate()
    },
  }
}
