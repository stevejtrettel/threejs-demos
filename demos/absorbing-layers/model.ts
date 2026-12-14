// One transverse Fourier component of p_t = -div v, v_t = -grad p.
// p and vx multiply cos(ky y), vy multiplies sin(ky y).
export const edge = 300,
  probe = 244,
  dt = 0.6
const pad = 1050,
  k = 0.32,
  center = 108
export type Method = 'Wall' | 'Sponge' | 'PML' | 'Reference'
export function experiment(angle: number, width: number, strength: number, power = 3) {
  const theta = (angle * Math.PI) / 180,
    c = Math.cos(theta),
    s = Math.sin(theta)
  const ky = k * s,
    kx = k * c,
    frames = Math.ceil((2 * (edge + width) - center - probe + 180) / (c * dt))
  const end = edge + width
  function run(method: Method) {
    const size = pad + end + (method === 'Reference' ? pad : 0)
    const array = () => new Float64Array(size)
    const p = array(),
      px = array(),
      py = array(),
      vx = array(),
      vy = array()
    const ap = array(),
      bp = array(),
      ax = array(),
      bx = array()
    const packet = (x: number) => Math.exp(-0.5 * (x / 33) ** 2) * Math.cos(kx * x)
    const profile = (x: number) => strength * (Math.max(0, x - edge) / width) ** power
    for (let i = 0; i < size; i++) {
      const x = i - pad,
        z = x - center
      p[i] = packet(z)
      px[i] = c * c * p[i]!
      py[i] = s * s * p[i]!
      vx[i] = c * packet(z + 0.5 + (c * dt) / 2)
      vy[i] = -s * Math.exp(-0.5 * (z / 33) ** 2) * Math.sin(kx * z + (k * dt) / 2)
      // Trapezoidal damping at centers and half-faces.
      const a = method === 'Sponge' ? 2 * profile(x) : method === 'PML' ? profile(x) : 0
      const b = method === 'PML' ? profile(x + 0.5) : 0
      bp[i] = dt / (1 + 0.5 * dt * a)
      ap[i] = 1 - a * bp[i]!
      bx[i] = dt / (1 + 0.5 * dt * b)
      ax[i] = 1 - b * bx[i]!
    }
    const trace = new Float64Array(frames),
      snapshots = new Float32Array(end * frames)
    for (let j = 0; j < frames; j++) {
      trace[j] = p[pad + probe]!
      snapshots.set(p.subarray(pad, pad + end), j * end)
      for (let i = 0; i < size - 1; i++) {
        vx[i] = ax[i]! * vx[i]! - bx[i]! * (p[i + 1]! - p[i]!)
        vy[i] = vy[i]! + dt * ky * p[i]!
      }
      for (let i = 1; i < size - 1; i++) {
        const dx = vx[i]! - vx[i - 1]!
        if (method === 'PML') {
          px[i] = ap[i]! * px[i]! - bp[i]! * dx
          py[i] = py[i]! - dt * ky * vy[i]!
          p[i] = px[i]! + py[i]!
        } else p[i] = ap[i]! * p[i]! - bp[i]! * (dx + ky * vy[i]!)
      }
      p[size - 1] = 0
    }
    return { trace, snapshots }
  }
  const ref = run('Reference').trace
  const incident = ref.reduce((a, x) => Math.max(a, Math.abs(x)), 0)
  const results = (['Wall', 'Sponge', 'PML'] as const).map((method) => {
    const { trace, snapshots } = run(method)
    const echo = trace.map((x, i) => (x - ref[i]!) / incident)
    const peak = echo.reduce((a, x) => Math.max(a, Math.abs(x)), 0)
    return { method, echo, peak, snapshots }
  })
  return { frames, results, end, ky, dt }
}
