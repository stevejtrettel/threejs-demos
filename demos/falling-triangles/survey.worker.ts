import { simulate } from './compute.ts'
import { cell, level, side, outside, pending } from './survey.ts'
import type { Point } from './map.ts'

self.onmessage = ({ data }: MessageEvent<Point>) => {
  const codes = new Uint8Array(side * side).fill(pending)
  let count = 0,
    last = 0
  for (const step of [4, 2, 1]) {
    for (const { i } of level(codes, step)) {
      const p = cell(data, i % side, Math.floor(i / side))
      codes[i] = p.u * p.u + p.v * p.v >= 1 ? outside : simulate(p, false).body
      count++
      if (performance.now() - last > 100) {
        postMessage({ codes, count })
        last = performance.now()
      }
    }
  }
  postMessage({ codes, count })
}
