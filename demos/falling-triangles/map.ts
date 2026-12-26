import type { Pair } from 'kit/math'
import { shapeDisk, thirdVertex } from './free-fall.ts'

export type Chart = 'disk' | 'triangle'
export type Point = { u: number; v: number }
export type Pick = Point & { body: number; time: number | null }
export const height = Math.sqrt(3) / 2
export const angles = [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3].map(
  t => [Math.cos(t), Math.sin(t)] as const,
)

export function fromChart(x: number, y: number, chart: Chart): Point | null {
  if (chart === 'disk') return x * x + y * y < 1 ? { u: x, v: y } : null
  if (x < 0 || y < 0 || (x + 0.5) ** 2 + y * y > 1) return null
  const [u, v] = shapeDisk(x, y)
  return { u, v }
}
export function toChart(p: Point, chart: Chart): Pair {
  return chart === 'disk' ? [p.u, p.v] : thirdVertex(p.u, p.v)
}

// The archive stores one 60° sector. A 120° rotation cycles the body
// names. Reflection across the horizontal axis swaps the first two.
export function fold({ u, v }: Point) {
  const j = (Math.round((Math.atan2(v, u) * 1.5) / Math.PI) + 3) % 3
  const [c, s] = angles[j]!
  const b = c * v - s * u
  return { u: c * u + s * v, v: -Math.abs(b), j, mirror: b > 0 }
}
export function archive(buffer: ArrayBuffer) {
  const w = 511,
    h = 444,
    n = w * h
  if (buffer.byteLength !== 3 * n) throw new Error('Unexpected escape survey size')
  const codes = new Uint8Array(buffer, 0, n),
    times = new DataView(buffer, n)
  function read(p: Point): Pick | null {
    const { u, v, j, mirror } = fold(p)
    const x = u * 512 - 1,
      y = -v * 512 - 1
    let a = Math.round(x),
      b = Math.round(y)
    const valid = (i: number, k: number) =>
      i >= 0 && k >= 0 && i < w && k < h && codes[k * w + i] !== 255
    // Snap the boundary to a surveyed point, never search by outcome.
    if (!valid(a, b)) {
      let best = Infinity
      for (let l = Math.floor(y) - 2; l <= y + 3; l++)
        for (let k = Math.floor(x) - 2; k <= x + 3; k++) {
          const d = (x - k) ** 2 + (y - l) ** 2
          if (d < best && valid(k, l)) {
            best = d
            a = k
            b = l
          }
        }
      if (best === Infinity) return null
    }
    const i = b * w + a,
      code = codes[i]!
    const body = code === 3 ? 3 : ((mirror && code < 2 ? 1 - code : code) + j) % 3
    const time =
      body === 3 ? null : Math.exp((times.getUint16(i * 2, true) / 65535) * Math.log(1e5))
    const [c, s] = angles[j]!,
      U = (a + 1) / 512,
      V = ((mirror ? 1 : -1) * (b + 1)) / 512
    return { u: c * U - s * V, v: s * U + c * V, body, time }
  }
  return { read, codes }
}
