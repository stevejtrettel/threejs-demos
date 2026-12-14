// Descending coefficients. On each interval between consecutive critical
// points a polynomial is monotone. Check the endpoints for multiple roots.
export function roots(c: number[], radius: number): number[] {
  while (c.length && c[0] === 0) c = c.slice(1)
  if (c.length < 2) return []
  // Relative residuals cannot detect an approximate zero at the origin
  // when the whole polynomial has a factor x. Remove it exactly.
  if (c.at(-1) === 0) {
    while (c.at(-1) === 0) c = c.slice(0, -1)
    return [...roots(c, radius), 0].sort((a, b) => a - b)
  }
  if (c.length === 2) return [-c[1]! / c[0]!].filter((x) => Math.abs(x) <= radius)
  const d = c.slice(0, -1).map((z, i) => z * (c.length - 1 - i))
  const bounds = [-radius, ...roots(d, radius).filter((x) => Math.abs(x) < radius), radius]
  const evalAt = (x: number) => c.reduce((s, k) => s * x + k, 0)
  const zero = (x: number) =>
    Math.abs(evalAt(x)) <= 32 * Number.EPSILON * c.reduce((s, k) => s * Math.abs(x) + Math.abs(k), 0)
  const result: number[] = []
  for (let i = 0; i < bounds.length; i++) {
    let l = bounds[i]!
    if (zero(l)) {
      result.push(l)
      continue
    }
    if (i + 1 === bounds.length) break
    let r = bounds[i + 1]!
    if (zero(r) || Math.sign(evalAt(l)) === Math.sign(evalAt(r))) continue
    const sign = Math.sign(evalAt(l))
    for (let j = 0; j < 80; j++) {
      const m = (l + r) / 2
      if (m === l || m === r) break
      if (evalAt(m) === 0) {
        l = r = m
        break
      }
      if (Math.sign(evalAt(m)) === sign) l = m
      else r = m
    }
    result.push((l + r) / 2)
  }
  return result
}
