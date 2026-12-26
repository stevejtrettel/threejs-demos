import type { MeshField, MeshPoint } from 'kit/mesh-fields'

export const palette = [
  [26, 61, 108],
  [44, 138, 167],
  [140, 205, 201],
  [247, 244, 224],
  [249, 198, 126],
  [230, 107, 65],
  [160, 46, 44],
] as const

function color(value: number) {
  const t = Math.max(0, Math.min(6, 3 + 3 * value))
  const i = Math.min(5, Math.floor(t)),
    a = palette[i]!,
    b = palette[i + 1]!
  return 'rgb(' + a.map((x, k) => Math.round(x + (b[k]! - x) * (t - i))).join(',') + ')'
}

type Point = { x: number; y: number; u: number }
type Face = { a: Point; b: Point; c: Point; face: number; det: number }

/** Orthographic +z view. Each visible triangle has a linear scalar
 * in screen space. Align the gradient with its screen differential. */
export function draw(
  canvas: HTMLCanvasElement,
  field: MeshField,
  limit: number,
  edge: readonly [number, number],
  wire: boolean,
) {
  const { mesh } = field
  const pick = drawTriangles(canvas, mesh.geometry(), field, limit, edge, wire)
  return (event: PointerEvent): MeshPoint | undefined => {
    const p = pick(event)
    if (p) return mesh.point(p.face, p.weights)
  }
}

export function drawTriangles(
  canvas: HTMLCanvasElement,
  { x, faces }: { x: Float64Array; faces: Uint32Array },
  field: { at(i: number): number },
  limit: number,
  edge: readonly [number, number] | undefined,
  wire: boolean,
) {
  const ctx = canvas.getContext('2d')!
  const size =
    (canvas.width =
    canvas.height =
      Math.round(canvas.clientWidth * Math.max(2, devicePixelRatio)))
  const scale = size / 2
  ctx.setTransform(scale, 0, 0, scale, scale, scale)
  const nodes = Array.from({ length: x.length / 3 }, (_, i) => ({
    x: x[3 * i]!,
    y: -x[3 * i + 1]!,
    u: field.at(i) / limit,
  }))
  const front: Face[] = []
  const grid = new Path2D()
  ctx.lineJoin = 'round'
  for (let i = 0; i < faces.length; i += 3) {
    const a = nodes[faces[i]!]!,
      b = nodes[faces[i + 1]!]!,
      c = nodes[faces[i + 2]!]!
    const dx = b.x - a.x,
      dy = b.y - a.y,
      ex = c.x - a.x,
      ey = c.y - a.y
    const det = dx * ey - dy * ex
    if (det >= -1e-13) continue
    front.push({ a, b, c, face: i / 3, det })
    const gx = ((b.u - a.u) * ey - (c.u - a.u) * dy) / det
    const gy = (dx * (c.u - a.u) - ex * (b.u - a.u)) / det
    const norm = gx * gx + gy * gy
    const tri = new Path2D()
    tri.moveTo(a.x, a.y)
    tri.lineTo(b.x, b.y)
    tri.lineTo(c.x, c.y)
    tri.closePath()
    grid.addPath(tri)
    if (norm > 1e-12) {
      const ramp = ctx.createLinearGradient(
        a.x - ((1 + a.u) * gx) / norm,
        a.y - ((1 + a.u) * gy) / norm,
        a.x + ((1 - a.u) * gx) / norm,
        a.y + ((1 - a.u) * gy) / norm,
      )
      palette.forEach((_, k) => ramp.addColorStop(k / 6, color(k / 3 - 1)))
      ctx.fillStyle = ramp
    } else ctx.fillStyle = color(a.u)
    ctx.strokeStyle = ctx.fillStyle
    ctx.lineWidth = 1.4 / scale
    ctx.stroke(tri)
    ctx.fill(tri)
  }
  if (wire) {
    ctx.lineWidth = 1.25 / scale
    ctx.strokeStyle = 'rgba(22,40,50,.30)'
    ctx.stroke(grid)
  }
  if (edge) {
    const a = nodes[edge[0]]!,
      b = nodes[edge[1]]!
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(a.x, a.y)
    ctx.lineTo(b.x, b.y)
    for (const [width, ink] of [
      [11, 'white'],
      [6, '#222738'],
    ] as const) {
      ctx.strokeStyle = ink
      ctx.lineWidth = width / scale
      ctx.stroke()
    }
  }

  return function pick(event: PointerEvent) {
    const box = canvas.getBoundingClientRect()
    const u = (2 * (event.clientX - box.left)) / box.width - 1
    const v = (2 * (event.clientY - box.top)) / box.height - 1
    for (const { a, b, c, face, det } of front) {
      const s = ((u - a.x) * (c.y - a.y) - (v - a.y) * (c.x - a.x)) / det
      const t = ((v - a.y) * (b.x - a.x) - (u - a.x) * (b.y - a.y)) / det
      if (s >= 0 && t >= 0 && 1 - s - t >= 0) return { face, weights: [1 - s - t, s, t] as const }
    }
  }
}
