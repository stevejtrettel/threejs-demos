// The OUTER estimate of the stable-norm unit ball: a circumscribed polygon.
//
// The inner estimate (stableNorm.ts) hulls the boundary samples ±(p,q)/ℓ, so
// its area underestimates V. For an upper bound we need supporting lines. At a
// rational direction the McShane–Rivin ball has a genuine corner, and its two
// one-sided supporting functionals are computable in closed form from three
// traces (Doan–Li–Nguyen, "McShane–Rivin Norm Balls…", Prop 3.1 / eq. (3.13)):
//
//   for Farey neighbours u, v (det = ±1) with gap mediant m = u + v,
//     x_m = x_u x_v − t(u − v)                                  (the actual trace of u + v)
//     A   = (x_m − x_v·e^{−ℓ_u/2}) / √(x_u²−4),   ℓ_u = ‖u‖ = 2·arccosh(x_u/2)
//   then the one-sided functional λ_{u|v} at p_u (selected toward v) satisfies
//     λ_{u|v}(u) = ℓ_u,   λ_{u|v}(v) = 2·ln A,
//   and symmetrically λ_{v|u}(v) = ℓ_v, λ_{v|u}(u) = 2·ln B with the v-version of A.
//
// x_m must be the marked trace, carried along by the Vieta recurrence. x_u and x_v alone
// only narrow it to the two roots of x² − x_u x_v x + (x_u² + x_v²) = 0, which are the traces
// of u + v and u − v. The larger root is the wrong one when u + v is the shorter class, as
// happens near the generators of a marking that is not reduced, and the polygon then cuts
// into the ball. (Regression case: traces (3, 6, 3). See docs/library/function-cases.md.)
//
// Each line {λ = 1} supports B_X, so B_X lies in their intersection. Over one
// gap the boundary arc sits inside the triangle (p_u, p_v, q_{uv}) where q_{uv}
// is where the two support lines meet. Gluing those caps onto the inner hull
// gives a circumscribed polygon whose area is ≥ V — for ANY cutoff R, with no
// contraction/tail argument. The more directions, the tighter. In floating point, a cap
// flatter than rounding error is replaced by its chord, so at large R this holds only to
// about 1e-13.

import { traceToLength, generateCurves, type TraceTriple } from './markoff';
import { polygonArea, type Vec2 } from '@/math/geometry';

export interface Dir {
  p: number;
  q: number;
  trace: number;
  P: Vec2; // boundary sample (p, q)/ℓ
  mediant: number; // trace of (this direction) + (the next one around the circle)
}

/**
 * All primitive boundary directions with p²+q² ≤ R², around the full circle,
 * each carrying its trace and boundary sample. generateCurves covers the upper
 * semicircle [0, π); central symmetry (−w shares the trace) fills the rest.
 * Sorted by angle, so consecutive entries (cyclically) are Farey neighbours.
 */
export function boundaryDirections(triple: TraceTriple, radius: number): Dir[] {
  const dirs: Dir[] = [];
  // Neighbours u, v with |u|, |v| ≤ R have |u + v| ≤ 2R, so this holds every mediant.
  const traces = new Map<string, number>();
  for (const c of generateCurves(triple, 2 * radius)) {
    traces.set(`${c.slope.p},${c.slope.q}`, c.trace);
    traces.set(`${-c.slope.p},${-c.slope.q}`, c.trace);
  }
  for (const c of generateCurves(triple, radius)) {
    const l = c.length;
    if (!Number.isFinite(l) || l <= 0) continue;
    const { p, q } = c.slope;
    const P: Vec2 = [p / l, q / l];
    dirs.push({ p, q, trace: c.trace, P, mediant: NaN });
    dirs.push({ p: -p, q: -q, trace: c.trace, P: [-P[0], -P[1]], mediant: NaN });
  }
  dirs.sort((a, b) => Math.atan2(a.q, a.p) - Math.atan2(b.q, b.p));
  dirs.forEach((u, i) => {
    const v = dirs[(i + 1) % dirs.length]!;
    u.mediant = traces.get(`${u.p + v.p},${u.q + v.q}`) ?? NaN;
  });
  return dirs;
}

/** Covector (l1, l2) with λ(u) = cu, λ(v) = cv, given the basis u, v. */
function covector(u: Dir, v: Dir, cu: number, cv: number): [number, number] | null {
  const D = u.p * v.q - u.q * v.p; // det(u, v)
  if (Math.abs(D) < 1e-12) return null;
  return [(cu * v.q - cv * u.q) / D, (u.p * cv - v.p * cu) / D];
}

/**
 * The two one-sided supporting covectors of the gap between cyclically-consecutive
 * boundary directions u, v (closed form, Doan–Li–Nguyen): `atU` = λ_{u|v} (support
 * at P_u toward v), `atV` = λ_{v|u} (support at P_v toward u). Each line {λ·X = 1}
 * supports the ball. Null if the traces are degenerate.
 */
export function gapSupports(u: Dir, v: Dir): { atU: Vec2; atV: Vec2 } | null {
  // Orient so det(u, v) = +1 (mediant u+v lies in the gap between them).
  if (u.p * v.q - u.q * v.p < 0) [u, v] = [v, u];

  const xu = Math.abs(u.trace);
  const xv = Math.abs(v.trace);
  const su = Math.sqrt(xu * xu - 4); // e^{ℓ_u/2} − e^{−ℓ_u/2}
  const sv = Math.sqrt(xv * xv - 4);
  if (!(su > 0) || !(sv > 0)) return null;

  const xm = Math.abs(u.mediant); // actual trace of u + v; after orienting, v follows u
  if (!Number.isFinite(xm)) return null;

  const A = (xm - xv * (xu - su) / 2) / su; // (x_m − x_v·e^{−ℓ_u/2})/√(x_u²−4)
  const B = (xm - xu * (xv - sv) / 2) / sv;
  if (!(A > 0) || !(B > 0)) return null;

  const lu = traceToLength(xu); // ‖u‖
  const lv = traceToLength(xv);
  const atU = covector(u, v, lu, 2 * Math.log(A));        // λ_{u|v}
  const atV = covector(u, v, 2 * Math.log(B), lv);        // λ_{v|u}
  if (!atU || !atV) return null;
  return { atU, atV };
}

/**
 * Apex q_{uv} where the two one-sided support lines of the gap (u, v) meet, or
 * null if the gap is too flat to resolve (then the chord already approximates the
 * boundary to rounding error). u, v must be cyclically-consecutive boundary
 * directions with the mediant in their gap.
 *
 * Solving the 2×2 system for the point loses digits in both coordinates when the
 * lines are nearly parallel, and puts it visibly off both of them. Walking from P_u
 * along its own support line keeps the rounding along that line, where it is harmless.
 */
function gapApex(u: Dir, v: Dir): Vec2 | null {
  if (u.p * v.q - u.q * v.p < 0) [u, v] = [v, u];
  const g = gapSupports(u, v);
  if (!g) return null;
  const { atU: lam, atV: mu } = g;

  const D2 = lam[0] * mu[1] - lam[1] * mu[0];
  const short = (l: Vec2, P: Vec2) => 1 - l[0] * P[0] - l[1] * P[1]; // > 0 strictly inside the line
  const s = short(mu, u.P) / D2;
  if (!(D2 > 0) || !(s > 0) || !(short(lam, v.P) > 0)) return null;
  const apex: Vec2 = [u.P[0] - lam[1] * s, u.P[1] + lam[0] * s];

  // With lines parallel to rounding the walk can run past v. Keep it between the corners.
  const between =
    u.P[0] * apex[1] - u.P[1] * apex[0] > 0 && apex[0] * v.P[1] - apex[1] * v.P[0] > 0;
  return between ? apex : null;
}

/**
 * The circumscribed polygon: boundary samples interleaved with gap apexes,
 * around the full circle. Contains B_X, so its area is an upper bound for V.
 */
export function normBallUpperPolygon(triple: TraceTriple, radius: number): Vec2[] {
  const dirs = boundaryDirections(triple, radius);
  const out: Vec2[] = [];
  for (let i = 0; i < dirs.length; i++) {
    out.push(dirs[i]!.P);
    const apex = gapApex(dirs[i]!, dirs[(i + 1) % dirs.length]!);
    if (apex) out.push(apex);
  }
  return out;
}

/** The upper estimate V ≤ U_R: area of the circumscribed polygon. */
export function normBallUpperArea(triple: TraceTriple, radius: number): number {
  return polygonArea(normBallUpperPolygon(triple, radius));
}
