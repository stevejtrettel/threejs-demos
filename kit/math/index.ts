export { complete, failed, requireComplete, type Outcome } from './results.ts'
export { interval, chart, EvaluationError } from './domain.ts'
export type { Pair, Triple, Range, Interval, Chart, Problem } from './domain.ts'
export {
  add,
  coordinates,
  cross,
  distance,
  dot,
  norm,
  normalize,
  scale,
  sub,
  type Point,
  type PointLike,
} from './points.ts'
export { curve, chartCurve, surface, patch, lift } from './maps.ts'
export type { Path, Curve, Patch, Surface } from './maps.ts'
export { atUnitSpeed, circle, revolve, through } from './curves.ts'
export { root } from './root.ts'
export { grid, sample, sampleInto } from './sampling.ts'
export type { GridPlan, Samples } from './sampling.ts'
export { refine } from './refine.ts'
export type { RefinementOptions } from './refine.ts'
export { Dop853, type Dop853Options } from './integrate/dop853.ts'
export type { OdeSystem, Stepper, StepStats, StepStatus } from './integrate/types.ts'
export {
  integrate,
  record,
  type Solution,
  type StopReason,
  type IntegrateOptions,
  type Recording,
} from './integrate/integrate.ts'
export type { Trajectory, RecordedStep, RecordingStepper } from './integrate/trajectory.ts'
export type { OdeEvent, Crossing } from './integrate/events.ts'
export {
  surfaceGeometry,
  graphFrame,
  components,
  type SurfaceJet,
  type SurfaceFrame,
  type FrameField,
} from './surface-geometry.ts'
export type { GeometryAccuracy } from './frame-field.ts'
export { arcLength, parallelGuide, transportAlong, type GuidePoint } from './transport.ts'
export { geodesic, type RayOptions } from './geodesics.ts'
export { chartPath, metric, inducedMetric, type ChartPath, type Metric } from './metric.ts'
export type { InnerProduct } from './inner-product.ts'
export { vector, Vector, type VectorInput } from './linear/vector.ts'
export { matrix, Matrix } from './linear/matrix.ts'
export { lu, type LU } from './linear/lu.ts'
export {
  newton,
  correctLevelSet,
  type NewtonOptions,
  type LevelSetOptions,
} from './linear/newton.ts'
export { nonlinearLeastSquares, type FitOptions } from './linear/fit.ts'
export { qr, type QR, type RankOptions } from './linear/qr.ts'
export { svd, type SVD, type SVDOptions } from './linear/svd.ts'
export { partition, samplePoint, riemannSum, type SampleRule } from './riemann-sum.ts'
