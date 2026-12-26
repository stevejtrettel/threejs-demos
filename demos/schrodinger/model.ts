// ħ = m = 1. Periodic square, with an optional complex absorbing potential.
export const n = 256,
  count = n * n,
  dx = 0.5,
  dt = 0.1,
  wall = -8
export const scenes = ['Slits', 'Tunnel', 'Free'] as const
export type Scene = (typeof scenes)[number]
export type Settings = { scene: Scene; k: number; gap: number; height: number; absorbing: boolean }
export const defaults: Settings = { scene: 'Slits', k: 1.2, gap: 16, height: 1, absorbing: true }
export const coord = (i: number) => (i - (n - 1) / 2) * dx

// Manolopoulos profile as in claudeslop/quantum/src/physics/cap.ts.
// The pole lies half a cell beyond the last sample.
function absorber(x: number) {
  const c = 2.62206,
    width = 12,
    z = (c * (Math.abs(x) - (n * dx) / 2 + width)) / width
  if (z <= 0) return 0
  const a = 1 - 16 / c ** 3,
    b = (1 - 17 / c ** 3) / (c * c)
  return 0.5 * (c / (0.4 * width)) ** 2 * (a * z - b * z ** 3 + 4 / (c - z) ** 2 - 4 / (c + z) ** 2)
}
export function prepare(s: Settings) {
  const psi = new Float32Array(2 * count),
    kick = new Float32Array(2 * count),
    potential = new Float32Array(count)
  const sx = s.scene === 'Free' ? 3.5 : 6,
    sy = s.scene === 'Slits' ? 13 : sx
  let norm = 0
  for (let i = 0; i < count; i++) {
    const x = coord(i % n),
      y = coord(Math.floor(i / n)),
      d = Math.abs(x - wall)
    const amp = Math.exp(-0.25 * (((x + 30) / sx) ** 2 + (y / sy) ** 2))
    psi[2 * i] = amp * Math.cos(x * s.k)
    psi[2 * i + 1] = amp * Math.sin(x * s.k)
    norm += amp * amp * dx * dx
    const slit = Math.abs(Math.abs(y) - s.gap / 2)
    const v =
      s.scene === 'Free'
        ? 0
        : s.scene === 'Tunnel'
          ? d < 0.5
            ? s.height
            : 0
          : 2.4 * (1 + Math.tanh(Math.min(1.3 - d, slit - 2.5) / 0.47))
    potential[i] = v
    const damping = s.absorbing ? Math.exp((-dt * (absorber(x) + absorber(y))) / 2) : 1
    kick[2 * i] = damping * Math.cos((-v * dt) / 2)
    kick[2 * i + 1] = damping * Math.sin((-v * dt) / 2)
  }
  for (let j = 0; j < psi.length; j++) psi[j] = psi[j]! / Math.sqrt(norm)
  return { psi, kick, potential, sx, sy, peak: 1 / (2 * Math.PI * sx * sy) }
}

// Symmetric even/odd bond splitting of the five-point kinetic Hamiltonian.
// Each two-site solve preserves the sum and rotates the difference by -t.
export const bonds = [
  [1, 0, dt / 2],
  [1, 1, dt],
  [1, 0, dt / 2],
  [n, 0, dt / 2],
  [n, 1, dt],
  [n, 0, dt / 2],
] as const
function rotate(psi: Float32Array, kick: Float32Array) {
  for (let j = 0; j < psi.length; j += 2) {
    const r = psi[j]!,
      i = psi[j + 1]!,
      c = kick[j]!,
      s = kick[j + 1]!
    psi[j] = c * r - s * i
    psi[j + 1] = s * r + c * i
  }
}
export function step(psi: Float32Array, kick: Float32Array) {
  rotate(psi, kick)
  for (const [stride, odd, t] of bonds) {
    const c = 0.5 * (Math.cos(t / (dx * dx)) - 1),
      s = -0.5 * Math.sin(t / (dx * dx))
    for (let line = 0; line < n; line++) {
      const base = line * (stride === 1 ? n : 1)
      for (let j = odd; j < n; j += 2) {
        const a = 2 * (base + j * stride),
          b = 2 * (base + ((j + 1) % n) * stride)
        const x = psi[a]! - psi[b]!,
          y = psi[a + 1]! - psi[b + 1]!
        const dr = c * x - s * y,
          di = s * x + c * y
        psi[a] = psi[a]! + dr
        psi[a + 1] = psi[a + 1]! + di
        psi[b] = psi[b]! - dr
        psi[b + 1] = psi[b + 1]! - di
      }
    }
  }
  rotate(psi, kick)
}

// A passive screen records exposure (time-integrated density), not flux.
export const screen = 176
export function expose(psi: Float32Array, trace: Float32Array) {
  for (let y = 0; y < n; y++) {
    const i = 2 * (y * n + screen)
    trace[y] = trace[y]! + dt * (psi[i]! ** 2 + psi[i + 1]! ** 2)
  }
}
