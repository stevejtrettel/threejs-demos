import { Dop853, integrate } from 'kit/math'

const oscillator = new Dop853(
  {
    dimension: 2,
    rhs(_t, y, out) {
      out[0] = y[1]!
      out[1] = -y[0]!
    },
  },
  { rtol: 1e-12, atol: 1e-12 },
)

export const run = integrate(oscillator, [1, 0], {
  from: 0,
  to: 2 * Math.PI,
  sampleAt: [0, 1, 2, 3, 4, 5, 6],
  events: [
    {
      name: 'axis',
      g: (_t, y) => y[0]!,
      slope: (_t, y) => y[1]!,
    },
  ],
})
