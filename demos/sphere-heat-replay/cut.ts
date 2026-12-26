import { cut, type MeshField, type MeshPoint } from 'kit/geometry'

export function heatCut(temperature: MeshField, difference: MeshField, level: number) {
  if (temperature.mesh !== difference.mesh) throw new TypeError('Fields on different meshes')
  const piece = cut(temperature.mesh, temperature, level)
  const u = piece.restrict(temperature),
    d = piece.restrict(difference)
  function inspect(p: MeshPoint) {
    const source = piece.source(p)
    return {
      source,
      temperature: u.evaluate(p),
      difference: d.evaluate(p),
      sourceTemperature: temperature.evaluate(source),
      sourceDifference: difference.evaluate(source),
    }
  }
  return { piece, temperature: u, difference: d, inspect }
}
