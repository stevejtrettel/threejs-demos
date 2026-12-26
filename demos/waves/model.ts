export const pad = 32,
  viewWidth = 320,
  viewHeight = 240
export const width = viewWidth + 2 * pad,
  height = viewHeight + 2 * pad,
  wall = 108 + pad,
  courant = 0.65,
  hz = 180
export const scenes = ['Double', 'Single', 'Pulse'] as const
export type Scene = (typeof scenes)[number]
export type Settings = { scene: Scene; gap: number; slit: number; absorbing: boolean }
export const defaults: Settings = { scene: 'Double', gap: 56, slit: 14, absorbing: true }

// Open flag, sigma_x dt, sigma_y dt, and source envelope. The slit wall
// continues across the halo so that waves cannot go around its ends.
export function plate({ scene, gap, slit, absorbing }: Settings) {
  const data = new Float32Array(width * height * 4)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = 4 * (x + width * y),
        dx = Math.min(x, width - 1 - x),
        dy = Math.min(y, height - 1 - y)
      const offset = Math.abs(y - (height - 1) / 2)
      const distance = scene === 'Double' ? Math.abs(offset - gap / 2) : offset
      const blocked = scene !== 'Pulse' && Math.abs(x - wall) <= 2 && distance > slit / 2
      data[i] = Number(Math.min(dx, dy) > (absorbing ? 0 : pad) && !blocked)
      data[i + 1] = absorbing ? 0.65 * Math.max(0, 1 - dx / pad) ** 3 : 0
      data[i + 2] = absorbing ? 0.65 * Math.max(0, 1 - dy / pad) ** 3 : 0
      data[i + 3] =
        scene !== 'Pulse' && x === 44 + pad ? Math.min(1, Math.max(0, (dy - pad) / 42)) ** 2 : 0
    }
  return data
}
// Smooth start and wavelength-dependent forcing for a line radiator.
export function drive(tick: number, wavelength: number) {
  const phase = (2 * Math.PI * courant) / wavelength
  return 0.8 * courant * phase * Math.sin(tick * phase) * Math.min(1, tick / 48)
}

// Two auxiliary fluxes on the east and south faces. For a face with
// normal damping s and tangential damping t, integrate q' + s q = (t-s) grad u
// by trapezoidal rule. Store q minus the current half contribution.
export function step(
  a: Float32Array,
  b: Float32Array,
  mask: Float32Array,
  force: number,
  nine: boolean,
  m: Float32Array,
  out: Float32Array,
) {
  const s = width * 4
  for (let y = 1; y < height - 1; y++)
    for (let x = 1, i = y * s + 4; x < width - 1; x++, i += 4) {
      const u = a[i]!,
        sx = mask[i + 1]!,
        sy = mask[i + 2]!,
        g = 0.5 * (sx + sy)
      const cross = a[i - 4]! + a[i + 4]! + a[i - s]! + a[i + s]!
      let lap = nine
        ? 0.5 * cross +
          0.25 * (a[i - s - 4]! + a[i - s + 4]! + a[i + s - 4]! + a[i + s + 4]!) -
          3 * u
        : cross - 4 * u
      if (x <= pad || x >= width - pad - 1 || y <= pad || y >= height - pad - 1) {
        const j = i / 2
        const e = 0.5 * (sx + mask[i + 5]!),
          w = 0.5 * (sx + mask[i - 3]!)
        const south = 0.5 * (sy + mask[i + s + 2]!),
          north = 0.5 * (sy + mask[i - s + 2]!)
        const qe = x === width - 2 ? 0 : m[j]! + ((sy - e) / (2 + e)) * (a[i + 4]! - u)
        const qs = y === height - 2 ? 0 : m[j + 1]! + ((sx - south) / (2 + south)) * (a[i + s]! - u)
        const qw = x === 1 ? 0 : m[j - 2]! + ((sy - w) / (2 + w)) * (u - a[i - 4]!)
        const qn =
          y === 1 ? 0 : m[j + 1 - 2 * width]! + ((sx - north) / (2 + north)) * (u - a[i - s]!)
        out[j] = (4 / (2 + e)) * qe - m[j]!
        out[j + 1] = (4 / (2 + south)) * qs - m[j + 1]!
        lap += qe - qw + qs - qn
      }
      const next =
        (mask[i]! *
          ((2 - sx * sy) * u -
            (1 - g) * a[i + 1]! +
            courant * courant * lap +
            force * mask[i + 3]!)) /
        (1 + g)
      b[i] = next
      b[i + 1] = u
      b[i + 2] = a[i + 2]! + 0.016 * (next * next - a[i + 2]!)
    }
}
// Changing the wall type invalidates the exterior history, not the waves
// already travelling inside the visible box.
export function clearExterior(a: Float32Array, m: Float32Array) {
  m.fill(0)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      if (Math.min(x, y, width - 1 - x, height - 1 - y) > pad) continue
      const i = 4 * (y * width + x)
      a.fill(0, i, i + 4)
    }
}

export function pulse(a: Float32Array, mask: Float32Array, x: number, y: number) {
  for (let j = 0; j < height; j++)
    for (let k = 0; k < width; k++) {
      const i = 4 * (j * width + k)
      const bump = mask[i]! * Math.exp(-((k - x) ** 2 + (j - y) ** 2) / 54)
      a[i] = a[i]! + bump
      a[i + 1] = a[i + 1]! + bump
    }
}
