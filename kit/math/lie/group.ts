/** What the five groups share. G is a group element and X an element of its Lie algebra. */
export interface Group<G, X> {
  readonly identity: G
  /** The product gh. As maps, h acts first. */
  mul(g: G, h: G): G
  inverse(g: G): G
  /** exp(tX), the one-parameter subgroup with velocity X. */
  exp(x: X, t?: number): G
  /** An X with exp(X) = g. Each group says which one, and where there is none. */
  log(g: G): X
  /** The adjoint action g X g⁻¹. */
  Ad(g: G, x: X): X
}

/** The path g exp(t log(g⁻¹h)), from g at t = 0 to h at t = 1. It is defined for all t. */
export function interpolate<G, X>(group: Group<G, X>, g: G, h: G): (t: number) => G {
  const velocity = group.log(group.mul(group.inverse(g), h))
  return t => group.mul(g, group.exp(velocity, t))
}
