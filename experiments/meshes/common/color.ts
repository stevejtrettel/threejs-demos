import { attribute, color, mix } from 'three-study/tsl'

/** Color a named scalar on a linear scale from lo to hi. The scalar is
 * interpolated across each triangle before it is colored. The result is an
 * ordinary color node, so it can go into a lit material or a flat one. */
export function scale(name: string, [lo, hi]: readonly [number, number], stops: readonly string[]) {
  if (!(lo < hi) || stops.length < 2) throw new RangeError('Invalid color scale')
  const t = attribute(name, 'float').sub(lo).div(hi - lo).clamp().mul(stops.length - 1)
  let result = mix(color(stops[0]!), color(stops[1]!), t.clamp())
  for (let i = 2; i < stops.length; i++) {
    result = mix(result, color(stops[i]!), t.sub(i - 1).clamp())
  }
  return result
}

export const heatStops = ['#1a3d6c', '#2c8aa7', '#8ccdc9', '#f7f4e0', '#f9c67e', '#e66b41', '#a02e2c']
