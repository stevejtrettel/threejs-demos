/**
 * FlatHopfTorus.ts
 *
 * The Hopf torus over a closed curve on S², built directly in S³ by horizontal
 * lift, and parameterized by its own flat lattice.
 *
 * ## The construction
 *
 * The round metric on S³ splits along the Hopf fibration into the fiber
 * direction (multiplication by e^{it}, unit speed) and its orthogonal
 * complement, on which the Hopf map is a Riemannian submersion onto the sphere
 * of radius ½. A closed base curve of length L therefore has a horizontal lift
 * of length L/2, which comes back to its starting fiber rotated by the
 * holonomy H — half the area the curve encloses, mod 2π. Sweeping that lift
 * around the fibers is an isometry from the flat plane onto the preimage
 * torus, with lattice
 *
 *     ω₁ = (2π, 0)      once around the fiber
 *     ω₂ = (−H, L/2)    once along the curve, undoing the holonomy
 *
 * `lift(u, v)` takes *lattice coordinates*: the point u ω₁ + v ω₂ of the plane.
 * So [0, 1]² is the fundamental parallelogram, the map is seamless across both
 * edges, and anything drawn in (u, v) — a texture, a grid — lands on the torus
 * exactly as it lands on the parallelogram.
 *
 * ## Why not angles
 *
 * `HopfTorus` does the same thing through spherical angles, integrating
 * sin²(φ/2) dθ. That breaks down where the curve passes over a pole, and needs
 * θ unwrapped. Here the lift is computed by discrete parallel transport in ℂ²:
 * each sample's phase is chosen so its Hermitian product with the previous one
 * is real and positive. Nothing is singular anywhere on S².
 *
 * ## Conventions
 *
 * Base points are those of `HopfChart`: (z₁, z₂) lies over
 * h = (2 Re(z₁z̄₂), 2 Im(z₁z̄₂), |z₁|² − |z₂|²), so `HopfChart.imageOf` draws
 * the result.
 */

import * as THREE from 'three';

const TWO_PI = 2 * Math.PI;

/** A closed curve on S², s ∈ [0, 1] → unit vector, with curve(1) = curve(0). */
export type ClosedSphereCurve = (s: number, out: THREE.Vector3) => THREE.Vector3;

export interface FlatHopfTorusOptions {
  /** Equal-arc-length samples of the lift (default 1024). */
  samples?: number;
  /** Oversampling of the curve when measuring arc length (default 4). */
  oversample?: number;
}

/** Wrap an angle into (−π, π]. */
function wrapAngle(a: number): number {
  return a - TWO_PI * Math.round(a / TWO_PI);
}

export class FlatHopfTorus {
  readonly samples: number;
  private readonly oversample: number;

  /** Length of the base curve. */
  length = 0;

  /**
   * Holonomy of the horizontal lift: q(L) = e^{iH} q(0).
   *
   * Only defined mod 2π, but kept continuous across `update` calls, so a curve
   * that deforms continuously gives a parallelogram that does too.
   */
  holonomy = 0;

  /** Incremented on every `update`. */
  revision = 0;

  /** Horizontal lift at equal arc-length steps, as [Re z₁, Im z₁, Re z₂, Im z₂]. */
  private readonly lifts: Float64Array;

  // Scratch for measuring the curve.
  private readonly fine: Float64Array;
  private readonly fineArc: Float64Array;
  private readonly point = new THREE.Vector3();

  constructor(options: FlatHopfTorusOptions = {}) {
    this.samples = options.samples ?? 1024;
    this.oversample = options.oversample ?? 4;
    this.lifts = new Float64Array((this.samples + 1) * 4);
    const fineCount = this.samples * this.oversample + 1;
    this.fine = new Float64Array(fineCount * 3);
    this.fineArc = new Float64Array(fineCount);
  }

  /** The fiber generator ω₁ = (2π, 0) of the flat lattice. */
  get fiberGenerator(): THREE.Vector2 {
    return new THREE.Vector2(TWO_PI, 0);
  }

  /** The curve generator ω₂ = (−H, L/2) of the flat lattice. */
  get edgeGenerator(): THREE.Vector2 {
    return new THREE.Vector2(-this.holonomy, this.length / 2);
  }

  /** The modulus τ = ω₂ / ω₁ in the upper half plane (up to orientation). */
  get tau(): { re: number; im: number } {
    return { re: -this.holonomy / TWO_PI, im: this.length / 2 / TWO_PI };
  }

  /** Point of the plane with lattice coordinates (u, v). */
  flatPoint(u: number, v: number, out?: THREE.Vector2): THREE.Vector2 {
    return (out ?? new THREE.Vector2()).set(TWO_PI * u - this.holonomy * v, (this.length / 2) * v);
  }

  /** Recompute the lift for a new curve. */
  update(curve: ClosedSphereCurve): void {
    const N = this.samples;
    const M = N * this.oversample;
    const { fine, fineArc, lifts, point } = this;

    // 1. Sample finely and accumulate geodesic arc length.
    for (let j = 0; j <= M; j++) {
      curve(j / M, point).normalize();
      fine[3 * j] = point.x; fine[3 * j + 1] = point.y; fine[3 * j + 2] = point.z;
      if (j === 0) { fineArc[0] = 0; continue; }
      const dot = fine[3 * j - 3] * point.x + fine[3 * j - 2] * point.y + fine[3 * j - 1] * point.z;
      const cross = Math.hypot(
        fine[3 * j - 2] * point.z - fine[3 * j - 1] * point.y,
        fine[3 * j - 1] * point.x - fine[3 * j - 3] * point.z,
        fine[3 * j - 3] * point.y - fine[3 * j - 2] * point.x,
      );
      fineArc[j] = fineArc[j - 1] + Math.atan2(cross, dot);
    }
    this.length = fineArc[M];

    // 2. Resample at equal arc length, lift, and parallel-transport the phase.
    let j = 0;
    for (let i = 0; i <= N; i++) {
      const target = (i / N) * this.length;
      while (j < M - 1 && fineArc[j + 1] < target) j++;
      const span = fineArc[j + 1] - fineArc[j];
      const f = span > 0 ? (target - fineArc[j]) / span : 0;
      point.set(
        fine[3 * j] + f * (fine[3 * j + 3] - fine[3 * j]),
        fine[3 * j + 1] + f * (fine[3 * j + 4] - fine[3 * j + 1]),
        fine[3 * j + 2] + f * (fine[3 * j + 5] - fine[3 * j + 2]),
      ).normalize();

      const k = 4 * i;
      liftBase(point, lifts, k);
      if (i === 0) continue;

      // Horizontal: rotate the fiber phase so ⟨q_{i−1}, q_i⟩ is real positive.
      const pRe = lifts[k - 4] * lifts[k] + lifts[k - 3] * lifts[k + 1]
        + lifts[k - 2] * lifts[k + 2] + lifts[k - 1] * lifts[k + 3];
      const pIm = lifts[k - 4] * lifts[k + 1] - lifts[k - 3] * lifts[k]
        + lifts[k - 2] * lifts[k + 3] - lifts[k - 1] * lifts[k + 2];
      rotatePhase(lifts, k, -Math.atan2(pIm, pRe));
    }

    // 3. Holonomy: the lift over curve(1) = curve(0) is e^{iH} q₀.
    const k = 4 * N;
    const hRe = lifts[0] * lifts[k] + lifts[1] * lifts[k + 1] + lifts[2] * lifts[k + 2] + lifts[3] * lifts[k + 3];
    const hIm = lifts[0] * lifts[k + 1] - lifts[1] * lifts[k] + lifts[2] * lifts[k + 3] - lifts[3] * lifts[k + 2];
    const raw = Math.atan2(hIm, hRe);
    this.holonomy = this.revision === 0 ? raw : this.holonomy + wrapAngle(raw - this.holonomy);
    this.revision++;
  }

  /**
   * The point of S³ with lattice coordinates (u, v), written into `out` as
   * [Re z₁, Im z₁, Re z₂, Im z₂]. Periodic with period 1 in both.
   */
  lift(u: number, v: number, out: number[] | Float64Array): void {
    const N = this.samples;
    const { lifts } = this;

    const wrapped = v - Math.floor(v);
    const x = wrapped * N;
    const i = Math.min(Math.floor(x), N - 1);
    const f = x - i;
    const a = 4 * i;
    const b = a + 4;

    let n = 0;
    for (let c = 0; c < 4; c++) {
      out[c] = lifts[a + c] + f * (lifts[b + c] - lifts[a + c]);
      n += out[c] * out[c];
    }
    n = Math.sqrt(n) || 1;
    for (let c = 0; c < 4; c++) out[c] /= n;

    // Move along the fiber; the −Hv undoes the holonomy so v = 1 meets v = 0.
    // Using the wrapped v keeps the result periodic across the whole plane.
    rotatePhase(out, 0, TWO_PI * u - this.holonomy * wrapped);
  }
}

/**
 * Some (z₁, z₂) over base point p, written at `out[k..k+3]`.
 *
 * Uses whichever of the two standard sections is far from its singularity:
 * z₂ real when p is in the lower hemisphere, z₁ real in the upper.
 */
function liftBase(p: THREE.Vector3, out: Float64Array, k: number): void {
  if (p.z <= 0) {
    const z2 = Math.sqrt((1 - p.z) / 2);
    out[k] = p.x / (2 * z2); out[k + 1] = p.y / (2 * z2);
    out[k + 2] = z2; out[k + 3] = 0;
  } else {
    // 2 z₁ z̄₂ = x + iy with z₁ real gives z₂ = (x − iy) / 2z₁.
    const z1 = Math.sqrt((1 + p.z) / 2);
    out[k] = z1; out[k + 1] = 0;
    out[k + 2] = p.x / (2 * z1); out[k + 3] = -p.y / (2 * z1);
  }
}

/** Multiply (z₁, z₂) at `q[k..k+3]` by e^{iα} — move along the fiber. */
function rotatePhase(q: number[] | Float64Array, k: number, alpha: number): void {
  const c = Math.cos(alpha);
  const s = Math.sin(alpha);
  const z1Re = q[k], z1Im = q[k + 1], z2Re = q[k + 2], z2Im = q[k + 3];
  q[k] = c * z1Re - s * z1Im; q[k + 1] = s * z1Re + c * z1Im;
  q[k + 2] = c * z2Re - s * z2Im; q[k + 3] = s * z2Re + c * z2Im;
}
