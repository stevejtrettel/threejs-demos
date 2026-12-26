import { archive, fromChart, height, type Chart } from './map.ts'

export type Colors = [string, string, string]
export type Theme = { colors: Colors; dark: boolean }
export type Viewport = { zoom: number; dx: number; dy: number }
export type RasterRequest = Theme & {
  chart: Chart
  bin?: ArrayBuffer
  view?: Viewport
  revision: number
}

export function generate(
  data: ReturnType<typeof archive>,
  { colors, dark, chart, view }: RasterRequest,
) {
  const w = view ? 960 : chart === 'disk' ? 1024 : 600,
    h = view ? 960 : chart === 'disk' ? 1024 : Math.round(w * height * 2)
  const out = new Uint8ClampedArray(w * h * 4)
  const hues = [...colors, dark ? '#393c51' : '#c4c3bb'].map(hex =>
    [1, 3, 5].map(k => parseInt(hex.slice(k, k + 2), 16)),
  )
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      // Reproject from the survey at the zoomed pixel centers. Magnifying
      // a previously resampled image could point at a different body.
      const x = view?.zoom
        ? 0.5 +
          (((i + 0.5) * 1000) / w - 500 - view.dx) /
            ((chart === 'disk' ? 900 : 450 / height) * view.zoom)
        : (i + 0.5) / w
      const y = view?.zoom
        ? 0.5 + (500 - ((j + 0.5) * 1000) / h + view.dy) / (900 * view.zoom)
        : 1 - (j + 0.5) / h
      const p =
        chart === 'disk'
          ? fromChart(2 * x - 1, 2 * y - 1, chart)
          : fromChart(0.5 * x, height * y, chart)
      if (!p) continue
      const pick = data.read(p)
      if (!pick) continue
      // Early escapes light up the filaments. Keep the unknown class neutral.
      const light = pick.time === null ? 1 : 0.21 + 0.98 / (1 + (pick.time / 62) ** 1.55)
      const hue = hues[pick.body]!
      const at = (j * w + i) * 4
      for (let k = 0; k < 3; k++) {
        const channel = hue[k]!
        out[at + k] = dark ? channel * light : 255 - (255 - channel) * light
      }
      out[at + 3] = 255
    }
  return { out, w, h }
}
