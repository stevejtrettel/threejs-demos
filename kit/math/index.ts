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
export { grid, sample, sampleInto } from './sampling.ts'
export type { GridPlan, Samples } from './sampling.ts'
export { hopfCircle } from './hopf.ts'
export { refine } from './refine.ts'
export type { RefinementOptions } from './refine.ts'
export { mpLightCone } from './light-cone.ts'
export type { MPHole, ConeOptions, LightCone } from './light-cone.ts'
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
export { planarThreeBody, type PlanarThreeBody } from './three-body.ts'
export { RegularizedStepper, type RegularizedStepperOptions } from './regularize/switching.ts'
export {
  shapeDisk,
  thirdVertex,
  equalMassGravity,
  freeFallStart,
  longestSide,
  escapeCandidate,
} from './free-fall.ts'
export {
  surfaceGeometry,
  graphFrame,
  components,
  type SurfaceJet,
  type SurfaceFrame,
  type FrameField,
} from './surface-geometry.ts'
export {
  arcLength,
  parallelGuide,
  transportAlong,
  geodesic,
  type GuidePoint,
  type GeometryAccuracy,
  type RayOptions,
} from './geodesics.ts'
export { hopfTorus, type SphereLoop } from './hopf-torus.ts'
export {
  coordinateView,
  coordinateMap,
  type Axis,
  type CoordinateShape,
} from './coordinate-view.ts'
export { chartPath, metric, inducedMetric, type ChartPath, type Metric } from './metric.ts'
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
