// Unit square sampled at cell centers. Rows run from the top down.
export const n = 160,
  dt = 1 / 256,
  kappa = 0.0015,
  r = kappa * dt * n * n
export const stride = 8,
  iterations = 64
export const edges = ['Insulated', 'Cold', 'Periodic'] as const
export type Edge = (typeof edges)[number]
export const presets = ['Peaks', 'Rings', 'Edge', 'Mode'] as const
export type Preset = (typeof presets)[number]
export function initial(preset: Preset) {
  return Float32Array.from({ length: n * n }, (_, i) => {
    const x = ((i % n) + 0.5) / n,
      y = (Math.floor(i / n) + 0.5) / n
    const bell = (a: number, b: number, s: number) =>
      Math.exp(-((x - a) ** 2 + (y - b) ** 2) / (2 * s * s))
    switch (preset) {
      case 'Peaks':
        return Math.max(
          bell(0.32, 0.36, 0.115),
          0.89 * bell(0.66, 0.62, 0.137),
          0.72 * bell(0.72, 0.22, 0.074),
          0.61 * bell(0.22, 0.76, 0.073),
        )
      case 'Edge':
        return bell(0.045, 0.48, 0.125)
      case 'Rings':
        return Math.exp(-(((Math.hypot(x - 0.5, y - 0.5) - 0.287) / 0.054) ** 2))
      case 'Mode':
        return 0.5 + 0.5 * Math.cos(4 * Math.PI * x) * Math.cos(4 * Math.PI * y)
    }
  })
}

// Even extension enforces zero flux. Odd extension puts zero at the face
// halfway between the boundary cell and its ghost. At corners 1-6r >= 0.
export function diffuse(a: Float32Array, b: Float32Array, edge: Edge, rhs?: Float32Array) {
  for (let y = 0, i = 0; y < n; y++)
    for (let x = 0; x < n; x++, i++) {
      const u = a[i]!,
        ghost = edge === 'Cold' ? -u : u
      const l = x ? a[i - 1]! : edge === 'Periodic' ? a[i + n - 1]! : ghost
      const right = x < n - 1 ? a[i + 1]! : edge === 'Periodic' ? a[i - n + 1]! : ghost
      const up = y ? a[i - n]! : edge === 'Periodic' ? a[i + n * (n - 1)]! : ghost
      const down = y < n - 1 ? a[i + n]! : edge === 'Periodic' ? a[i - n * (n - 1)]! : ghost
      const sum = l + right + up + down
      b[i] = rhs ? (rhs[i]! + stride * r * sum) / (1 + 4 * stride * r) : u + r * (sum - 4 * u)
    }
}

export type Stroke = { x: number; y: number; radius: number; value: number }
export function paint(a: Float32Array, s: Stroke) {
  for (let i = 0; i < a.length; i++) {
    const dx = ((i % n) + 0.5) / n - s.x,
      dy = (Math.floor(i / n) + 0.5) / n - s.y
    const weight = Math.max(0, 1 - (dx * dx + dy * dy) / (s.radius * s.radius)) ** 2
    a[i] = a[i]! + weight * (s.value - a[i]!)
  }
}

// One backward Euler step. Hold the old field fixed as the right-hand side.
// At faces the ghost is evaluated on the last iterate as well.
export function backward(a: Float32Array, b: Float32Array, rhs: Float32Array, edge: Edge) {
  rhs.set(a)
  for (let j = 0; j < iterations; j += 2) {
    diffuse(a, b, edge, rhs)
    diffuse(b, a, edge, rhs)
  }
}
