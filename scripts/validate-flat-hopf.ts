/**
 * Checks FlatHopfTorus: the lift lies over the curve, the (u, v) map is an
 * isometry onto the lattice ω₁ = (2π, 0), ω₂ = (−H, L/2), and the holonomy is
 * half the enclosed area mod 2π. Run:
 *   node --import ./scripts/reg-alias.mjs scripts/validate-flat-hopf.ts
 */

import * as THREE from 'three';
import { FlatHopfTorus } from '@/math/hopf/FlatHopfTorus';

let failures = 0;
const check = (name: string, ok: boolean, detail = '') => {
  if (!ok) failures++;
  console.log(`${ok ? '  ok ' : 'FAIL'} ${name}${detail ? '  — ' + detail : ''}`);
};
const wrap = (a: number) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));

// A circle of angular radius r about an arbitrary (tilted) axis.
function circle(r: number, axis: THREE.Vector3) {
  const c = axis.clone().normalize();
  const e1 = new THREE.Vector3(1, 0, 0).cross(c).normalize();
  const e2 = c.clone().cross(e1);
  return (s: number, out: THREE.Vector3) => {
    const a = 2 * Math.PI * s;
    return out.copy(c).multiplyScalar(Math.cos(r))
      .addScaledVector(e1, Math.sin(r) * Math.cos(a))
      .addScaledVector(e2, Math.sin(r) * Math.sin(a));
  };
}

const base = (q: number[]) => new THREE.Vector3(
  2 * (q[0] * q[2] + q[1] * q[3]), 2 * (q[1] * q[2] - q[0] * q[3]),
  q[0] * q[0] + q[1] * q[1] - q[2] * q[2] - q[3] * q[3],
);

for (const [r, axis] of [
  [0.4, new THREE.Vector3(0, 0, 1)],
  [1.1, new THREE.Vector3(0.3, -0.7, 0.2)],
  [2.0, new THREE.Vector3(0, 0.2, -1)],   // passes over both poles
] as [number, THREE.Vector3][]) {
  const torus = new FlatHopfTorus({ samples: 2048 });
  const curve = circle(r, axis);
  torus.update(curve);
  console.log(`circle r=${r} axis=${axis.toArray().map((x) => x.toFixed(1))}`);

  check('length', Math.abs(torus.length - 2 * Math.PI * Math.sin(r)) < 1e-4, `${torus.length}`);
  const area = 2 * Math.PI * (1 - Math.cos(r));
  const dH = Math.min(Math.abs(wrap(torus.holonomy - area / 2)), Math.abs(wrap(torus.holonomy + area / 2)));
  check('holonomy = ±area/2 mod 2π', dH < 1e-4, `H=${torus.holonomy.toFixed(5)} area/2=${(area / 2).toFixed(5)}`);

  // Lift lies over the curve.
  const q = [0, 0, 0, 0];
  let maxBase = 0;
  for (let i = 0; i < 50; i++) {
    const v = Math.random();
    torus.lift(Math.random(), v, q);
    // Equal arc length on a circle is equal parameter.
    maxBase = Math.max(maxBase, base(q).distanceTo(curve(v, new THREE.Vector3())));
  }
  check('lift lies over curve', maxBase < 1e-5, maxBase.toExponential(2));

  // Isometry: the metric pulled back through (u, v) is the lattice Gram matrix.
  const h = 1e-5;
  const at = (u: number, v: number) => { const p = [0, 0, 0, 0]; torus.lift(u, v, p); return p; };
  const diff = (a: number[], b: number[]) => a.map((x, i) => (x - b[i]) / (2 * h));
  const dot = (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * b[i], 0);
  const w1 = torus.fiberGenerator, w2 = torus.edgeGenerator;
  let worst = 0;
  for (let i = 0; i < 30; i++) {
    const u = Math.random(), v = 0.01 + 0.98 * Math.random();
    const du = diff(at(u + h, v), at(u - h, v));
    const dv = diff(at(u, v + h), at(u, v - h));
    worst = Math.max(worst,
      Math.abs(dot(du, du) - w1.dot(w1)) / w1.dot(w1),
      Math.abs(dot(dv, dv) - w2.dot(w2)) / w2.dot(w2),
      Math.abs(dot(du, dv) - w1.dot(w2)) / Math.sqrt(w1.dot(w1) * w2.dot(w2)));
  }
  check('isometry onto lattice', worst < 1e-3, `rel err ${worst.toExponential(2)}`);

  // Seamless across v = 1.
  const a = at(0.3, 0.999999), b = at(0.3, 0.000001);
  check('seam v=1 ↔ v=0', Math.hypot(...a.map((x, i) => x - b[i])) < 1e-4);
}

console.log(failures ? `\n${failures} FAILED` : '\nall ok');
process.exit(failures ? 1 : 0);
