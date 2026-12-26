/** Power absorbed by x″ + 2γx′ + x = cos ωt in its steady state. */
export function absorption(gamma: number, omega: number): number {
  return (gamma * omega ** 2) / ((1 - omega ** 2) ** 2 + 4 * gamma ** 2 * omega ** 2)
}

/** Its integral over all ω > 0, which should not depend on γ.
 * With ω = tan(φ/2) the integrand is smooth and periodic in φ, so equal steps converge very fast. */
export function totalAbsorption(gamma: number, steps = 4000): number {
  let sum = 0
  for (let k = 0; k < steps; k++) {
    const omega = Math.tan(((k + 0.5) * Math.PI) / steps / 2)
    sum += (absorption(gamma, omega) * (1 + omega ** 2)) / 2
  }
  return (sum * Math.PI) / steps
}
