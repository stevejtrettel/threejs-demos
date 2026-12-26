import * as T from 'three-study/webgpu'
import { HDRLoader } from 'three-study/addons/loaders/HDRLoader.js'
import studio from '../../assets/hdri/studio.hdr?url'
import { cartoon } from 'kit/three'
import { stride } from './compute.ts'
import type { Theme } from './raster.ts'

export async function orbit(
  canvas: HTMLCanvasElement,
  paths: HTMLCanvasElement,
  redraw: () => void,
) {
  const renderer = new T.WebGPURenderer({ canvas, alpha: true, antialias: true })
  renderer.setClearColor(0, 0)
  const [, hdr] = await Promise.all([renderer.init(), new HDRLoader().loadAsync(studio)])
  hdr.mapping = T.EquirectangularReflectionMapping
  const world = new T.Scene()
  world.environmentRotation.set(1.4, 0, 0.25)
  world.environmentIntensity = 0.78
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 2000)
  camera.position.z = 500
  const key = new T.DirectionalLight(0xffefdb, 2.35)
  key.position.set(-4, 6, 5)
  const rim = new T.DirectionalLight(0xb9e2ff, 3.4)
  rim.position.set(3, 1, -3)
  world.add(key, rim, new T.HemisphereLight(0xeefaff, 0x89a6c8, 0.5))
  const sphere = new T.SphereGeometry(1, 48, 32)
  const bodies = [0, 1, 2].map(() => {
    const enamel = new T.MeshPhysicalNodeMaterial({
      metalness: 0.18,
      roughness: 0.26,
      clearcoat: 0.45,
      clearcoatRoughness: 0.22,
    })
    const flat = cartoon()
    const body = new T.Mesh<T.SphereGeometry, T.Material>(sphere, enamel)
    world.add(body)
    return { body, flat, enamel }
  })
  let theme: Theme,
    rows: Float64Array = new Float64Array()
  let w = 1,
    h = 1,
    scale = 1,
    cx = 0,
    cy = 0,
    radius = 1
  const ctx = paths.getContext('2d')!
  const lines: Path2D[] = []
  const X = (x: number) => w / 2 + (x - cx) * scale,
    Y = (y: number) => h / 2 - (y - cy) * scale
  function paint(p: Theme, flatMode: boolean) {
    theme = p
    renderer.toneMapping = flatMode ? T.NoToneMapping : T.ACESFilmicToneMapping
    world.environment = flatMode ? null : hdr
    for (const [i, { body, flat, enamel }] of bodies.entries()) {
      flat.color.set(p.colors[i]!)
      enamel.color.copy(flat.color)
      body.material = flatMode ? flat : enamel
    }
    redraw()
  }
  // Frame the entire selected preview exactly once. Playback never moves it.
  function set(data: Float64Array) {
    rows = data
    if (!rows.length) return
    let left = Infinity,
      bottom = Infinity,
      top = -Infinity,
      right = -Infinity
    for (let i = 0; i < rows.length; i += stride)
      for (let j = 1; j < 7; j += 2) {
        const x = rows[i + j]!,
          y = rows[i + j + 1]!
        left = Math.min(left, x)
        right = Math.max(right, x)
        bottom = Math.min(bottom, y)
        top = Math.max(top, y)
      }
    cx = (left + right) / 2
    cy = (bottom + top) / 2
    radius = Math.max(7, Math.min(18, w * 0.036, h * 0.059))
    scale = Math.min((w - radius * 3) / (right - left), (h - radius * 3) / (top - bottom))
    lines.length = 0
    for (let j = 1; j < 7; j += 2) {
      const line = new Path2D()
      for (let k = j; k < rows.length; k += stride) line.lineTo(X(rows[k]!), Y(rows[k + 1]!))
      lines.push(line)
    }
    redraw()
  }
  function resize() {
    w = Math.max(40, canvas.clientWidth)
    h = Math.max(40, canvas.clientHeight)
    const ratio = Math.min(devicePixelRatio, 2)
    renderer.setPixelRatio(ratio)
    renderer.setSize(w, h, false)
    paths.width = Math.round(w * ratio)
    paths.height = Math.round(h * ratio)
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    camera.left = -w / 2
    camera.right = w / 2
    camera.top = h / 2
    camera.bottom = -h / 2
    camera.updateProjectionMatrix()
    set(rows)
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()

  function draw(t: number, warning: number, lost: boolean) {
    // The WebGPU layer holds just the bodies. Keep the trajectory ink
    // readable, including when the comparison fails at the endpoint.
    canvas.style.filter = warning > 0 ? 'grayscale(' + warning.toFixed(3) + ')' : 'none'
    canvas.classList.toggle('lost', lost)
    ctx.clearRect(0, 0, w, h)
    if (!rows.length) {
      renderer.clear()
      return
    }
    let lo = 0,
      hi = rows.length / stride - 1
    while (lo + 1 < hi) {
      const m = (lo + hi) >>> 1
      if (rows[m * stride]! <= t) lo = m
      else hi = m
    }
    const a = lo * stride,
      b = hi * stride
    const u = a === b ? 0 : Math.min(1, Math.max(0, (t - rows[a]!) / (rows[b]! - rows[a]!)))
    const pos = (k: number) => rows[a + k]! * (1 - u) + rows[b + k]! * u
    const points = bodies.map((_, i) => [X(pos(i * 2 + 1)), Y(pos(i * 2 + 2))] as const)
    ctx.save()
    ctx.lineJoin = ctx.lineCap = 'round'
    ctx.strokeStyle = theme.dark ? '#faf7e8' : '#243647'
    ctx.globalAlpha = t === 0 ? 0.7 : 0.3
    ctx.setLineDash([4, 5])
    ctx.beginPath()
    for (let k = 1; k < 7; k += 2) ctx.lineTo(X(rows[k]!), Y(rows[k + 1]!))
    ctx.closePath()
    ctx.stroke()
    ctx.setLineDash([])
    for (const [i, { body }] of bodies.entries()) {
      const [x, y] = points[i]!,
        k = 2 * i + 1
      const color = theme.colors[i]!
      ctx.strokeStyle = color
      ctx.lineWidth = 1.3
      ctx.globalAlpha = 0.5
      ctx.stroke(lines[i]!)
      ctx.globalAlpha = 1
      ctx.beginPath()
      ctx.arc(X(rows[k]!), Y(rows[k + 1]!), 3, 0, 2 * Math.PI)
      ctx.fillStyle = color
      ctx.fill()
      ctx.beginPath()
      for (let j = 0; j <= a; j += stride) ctx.lineTo(X(rows[j + k]!), Y(rows[j + k + 1]!))
      ctx.lineTo(x, y)
      ctx.lineWidth = 2.6
      ctx.stroke()
      const gap = Math.min(
        ...points.map(([vx, vy], j) => (i === j ? Infinity : Math.hypot(vx - x, vy - y))),
      )
      const r = Math.max(3, Math.min(radius, gap * 0.44))
      const shadow = ctx.createRadialGradient(
        x + r * 0.25,
        y + r * 0.35,
        0,
        x + r * 0.25,
        y + r * 0.35,
        2 * r,
      )
      shadow.addColorStop(0, '#030522a0')
      shadow.addColorStop(1, '#03052200')
      ctx.fillStyle = shadow
      if (!lost) ctx.fillRect(x - r * 2, y - r * 2, 5 * r, 5 * r)
      body.scale.setScalar(r)
      body.position.set(x - w / 2, h / 2 - y, i * 0.05)
    }
    ctx.restore()
    renderer.render(world, camera)
  }
  return {
    set,
    paint,
    draw,
    dispose() {
      observer.disconnect()
      for (const { flat, enamel } of bodies) {
        flat.dispose()
        enamel.dispose()
      }
      sphere.dispose()
      hdr.dispose()
      renderer.dispose()
    },
  }
}
