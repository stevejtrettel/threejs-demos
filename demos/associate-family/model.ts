// X = cos(angle) C + sin(angle) D. D_u = C_v and D_v = -C_u,
// so the area element and oriented normal are independent of angle.
export const extent = 1.5;
export const limit = Math.PI / 2;
const { sin, cos, sinh, cosh, tanh } = Math;

export function point(u: number, v: number, angle: number) {
  const a = cos(angle), b = sin(angle);
  return [
    a * cosh(v) * cos(u) + b * sinh(v) * sin(u),
    a * cosh(v) * sin(u) - b * sinh(v) * cos(u),
    a * v + b * u,
  ] as const;
}

export function normal(u: number, v: number) {
  return [cos(u) / cosh(v), sin(u) / cosh(v), -tanh(v)] as const;
}

export function endpointDistance(angle: number) {
  return 2 * Math.PI * sin(angle);
}

// Sample just twice. Every position on the sheet is a linear
// combination of these two endpoint positions.
export function blend(out: Float32Array, c: Float32Array, d: Float32Array, angle: number) {
  const a = cos(angle), b = sin(angle);
  for (let i = 0; i < out.length; ++i) out[i] = a * c[i]! + b * d[i]!;
}
