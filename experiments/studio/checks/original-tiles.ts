const Matrix={fromRows:(r)=>mk(r.flat()),identity:()=>mk([1,0,0,1])};function mk(d){return {data:d,multiply(o){const [a,b,c,e]=d,[p,q,r,t]=o.data;return mk([a*p+b*r,a*q+b*t,c*p+e*r,c*q+e*t])}}}
type Matrix=any;
interface Isom {
  m: Matrix;
  parity: 0 | 1;
}

function applyIsom(I: Isom, z: [number, number]): [number, number] {
  const [zr, zi] = z;
  const wr = zr;
  const wi = I.parity === 1 ? -zi : zi;
  const a = I.m.data[0], b = I.m.data[1], c = I.m.data[2], d = I.m.data[3];
  const numR = a * wr + b;
  const numI = a * wi;
  const denR = c * wr + d;
  const denI = c * wi;
  const den2 = denR * denR + denI * denI;
  return [
    (numR * denR + numI * denI) / den2,
    (numI * denR - numR * denI) / den2,
  ];
}

function composeIsom(I1: Isom, I2: Isom): Isom {
  return {
    m: I1.m.multiply(I2.m),
    parity: ((I1.parity ^ I2.parity) as 0 | 1),
  };
}

const KEY_DECIMALS = 5;

function isomKey(I: Isom): string {
  let a = I.m.data[0], b = I.m.data[1], c = I.m.data[2], d = I.m.data[3];
  // Canonicalize sign so M and −M produce the same key.
  let flip = false;
  if (a < -1e-9) flip = true;
  else if (Math.abs(a) < 1e-9 && b < -1e-9) flip = true;
  else if (Math.abs(a) < 1e-9 && Math.abs(b) < 1e-9 && c < -1e-9) flip = true;
  if (flip) { a = -a; b = -b; c = -c; d = -d; }
  return `${a.toFixed(KEY_DECIMALS)},${b.toFixed(KEY_DECIMALS)},${c.toFixed(KEY_DECIMALS)},${d.toFixed(KEY_DECIMALS)}|${I.parity}`;
}

// ── Triangle setup for general (p, q, r) ───────────────────────────

interface Triangle {
  A: [number, number];
  B: [number, number];
  C: [number, number];
  R1: Isom;   // across side AB (imaginary axis)
  R2: Isom;   // across side BC
  R3: Isom;   // across side AC (geodesic out of A in the π/p direction)
  c3: number; r3: number;   // s3 semicircle params
  cx: number; r2: number;   // s2 semicircle params
}

function buildTriangle(p: number, q: number, r: number): Triangle {
  const ap = Math.PI / p, aq = Math.PI / q, ar = Math.PI / r;
  if (1 / p + 1 / q + 1 / r >= 1) {
    throw new Error(`(${p}, ${q}, ${r}) is not hyperbolic (1/p + 1/q + 1/r ≥ 1)`);
  }

  // Hyperbolic law of cosines for angles → side lengths.
  const cb = (Math.cos(aq) + Math.cos(ap) * Math.cos(ar)) / (Math.sin(ap) * Math.sin(ar));
  const cc = (Math.cos(ar) + Math.cos(ap) * Math.cos(aq)) / (Math.sin(ap) * Math.sin(aq));
  const sideB = Math.acosh(cb);   // = AC
  const sideC = Math.acosh(cc);   // = AB

  // Vertices
  const A: [number, number] = [0, 1];
  const B: [number, number] = [0, Math.exp(sideC)];

  // s3 (= AC): semicircle out of A at clockwise angle π/p from "up".
  // Center (cot π/p, 0), radius 1/sin π/p.
  const c3 = Math.cos(ap) / Math.sin(ap);   // cot(π/p) — handles p = 2 cleanly (= 0)
  const r3 = 1 / Math.sin(ap);

  // C on s3 at hyperbolic distance b from A.
  // Walking with arc length s along the semicircle gives
  // tan(t/2) = tan(t_A/2) · e^{−s} for "moving right" direction.
  const tA = Math.PI - ap;     // t-parameter of A on semicircle
  const tC = 2 * Math.atan(Math.tan(tA / 2) * Math.exp(-sideB));
  const C: [number, number] = [c3 + r3 * Math.cos(tC), r3 * Math.sin(tC)];

  // s2 (= BC): unique semicircle through B and C centered on the real axis.
  //   |B − (cx, 0)| = |C − (cx, 0)|  with x_B = 0.
  const cx = (C[0] * C[0] + C[1] * C[1] - B[1] * B[1]) / (2 * C[0]);
  const r2_ = Math.hypot(cx, B[1]);

  // Reflections. All in (matrix, parity = 1) form; we normalize so each
  // matrix has det = −1.
  const R1: Isom = { m: Matrix.fromRows([[-1, 0], [0, 1]]), parity: 1 };

  // R3 across s3: derivation gives [[cos π/p, sin π/p], [sin π/p, −cos π/p]].
  const R3: Isom = {
    m: Matrix.fromRows([
      [Math.cos(ap), Math.sin(ap)],
      [Math.sin(ap), -Math.cos(ap)],
    ]),
    parity: 1,
  };

  // R2 across s2 (semicircle centered at (cx, 0) radius r2_):
  //   z → cx + r²/conj(z − cx)
  // As anti-Möbius matrix on conj(z), normalized to det = −1:
  //   [[cx/r, (r² − cx²)/r], [1/r, −cx/r]]
  const R2: Isom = {
    m: Matrix.fromRows([
      [cx / r2_, (r2_ * r2_ - cx * cx) / r2_],
      [1 / r2_, -cx / r2_],
    ]),
    parity: 1,
  };

  return { A, B, C, R1, R2, R3, c3, r3, cx, r2: r2_ };
}

interface Tile {
  isom: Isom;
  depth: number;
}

function generateTiles(triangle: Triangle, limit: number): Tile[] {
  const seen = new Map<string, Tile>();
  const queue: Tile[] = [];

  const init: Tile = {
    isom: { m: Matrix.identity(2), parity: 0 },
    depth: 0,
  };
  seen.set(isomKey(init.isom), init);
  queue.push(init);

  while (queue.length > 0 && seen.size < limit) {
    const cur = queue.shift()!;
    for (const refl of [triangle.R1, triangle.R2, triangle.R3]) {
      const next: Tile = {
        isom: composeIsom(cur.isom, refl),
        depth: cur.depth + 1,
      };
      const k = isomKey(next.isom);
      if (!seen.has(k)) {
        seen.set(k, next);
        queue.push(next);
      }
    }
  }

  return Array.from(seen.values());
}


for(const k of [[2,3,7],[2,4,5],[3,3,4]] as any){const T=generateTiles((buildTriangle as any)(...k),1500);const u=new Set(T.map(t=>applyIsom(t.isom,[.12,1.15]).map(v=>v.toPrecision(9)).join()));console.log('original demo',k.join(),'tiles',T.length,'distinct',u.size)}
