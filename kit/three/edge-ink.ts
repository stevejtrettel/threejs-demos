import type { Node } from 'three-study/webgpu'
import { fwidth, min, smoothstep, varying, vec3, vertexIndex } from 'three-study/tsl'

/** How strongly to ink the edges of a mesh drawing, from 0 to 1, for lines of
 * the given width in pixels. Mix it into your material's color. */
export function edgeInk(width = 1): Node<'float'> {
  // A mesh drawing stores its corners in order, three to a triangle, so the
  // index alone gives the barycentric weights.
  const corner = vertexIndex.mod(3)
  const at = (k: number) => corner.equal(k).select(1, 0)
  const weights = varying(vec3(at(0), at(1), at(2)))
  const pixels = weights.div(fwidth(weights).max(1e-6))
  const nearest = min(pixels.x, pixels.y, pixels.z)
  return smoothstep(width / 2 - 0.5, width / 2 + 0.5, nearest).oneMinus()
}
