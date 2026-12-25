// Two roads to e^z, after World/worlds/complex/cExp and powerSeries.
import { complex, exp, type Complex } from 'kit/math/complex'

/** 1, 1 + z/N, (1 + z/N)², …, (1 + z/N)^N. */
export function products(z: Complex, N: number): Complex[] {
  const factor = z.div(N).add(1)
  const points = [complex(1)]
  for (let k = 0; k < N; k++) points.push(points[k]!.mul(factor))
  return points
}

/** 0, 1, 1 + z, 1 + z + z²/2!, …, up to the term z^N/N!. */
export function partialSums(z: Complex, N: number): Complex[] {
  let term = complex(1)
  const points = [complex(0), term]
  for (let k = 1; k <= N; k++) {
    term = term.mul(z).div(k)
    points.push(points[k]!.add(term))
  }
  return points
}

/** How far the last product and the last sum are from e^z, for one N. */
export function errors(z: Complex, N: number) {
  const target = exp(z)
  return {
    product: products(z, N).at(-1)!.sub(target).abs(),
    sum: partialSums(z, N).at(-1)!.sub(target).abs(),
  }
}
