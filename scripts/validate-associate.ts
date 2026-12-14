// Run with node scripts/validate-associate.ts on Node with type stripping.
import assert from 'node:assert/strict';
import { point, normal, blend, limit, extent, endpointDistance } from '../demos/associate-family/model.ts';

const { cosh, PI } = Math;
function near(actual: number, expected: number, tolerance = 1e-8) {
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} differs from ${expected}`);
}

for (const angle of [0, .17, PI/4, 1.2, limit]) {
  const start = point(-PI, 0, angle), end = point(PI, 0, angle);
  near(Math.hypot(...end.map((x,i) => x - start[i])), endpointDistance(angle));
  for (const u of [-PI, -.37, 0, .46, PI]) {
    for (const v of [-extent, -.45, 0, .17, extent]) {
      const h = 1e-5;
      const p = point(u, v, angle);
      const q = point(u+h, v, angle), r = point(u, v+h, angle);
      const du = point(u-h, v, angle).map((x,i) => (q[i] - x)/(2*h));
      const dv = point(u, v-h, angle).map((x,i) => (r[i] - x)/(2*h));
      near(Math.hypot(...du), cosh(v));
      near(Math.hypot(...dv), cosh(v));
      near(du.reduce((a,x,i) => a + x * dv[i], 0), 0);
      normal(u,v).forEach((x,i) => {
        const j = (i+1)%3, k = (i+2)%3;
        near(du[j]*dv[k] - du[k]*dv[j], x*cosh(v)**2);
      });
      const out = new Float32Array(3);
      blend(out, new Float32Array(point(u,v,0)), new Float32Array(point(u,v,limit)), angle);
      p.forEach((x,i) => near(out[i], x, 5e-7));
    }
  }
}
near(endpointDistance(0), 0);
near(endpointDistance(PI/4), PI*Math.SQRT2);
near(endpointDistance(limit), 2*PI);
console.log('Associate family passed metric, orientation, endpoint and buffer checks.');
