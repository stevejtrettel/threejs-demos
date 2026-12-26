// The inner circle is the inverse image of |w|=q under w=(z-a)/(1-az).
export const q = 0.36,
  epsilon = 0.0005,
  maxSteps = 128
export function annulus(a: number) {
  const d = 1 - (a * q) ** 2
  return { a, c: (a * (1 - q * q)) / d, r: (q * (1 - a * a)) / d }
}
export type Region = ReturnType<typeof annulus>
export function exact({ a }: Region, x: number, y: number) {
  return Math.log(Math.hypot(x - a, y) / Math.hypot(1 - a * x, a * y)) / Math.log(q)
}
export type Circle = { x: number; y: number; r: number }
export function walk(domain: Region, x: number, y: number, random: () => number, trace?: Circle[]) {
  for (let j = 0; ; j++) {
    const outer = 1 - Math.hypot(x, y),
      inner = Math.hypot(x - domain.c, y) - domain.r
    const r = Math.min(outer, inner)
    trace?.push({ x, y, r: Math.max(0, r) })
    if (r <= epsilon || j === maxSteps) return Number(inner < outer)
    const theta = 2 * Math.PI * random()
    x += r * Math.cos(theta)
    y += r * Math.sin(theta)
  }
}
