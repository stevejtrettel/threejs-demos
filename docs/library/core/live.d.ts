// Proposed kit/math/live. Only the minimal parameter protocol is shown here.
import type {
  Chart, Curve, Evaluator, GeodesicOptions, InitialData, Metric,
  Patch, Surface, ChartPath, Vec2, Vec3, View
} from 'kit/math'

export interface Params<P extends object> {
  get<K extends keyof P>(key: K): P[K]
  set<K extends keyof P>(key: K, value: P[K]): void
  patch(values: Partial<P>): void
  snapshot(): Readonly<P>
}
export interface Live<T> {
  current(): T
  subscribe(onStale: () => void): () => void
  dispose(): void
}
export interface SurfaceFamily<P extends object> extends Live<Surface>,
    Evaluator<[u: number, v: number], Vec3> {
  readonly domain: Chart
  readonly params: Params<P>
}
export function surfaceFamily<P extends object>(domain: Chart, initial: P,
  build: (inputs: Readonly<P>, domain: Chart) => Surface): SurfaceFamily<P>
export function inducedMetric(X: Live<Surface>): Live<Metric>
export interface LiveCurve<V extends View> extends Live<Curve<V>>, Evaluator<[t: number], V> {}
export interface LivePath extends LiveCurve<Vec2> {
  readonly params: Params<InitialData>
  current(): ChartPath
}
export function geodesic(g: Metric | Live<Metric>, options: GeodesicOptions): LivePath
export function lift<V extends View>(X: Patch<V> | Live<Patch<V>>,
  path: Curve<Vec2> | Live<Curve<Vec2>>): LiveCurve<V>
