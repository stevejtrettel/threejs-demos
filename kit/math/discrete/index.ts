export { squareGrid, reconstruct, bilinear, type GridField, type SquareGrid, type ScalarField } from './field.ts'
export { poisson, sineTransform, conjugateGradient, type PoissonOperator, type Perturbation, type Load } from './poisson.ts'

// Low-level borrowed-buffer operations for the Laplacian comparison.
export * as kernels from './kernels.ts'
export type { Grid as Stencil, Apply, Vector } from './grid.ts'

export { closedSurface, piecewiseLinear, backwardEulerHeat,
  type ClosedSurface, type FacePoint, type VertexField, type VertexLoad } from './surface.ts'
