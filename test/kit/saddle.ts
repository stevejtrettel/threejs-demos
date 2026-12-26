import { surface, curve, lift, grid, sample } from 'kit/math'

export const X = surface([-2, 2], [-1, 1], (u, v) => [u, v, u * v])
const diagonal = curve([-1, 1], t => [t, t])
export const path = lift(X, diagonal)

export const point = path.evaluate(0.5)
export const data = sample(X, grid(X.domain, { samples: [3, 2] }))
