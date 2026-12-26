import * as T from 'three-study/webgpu'
import { mix, normalLocal, positionLocal, smoothstep, uniform, uv } from 'three-study/tsl'
import { HDRLoader } from 'three-study/addons/loaders/HDRLoader.js'
import studio from '../../assets/hdri/studio.hdr?url'
import { cartoon, tube } from 'kit/three'
import { curve } from 'kit/math'
import { closest, distance, cursor, problem, type Fall } from './model.ts'

export type Colors = [string, string, string]

export async function scene(
  canvas: HTMLCanvasElement,
  markings: HTMLCanvasElement,
  model: Fall,
  invalidate: () => void,
) {
  const renderer = new T.WebGPURenderer({ canvas, alpha: true, antialias: true })
  renderer.setClearColor(0, 0)
  const [, hdr] = await Promise.all([renderer.init(), new HDRLoader().loadAsync(studio)])
  hdr.mapping = T.EquirectangularReflectionMapping
  const world = new T.Scene()
  world.environmentRotation.set(1.4, 0, 0.25)
  const camera = new T.OrthographicCamera(-4, 4, 3, -3, 0.01, 22)
  const key = new T.DirectionalLight(0xffefdb, 2.35)
  key.position.set(-4, 6, 5)
  const rim = new T.DirectionalLight(0xb9e2ff, 3.4)
  rim.position.set(3, 1, -3)
  world.add(key, rim, new T.HemisphereLight(0xeefaff, 0x89a6c8, 0.5))
  const sphere = new T.SphereGeometry(1, 72, 48)
  const plane = new T.PlaneGeometry(4.5, 4.5)
  const shadow = new T.MeshBasicNodeMaterial({
    color: 0x080515,
    transparent: true,
    depthWrite: false,
  })
  shadow.opacityNode = smoothstep(0.06, 0.5, uv().sub(0.5).length()).oneMinus().pow(2).mul(0.81)
  const now = uniform(0)
  const age = now.sub(uv().x)
  const tail = smoothstep(0, 6, age).oneMinus()
  const width = mix(0.006, 0.046, tail.pow(2)).mul(smoothstep(-0.04, 0, age))
  const trailPosition = positionLocal.add(normalLocal.mul(width.sub(0.025)))
  const samples = model.samples
  const sides = 12
  const bodies = problem.masses.map((mass, i) => {
    const enamel = new T.MeshPhysicalNodeMaterial({
      metalness: 0.25,
      roughness: 0.24,
      clearcoat: 0.55,
      clearcoatRoughness: 0.22,
    })
    const flat = cartoon()
    const body = new T.Mesh<T.SphereGeometry, T.Material>(sphere, enamel)
    const shade = new T.Mesh(plane, shadow)
    const path = curve([0, samples.length - 1], u => {
      // Piecewise linear interpolation preserves the adaptive sample locations.
      const k = Math.min(Math.floor(u), samples.length - 2),
        f = u - k
      const a = samples[k]!.q,
        b = samples[k + 1]!.q
      return [
        a[2 * i]! * (1 - f) + b[2 * i]! * f,
        a[2 * i + 1]! * (1 - f) + b[2 * i + 1]! * f,
        0.002 * i,
      ]
    })
    const paint = uniform(new T.Color())
    const trail = new T.MeshPhysicalNodeMaterial({
      metalness: 0.24,
      roughness: 0.35,
      clearcoat: 0.35,
    })
    const ink = cartoon(0xffffff)
    ink.positionNode = trail.positionNode = trailPosition
    const hue = paint.mul(mix(0.32, 1, tail))
    trail.colorNode = hue
    trail.emissiveNode = hue.mul(0.19)
    ink.colorNode = ink.colorNode.mul(hue)
    const track = tube(path, {
      segments: samples.length - 1,
      radius: 0.025,
      sides,
      material: trail,
    })
    const uvAttr = track.geometry.getAttribute('uv')
    samples.forEach(({ seconds }, k) => {
      for (let j = 0; j <= sides; j++) uvAttr.setX(k * (sides + 1) + j, seconds)
    })
    world.add(body, shade, track)
    return { mass, body, shade, track, paint, enamel, flat, trail, ink }
  })

  const ctx = markings.getContext('2d')!
  let dark = true,
    colors: Colors,
    illustrated = false
  function paint(swatches: Colors, night: boolean, cartoonMode: boolean) {
    dark = night
    colors = swatches
    illustrated = cartoonMode
    renderer.toneMapping = illustrated ? T.NoToneMapping : T.ACESFilmicToneMapping
    renderer.toneMappingExposure = 0.96
    world.environment = illustrated ? null : hdr
    world.environmentIntensity = dark ? 0.66 : 0.78
    bodies.forEach(({ body, shade, track, paint, enamel, flat, trail, ink }, i) => {
      paint.value.set(colors[i]!)
      enamel.color.copy(paint.value)
      flat.color.copy(paint.value)
      body.material = illustrated ? flat : enamel
      shade.visible = !illustrated
      track.material = illustrated ? ink : trail
    })
  }

  // Use one world frame for the whole recording, independent of playback and trail visibility.
  function extent(k: number) {
    const values = samples.flatMap(({ q }) => [q[k]!, q[k + 2]!, q[k + 4]!])
    return [Math.min(...values), Math.max(...values)] as const
  }
  const [left, right] = extent(0),
    [bottom, top] = extent(1)
  const cx = (left + right) / 2,
    cy = (bottom + top) / 2
  camera.position.set(cx, cy, 10)
  let w = 1,
    h = 1,
    scale = 1
  function resize() {
    w = Math.max(1, canvas.clientWidth)
    h = Math.max(1, canvas.clientHeight)
    scale = Math.min(w / (right - left + 1.32), h / (top - bottom + 1.32))
    camera.right = w / (2 * scale)
    camera.top = h / (2 * scale)
    camera.left = -camera.right
    camera.bottom = -camera.top
    camera.updateProjectionMatrix()
    const ratio = Math.min(devicePixelRatio, 2)
    renderer.setPixelRatio(ratio)
    renderer.setSize(w, h, false)
    markings.width = Math.round(w * ratio)
    markings.height = Math.round(h * ratio)
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    invalidate()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()

  function draw(q: Float64Array, t: number, full: boolean) {
    const index = cursor(samples, t)
    now.value = model.clock.at(t)
    const px = (x: number) => w / 2 + (x - cx) * scale,
      py = (y: number) => h / 2 - (y - cy) * scale
    ctx.clearRect(0, 0, w, h)

    // Optional complete paths behind the polished trails, including future time.
    if (full) {
      ctx.save()
      ctx.globalAlpha = dark ? 0.34 : 0.43
      ctx.lineWidth = 1.4
      for (let i = 0; i < 3; i++) {
        ctx.strokeStyle = colors[i]!
        ctx.beginPath()
        for (const { q } of samples) ctx.lineTo(px(q[2 * i]!), py(q[2 * i + 1]!))
        ctx.stroke()
      }
      ctx.restore()
    }

    if (t < 1.55) {
      ctx.save()
      ctx.globalAlpha = Math.min(1, (1.55 - t) / 0.8)
      ctx.lineWidth = 1.6
      ctx.strokeStyle = dark ? '#f3edcfb8' : '#2e3956ba'
      ctx.fillStyle = dark ? '#e9daca0b' : '#4044610b'
      ctx.beginPath()
      ctx.moveTo(px(1), py(3))
      ctx.lineTo(px(-2), py(-1))
      ctx.lineTo(px(1), py(-1))
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      const r = 0.51
      ctx.beginPath()
      ctx.moveTo(px(1 - r), py(-1))
      ctx.lineTo(px(1 - r), py(-1 + r))
      ctx.lineTo(px(1), py(-1 + r))
      ctx.stroke()
      ctx.fillStyle = dark ? '#f9eae0' : '#29394c'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = 'italic ' + Math.max(17, Math.min(32, 0.31 * scale)) + 'px Georgia,serif'
      ctx.fillText('3', px(-0.5), py(-1.33))
      ctx.fillText('4', px(1.31), py(1))
      ctx.fillText('5', px(-0.77), py(1.18))
      ctx.restore()
    }

    const pair = closest(q),
      [a, b] = pair
    const gap = distance(q, pair)
    const bearing = Math.atan2(q[2 * b + 1]! - q[2 * a + 1]!, q[2 * a]! - q[2 * b]!)
    const alpha = T.MathUtils.smoothstep(0.62 - gap, 0, 0.44)
    if (alpha > 0) {
      // A split ring makes even a subpixel encounter visible. The arcs
      // show bearing only. The markers stay at their true coordinates.
      ctx.save()
      ctx.translate(px((q[2 * a]! + q[2 * b]!) / 2), py((q[2 * a + 1]! + q[2 * b + 1]!) / 2))
      ctx.rotate(-bearing)
      ctx.globalAlpha = alpha
      const r = Math.max(21, Math.min(46, 0.44 * scale))
      for (const i of [b, a]) {
        ctx.strokeStyle = colors[i]!
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.arc(0, 0, r, -1.47, 1.47)
        ctx.moveTo(r - 5, 0)
        ctx.lineTo(r + 5, 0)
        ctx.stroke()
        ctx.rotate(Math.PI)
      }
      ctx.restore()
    }
    for (const [i, { mass, body, shade, track }] of bodies.entries()) {
      const x = q[2 * i]!,
        y = q[2 * i + 1]!
      const limit = (0.26 + 0.034 * (mass - 3)) * Math.min(1, 32 / (0.29 * scale))
      const radius = i === a || i === b ? Math.min(limit, Math.max(0.42 * gap, 2 / scale)) : limit
      body.scale.setScalar(radius)
      body.position.set(x, y, radius + 0.055)
      shade.scale.setScalar(radius)
      shade.position.set(x + 0.28 * radius, y - 0.48 * radius, -0.1)
      track.geometry.setDrawRange(0, Math.min(samples.length - 1, index + 1) * sides * 6)
    }
    renderer.render(world, camera)
  }
  return {
    paint,
    draw,
    dispose() {
      observer.disconnect()
      for (const { enamel, flat, track, trail, ink } of bodies) {
        track.dispose()
        for (const m of [enamel, flat, trail, ink]) m.dispose()
      }
      for (const resource of [sphere, shadow, plane, hdr, renderer]) resource.dispose()
    },
  }
}
