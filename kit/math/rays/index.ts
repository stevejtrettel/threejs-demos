export { ray, pointAt, type Ray } from './ray.ts'
export { seeded, type Random } from './random.ts'
export { ball, wall, box, type Shape, type Solid, type Meeting } from './solids.ts'
export { implicitSolid, type ImplicitOptions } from './implicit.ts'
export { reflect, refract, fresnel, diffuse, facet, scatter } from './optics.ts'
export { mirror, glass, matte, clear, absorb, type SurfaceLaw, type Arrival } from './surfaces.ts'
export {
  trace,
  firstHit,
  type Body,
  type Medium,
  type Hit,
  type LightPath,
  type TraceOptions,
} from './trace.ts'
export { march, type March, type MarchOptions } from './march.ts'
