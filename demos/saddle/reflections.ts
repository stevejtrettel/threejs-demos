import * as T from 'three-study/webgpu'
import {
  cubeTexture,
  normalView,
  positionViewDirection,
  reflectVector,
  uniform,
} from 'three-study/tsl'

// Virtual studio cards, painted once in direction space. Soft edges stand in for
// the spread of a glossy reflection. No room geometry or camera capture.
function studioCards() {
  const size = 64
  const d = new T.Vector3()
  const pixel = new T.Vector3()
  const daylight = new T.Vector3().setFromColor(new T.Color(0xdaf3ff))
  const strip = new T.Vector3().setFromColor(new T.Color(0xffedd5))
  const overhead = new T.Vector3().setFromColor(new T.Color(0xf4fbff))
  const edge = (x: number, width: number, blur: number) =>
    1 - T.MathUtils.smoothstep(Math.abs(x), width - blur, width + blur)

  function paint() {
    pixel.set(0, 0, 0)
    if (d.x < 0) {
      // A tall side window with a narrow transom and a slim second pane.
      const u = d.y / -d.x,
        v = d.z / -d.x
      const panes = edge(u + 0.62, 0.22, 0.09) + 0.66 * edge(u + 0.21, 0.095, 0.07)
      const transom = 1 - 0.84 * edge(v - 0.74, 0.055, 0.055)
      pixel.addScaledVector(daylight, panes * transom * edge(v - 0.57, 0.71, 0.16))
    }
    if (d.y > 0) {
      const u = d.x / d.y,
        v = d.z / d.y
      pixel.addScaledVector(strip, 0.83 * edge(u - 0.3, 0.85, 0.16) * edge(v - 0.4, 0.115, 0.1))
    }
    if (d.z > 0) {
      const u = d.x / d.z,
        v = d.y / d.z
      pixel.addScaledVector(overhead, 0.64 * edge(u - 0.38, 0.2, 0.13) * edge(v, 0.95, 0.22))
    }
    if (d.z < 0) {
      // A dim return from the floor catches the underside as it turns.
      const u = d.x / -d.z,
        v = d.y / -d.z
      pixel.addScaledVector(daylight, 0.22 * edge(u + 0.5, 0.62, 0.28) * edge(v - 0.28, 0.24, 0.18))
    }
  }

  // CubeTexture samples a left-handed cube. Convert its faces to z-up world directions.
  const faces = [
    (u: number, v: number) => d.set(-1, -v, -u),
    (u: number, v: number) => d.set(1, -v, u),
    (u: number, v: number) => d.set(-u, 1, v),
    (u: number, v: number) => d.set(-u, -1, -v),
    (u: number, v: number) => d.set(-u, -v, 1),
    (u: number, v: number) => d.set(u, -v, -1),
  ]
  const map = new T.CubeTexture(
    faces.map(face => {
      const bytes = new Uint8ClampedArray(size * size * 4)
      for (let j = 0; j < size; j++) {
        for (let i = 0; i < size; i++) {
          face((2 * i + 1) / size - 1, (2 * j + 1) / size - 1)
          paint()
          const k = 4 * (j * size + i)
          bytes[k] = 255 * pixel.x
          bytes[k + 1] = 255 * pixel.y
          bytes[k + 2] = 255 * pixel.z
          bytes[k + 3] = 255
        }
      }
      return new T.DataTexture(new Uint8Array(bytes.buffer), size, size)
    }),
  )
  map.generateMipmaps = false
  map.minFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

export function reflections() {
  const map = studioCards()
  const strength = uniform(0)
  const light = cubeTexture(map, reflectVector).rgb
  const grazing = normalView.dot(positionViewDirection).clamp().oneMinus().pow(5)
  // Add a view-dependent highlight before tone mapping. Keep the original
  // emission, diffuse lighting, shadows and background at every setting.
  // Compress the grazing peak to keep close grid lines legible in the fold.
  const reflection = light.mul(grazing.mul(0.38).add(0.04)).mul(strength)
  return { map, strength, reflection }
}
