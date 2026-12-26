import type { Vec3 } from 'kit/math'
type Point = Pick<Vec3, 'x' | 'y' | 'z'>
import type { Colors } from './scene.ts'
import { period, tau, type Orbit } from './model.ts'

// After T/2 the height changes sign. Only the three equatorial points repeat.
export function globe(
  canvas: HTMLCanvasElement,
  orbit: Orbit,
  invalidate: () => void,
  jump: (middle: number) => void,
) {
  const ctx = canvas.getContext('2d')!
  canvas.width = canvas.height = 840
  ctx.setTransform(3, 0, 0, 3, 420, 420)
  const path = Array.from({ length: 769 }, (_, i) => orbit.shapes.evaluate(period * (i / 768)))
  const markers = orbit.crossings
    .slice(0, 3)
    .map(e => ({ ...e, point: orbit.shapes.evaluate(e.t) }))
  let azimuth = 0,
    pitch = 0
  function reset() {
    azimuth = -1.04
    pitch = 0.28
    invalidate()
  }
  reset()
  function project(v: Point) {
    const c = Math.cos(azimuth),
      s = Math.sin(azimuth)
    const p = Math.sin(pitch),
      q = Math.cos(pitch)
    const depth = c * v.x + s * v.y
    return { x: 122 * (c * v.y - s * v.x), y: 122 * (p * depth - q * v.z), d: depth * q + v.z * p }
  }
  function disc(x: number, y: number, r: number, paint: string | CanvasGradient) {
    ctx.fillStyle = paint
    ctx.beginPath()
    ctx.arc(x, y, r, 0, tau)
    ctx.fill()
  }
  const grid: Point[][] = []
  for (let j = 0; j < 12; j++) {
    const lon = (j * tau) / 12
    grid.push(
      Array.from({ length: 81 }, (_, i) => {
        const t = (i / 80 - 0.5) * Math.PI
        return { x: Math.cos(t) * Math.cos(lon), y: Math.cos(t) * Math.sin(lon), z: Math.sin(t) }
      }),
    )
  }
  for (let j = -2; j <= 2; j++) {
    const a = (j * Math.PI) / 6
    grid.push(
      Array.from({ length: 161 }, (_, i) => {
        const t = (i * tau) / 160
        return { x: Math.cos(a) * Math.cos(t), y: Math.cos(a) * Math.sin(t), z: Math.sin(a) }
      }),
    )
  }
  function draw(shape: Vec3, colors: Colors, accent: string, dark: boolean) {
    ctx.clearRect(-140, -140, 280, 280)
    const line = dark ? '#d7faff' : '#123645'
    const glow = ctx.createRadialGradient(-44, -62, 2, -31, -35, 163)
    glow.addColorStop(0, dark ? '#426473' : '#fffefa')
    glow.addColorStop(0.72, dark ? '#182d40' : '#e1ebe9')
    glow.addColorStop(1, dark ? '#0a1421' : '#9fb9bb')
    disc(0, 0, 122, glow)
    ctx.strokeStyle = line
    ctx.globalAlpha = 0.52
    ctx.lineWidth = 1.1
    ctx.stroke()
    ctx.lineCap = 'round'
    function stroke(points: Point[], front: boolean, width: number, paint: string, alpha: number) {
      ctx.globalAlpha = alpha
      ctx.strokeStyle = paint
      ctx.lineWidth = width
      ctx.beginPath()
      let connected = false
      for (const point of points) {
        const p = project(point)
        if (p.d >= 0 !== front) {
          connected = false
          continue
        }
        if (connected) ctx.lineTo(p.x, p.y)
        else ctx.moveTo(p.x, p.y)
        connected = true
      }
      ctx.stroke()
    }
    const current = project(shape)
    for (const front of [false, true]) {
      if (front)
        grid.forEach((g, i) => stroke(g, true, i === 14 ? 1.5 : 0.8, line, i === 14 ? 0.75 : 0.25))
      ctx.setLineDash(front ? [] : [3, 5])
      if (!front) stroke(grid[14]!, false, 0.9, line, 0.4)
      stroke(path, front, front ? 4 : 2.5, accent, front ? 1 : 0.5)
      ctx.setLineDash([])
      for (const m of markers) {
        const p = project(m.point)
        if (p.d >= 0 !== front) continue
        ctx.globalAlpha = front ? 1 : 0.65
        disc(p.x, p.y, 6, dark ? '#0b1825' : '#fffdfa')
        disc(p.x, p.y, 4.5, colors[m.middle]!)
      }
    }
    ctx.globalAlpha = 1
    disc(current.x, current.y, 9.5, '#102434')
    disc(current.x, current.y, 7.5, '#fffcf3')
    const alignment = markers.find(
      ({ point }) => Math.hypot(point.x - shape.x, point.y - shape.y, shape.z) < 1e-7,
    )
    disc(current.x, current.y, 4.5, alignment ? colors[alignment.middle]! : accent)
    if (current.d < 0) disc(current.x, current.y, 2.8, '#142936')
  }
  let drag: { x: number; y: number; angle: number; pitch: number } | undefined
  canvas.onpointerdown = e => {
    canvas.setPointerCapture(e.pointerId)
    drag = { x: e.clientX, y: e.clientY, angle: azimuth, pitch }
  }
  canvas.onpointermove = e => {
    if (!drag || !canvas.hasPointerCapture(e.pointerId)) return
    azimuth = drag.angle - (e.clientX - drag.x) * 0.016
    pitch = Math.max(-1.55, Math.min(1.55, drag.pitch + (e.clientY - drag.y) * 0.016))
    invalidate()
  }
  canvas.onpointerup = e => {
    if (drag && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) {
      const r = canvas.getBoundingClientRect()
      for (const m of markers) {
        const p = project(m.point)
        if (
          Math.hypot(
            e.clientX - r.left - r.width * (0.5 + p.x / 280),
            e.clientY - r.top - r.height * (0.5 + p.y / 280),
          ) < 14
        ) {
          jump(m.middle)
          break
        }
      }
    }
    drag = undefined
  }
  canvas.onlostpointercapture = () => {
    drag = undefined
  }
  canvas.onkeydown = e => {
    if (!e.key.startsWith('Arrow')) return
    e.preventDefault()
    azimuth += 0.16 * (Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft'))
    pitch = Math.max(
      -1.55,
      Math.min(1.55, pitch + 0.16 * (Number(e.key === 'ArrowUp') - Number(e.key === 'ArrowDown'))),
    )
    invalidate()
  }
  return { draw, reset }
}
