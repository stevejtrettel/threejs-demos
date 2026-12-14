import { roots } from '../_shared/equations/roots.ts'
import type { Point } from '../find-curve/field.ts'
import { type Poly } from './polynomial.ts'
import { branch, project, type Node } from './tree.ts'

export type Pair = { left: Point; right: Point }
export function track(leaf: Node, stage: Node) {
  const traced = branch(leaf)
  if (!traced) return null
  const pair = (q: Point) => ({ left: project(q, leaf), right: project(q, leaf, stage) })
  function side(points: Point[]) {
    const out = [pair(leaf.center)]
    for (const q of points) {
      const sample = pair(q)
      const { left: a, right: b } = sample
      if (Math.max(Math.abs(a.x), Math.abs(a.y), Math.abs(b.x), Math.abs(b.y)) > 2.18) break
      out.push(sample)
    }
    return out
  }
  const before = side(traced.before.reverse()),
    after = side(traced.after)
  return { before, after }
}
export function plot(canvas: HTMLCanvasElement, key: keyof Pair) {
  const ctx = canvas.getContext('2d')!
  const bg = document.createElement('canvas'),
    g = bg.getContext('2d')!
  let w = 0,
    scale = 0
  const xy = ({ x, y }: Point): [number, number] => [w / 2 + x * scale, w / 2 - y * scale]
  function segment(p: Point, q: Point, color: string, width = 1) {
    g.beginPath()
    g.moveTo(...xy(p))
    g.lineTo(...xy(q))
    g.strokeStyle = color
    g.lineWidth = width
    g.stroke()
  }
  function base(poly: Poly | null, sites: Point[], focus?: Point, older = false) {
    const ratio = Math.min(devicePixelRatio, 2)
    w = canvas.clientWidth
    scale = w / 4.4
    canvas.width = canvas.height = bg.width = bg.height = Math.round(w * ratio)
    g.setTransform(ratio, 0, 0, ratio, 0, 0)
    if (!poly) return
    for (let i = -4; i <= 4; i++) {
      const color = i === 0 ? '#abcce854' : '#badfff12'
      segment({ x: -2.2, y: i / 2 }, { x: 2.2, y: i / 2 }, color)
      segment({ x: i / 2, y: -2.2 }, { x: i / 2, y: 2.2 }, color)
    }
    const chart = key === 'right'
    if (chart) {
      g.setLineDash([5, 5])
      segment({ x: 0, y: -2.2 }, { x: 0, y: 2.2 }, '#f995b6', 1.6)
      if (older) segment({ x: -2.2, y: 0 }, { x: 2.2, y: 0 }, '#ae9eff', 1.6)
      g.setLineDash([])
    }
    // Independent raster of the implicit equation. Sampling both rows and
    // columns keeps near-vertical branches legible without connecting roots.
    g.fillStyle = '#81b7c7'
    for (const swap of [false, true]) {
      const n = Math.max(...poly.map((t) => t[swap ? 0 : 1]))
      if (!n) continue
      const coeff = Array<number>(n + 1)
      for (let j = 0; j <= w * 2; j++) {
        const u = (j / 2 - w / 2) / scale
        coeff.fill(0)
        for (const [x, y, c] of poly) coeff[n - (swap ? x : y)]! += c * u ** (swap ? y : x)
        for (const v of roots(coeff, 2.2)) {
          const [a, b] = xy(swap ? { x: v, y: u } : { x: u, y: v })
          g.beginPath()
          g.arc(a, b, 1.25, 0, 2 * Math.PI)
          g.fill()
        }
      }
    }
    g.font = 'italic 16px Georgia'
    g.fillStyle = '#b3d1e7'
    g.fillText(chart ? 's' : 'x', w - 18, w / 2 - 8)
    g.fillText(chart ? 'v' : 'y', w / 2 + 8, 19)
    g.font = '11px system-ui'
    g.fillText('1', w / 2 + scale - 3, w / 2 + 15)
    for (const site of sites) {
      g.strokeStyle = site === focus ? '#ffcb6f' : '#ff91b3'
      g.lineWidth = 2
      g.beginPath()
      g.arc(...xy(site), 7, 0, Math.PI * 2)
      g.stroke()
    }
  }
  function draw(data: ReturnType<typeof track>, t: number, approximation?: Point[]) {
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(bg, 0, 0)
    if (!data) return
    ctx.save()
    ctx.scale(Math.min(devicePixelRatio, 2), Math.min(devicePixelRatio, 2))
    ctx.lineWidth = 3
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    ctx.strokeStyle = '#ffc463'
    for (const side of [data.before, data.after]) {
      ctx.beginPath()
      for (const sample of side) ctx.lineTo(...xy(sample[key]))
      ctx.stroke()
    }
    if (approximation) {
      ctx.beginPath()
      for (const p of approximation) ctx.lineTo(...xy(p))
      ctx.lineWidth = 2.4
      ctx.strokeStyle = '#78ffdf'
      ctx.setLineDash([6, 5])
      ctx.stroke()
      ctx.setLineDash([])
    }
    const side = t < 0.5 ? data.before : data.after
    const u = Math.abs(t * 2 - 1) * (side.length - 1),
      i = Math.floor(u)
    const a = side[i]![key],
      b = side[Math.min(i + 1, side.length - 1)]![key]
    const marker = { x: a.x + (b.x - a.x) * (u - i), y: a.y + (b.y - a.y) * (u - i) }
    ctx.fillStyle = '#fffdea'
    ctx.strokeStyle = '#725021'
    ctx.lineWidth = 1.5
    ctx.shadowColor = '#ffb132'
    ctx.shadowBlur = 12
    ctx.beginPath()
    ctx.arc(...xy(marker), 5.4, 0, 2 * Math.PI)
    ctx.fill()
    ctx.stroke()
    ctx.restore()
  }
  return { base, draw }
}
