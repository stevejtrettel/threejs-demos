import * as T from 'three-study/webgpu'
import { fract, mix, normalLocal, positionLocal, smoothstep, uniform, uv } from 'three-study/tsl'
import { HDRLoader } from 'three-study/addons/loaders/HDRLoader.js'
import studio from '../../assets/hdri/studio.hdr?url'
import { cartoon, tube } from 'kit/three'
import { period, type Orbit } from './model.ts'

export type Colors = [string, string, string]

export async function scene(
  canvas: HTMLCanvasElement,
  orbit: Orbit,
  invalidate: () => void,
  seek: (t: number) => void,
) {
  const renderer = new T.WebGPURenderer({ canvas, alpha: true, antialias: true })
  renderer.setClearColor(0, 0)
  const [, hdr] = await Promise.all([renderer.init(), new HDRLoader().loadAsync(studio)])
  hdr.mapping = T.EquirectangularReflectionMapping
  const world = new T.Scene()
  world.environmentRotation.set(1.4, 0, 0.2)
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 5)
  camera.position.z = 2
  const rig = new T.Group()
  rig.rotation.z = -0.17
  world.add(rig)
  const key = new T.DirectionalLight(0xfff0dc, 2.5)
  key.position.set(-3, 6, 4)
  const back = new T.DirectionalLight(0xbedfff, 2.9)
  back.position.set(2, 1, -2)
  world.add(key, back, new T.HemisphereLight(0xeefaff, 0x89a6c8, 0.48))

  // The choreography puts bodies 1, 2, 3 on a single curve with phase
  // offsets 0, 2/3 and 1/3. Use actual orbit time for the traveling color.
  const phase = uniform(0),
    direction = uniform(1)
  const colors = [uniform(new T.Color()), uniform(new T.Color()), uniform(new T.Color())] as const
  const elapsed = phase.sub(uv().x)
  const fade = (offset: number) => {
    const age = fract(elapsed.add(offset).mul(direction))
    return mix(1, 0.26, smoothstep(0, 1 / 3, age)).mul(smoothstep(0.32, 1 / 3, age).oneMinus())
  }
  const a = fade(0),
    b = fade(2 / 3),
    c = fade(1 / 3)
  const color = colors[0].mul(a).add(colors[1].mul(b)).add(colors[2].mul(c))
  const age = fract(elapsed.mul(3).mul(direction))
  const width = mix(0.0015, 0.0105, age.oneMinus().pow(2))
  const trail = new T.MeshPhysicalNodeMaterial({ metalness: 0.32, roughness: 0.32, clearcoat: 0.4 })
  const ink = cartoon(0xffffff)
  const position = positionLocal.add(normalLocal.mul(width.sub(0.01)))
  trail.positionNode = ink.positionNode = position
  trail.colorNode = color
  trail.emissiveNode = color.mul(0.18)
  ink.colorNode = ink.colorNode.mul(color)
  const path = orbit.body(0)
  const track = tube(path, {
    radius: 0.01,
    closed: true,
    material: trail,
    segments: 960,
    sides: 20,
  })
  rig.add(track)

  const ball = new T.SphereGeometry(0.033, 72, 48)
  const plane = new T.PlaneGeometry(0.132, 0.132)
  const shadow = new T.MeshBasicNodeMaterial({
    color: 0x020811,
    transparent: true,
    depthWrite: false,
  })
  const radial = uv().sub(0.5).length()
  shadow.opacityNode = smoothstep(0.04, 0.5, radial).oneMinus().pow(2).mul(0.85)
  const bodies = colors.map(() => {
    const enamel = new T.MeshPhysicalNodeMaterial({
      roughness: 0.23,
      metalness: 0.23,
      clearcoat: 0.46,
      clearcoatRoughness: 0.24,
    })
    const flat = cartoon()
    const body = new T.Mesh<T.SphereGeometry, T.Material>(ball, enamel)
    const shade = new T.Mesh(plane, shadow)
    shade.renderOrder = -2
    rig.add(body, shade)
    return { body, shade, enamel, flat }
  })
  const triangle = new T.Group()
  const vertices = new T.BufferAttribute(new Float32Array(9), 3)
  const face = new T.BufferGeometry().setAttribute('position', vertices)
  const fill = new T.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    toneMapped: false,
  })
  const surface = new T.Mesh(face, fill)
  surface.frustumCulled = false
  surface.renderOrder = -1
  const edge = new T.CylinderGeometry(0.00085, 0.00085, 1, 8)
  const thread = new T.MeshBasicNodeMaterial({
    transparent: true,
    opacity: 0.67,
    toneMapped: false,
  })
  const links = bodies.map(() => new T.Mesh(edge, thread))
  triangle.add(surface, ...links)
  triangle.position.z = -0.012
  rig.add(triangle)

  function paint(swatches: Colors, dark: boolean, illustrated: boolean) {
    renderer.toneMapping = illustrated ? T.NoToneMapping : T.ACESFilmicToneMapping
    renderer.toneMappingExposure = 0.94
    world.environment = illustrated ? null : hdr
    world.environmentIntensity = dark ? 0.63 : 0.72
    track.material = illustrated ? ink : trail
    bodies.forEach(({ body, shade, enamel, flat }, i) => {
      colors[i]!.value.set(swatches[i]!)
      enamel.color.copy(colors[i]!.value)
      flat.color.copy(colors[i]!.value)
      body.material = illustrated ? flat : enamel
      shade.visible = !illustrated
    })
    thread.color.set(dark ? 0xd5efff : 0x305265)
    fill.color.set(dark ? 0x94c5e4 : 0x608ea2)
    fill.opacity = dark ? 0.12 : 0.15
  }

  function draw(state: Float64Array, t: number, backward: boolean, connect: boolean) {
    phase.value = t / period
    direction.value = backward ? -1 : 1
    triangle.visible = connect
    for (let i = 0; i < 3; i++) {
      const { body, shade } = bodies[i]!
      const x = state[2 * i]!,
        y = state[2 * i + 1]!,
        j = (i + 1) % 3
      const dx = state[2 * j]! - x,
        dy = state[2 * j + 1]! - y
      body.position.set(x, y, 0.025)
      shade.position.set(x + 0.008, y - 0.014, -0.022)
      vertices.setXYZ(i, x, y, 0)
      const line = links[i]!
      line.scale.y = Math.hypot(dx, dy)
      line.rotation.z = Math.atan2(-dx, dy)
      line.position.set(x + dx / 2, y + dy / 2, 0)
    }
    vertices.needsUpdate = true
    renderer.render(world, camera)
  }

  function resize() {
    const w = Math.max(1, canvas.clientWidth),
      h = Math.max(1, canvas.clientHeight)
    const unit = Math.max(0.735 / w, 0.408 / h)
    camera.left = (-w * unit) / 2
    camera.right = -camera.left
    camera.top = (h * unit) / 2
    camera.bottom = -camera.top
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.setSize(w, h, false)
    invalidate()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()

  // Drag a body along the loop. Prefer the previous branch near its
  // double point, and use the recorded motion to place the bodies.
  const samples = Array.from({ length: 1440 }, (_, i) => path.evaluate((i * period) / 1440))
  let drag: { i: number; at: number } | undefined
  function local(e: PointerEvent) {
    const r = canvas.getBoundingClientRect()
    return new T.Vector3(
      (((e.clientX - r.left) / r.width) * 2 - 1) * camera.right,
      (1 - ((e.clientY - r.top) / r.height) * 2) * camera.top,
      0,
    ).applyAxisAngle(new T.Vector3(0, 0, 1), -rig.rotation.z)
  }
  canvas.onpointerdown = e => {
    const p = local(e)
    const dist = bodies.map(({ body }) => Math.hypot(body.position.x - p.x, body.position.y - p.y))
    const i = dist.indexOf(Math.min(...dist))
    if (dist[i]! > 0.055) return
    drag = { i, at: phase.value }
    canvas.setPointerCapture(e.pointerId)
    seek(phase.value * period)
  }
  canvas.onpointermove = e => {
    if (!drag || !canvas.hasPointerCapture(e.pointerId)) return
    const p = local(e)
    let min = Infinity,
      next = drag.at
    for (let j = 0; j < samples.length; j++) {
      const q = samples[j]!,
        u = (j / samples.length + drag.i / 3) % 1
      const delta = Math.abs(u - drag.at)
      const cost = (p.x - q[0]) ** 2 + (p.y - q[1]) ** 2 + 0.04 * Math.min(delta, 1 - delta) ** 2
      if (cost < min) {
        min = cost
        next = u
      }
    }
    drag.at = next
    seek(next * period)
  }
  canvas.onlostpointercapture = () => {
    drag = undefined
  }

  return {
    paint,
    draw,
    dispose() {
      observer.disconnect()
      track.dispose()
      for (const obj of [trail, ink, ball, plane, shadow, face, fill, edge, thread, hdr])
        obj.dispose()
      for (const { enamel, flat } of bodies) {
        enamel.dispose()
        flat.dispose()
      }
      renderer.dispose()
    },
  }
}
