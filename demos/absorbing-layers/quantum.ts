import { edge, probe } from './model.ts'

// Crank–Nicolson for H = -Δ/2 - i W. Solve for the midpoint
// (I + i dt H/2) m = ψ, then reflect ψ through m.
export function packet(angle: number, width: number, strength: number, power: number) {
  const end = edge + width,
    dt = 1.5,
    pad = 260,
    momentum = 0.6 * Math.cos((angle * Math.PI) / 180)
  const frames = Math.ceil((2 * end - 108 - probe + 180) / (Math.sin(momentum) * dt))
  function run(method: string) {
    const N = pad + end + (method === 'Reference' ? 800 : 0)
    const array = () => new Float64Array(N)
    const re = array(),
      im = array(),
      mr = array(),
      mi = array(),
      dr = array(),
      di = array()
    const coupling = dt / 4
    for (let i = 1; i < N - 1; i++) {
      const z = i - pad - 108,
        x = Math.max(0, (i - pad - edge) / width)
      const w =
        method === 'Ramp CAP'
          ? strength * x ** power
          : method === 'Step CAP' && x > 0
            ? strength
            : 0
      re[i] = Math.exp(-0.5 * (z / 33) ** 2) * Math.cos(momentum * z)
      im[i] = Math.exp(-0.5 * (z / 33) ** 2) * Math.sin(momentum * z)
      // Reciprocal complex pivots. Off-diagonal is -i dt/4.
      const a = 1 + (dt * w) / 2 + coupling ** 2 * dr[i - 1]!,
        b = dt / 2 + coupling ** 2 * di[i - 1]!
      dr[i] = a / (a * a + b * b)
      di[i] = -b / (a * a + b * b)
    }
    const snapshots = new Float32Array(frames * end),
      trace = new Float64Array(frames),
      imag = trace.slice()
    for (let j = 0; j < frames; j++) {
      snapshots.set(re.subarray(pad, pad + end), j * end)
      trace[j] = re[pad + probe]!
      imag[j] = im[pad + probe]!
      for (let i = 1; i < N - 1; i++) {
        const a = re[i]! - coupling * mi[i - 1]!,
          b = im[i]! + coupling * mr[i - 1]!
        mr[i] = a * dr[i]! - b * di[i]!
        mi[i] = a * di[i]! + b * dr[i]!
      }
      for (let i = N - 2; i > 0; i--) {
        mr[i] = mr[i]! - coupling * (dr[i]! * mi[i + 1]! + di[i]! * mr[i + 1]!)
        mi[i] = mi[i]! + coupling * (dr[i]! * mr[i + 1]! - di[i]! * mi[i + 1]!)
        re[i] = 2 * mr[i]! - re[i]!
        im[i] = 2 * mi[i]! - im[i]!
      }
    }
    return { snapshots, trace, imag }
  }
  const ref = run('Reference')
  const peak = (a: Float64Array) => a.reduce((s, x) => Math.max(s, x), 0)
  const incident = peak(ref.trace.map((x, i) => Math.hypot(x, ref.imag[i]!)))
  const results = ['Wall', 'Step CAP', 'Ramp CAP'].map(method => {
    const { snapshots, trace, imag } = run(method)
    const echo = trace.map(
      (x, i) => Math.hypot(x - ref.trace[i]!, imag[i]! - ref.imag[i]!) / incident,
    )
    return { snapshots, method, echo, peak: peak(echo) }
  })
  return { results, frames, end, dt }
}
