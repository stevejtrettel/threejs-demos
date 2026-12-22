// Diagnostic for the architecture review. No solver, browser or Three.js.
import { readFile } from 'node:fs/promises'
import { readMeshFields } from 'kit/mesh-fields'
import { cut, sections, triangleMesh } from 'kit/geometry'

const file = new URL('../../../demos/sphere-heat-replay/sphere.ktmf', import.meta.url)
const temperature = readMeshFields(await readFile(file)).field('temperature')
const { x, faces } = temperature.mesh.geometry()
const u = temperature.coefficients()

// Preserve every oriented face, changing only the numbering of vertices.
const order = Array.from(u.keys()).sort((i,j) => Math.abs(u[i]) - Math.abs(u[j]))
const inverse = new Uint32Array(u.length)
order.forEach((i,j) => { inverse[i] = j })
const permuted = triangleMesh({
  x: Float64Array.from(x, (_,i) => x[3*order[Math.floor(i/3)] + i%3]),
  faces: faces.map(i => inverse[i]),
}).field(Float64Array.from(order, i => u[i]))

// Count computed zero cross products. This is a floating-point diagnostic,
// not an exact predicate. For Float32 only the positions are rounded.
function collapsed(positions, indices) {
  let count = 0
  for (let i = 0; i < indices.length; i += 3) {
    const [a,b,c] = indices.subarray(i,i+3)
    const v = j => positions[3*a+j] - positions[3*b+j]
    const w = j => positions[3*c+j] - positions[3*b+j]
    if ([0,1,2].every(j => v(j)*w((j+1)%3) === w(j)*v((j+1)%3))) count++
  }
  return count
}

function measure(operation) {
  try {
    return operation()
  } catch (error) {
    if (!(error instanceof RangeError)) throw error
    return error.message
  }
}

for (const level of [0.01, 0]) {
  for (const [order,field] of [['saved',temperature], ['permuted',permuted]]) {
    const contours = measure(() => sections(field,[level])[0].lines.map(line => ({
      closed: line.path.closed, segments: line.segments.length, length: line.length,
      maxResidual: line.segments.reduce((r,{start,end}) => Math.max(r,
        Math.abs(field.evaluate(start)-level), Math.abs(field.evaluate(end)-level)), 0),
    })))
    const mesh = measure(() => {
      const { x, faces } = cut(field.mesh,field,level).mesh.geometry()
      return { triangles: faces.length/3, zero64: collapsed(x,faces),
        zero32: collapsed(Float32Array.from(x),faces) }
    })
    console.log(JSON.stringify({ level, order, contours, mesh }))
  }
}
