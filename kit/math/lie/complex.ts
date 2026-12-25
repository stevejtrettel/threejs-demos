/** x + iy as [x, y]. */
export type Complex = readonly [re: number, im: number]

/** The point ∞ of the Riemann sphere. */
export const infinity: Complex = [Infinity, 0]

export const zero: Complex = [0, 0]
export const one: Complex = [1, 0]

export function isInfinite([x, y]: Complex): boolean {
  return Math.abs(x) === Infinity || Math.abs(y) === Infinity
}

export function add([a, b]: Complex, [x, y]: Complex): Complex {
  return [a + x, b + y]
}

export function sub([a, b]: Complex, [x, y]: Complex): Complex {
  return [a - x, b - y]
}

export function neg([x, y]: Complex): Complex {
  return [-x, -y]
}

export function scale(s: number, [x, y]: Complex): Complex {
  return [s * x, s * y]
}

export function mul([a, b]: Complex, [x, y]: Complex): Complex {
  return [a * x - b * y, a * y + b * x]
}

export function abs([x, y]: Complex): number {
  return Math.hypot(x, y)
}

/** w/z on the Riemann sphere, for w and z not both zero. */
export function divide(w: Complex, z: Complex): Complex {
  const size = abs(z)
  if (size === 0) return infinity
  // Normalizing z first avoids overflow in |z|².
  const [x, y] = mul(w, [z[0] / size, -z[1] / size])
  const quotient: Complex = [x / size, y / size]
  return isInfinite(quotient) ? infinity : quotient
}

/** The square root with nonnegative real part. It is exactly imaginary for a
 * negative real number and exactly real for a positive one. */
export function sqrt([x, y]: Complex): Complex {
  const large = Math.sqrt((Math.abs(x) + Math.hypot(x, y)) / 2)
  if (large === 0) return zero
  const small = Math.abs(y) / (2 * large)
  const [re, im] = x >= 0 ? [large, small] : [small, large]
  return [re, y < 0 ? -im : im]
}
