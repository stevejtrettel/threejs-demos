import type { Period } from './periods.ts'
export type Pair = [number, number]
export const windings: Pair[] = [
  [1, 0],
  [0, 1],
  [2, 1],
  [1, -2],
]
export function diagram(canvas: HTMLCanvasElement, select: (x: Pair) => void) {
  const g = canvas.getContext('2d')!
  let period: Period = [0, 1],
    scale = 1
  const pixel = (u: number, v: number): Pair => [
    canvas.width / 2 + scale * (u - 0.5 + period[0] * (v - 0.5)),
    canvas.height / 2 - scale * period[1] * (v - 0.5),
  ]
  function draw(tau: Period, at: Pair, route: Pair, tiles: boolean) {
    period = tau
    const [a, b] = tau
    const ratio = Math.min(2, devicePixelRatio)
    const width = Math.round(canvas.clientWidth * ratio),
      height = Math.round(canvas.clientHeight * ratio)
    if (width !== canvas.width || height !== canvas.height) {
      canvas.width = width
      canvas.height = height
    }
    scale = Math.min(width / (1.55 + Math.abs(a)), height / (b * 1.36))
    if (!(scale > 0)) return
    const ny = Math.ceil(height / (2 * scale * b) + 0.5)
    const nx = Math.ceil(width / (2 * scale) + Math.abs(a) * ny + 0.5)
    g.clearRect(0, 0, width, height)
    const rows = Math.round(b * 8)
    const cells = (i: number, j: number) => {
      g.beginPath()
      g.moveTo(...pixel(i, j))
      g.lineTo(...pixel(i + 1, j))
      g.lineTo(...pixel(i + 1, j + 1))
      g.lineTo(...pixel(i, j + 1))
      g.closePath()
      g.fillStyle = '#184957'
      g.fill()
      g.strokeStyle = '#91e9df'
      g.lineWidth = ratio * 1.7
      g.stroke()
      g.save()
      g.clip()
      if (tiles) {
        for (let k = -1; k <= 8; k++)
          for (let l = 0; l < rows; l++) {
            g.beginPath()
            g.arc(...pixel(i + (k + 0.5) / 8, j + (l + 0.5) / rows), 0.033 * scale, 0, 2 * Math.PI)
            g.fillStyle = '#87e3d1'
            g.fill()
          }
      } else {
        g.beginPath()
        for (let k = 1; k < 8; k++) {
          g.moveTo(...pixel(i + k / 8, j))
          g.lineTo(...pixel(i + k / 8, j + 1))
        }
        for (let k = 1; k < rows; k++) {
          g.moveTo(...pixel(i, j + k / rows))
          g.lineTo(...pixel(i + 1, j + k / rows))
        }
        g.strokeStyle = '#88ddcf'
        g.lineWidth = ratio
        g.stroke()
      }
      g.restore()
    }
    for (let i = -nx; i <= nx; i++)
      for (let j = -ny; j <= ny; j++) {
        g.globalAlpha = i === 0 && j === 0 ? 1 : 0.3
        cells(i, j)
      }
    g.globalAlpha = 1
    const [p, q] = route
    const [x, y] = at
    // All translates of the same primitive line have integer transverse offsets.
    g.strokeStyle = '#ffb740'
    g.lineWidth = ratio * 2.1
    const extent = 2 * (nx + ny + 1)
    for (let k = -extent; k <= extent; k++) {
      const u = x + (p ? 0 : -k / q),
        v = y + (p ? k / p : 0)
      g.beginPath()
      g.moveTo(...pixel(u - extent * p, v - extent * q))
      g.lineTo(...pixel(u + extent * p, v + extent * q))
      g.stroke()
    }
    for (let i = -nx; i <= nx; i++)
      for (let j = -ny; j <= ny; j++) {
        g.beginPath()
        g.arc(...pixel(x + i, y + j), ratio * 5.2, 0, 2 * Math.PI)
        g.fillStyle = '#ff3366'
        g.fill()
        g.strokeStyle = '#fff'
        g.lineWidth = ratio * 1.7
        g.stroke()
      }
    g.font = 'italic ' + 17 * ratio + 'px Georgia'
    g.fillStyle = '#fff'
    for (const [u, v, label] of [
      [0, 0, '0'],
      [1, 0, '1'],
      [0, 1, 'τ'],
      [1, 1, '1 + τ'],
    ] as const) {
      const [x, y] = pixel(u, v)
      g.fillText(label, x - 5 * ratio, y + (v ? -8 : 20) * ratio)
    }
  }
  function pointer(e: PointerEvent) {
    const r = canvas.getBoundingClientRect()
    const v = 0.5 + ((0.5 - (e.clientY - r.top) / r.height) * canvas.height) / (scale * period[1])
    const u =
      0.5 + (((e.clientX - r.left) / r.width - 0.5) * canvas.width) / scale - period[0] * (v - 0.5)
    select([u, v])
  }
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId)
    pointer(e)
  }
  canvas.onpointermove = (e) => {
    if (canvas.hasPointerCapture(e.pointerId)) pointer(e)
  }
  return draw
}
