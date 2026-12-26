import { Dop853 } from './integrate/dop853.ts'
import type { OdeSystem } from './integrate/types.ts'
import type { FrameField, SurfaceFrame } from './surface-geometry.ts'

// What the integrations along a surface have in common. Each asks the metric
// only for what it uses: lengths for the factor, turning for the connection.

export type Field<T> = (u: number, v: number) => T
export type Factor = Pick<SurfaceFrame, 'A' | 'B' | 'C'>
export type FrameConnection = Omit<SurfaceFrame, 'K'>

export interface GeometryAccuracy {
  tolerance?: number
  maxStep?: number
}

export function solver(
  system: OdeSystem,
  { tolerance = 1e-10, maxStep = Infinity }: GeometryAccuracy,
) {
  return new Dop853(system, { atol: tolerance, rtol: tolerance, hmax: maxStep })
}

export function checkedFactor<T extends Factor>(field: Field<T>, u: number, v: number) {
  const g = field(u, v)
  const { A, B, C } = g
  if (!(A > 0 && C > 0 && Number.isFinite(A) && Number.isFinite(B) && Number.isFinite(C)))
    throw invalidFrame(u, v)
  return g
}

export function checkedConnection<T extends FrameConnection>(
  field: Field<T>,
  u: number,
  v: number,
) {
  const g = checkedFactor(field, u, v)
  if (!Number.isFinite(g.omegaU) || !Number.isFinite(g.omegaV)) throw invalidFrame(u, v)
  return g
}

export function checkedFrame(field: FrameField, u: number, v: number) {
  const g = checkedConnection(field, u, v)
  if (!Number.isFinite(g.K)) throw invalidFrame(u, v)
  return g
}

function invalidFrame(u: number, v: number) {
  return new RangeError(`Invalid surface frame at (${u}, ${v})`)
}
