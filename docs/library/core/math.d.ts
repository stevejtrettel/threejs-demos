// Proposed public contracts for kit/math. For design review only.
// No runtime, DOM, renderer, graph or dependency on sibling repositories.

// 1. Coordinates and storage
export type Pair = readonly [number, number]
export type Triple = readonly [number, number, number]
export type Quad = readonly [number, number, number, number]
export interface View {
  readonly buffer: Float64Array
  readonly offset: number
  readonly dimension: number
}
interface Arithmetic<V> {
  add(other: V): V
  sub(other: V): V
  scale(factor: number): V
}
export interface Vec2 extends View, Arithmetic<Vec2> {
  readonly dimension: 2
  x: number
  y: number
}
export interface Vec3 extends View, Arithmetic<Vec3> {
  readonly dimension: 3
  x: number
  y: number
  z: number
}
export interface Vec4 extends View, Arithmetic<Vec4> {
  readonly dimension: 4
  x: number
  y: number
  z: number
  w: number
}
export interface Vector extends View, Arithmetic<Vector> {
  get(index: number): number
  set(index: number, value: number): this
}
export interface Space<V extends View> {
  readonly dimension: V['dimension']
  create(): V
  view(buffer: Float64Array, offset?: number): V
  copy(value: V): V
}
export const Vec2: { new(x: number, y: number): Vec2; view: Space<Vec2>['view'] }
export const Vec3: { new(x: number, y: number, z: number): Vec3; view: Space<Vec3>['view'] }
export const Vec4: { new(x: number, y: number, z: number, w: number): Vec4; view: Space<Vec4>['view'] }
export const R2: Space<Vec2>
export const R3: Space<Vec3>
export const R4: Space<Vec4>
export function realSpace(dimension: number): Space<Vector>
export type ElementOf<S> = S extends Space<infer V> ? V : never
export function product<const S extends Record<string, Space<View>>>(fields: S):
  Space<View & { readonly [K in keyof S]: ElementOf<S[K]> }>

// 2. A chart has identity in addition to bounds.
export interface Interval {
  readonly a: number
  readonly b: number
  contains(t: number): boolean
}
export type Range = Pair | Interval
export function interval(a: number, b: number): Interval
export interface Chart {
  readonly u: Interval
  readonly v: Interval
  readonly periodic: readonly [boolean, boolean]
  contains(u: number, v: number): boolean
  representative(u: number, v: number): Pair
}
export function chart(u: Range, v: Range, options?: {
  readonly name?: string
  readonly periodic?: readonly [boolean, boolean]
  readonly contains?: (u: number, v: number) => boolean
}): Chart

// 3. Maps. Output coordinates are independent of how many arguments are used.
export interface Evaluator<A extends number[], V extends View> {
  evaluate(...args: A): V
  evaluateInto(out: V, ...args: A): void
}
export interface Curve<V extends View> extends Evaluator<[t: number], V> {
  readonly domain: Interval
  readonly codomain?: Space<V>
  readonly chart?: Chart
}
export interface Patch<V extends View> extends Evaluator<[u: number, v: number], V> {
  readonly domain: Chart
  readonly codomain: Space<V>
}
export type Surface = Patch<Vec3>
type Coords = Pair | Triple | Quad
type FromTuple<T extends Coords> = T extends Pair ? Vec2 : T extends Triple ? Vec3 : Vec4
export function curve<const T extends Coords>(domain: Range,
  rule: (t: number) => T): Curve<FromTuple<T>>
export function curve<V extends View>(domain: Range, target: Space<V>,
  rule: (t: number) => NoInfer<V>): Curve<V>
export function chartCurve(domain: Range, chart: Chart, rule: (t: number) => Pair): Curve<Vec2>

export type UV<T> = (u: number, v: number) => T
export type XYZ = Triple | Vec3
export interface SurfaceRules {
  readonly normal?: UV<XYZ>
  readonly first?: UV<{ du: XYZ; dv: XYZ }>
  readonly second?: UV<{ duu: XYZ; duv: XYZ; dvv: XYZ }>
}
export function surface(u: Range, v: Range, rule: UV<XYZ>, rules?: SurfaceRules): Surface
export function surface(domain: Chart, rule: UV<XYZ>, rules?: SurfaceRules): Surface
export function patch<V extends View>(domain: Chart, target: Space<V>, rule: UV<NoInfer<V>>): Patch<V>
export function patchInto<V extends View>(domain: Chart, target: Space<V>,
  write: (out: NoInfer<V>, u: number, v: number) => void): Patch<V>
export function lift<V extends View>(X: Patch<V>, path: Curve<Vec2>): Curve<V>

// 4. General maps take one space value. Use asMap at the two-argument boundary.
export interface Mapping<A extends View, B extends View> {
  readonly source: Space<A>
  readonly target: Space<B>
  readonly evaluate: (x: A) => B
  readonly evaluateInto: (out: B, x: A) => void
}
export function mapping<A extends View, B extends View>(source: Space<A>, target: Space<B>,
  fn: (x: A) => NoInfer<B>, options?: { jacobian?: (x: A) => Float64Array }): Mapping<A, B>
export function asMap<V extends View>(X: Patch<V>): Mapping<Vec2, V>
export function compose<B extends View, C extends View>(
  outer: Mapping<B, C>, inner: Patch<NoInfer<B>>): Patch<C>
export function compose<A extends View, B extends View, C extends View>(
  outer: Mapping<B, C>, inner: Mapping<A, NoInfer<B>>): Mapping<A, C>
export function jacobian<A extends View, B extends View>(f: Mapping<A, B>, at: NoInfer<A>): Float64Array

// 5. Differential data. A symmetric chart form stores entries 11, 12, 22.
export type Sym2 = readonly [uu: number, uv: number, vv: number]
export interface Differences {
  readonly step?: Pair
  readonly boundary?: 'one-sided' | 'reject'
}
export interface Estimate {
  readonly source: 'supplied' | 'difference' | 'mixed'
  readonly steps: readonly number[]
  readonly stencils: readonly ('centered' | 'forward' | 'backward')[]
}
export interface First<V extends View> {
  readonly point: V
  readonly du: V
  readonly dv: V
  readonly first: Estimate
}
export interface Second<V extends View> extends First<V> {
  readonly duu: V
  readonly duv: V
  readonly dvv: V
  readonly second: Estimate
}
export function partials<V extends View>(X: Patch<V>, u: number, v: number,
  options: Differences & { order: 2 }): Second<V>
export function partials<V extends View>(X: Patch<V>, u: number, v: number,
  options?: Differences): First<V>
export function normal(X: Surface, u: number, v: number, options?: Differences): Vec3
export function meanCurvature(X: Surface, options?: Differences): ScalarField

export interface Metric {
  readonly domain: Chart
  evaluate(u: number, v: number): Sym2
}
export interface RiemannianChart extends Chart { readonly metric: Metric }
export function metric(domain: Chart, rule: Sym2 | UV<Sym2>): Metric
export function euclideanMetric(domain: Chart): Metric
export function inducedMetric<V extends Vec2 | Vec3 | Vec4 | Vector>(
  X: Patch<V>, options?: Differences): Metric
export function withMetric(g: Metric): RiemannianChart
export function gaussianCurvature(g: Metric, options?: Differences): ScalarField

export type Point2 = Vec2 | Pair
export interface Covector {
  readonly du: number
  readonly dv: number
  apply(velocity: Point2): number
}
export interface Field<T, D extends Chart = Chart> {
  readonly domain: D
  evaluate(u: number, v: number): T
}
export type ScalarField<D extends Chart = Chart> = Field<number, D>
export function scalarField<D extends Chart>(domain: D, rule: UV<number>,
  options?: { differential?: UV<Pair> }): ScalarField<D>
export function graph(f: ScalarField): Surface
export interface VectorField extends Field<Vec2> {
  scale(factor: number): VectorField
}
export function vectorField(domain: Chart, rule: UV<Point2>): VectorField
export function differential(f: ScalarField, options?: Differences): Field<Covector>
export function lower(g: Metric, at: Point2, v: Point2): Covector
export function raise(g: Metric, at: Point2, alpha: Covector): Vec2
export function gradient(f: ScalarField<RiemannianChart>): VectorField
export function gradient(f: ScalarField, g: Metric, options?: Differences): VectorField

// 6. A path in a single chart. General state histories are a separate
// proposal in ../trajectory/README.md.
export interface InitialData {
  readonly start: Pair
  readonly velocity: Pair
}
export interface TimeSpan {
  readonly from: number
  readonly to: number
  readonly step?: number
  readonly maxSteps?: number
}
export interface GeodesicOptions extends InitialData, TimeSpan {
  readonly differences?: Differences
}
export interface IntegralCurveOptions extends TimeSpan {
  readonly start: Pair
  readonly velocity?: never
}
export interface RunReport {
  readonly method: 'rk4'
  readonly step: number
  readonly accepted: number
  readonly evaluations: number
  readonly from: number
  readonly reached: number
  readonly requested: number
  readonly interpolation: 'cubic-hermite'
}
export interface ChartPath extends Curve<Vec2> {
  readonly chart: Chart
  readonly report: RunReport
  velocity(t: number): Vec2
}
export type Issue = 'outside' | 'singular' | 'nonfinite' | 'stencil' | 'limit'
export interface Problem {
  readonly kind: Issue
  readonly operation: string
  readonly coordinates: readonly number[]
}
export type Attempt<T> = { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly problem: Problem }
export function attempt<T>(calculation: () => T): Attempt<T>
export type Trace =
  | { readonly status: 'complete'; readonly path: ChartPath }
  | { readonly status: 'stopped'; readonly problem: Problem
      readonly report: RunReport; readonly partial?: ChartPath }
export function traceGeodesic(g: Metric, options: GeodesicOptions): Trace
export function geodesic(g: Metric, options: GeodesicOptions): ChartPath
export function traceIntegralCurve(field: VectorField, options: IntegralCurveOptions): Trace
export function integralCurve(field: VectorField, options: IntegralCurveOptions): ChartPath

// 7. Grid layout is independent of the mathematical object and its drawing.
export interface GridPlan {
  readonly domain: Chart
  readonly samples: Pair
  readonly periodic: readonly [boolean, boolean]
  coordinate(i: number, j: number): Pair
}
export function grid(domain: Chart, options: {
  samples: Pair
  periodic?: readonly [boolean, boolean]
}): GridPlan
export interface Samples<B extends Float32Array | Float64Array = Float64Array> {
  readonly plan: GridPlan
  readonly dimension: number
  readonly values: B
  readonly valid: Uint8Array
  readonly issues: ReadonlyMap<number, Problem>
}
export function sample<V extends View>(X: Patch<V>, plan: GridPlan): Samples
export function sampleInto<V extends View, B extends Float32Array | Float64Array>(
  X: Patch<V>, plan: GridPlan, values: B, valid: Uint8Array): Samples<B>
