// Orthographic silhouettes and level sets in world coordinates. Keep the
// equations independent of the sampled geometry and camera transforms.
const sheet = [17, 106, 130, 255],
  rim = [240, 87, 34, 255],
  level = [255, 254, 231, 255]
const rings = [0.75, 0.5, 0.3].map(k => Math.sqrt(1 / Math.sqrt(k) - 1))

function image(size, extent, paint) {
  const pixels = new Uint8ClampedArray(size * size * 4)
  for (let row = 0; row < size; row++)
    for (let col = 0; col < size; col++) {
      const x = extent * ((2 * col + 1) / size - 1),
        y = extent * (1 - (2 * row + 1) / size)
      const color = paint(x, y)
      if (color) pixels.set(color, 4 * (row * size + col))
    }
  return pixels
}

export function catenoid(size, side) {
  return image(size, 2.7, (x, y) => {
    if (side) return Math.abs(y) <= 1.5 && Math.abs(x) <= Math.cosh(y) && sheet
    const r = Math.hypot(x, y)
    return r >= 1 && r <= Math.cosh(1.5) && sheet
  })
}

export function saddle(size, radius) {
  return image(size, 1.25, (x, y) => {
    const r = Math.hypot(x, y)
    const f = x * x + y * y + x * x * y * y - radius * radius
    // Approximate each tube locally by a cylinder along its tangent.
    // d is signed distance along the projected unit normal. The tube
    // center is on z=xy, and slope is dz per projected tangent length.
    function depth(d, nx, ny, width) {
      if (Math.abs(d) > width) return -Infinity
      const u = x - d * nx,
        v = y - d * ny
      const slope = u * nx - v * ny
      return u * v + Math.sqrt((width * width - d * d) * (1 + slope * slope))
    }
    const gx = x * (1 + y * y),
      gy = y * (1 + x * x),
      norm = Math.hypot(gx, gy)
    const orange = depth(f / (2 * norm), gx / norm, gy / norm, 0.016)
    const base = f <= 0 ? x * y : -Infinity
    for (const t of rings) {
      if (Math.abs(r - t) > 0.014) continue
      const u = (x * t) / r,
        v = (y * t) / r
      if (t * t + u * u * v * v > radius * radius) continue
      if (depth(r - t, x / r, y / r, 0.014) > Math.max(base, orange)) return level
    }
    if (orange > base) return rim
    if (f > 0) return
    return sheet
  })
}

// Compare flat, single-sample renders in both directions. A thin missing
// contour must fail even when it occupies very little of the whole image.
export function shapes(expected, actual, size) {
  if (expected.length !== 4 * size * size || actual.length !== expected.length)
    throw Error('Wrong image dimensions')
  const diff = new Uint8ClampedArray(expected.length)
  let missing = 0,
    extra = 0
  function matches(a, i, b, j) {
    for (let c = 0; c < 4; c++) if (Math.abs(a[i + c] - b[j + c]) > 4) return false
    return true
  }
  function nearby(a, b, i, x, y) {
    for (let row = Math.max(0, y - 1); row <= Math.min(size - 1, y + 1); row++)
      for (let col = Math.max(0, x - 1); col <= Math.min(size - 1, x + 1); col++)
        if (matches(a, i, b, 4 * (row * size + col))) return true
    return false
  }
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = 4 * (y * size + x)
      if (matches(expected, i, actual, i)) continue
      if (!nearby(expected, actual, i, x, y)) {
        missing++
        diff.set([206, 38, 72, 255], i)
      }
      if (!nearby(actual, expected, i, x, y)) {
        extra++
        diff.set([27, 85, 215, 255], i)
      }
    }
  return { missing, extra, diff, pass: missing + extra <= 8 }
}
