import { closest, cursor, distance, problem, type Fall } from './model.ts'
import type { Colors } from './scene.ts'

// Work in the moving pair's barycentric frame at every sample. The axes
// stay parallel to the world axes, even as the pair whips around.
export function lens(canvas: HTMLCanvasElement, model: Fall) {
  const ctx = canvas.getContext('2d')!
  canvas.width = canvas.height = 840
  ctx.setTransform(3, 0, 0, 3, 420, 420)
  const tau = 2 * Math.PI
  function disc(x: number, y: number, r: number, color: string | CanvasGradient) {
    ctx.beginPath()
    ctx.arc(x, y, r, 0, tau)
    ctx.fillStyle = color
    ctx.fill()
  }
  return function draw(q: Float64Array, t: number, colors: Colors, dark: boolean, flat: boolean) {
    const pair = closest(q),
      [i, j] = pair
    const d = distance(q, pair)
    const line = dark ? '#fff3de' : '#1e4050'
    ctx.clearRect(-140, -140, 280, 280)
    const light = ctx.createRadialGradient(-52, -74, 2, -24, -29, 164)
    light.addColorStop(0, dark ? '#38465e' : '#ffffff')
    light.addColorStop(1, dark ? '#0b0e1d' : '#d3dcdf')
    disc(0, 0, 121, flat ? (dark ? '#171c29' : '#fffefa') : light)
    ctx.strokeStyle = line
    ctx.globalAlpha = 0.46
    ctx.lineWidth = 1
    ctx.stroke()
    for (let k = 0; k < 96; k++) {
      const a = (tau * k) / 96,
        r = k % 12 === 0 ? 134 : k % 4 === 0 ? 130 : 127
      ctx.beginPath()
      ctx.moveTo(124 * Math.cos(a), 124 * Math.sin(a))
      ctx.lineTo(r * Math.cos(a), r * Math.sin(a))
      ctx.stroke()
    }
    ctx.save()
    ctx.beginPath()
    ctx.arc(0, 0, 121, 0, tau)
    ctx.clip()
    ctx.globalAlpha = 0.17
    for (const r of [39, 78]) {
      ctx.beginPath()
      ctx.arc(0, 0, r, 0, tau)
      ctx.stroke()
    }
    ctx.beginPath()
    ctx.moveTo(-120, 0)
    ctx.lineTo(120, 0)
    ctx.moveTo(0, -120)
    ctx.lineTo(0, 120)
    ctx.stroke()
    ctx.globalAlpha = 0.68
    const k = cursor(model.samples, t),
      seconds = model.clock.at(t)
    const m = problem.masses
    const span = 110 / d
    for (const a of pair) {
      const f = (span * (a === i ? m[j] : -m[i])) / (m[i] + m[j])
      const x = (p: Float64Array) => f * (p[2 * i]! - p[2 * j]!)
      const y = (p: Float64Array) => f * (p[2 * j + 1]! - p[2 * i + 1]!)
      const u = x(q),
        v = y(q)
      ctx.strokeStyle = line
      ctx.lineWidth = 1.1
      ctx.setLineDash([3, 4])
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.lineTo(u, v)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.lineCap = 'round'
      ctx.strokeStyle = colors[a]!
      for (const dir of [1, -1]) {
        ctx.beginPath()
        ctx.moveTo(u, v)
        for (let h = dir === 1 ? k + 1 : k; h >= 0 && h < model.samples.length; h += dir) {
          const s = model.samples[h]!,
            X = x(s.q),
            Y = y(s.q)
          ctx.lineTo(X, Y)
          if (Math.hypot(X, Y) > 126 || Math.abs(s.seconds - seconds) > 3) break
        }
        ctx.lineWidth = dir === 1 ? 1.75 : 3.8
        ctx.globalAlpha = dir === 1 ? 0.47 : 0.98
        ctx.stroke()
      }
      ctx.globalAlpha = 1
      const radius = 14 + 2 * (m[a] - 3)
      if (!flat) {
        ctx.shadowBlur = 24
        ctx.shadowOffsetY = 16
        ctx.shadowColor = '#060c2099'
      }
      disc(u, v, radius, colors[a]!)
      ctx.shadowColor = 'transparent'
      if (!flat) {
        const glaze = ctx.createRadialGradient(
          u - radius * 0.36,
          v - radius * 0.46,
          0,
          u - radius * 0.2,
          v - radius * 0.3,
          radius * 1.38,
        )
        glaze.addColorStop(0, '#fffffff2')
        glaze.addColorStop(0.19, '#ffffff58')
        glaze.addColorStop(0.51, '#ffffff0b')
        glaze.addColorStop(0.88, '#0f0f314e')
        glaze.addColorStop(1, '#ffffff58')
        disc(u, v, radius, glaze)
      }
    }
    disc(0, 0, 2.5, line)
    ctx.restore()
    ctx.globalAlpha = 1
    return { d, pair }
  }
}
