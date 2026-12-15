import { position, split, type Segment, type Sheet, type XY, type Anchor } from './transition.ts'
export const colors = ['#33cebd', '#b39aff', '#ffc660'] as const
export function plane(canvas: HTMLCanvasElement, index: 0 | 1) {
  const ctx = canvas.getContext('2d')!,
    back = document.createElement('canvas')
  let scale = 1,
    sheet: Sheet = new Map()
  function pixel([x, y]: XY): XY {
    return [canvas.width / 2 + scale * x, canvas.height / 2 - scale * y]
  }
  function coords(event: PointerEvent): XY {
    const r = canvas.getBoundingClientRect()
    return [
      (((event.clientX - r.left) / r.width - 0.5) * canvas.width) / scale,
      ((0.5 - (event.clientY - r.top) / r.height) * canvas.height) / scale,
    ]
  }
  function lines(c: CanvasRenderingContext2D, parts: Segment[], color: string, width: number) {
    c.beginPath()
    for (const s of parts) {
      const t = sheet.get(s.face)
      if (!t) continue
      c.moveTo(...pixel(position(t, s.a)))
      c.lineTo(...pixel(position(t, s.b)))
    }
    c.lineWidth = width
    c.lineCap = 'round'
    c.strokeStyle = color
    c.stroke()
  }
  function prepare(mine: Sheet, other: Sheet, showGrid: boolean, wire: boolean) {
    sheet = mine
    const ratio = Math.min(2, devicePixelRatio)
    canvas.width = back.width = Math.round(canvas.clientWidth * ratio)
    canvas.height = back.height = Math.round(canvas.clientHeight * ratio)
    scale = Math.min(canvas.width, canvas.height) * 0.45
    const bg = back.getContext('2d')!
    const all = new Path2D(),
      overlap = new Path2D()
    for (const [f, t] of mine) {
      for (const path of other.has(f) ? [all, overlap] : [all]) {
        path.moveTo(...pixel(t[0]))
        path.lineTo(...pixel(t[1]))
        path.lineTo(...pixel(t[2]))
        path.closePath()
      }
    }
    for (const [path, c] of [
      [all, colors[index]],
      [overlap, colors[2]],
    ] as const) {
      bg.fillStyle = c
      bg.fill(path)
      bg.lineWidth = ratio
      bg.strokeStyle = wire ? '#10213465' : c
      bg.stroke(path)
    }
    bg.save()
    bg.clip(all)
    for (let j = -6; j <= 6; j++) {
      const a = j / 6
      bg.beginPath()
      bg.moveTo(...pixel([a, -1]))
      bg.lineTo(...pixel([a, 1]))
      bg.moveTo(...pixel([-1, a]))
      bg.lineTo(...pixel([1, a]))
      bg.strokeStyle = j === 0 ? '#1326459a' : '#162b4855'
      bg.lineWidth = ratio * (j === 0 ? 1.4 : 0.8)
      bg.stroke()
    }
    if (showGrid) {
      for (let j = -5; j <= 5; j++) {
        const a = j / 6
        for (const segments of [split(other, [a, -1], [a, 1]), split(other, [-1, a], [1, a])])
          lines(bg, segments, '#fffde6', ratio * 1.15)
      }
    }
    bg.restore()
  }
  function render(strokes: Segment[][], cursor?: Anchor) {
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(back, 0, 0)
    const ratio = Math.min(2, devicePixelRatio)
    for (const stroke of strokes) {
      lines(ctx, stroke, '#54163a', ratio * 4.3)
      lines(ctx, stroke, '#ff407b', ratio * 2.5)
    }
    if (!cursor) return
    const t = sheet.get(cursor.face)
    if (!t) return
    const p = pixel(position(t, cursor.w))
    ctx.beginPath()
    ctx.arc(...p, 5 * ratio, 0, 2 * Math.PI)
    ctx.fillStyle = '#fc386e'
    ctx.fill()
    ctx.lineWidth = 2 * ratio
    ctx.strokeStyle = '#fff'
    ctx.stroke()
  }
  return { prepare, render, coords }
}
