import { tau, type Fiber } from './model.ts'

const { PI, sin, cos, sqrt, hypot } = Math
const elevation = 0.41
const pitch = sin(elevation),
  level = cos(elevation)

// Orthographic view with north up. Both hemispheres remain selectable.
export function project(lon: number, lat: number) {
  const y = sin(lon) * cos(lat),
    z = sin(lat)
  return { x: cos(lon) * cos(lat), y: -level * z - pitch * y, depth: pitch * z - level * y }
}
export function unproject(x: number, y: number, front: boolean) {
  const length = Math.max(1, hypot(x, y))
  x /= length
  y /= length
  const depth = (front ? 1 : -1) * sqrt(Math.max(0, 1 - x * x - y * y))
  return {
    lon: Math.atan2(-pitch * y - level * depth, x),
    lat: Math.asin(Math.max(-1, Math.min(1, -level * y + pitch * depth))),
  }
}

export function globe(
  canvas: HTMLCanvasElement,
  select: (i: number) => void,
  move: (lon: number, lat: number) => void,
  nudge: (x: number, y: number) => void,
) {
  const ctx = canvas.getContext('2d')!
  const radius = 100
  const dots: ReturnType<typeof project>[] = []
  canvas.width = canvas.height = 660
  ctx.setTransform(3, 0, 0, 3, 330, 330)
  function disc(x: number, y: number, r: number, fill: string) {
    ctx.beginPath()
    ctx.arc(x, y, r, 0, tau)
    ctx.fillStyle = fill
    ctx.fill()
  }
  function draw(
    points: Fiber[],
    rotation: number,
    active: number,
    colors: string[],
    dark: boolean,
  ) {
    ctx.clearRect(-110, -110, 220, 220)
    const lines = dark ? '#b2dade' : '#234355'
    const glow = ctx.createRadialGradient(-42, -54, 5, -23, -32, 137)
    glow.addColorStop(0, dark ? '#355261' : '#fffefa')
    glow.addColorStop(0.68, dark ? '#172b39' : '#dce7e6')
    glow.addColorStop(1, dark ? '#0b1623' : '#a6bdbc')
    ctx.fillStyle = glow
    ctx.beginPath()
    ctx.arc(0, 0, radius, 0, tau)
    ctx.fill()
    ctx.strokeStyle = lines
    ctx.globalAlpha = 0.56
    ctx.lineWidth = 0.9
    ctx.stroke()

    function arc(sample: (t: number) => ReturnType<typeof project>) {
      let drawing = false
      ctx.beginPath()
      for (let i = 0; i <= 96; i++) {
        const p = sample(i / 96)
        if (p.depth < -0.002) {
          drawing = false
          continue
        }
        if (drawing) ctx.lineTo(radius * p.x, radius * p.y)
        else ctx.moveTo(radius * p.x, radius * p.y)
        drawing = true
      }
      ctx.stroke()
    }
    ctx.globalAlpha = dark ? 0.25 : 0.28
    ctx.lineWidth = 0.69
    for (let i = 0; i < 16; ++i) arc(t => project((i * tau) / 16, (t - 0.5) * PI))
    for (let i = -3; i <= 3; ++i) arc(t => project(t * tau, (i * PI) / 8))
    points.forEach((p, i) => {
      dots[i] = project(p.lon + rotation, p.lat)
    })
    dots.length = points.length
    for (const front of [false, true])
      dots.forEach((d, i) => {
        if (i === active || d.depth >= 0 !== front) return
        const x = radius * d.x,
          y = radius * d.y
        ctx.globalAlpha = front ? 1 : 0.55
        disc(x, y, front ? 5.2 : 3.9, dark ? '#071322' : '#ffffff')
        disc(x, y, front ? 4.1 : 3, colors[i]!)
      })
    const mark = dots[active]!
    const x = radius * mark.x,
      y = radius * mark.y
    ctx.globalAlpha = 1
    disc(x, y, 9, '#102432')
    disc(x, y, 8, 'white')
    disc(x, y, 6.1, colors[active]!)
  }
  function cursor(e: PointerEvent) {
    const r = canvas.getBoundingClientRect()
    return {
      x: 2.2 * ((e.clientX - r.left) / r.width - 0.5),
      y: 2.2 * ((e.clientY - r.top) / r.height - 0.5),
    }
  }
  let drag: { x: number; y: number; front: boolean } | undefined
  canvas.onpointerdown = e => {
    const p = cursor(e)
    let closest = 0.19,
      index = -1
    dots.forEach((d, i) => {
      const dist = hypot(p.x - d.x, p.y - d.y)
      if (dist < closest) {
        closest = dist
        index = i
      }
    })
    const d = dots[index]
    if (!d) return
    canvas.setPointerCapture(e.pointerId)
    drag = { x: d.x - p.x, y: d.y - p.y, front: d.depth >= 0 }
    select(index)
  }
  canvas.onpointermove = e => {
    if (!drag || !canvas.hasPointerCapture(e.pointerId)) return
    const p = cursor(e)
    const { lon, lat } = unproject(p.x + drag.x, p.y + drag.y, drag.front)
    move(lon, lat)
  }
  canvas.onlostpointercapture = () => {
    drag = undefined
  }
  canvas.onkeydown = e => {
    const x = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')
    const y = Number(e.key === 'ArrowUp') - Number(e.key === 'ArrowDown')
    if (x || y) {
      e.preventDefault()
      nudge(x, y)
    }
  }
  return draw
}
