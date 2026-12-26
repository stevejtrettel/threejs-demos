// Portable, finite-dimensional real maps. The emitter returns ES module text
// for build-time use. Evaluation and all transformations work without eval.
export {
  real,
  space,
  formula,
  scalar,
  apply,
  stack,
  action,
  differential,
  valueAndGradient,
  jacobian,
  hessianAction,
  type Space,
  type Expr,
  type Formula,
} from './formula.ts'
export { compile, compileLinearization, emit, type Kernel } from './execute.ts'
export {
  compose,
  numerical,
  evaluate,
  linearize,
  type Differential,
  type Local,
  type NumericalMap,
  type MathMap,
} from './maps.ts'
export { taylor } from './taylor.ts'
export { makeJet, type Jet } from './jet.ts'
export { jet, series, pushJet } from './push-jet.ts'
export { composeJets } from './compose-jets.ts'
export { elementEnergy, elementSum, emitElementSum } from './element-sum.ts'
export { surfaceFromFormula, type FormulaSurface } from './surface.ts'
export { partial } from './partial.ts'
export { chartPathFromFormula, metricFromFormula } from './geometry.ts'
export { systemFromFormula } from './system.ts'
export { flow, type FlowOptions, type FlowShot, type DirectionalShot } from './flow.ts'
export type { SectionOptions } from './section.ts'
export {
  point,
  tangent,
  covector,
  pair,
  chartOn,
  evaluateAt,
  linearizeAt,
  metricAt,
  velocityAt,
  type BasedPoint,
  type Tangent,
  type Covector,
} from './based.ts'
