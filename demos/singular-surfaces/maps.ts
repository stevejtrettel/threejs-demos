import type { V } from '../intersection/trace.ts'
// On the cone t is the angle and s the signed height. On the umbrella
// t is the slope and s the coordinate transverse to the exceptional line.
export function lift(umbrella: boolean, t: number, s: number): V {
  return umbrella ? [t, s, 0] : [Math.cos(t), Math.sin(t), s]
}
export function image(umbrella: boolean, t: number, s: number): V {
  return umbrella ? [t * s, s, t * t] : [s * Math.cos(t), s * Math.sin(t), s]
}
export function path(umbrella: boolean, phase: number): [number, number] {
  const a = phase * 2 * Math.PI
  return [umbrella ? 0.88 * Math.cos(a) : a, 0.84 * Math.sin(a)]
}
