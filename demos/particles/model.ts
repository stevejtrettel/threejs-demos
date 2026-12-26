export const shapes = ['Knot', 'Shell', 'Ball', 'Coil'] as const
export type Shape = (typeof shapes)[number]
export const counts = [1000, 10000, 50000, 100000, 250000, 500000, 1000000]
export const capacity = counts[counts.length - 1]!

// A point is (x,y,z,color coordinate). Generate only the requested prefix.
// Every prefix has the same distribution, including after changing shape.
export function sampler(shape: Shape, seed = 173) {
  let next = 0
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return (seed + 0.5) / 4294967296
  }
  return (data: Float32Array, count: number) => {
    if (count * 4 > data.length) throw new RangeError('Particle capacity exceeded')
    while (next < count) {
      const i = 4 * next++,
        t = 2 * Math.PI * random()
      if (shape === 'Shell' || shape === 'Ball') {
        const h = 2 * random() - 1,
          r = shape === 'Shell' ? 1 : Math.cbrt(random())
        const s = r * Math.sqrt(1 - h * h)
        data[i] = s * Math.cos(t)
        data[i + 1] = s * Math.sin(t)
        data[i + 2] = r * h
        data[i + 3] = 0.5 + 0.5 * h * r
      } else {
        // Gaussian cross sections in radial / vertical coordinates.
        const knot = shape === 'Knot',
          a = knot ? 2 * t : t,
          b = knot ? 3 * t : 11 * t
        const width = knot ? 0.048 : 0.031
        const radius = width * Math.sqrt(-2 * Math.log(random())),
          theta = 2 * Math.PI * random()
        const r = 0.665 + 0.265 * Math.cos(b) + radius * Math.cos(theta)
        data[i] = r * Math.cos(a)
        data[i + 1] = r * Math.sin(a)
        data[i + 2] = 0.265 * Math.sin(b) + radius * Math.sin(theta)
        data[i + 3] = 0.5 + 0.5 * Math.sin(b + 0.55)
      }
    }
  }
}

// Truncated unit-mass Gaussian with sigma = 2 bins.
const raw = Array.from({ length: 13 }, (_, i) => Math.exp(-((i - 6) ** 2) / 8))
const total = raw.reduce((a, b) => a + b)
export const weights = raw.map(x => x / total)
