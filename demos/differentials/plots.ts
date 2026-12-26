import {
  identity,
  compose,
  add,
  scale,
  apply,
  abs,
  neg,
  mul,
  div,
  type P,
  type Motion,
} from './hyperbolic.ts'
import { type Flat, type Basis, type trace } from './forms.ts'
import type { Study } from './worker.ts'
function plot(canvas: HTMLCanvasElement, r: number, center: P = [0, 0]) {
  const ctx = canvas.getContext('2d')!,
    n = (canvas.width = canvas.height = 900)
  const s = n / (2 * r)
  ctx.setTransform(s, 0, 0, -s, n / 2 - s * center[0], n / 2 + s * center[1])
  function dot(p: P, color: string, size = 5) {
    ctx.beginPath()
    ctx.arc(...p, (size * r) / 200, 0, Math.PI * 2)
    ctx.fillStyle = color
    ctx.fill()
  }
  function path(points: P[], color: string, width = 1, fill = '') {
    ctx.beginPath()
    ctx.moveTo(...points[0]!)
    for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i]!)
    if (fill) {
      ctx.closePath()
      ctx.fillStyle = fill
      ctx.fill()
    }
    ctx.lineWidth = (width * r) / 250
    ctx.strokeStyle = color
    ctx.stroke()
  }
  return { ctx, dot, path }
}
export const radius = 1.38
export function canonical(canvas: HTMLCanvasElement, b: Basis, t: P) {
  const { dot, path, ctx } = plot(canvas, radius)
  for (let i = -4; i <= 4; i++) {
    const x = i * 0.3
    path(
      [
        [x, -radius],
        [x, radius],
      ],
      '#84a4d333',
    )
    path(
      [
        [-radius, x],
        [radius, x],
      ],
      '#84a4d333',
    )
  }
  ctx.beginPath()
  ctx.arc(0, 0, 1, 0, 2 * Math.PI)
  ctx.strokeStyle = '#83ffdf'
  ctx.lineWidth = 0.006
  ctx.stroke()
  b.branch.forEach(p => dot(p, '#ffbf56', 6))
  // Resolve the two close pairs without displacing the actual branch values.
  for (const [i, j, sign] of [
    [0, 1, 1],
    [4, 5, -1],
  ] as const) {
    const a = b.branch[i]!,
      c = b.branch[j]!,
      m = scale(add(a, c), 0.5),
      center: P = [sign * 1.08, 1.07]
    path([m, center], '#ffbe6b99')
    dot(center, '#6d827e', 39)
    dot(center, '#122636', 38)
    for (const p of [a, c])
      dot(add(center, scale(add(p, neg(m)), 0.13 / abs(add(a, neg(c))))), '#ffbf56', 4)
  }
  dot(t, 'white', 8)
  dot(t, '#ff427b', 6)
}
export function development(
  canvas: HTMLCanvasElement,
  b: Basis,
  f: Flat,
  paths: ReturnType<typeof trace>[],
  saddle?: ReturnType<typeof trace>,
) {
  const { z } = f,
    { top: t } = b
  const x = z.map(q => q[0]),
    y = z.map(q => q[1])
  const l = Math.min(...x),
    r = Math.max(...x),
    a = Math.min(...y),
    c = Math.max(...y)
  const { path, dot } = plot(canvas, 0.54 * Math.max(r - l, c - a), [(l + r) / 2, (a + c) / 2])
  for (let f = 0; f < t.triangles; f++) {
    const h = t.side(f, 0)
    path([z[h]!, z[t.next(h)]!, z[t.previous(h)]!], '#9edcf833', 0.44, '#27babb19')
  }
  for (let h = 0; h < 2 * t.edges; h++) {
    if (abs(add(z[h]!, neg(z[t.next(h ^ 1)]!))) > 1e-7) path([z[h]!, z[t.next(h)]!], '#89dbec', 1)
  }
  paths.forEach((p, i) => p.segments.forEach(s => path(s, i ? '#fff1bf' : '#ffad43', 2.2)))
  saddle?.segments.forEach(s => path(s, '#ff5c93', 3))
  for (let h = 0; h < 2 * t.edges; h++) if (f.cones.includes(t.tail(h))) dot(z[h]!, '#ff5c93')
}
function arc(a: P, b: P) {
  const q = div(add(b, neg(a)), add([1, 0], neg(mul([a[0], -a[1]], b))))
  const count = Math.max(2, Math.ceil(abs(add(a, neg(b))) * 40))
  return Array.from({ length: count }, (_, i) => {
    const z = scale(q, i / count)
    return div(add(a, z), add([1, 0], mul([a[0], -a[1]], z)))
  })
}
export function tiling(canvas: HTMLCanvasElement, { polygon, neighbors }: Study['disk'], point: P) {
  const { path, dot, ctx } = plot(canvas, 1.045)
  ctx.beginPath()
  ctx.arc(0, 0, 1, 0, Math.PI * 2)
  ctx.clip()
  for (let i = 0; i < 30; i++) {
    let best: Motion | undefined,
      r = abs(point)
    for (const g of neighbors) {
      const d = abs(apply(g, point))
      if (d < r - 1e-9) {
        r = d
        best = g
      }
    }
    if (!best) break
    point = apply(best, point)
  }
  const visited = new Set<string>()
  const queue = [{ g: identity, depth: 0 }]
  for (const { g, depth } of queue) {
    const key = g.b.map(x => Math.round(x * 1e7)).join(',')
    if (visited.has(key)) continue
    visited.add(key)
    const p = polygon.map(x => apply(g, x))
    const outline = p.flatMap((a, i) => arc(a, p[(i + 1) % p.length]!))
    path(
      outline,
      depth ? '#82f6dfaa' : '#ffc360',
      depth ? 0.72 : 2,
      depth ? '#1b889c25' : '#dc9e3544',
    )
    const lift = apply(g, point)
    if (abs(lift) < 0.99) dot(lift, '#ff86a9', depth ? 2 : 5)
    if (depth >= 3 || abs(g.b) > 0.996) continue
    for (const m of neighbors) {
      const next = compose(g, m)
      if (depth === 0 || abs(next.b) < 0.99995) queue.push({ g: next, depth: depth + 1 })
    }
  }
}
