import { closedSurface, kernels, type ClosedSurface, type FacePoint, type VertexField } from 'kit/math/discrete'

type Triangle = readonly [number,number,number]
function triangle(mesh:kernels.Mesh,face:number):Triangle {
  const i = 3*face, f = mesh.faces
  return [f[i]!,f[i+1]!,f[i+2]!]
}

/** Pick a patch in the visible hemisphere of our fixed view. */
export function patch(S:ClosedSurface) {
  const mesh = S.mesh()
  let best = -Infinity, face = 0
  for (let i=0;i<S.triangles;i++) {
    const score = triangle(mesh,i).reduce((sum,j)=>{
      const [x,y,z] = kernels.point(mesh.x,j)
      return sum+0.62*x+0.21*y+0.76*z
    },0)
    if (score>best) { best=score; face=i }
  }
  return face
}

function geometry(mesh:kernels.Mesh,face:number) {
  const ids = triangle(mesh,face)
  const [a,b,c] = ids.map((i,k)=>kernels.length(mesh.x,i,ids[(k+1)%3]!)) as [number,number,number]
  const s = (a+b+c)/2
  const area = Math.sqrt(s*(s-a)*(s-b)*(s-c))
  return {ids,area,quality:4*Math.sqrt(3)*area/(a*a+b*b+c*c)}
}

/** One diagonal exchange on our convex spherical sample. The shared edge
 * is the first oriented edge of face i. Flipping face i again undoes it
 * combinatorially, but still produces a fresh revision. */
export function flip(before:ClosedSurface,i:number) {
  if (!Number.isInteger(i) || i<0 || i>=before.triangles) throw new RangeError('Invalid face')
  const mesh = before.mesh()
  const [a,b,c] = triangle(mesh,i)
  let j = -1, d = -1
  for (let k=0;k<before.triangles;k++) {
    const ids = triangle(mesh,k)
    const p = ids.indexOf(b)
    if (p>=0 && ids[(p+1)%3]===a) { j=k; d=ids[(p+2)%3]!; break }
  }
  if (j<0 || c===d) throw new RangeError('Missing face across the edge')
  const old = [geometry(mesh,i),geometry(mesh,j)]
  mesh.faces.set([c,d,b],3*i)
  mesh.faces.set([d,c,a],3*j)
  const next = [geometry(mesh,i),geometry(mesh,j)]
  const after = closedSurface(mesh)
  const vertices = [a,b,c,d]
  const mass = after.mass(after.sample(()=>1)).coefficients()
  const support = vertices.reduce((sum,v)=>sum+mass[v]!,0)
  function integral(faces:typeof old,u:VertexField) {
    return faces.reduce((sum,{area,ids})=>sum+area*ids.reduce((s,v)=>s+u.at(v),0)/3,0)
  }

  function transfer(u:VertexField,policy:'interpolate'|'conserve') {
    if (u.surface!==before) throw new TypeError('Wrong edit predecessor')
    if (policy!=='interpolate' && policy!=='conserve') throw new TypeError('Unknown transfer policy')
    const values = u.coefficients()
    // Smallest lumped-norm correction supported on the four nodes.
    // Their basis functions also extend into neighboring triangles.
    if (policy==='conserve') {
      const offset = (integral(old,u)-integral(next,u))/support
      for (const v of vertices) values[v] = values[v]!+offset
    }
    return after.field(values)
  }
  function transport(p:FacePoint):FacePoint|undefined {
    if (p.surface!==before) throw new TypeError('Wrong edit predecessor')
    if (p.face===i || p.face===j) return undefined
    return {...p,surface:after}
  }
  return {before,after,transfer,transport,faces:[i,j] as const,
    oldEdge:[a,b] as const,newEdge:[c,d] as const,
    oldQuality:Math.min(...old.map(f=>f.quality)),newQuality:Math.min(...next.map(f=>f.quality))}
}
