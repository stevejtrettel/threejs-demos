import { assemble, type Mesh, type Surface } from './assembly.ts'
import { dot, iteration } from './iteration.ts'
import type { Apply, Vector } from './grid.ts'

export interface VertexField {
  readonly surface: ClosedSurface
  at(vertex:number): number
  coefficients(): Vector
}

export interface VertexLoad {
  readonly surface: ClosedSurface
  pair(field:VertexField): number
  coefficients(): Vector
}

export interface ClosedSurface {
  readonly vertices: number
  readonly triangles: number
  readonly area: number
  mesh(): Mesh
  sample(f:(x:number,y:number,z:number)=>number): VertexField
  field(coefficients:Vector): VertexField
  mass(field:VertexField): VertexLoad
  stiffness(field:VertexField): VertexLoad
  integral(field:VertexField): number
}

const surfaces = new WeakMap<ClosedSurface,Surface>()
const coefficients = new WeakMap<VertexField,Vector>()

function layout(space:ClosedSurface) {
  const s = surfaces.get(space)
  if (!s) throw new TypeError('Expected a closed surface')
  return s
}

function values(space:ClosedSurface,field:VertexField) {
  const u = coefficients.get(field)
  if (!u || field.surface !== space) throw new TypeError('Expected a field on this surface')
  return u
}

function own(surface:ClosedSurface,u:Vector):VertexField {
  if (u.length!==surface.vertices || !u.every(Number.isFinite)) throw new RangeError('Invalid vertex values')
  const field = Object.freeze({
    surface, coefficients:()=>u.slice(),
    at(i:number) {
      if (!Number.isInteger(i) || i<0 || i>=u.length) throw new RangeError('Invalid vertex')
      return u[i]!
    },
  })
  coefficients.set(field,u)
  return field
}

function dual(surface:ClosedSurface,b:Vector):VertexLoad {
  if (!b.every(Number.isFinite)) throw new RangeError('Nonfinite load')
  return Object.freeze({surface,coefficients:()=>b.slice(),pair:(v:VertexField)=>dot(b,values(surface,v))})
}

function copy({x,faces}:Mesh):Mesh {
  if (!(x instanceof Float64Array && faces instanceof Uint32Array)) throw new TypeError('Invalid mesh buffers')
  return {x:x.slice(),faces:faces.slice()}
}

/** Each assembly owns one revision of both incidence and embedding.
 * Mass is diagonal, with one third of each incident face area. */
export function closedSurface(mesh:Mesh):ClosedSurface {
  const s = assemble(copy(mesh))
  const {n,mass,area,mesh:{x}} = s
  if (!(Number.isFinite(area) && mass.every(m=>m>0) && s.diagonal.every(d=>d>0 && Number.isFinite(d))))
    throw new RangeError('Invalid surface metric')
  const surface:ClosedSurface = Object.freeze({
    vertices:n,triangles:s.areas.length,area,
    mesh:()=>copy(s.mesh),
    field:(u:Vector)=>own(surface,new Float64Array(u)),
    sample:(f:(x:number,y:number,z:number)=>number)=>
      own(surface,Float64Array.from(mass,(_,i)=>f(x[3*i]!,x[3*i+1]!,x[3*i+2]!))),
    mass(u:VertexField) {
      const a = values(surface,u)
      return dual(surface,mass.map((m,i)=>m*a[i]!))
    },
    stiffness(u:VertexField) {
      const b = new Float64Array(n)
      s.stiffness(values(surface,u),b)
      return dual(surface,b)
    },
    integral:(u:VertexField)=>dot(mass,values(surface,u)),
  })
  surfaces.set(surface,s)
  return surface
}

export interface FacePoint {
  readonly surface: ClosedSurface
  readonly face: number
  readonly weights: readonly [number,number,number]
}

export function piecewiseLinear() {
  return {
    reconstruct(u:VertexField) {
      const {mesh:{faces}} = layout(u.surface)
      const a = values(u.surface,u)
      return {
        evaluate({surface,face,weights}:FacePoint) {
          if (surface!==u.surface) throw new TypeError('Point on a different surface')
          if (!Number.isInteger(face) || face<0 || face>=surface.triangles ||
              weights.length!==3 || !weights.every(w=>w>=0 && w<=1) ||
              Math.abs(weights[0]+weights[1]+weights[2]-1)>1e-12)
            throw new RangeError('Invalid face point')
          return weights.reduce((sum,w,k)=>sum+w*a[faces[3*face+k]!]!,0)
        },
      }
    },
  }
}

interface Evolution { initial:VertexField, steps:number }

/** Reuse one diagonal preconditioner and workspace for M + dt K.
 * Only completed steps can become initial data for another run. */
export function backwardEulerHeat(options:{dt:number,tolerance?:number,maxIterations?:number}) {
  const {dt,tolerance=1e-12,maxIterations=1000} = options
  if (!(dt>0 && Number.isFinite(dt) && tolerance>0 && tolerance<1 &&
        Number.isSafeInteger(maxIterations) && maxIterations>=0))
    throw new RangeError('Invalid heat solver settings')
  return {
    prepare(surface:ClosedSurface) {
      const {n,mass,diagonal,stiffness} = layout(surface)
      const diag = diagonal.map((k,i)=>mass[i]!+dt*k)
      if (!diag.every(Number.isFinite)) throw new RangeError('Unrepresentable shifted operator')
      const apply:Apply = (v,y)=>{
        stiffness(v,y)
        for (let i=0;i<n;i++) y[i] = mass[i]!*v[i]!+dt*y[i]!
      }
      const inverse:Apply = (v,y)=>{
        for (let i=0;i<n;i++) y[i] = v[i]!/diag[i]!
      }
      const plan = iteration(n,apply,{apply:inverse,bytes:diag.byteLength},{verify:apply})
      const load = new Float64Array(n)
      function solve({initial,steps}:Evolution) {
        if (!Number.isSafeInteger(steps) || steps<1 || !Number.isFinite(dt*steps))
          throw new RangeError('Invalid heat step count')
        let u = values(surface,initial)
        const report = {dt,steps,tolerance,maxIterations,completed:0,iterations:0,maxResidual:0}
        for (let k=0;k<steps;k++) {
          for (let i=0;i<n;i++) {
            load[i] = mass[i]!*u[i]!
            if (!Number.isFinite(load[i]) || (load[i]===0 && u[i]!==0))
              return {kind:'failed' as const,reason:'unrepresentable mass load',report}
          }
          const result = plan.solve(load,tolerance,maxIterations)
          report.iterations += result.iterations
          report.maxResidual = Math.max(report.maxResidual,result.residual)
          if (result.status!=='converged') return {kind:'failed' as const,reason:result.status,report}
          u = result.x
          report.completed++
        }
        return {kind:'complete' as const,solution:own(surface,u.slice()),report}
      }
      return {surface,dt,workspaceBytes:plan.bytes+load.byteLength,solve}
    },
  }
}
