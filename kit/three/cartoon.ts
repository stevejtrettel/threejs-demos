import * as T from 'three-study/webgpu'
import {
  dot,
  fwidth,
  materialColor,
  max,
  mix,
  normalView,
  positionViewDirection,
  smoothstep,
  vec3,
} from 'three-study/tsl'

// A camera-relative light on a colored drawing. Soft transitions inside each
// band suggest curvature, and a fine contour separates overlapping shapes.
export function cartoon(color: T.ColorRepresentation = 0x35a5a9) {
  const material = new T.MeshBasicNodeMaterial({ color, toneMapped: false })
  const pigment = materialColor.rgb
  const light = dot(normalView, vec3(-0.48, 0.72, 0.5).normalize())
  const halfWidth = fwidth(light).mul(0.6).add(0.022)
  function band(level: number) {
    return smoothstep(halfWidth.negate(), halfWidth, light.sub(level))
  }

  const shade = pigment.mul(vec3(0.43, 0.51, 0.66))
  const body = mix(shade, pigment, band(0.08))
  const wash = mix(body, vec3(1, 0.99, 0.9), band(0.77).mul(0.24))
  const fill = wash.mul(light.mul(0.09).add(0.96))

  // On a cylinder, the squared facing cosine falls nearly linearly to
  // zero at the silhouette. Estimate its distance in framebuffer pixels.
  const facing = dot(normalView, positionViewDirection)
  const squared = facing.mul(facing)
  const distance = squared.div(max(fwidth(squared), 0.00001))
  const ink = pigment.mul(vec3(0.075, 0.115, 0.19))
  const colorNode = mix(ink, fill, smoothstep(0.42, 1.5, distance))
  return Object.assign(material, { colorNode })
}
