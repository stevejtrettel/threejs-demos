// Independent pixel reference for the saved sphere. Interpolate both original
// fields at pixel centers before thresholding. No cut mesh or Canvas gradients.
const colors = [
  [26, 61, 108],
  [44, 138, 167],
  [140, 205, 201],
  [247, 244, 224],
  [249, 198, 126],
  [230, 107, 65],
  [160, 46, 44],
]

export function reference(data, size, cut, fieldName = 'difference', extent = 1) {
  const { x, faces } = data.mesh.geometry()
  const temperature = data.field('temperature'),
    values = data.field(fieldName)
  const limit = Math.max(...values.coefficients().map(Math.abs))
  const rgba = new Uint8ClampedArray(size * size * 4)
  const vertex = i => [
    ((1 + x[3 * i] / extent) * size) / 2,
    ((1 - x[3 * i + 1] / extent) * size) / 2,
  ]
  const edge = ([ax, ay], [bx, by], [px, py]) => (px - ax) * (by - ay) - (py - ay) * (bx - ax)
  for (let f = 0; f < faces.length; f += 3) {
    const [i, j, k] = faces.subarray(f, f + 3)
    const a = vertex(i),
      b = vertex(j),
      c = vertex(k)
    const area = edge(a, b, c)
    if (area <= 0) continue
    const left = Math.floor(Math.min(a[0], b[0], c[0])),
      right = Math.max(a[0], b[0], c[0])
    const top = Math.floor(Math.min(a[1], b[1], c[1])),
      bottom = Math.max(a[1], b[1], c[1])
    for (let y = top; y < bottom; y++)
      for (let col = left; col < right; col++) {
        const p = [col + 0.5, y + 0.5]
        const u = edge(b, c, p) / area,
          v = edge(c, a, p) / area,
          w = edge(a, b, p) / area
        if (Math.min(u, v, w) < -1e-10) continue
        const value = field => u * field.at(i) + v * field.at(j) + w * field.at(k)
        if (cut && value(temperature) > 0.01) continue
        const t = Math.max(0, Math.min(6, 3 + (3 * value(values)) / limit))
        const index = Math.min(5, Math.floor(t)),
          fraction = t - index
        const offset = 4 * (y * size + col)
        for (let channel = 0; channel < 3; channel++)
          rgba[offset + channel] =
            (1 - fraction) * colors[index][channel] + fraction * colors[index + 1][channel]
        rgba[offset + 3] = 255
      }
  }
  return rgba
}

export function compare(expected, actual, size) {
  if (expected.length !== size * size * 4 || actual.length !== expected.length)
    throw Error('Wrong image dimensions')
  const diff = new Uint8ClampedArray(expected.length)
  let interior = 0,
    coverage = 0,
    color = 0
  for (let row = 0; row < size; row++)
    for (let col = 0; col < size; col++) {
      const i = 4 * (row * size + col)
      // Ignore a two-pixel band on either side of the silhouette and cut rim.
      let boundary = false
      for (let y = Math.max(0, row - 2); y <= Math.min(size - 1, row + 2); y++)
        for (let x = Math.max(0, col - 2); x <= Math.min(size - 1, col + 2); x++)
          if (expected[4 * (y * size + x) + 3] !== expected[i + 3]) boundary = true
      if (boundary) continue
      if (expected[i + 3]) interior++
      if (Math.abs(actual[i + 3] - expected[i + 3]) > 16) {
        coverage++
        diff.set([206, 38, 72, 255], i)
      } else if (
        expected[i + 3] &&
        [0, 1, 2].some(c => Math.abs(expected[i + c] - actual[i + c]) > 10)
      ) {
        color++
        diff.set([27, 85, 215, 255], i)
      }
    }
  return {
    interior,
    coverage,
    color,
    diff,
    pass: interior > 0 && coverage <= 0.001 * interior && color <= 0.005 * interior,
  }
}
