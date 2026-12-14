import { abs, chart, kind, type P, type Path, type Sample } from './solver.ts'
import { roots } from '../_shared/equations/roots.ts'
import { polynomial } from '../blow-ups/polynomial.ts'

export const palette = [
  '#ffbf58',
  '#61e8da',
  '#ff82ac',
  '#a69cff',
  '#a0e97a',
  '#63b8ff',
  '#ff8b59',
  '#ebe476',
  '#df86ff',
  '#98ceee',
  '#c7ffaa',
  '#f99594',
  '#8bf7ff',
  '#f1cdff',
  '#e6fb76',
  '#ffc39d',
]
function context(canvas: HTMLCanvasElement) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight,
    dpr = Math.min(2, devicePixelRatio)
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
  }
  const g = canvas.getContext('2d')!
  g.setTransform(dpr, 0, 0, dpr, 0, 0)
  g.clearRect(0, 0, w, h)
  return { w, h, g }
}
type XY = [number, number]
function dot(g: CanvasRenderingContext2D, p: XY, r: number, ink: string, fill = true) {
  g.beginPath()
  g.arc(...p, r, 0, Math.PI * 2)
  if (fill) {
    g.fillStyle = ink
    g.fill()
  } else {
    g.strokeStyle = ink
    g.stroke()
  }
}
// Compactify each displayed complex coordinate radially. The bounding
// circle records approach directions only. A pole is not an affine point.
function disk(p: P, i: number, k: number): XY | null {
  const [a, b] = p[i]!,
    [c, d] = p[k]!
  const scale = Math.hypot(a, b, c, d) * Math.hypot(c, d)
  return scale < 1e-13 ? null : [(a * c + b * d) / scale, (b * c - a * d) / scale]
}
export function complex(
  canvas: HTMLCanvasElement,
  i: number,
  k: number,
  paths: Path[],
  current: Sample[],
  active: number,
) {
  const { w, h, g } = context(canvas),
    r = 0.465 * Math.min(w, h)
  const xy = ([x, y]: XY): XY => [w / 2 + x * r, h / 2 - y * r]
  const origin: XY = [w / 2, h / 2]
  const gradient = g.createRadialGradient(...origin, 0, ...origin, r)
  gradient.addColorStop(0, '#193d52')
  gradient.addColorStop(1, '#071829')
  g.fillStyle = gradient
  g.beginPath()
  g.arc(...origin, r, 0, Math.PI * 2)
  g.fill()
  g.lineWidth = 1
  dot(g, origin, r, '#a4d6e476', false)
  for (const m of [0.5, 1, 2])
    dot(g, origin, (r * m) / Math.hypot(m, 1), m === 1 ? '#a4d6e44d' : '#a4d6e426', false)
  for (let j = 0; j < 8; j++) {
    const a = (Math.PI * j) / 8
    g.beginPath()
    g.moveTo(...xy([Math.cos(a), Math.sin(a)]))
    g.lineTo(...xy([-Math.cos(a), -Math.sin(a)]))
    g.strokeStyle = j % 4 ? '#a4d6e41a' : '#b3dae658'
    g.stroke()
  }
  g.fillStyle = '#adccdc'
  g.font = 'italic 13px Georgia'
  g.fillText('i', w / 2 + 5, h / 2 - r * 0.707 - 3)
  g.fillText('1', w / 2 + r * 0.707 + 3, h / 2 + 14)
  const order = paths.map((_, j) => j).sort((a, b) => +(a === active) - +(b === active))
  for (const j of order) {
    const { samples } = paths[j]!,
      sample = current[j]!,
      ink = palette[j]!
    const points: XY[] = []
    let tip: XY | null = null
    for (const s of samples) {
      if (s.t >= sample.t) break
      const u = disk(s.p, i, k)
      if (u) points.push(u)
    }
    tip = sample.t === 1 && abs(sample.p[k]!) < 1e-7 ? null : disk(sample.p, i, k)
    if (tip) points.push(tip)
    if (!points.length) continue
    g.globalAlpha = active < 0 || active === j ? 1 : 0.18
    g.beginPath()
    points.forEach((p, l) => {
      const q = points[l - 1]
      if (q && Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.45) g.lineTo(...xy(p))
      else g.moveTo(...xy(p))
    })
    g.strokeStyle = ink
    g.lineWidth = j === active ? 3 : 2
    g.lineCap = 'round'
    g.lineJoin = 'round'
    g.shadowColor = ink
    g.shadowBlur = 5
    g.stroke()
    g.shadowBlur = 0
    dot(g, xy(points[0]!), 3.2, ink, false)
    const end = xy(points.at(-1)!)
    g.shadowBlur = 10
    dot(g, end, 5.2, ink, !!tip)
    g.shadowBlur = 0
    if (tip) dot(g, end, 2.3, '#fffcf1')
    if (active === j) dot(g, end, 9, '#ffffff', false)
  }
  g.globalAlpha = 1
}
export function real(canvas: HTMLCanvasElement, eq: string[], paths: Path[], active: number) {
  const { w, h, g } = context(canvas)
  let scale = Math.min(w, h) / 3.35
  for (const path of paths) {
    const s = path.samples.at(-1)!
    if (s.t !== 1 || kind(s.p) !== 'real') continue
    const [x, y] = chart(s.p, 2)
    scale = Math.min(scale, (0.43 * w) / Math.max(1, abs(x)), (0.43 * h) / Math.max(1, abs(y)))
  }
  if (!scale) return
  const xy = (x: number, y: number): XY => [w / 2 + scale * x, h / 2 - scale * y]
  g.strokeStyle = '#8dc3d82e'
  const step = 10 ** Math.ceil(Math.log10(24 / scale))
  const extent = Math.max(w, h) / scale
  for (let i = -Math.ceil(extent / step) * step; i <= extent; i += step) {
    g.beginPath()
    g.moveTo(...xy(i, -extent))
    g.lineTo(...xy(i, extent))
    g.moveTo(...xy(-extent, i))
    g.lineTo(...xy(extent, i))
    g.stroke()
  }
  eq.forEach((text, j) => {
    const poly = polynomial(text)
    for (const swap of [false, true]) {
      const n = Math.max(...poly.map((t) => t[swap ? 0 : 1]))
      if (!n) continue
      const r = (swap ? h : w) / 2
      for (let a = -r; a <= r; a += 0.55) {
        const u = a / scale,
          c = Array(n + 1).fill(0)
        for (const [x, y, b] of poly) c[n - (swap ? x : y)] += b * u ** (swap ? y : x)
        for (const v of roots(c, (swap ? w : h) / (2 * scale)))
          dot(g, swap ? xy(v, u) : xy(u, v), 1.1, j ? '#c097f5' : '#62cfce')
      }
    }
  })
  paths.forEach(({ samples }, j) => {
    const end = samples.at(-1)!
    if (end.t < 1 || kind(end.p) !== 'real') return
    const [x, y] = chart(end.p, 2),
      p = xy(x[0], y[0])
    dot(g, p, 5, '#081b2a')
    dot(g, p, 3.6, palette[j]!)
  })
  if (active >= 0) {
    const last = paths[active]!.samples.at(-1)!
    if (last.t === 1 && kind(last.p) === 'real') {
      const [x, y] = chart(last.p, 2)
      g.lineWidth = 1.5
      dot(g, xy(x[0], y[0]), 8, 'white', false)
    }
  }
}
