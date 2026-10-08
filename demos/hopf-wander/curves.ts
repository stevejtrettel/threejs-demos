/**
 * A slowly changing family of bumpy closed curves on S².
 *
 * Each curve is star-shaped about a center c that drifts over the sphere: in
 * geodesic polar coordinates about c it is ρ = ρ(ψ), a base radius r₀ with
 * harmonics k = 2…12 added on top. The harmonics' weights form a bump centred
 * on a dominant frequency m that drifts between 2 and 11, so the curve passes
 * smoothly from a few broad lobes to many fine ones, with neighbouring
 * harmonics beating against each other along the way. Each harmonic's phase
 * runs at its own speed, so the bumps travel and merge rather than rotating
 * rigidly.
 *
 * Every slow parameter is a sum of two sines at incommensurate rates, so the
 * family never visibly repeats.
 *
 * Star-shaped with ρ > 0 means every curve is embedded. The bounds keep it
 * within about 1.9 rad of the pole (0, 0, 1), i.e. at least ~70° from the
 * antipode, which is where the demo puts the fiber at infinity.
 */

import * as THREE from 'three';
import type { ClosedSphereCurve } from '@/math/hopf/FlatHopfTorus';

const TWO_PI = 2 * Math.PI;
const HARMONICS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

/** Each harmonic drifts in phase at its own rate, alternating direction. */
const PHASE_SPEEDS = HARMONICS.map((_, i) => (i % 2 ? 1 : -1) * (0.35 + 0.25 * Math.sin(1.7 * i + 0.4)));
const PHASE_OFFSETS = HARMONICS.map((_, i) => 2.3 * i);

/** A smooth, non-repeating value in [0, 1]. */
function drift(t: number, a: number, b: number, offset = 0): number {
  return 0.5 + 0.25 * Math.sin(a * t + offset) + 0.25 * Math.sin(b * t + 1.3 * offset + 1.1);
}

export interface CurveState {
  /** Center the curve is star-shaped about. */
  center: THREE.Vector3;
  /** Base angular radius r₀. */
  radius: number;
  /** Dominant harmonic m — roughly the number of bumps. */
  frequency: number;
  /** Relative bump height. */
  bumpiness: number;
}

export class WanderingCurve {
  readonly state: CurveState = {
    center: new THREE.Vector3(0, 0, 1),
    radius: 1,
    frequency: 3,
    bumpiness: 0.2,
  };

  private readonly amplitudes = new Float64Array(HARMONICS.length);
  private readonly phases = new Float64Array(HARMONICS.length);
  private readonly frame = new THREE.Quaternion();
  private wobblePhase = 0;
  private readonly local = new THREE.Vector3();

  /** Bound for use as a `ClosedSphereCurve`. */
  readonly evaluate: ClosedSphereCurve = (s, out) => this.at(s, out);

  /** Move the family to time t. */
  setTime(t: number): void {
    const { state } = this;

    // The center wanders within 0.5 rad of the pole and spins slowly about itself.
    const tilt = 0.5 * drift(t, 0.071, 0.113, 0.5);
    const azimuth = 0.09 * t;
    state.center.set(Math.sin(tilt) * Math.cos(azimuth), Math.sin(tilt) * Math.sin(azimuth), Math.cos(tilt));
    this.frame.setFromUnitVectors(new THREE.Vector3(0, 0, 1), state.center);
    this.frame.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), 0.05 * t));

    state.radius = 0.55 + 0.45 * drift(t, 0.083, 0.051, 2.0);
    state.frequency = 2 + 9 * drift(t, 0.11, 0.067, 4.0);
    state.bumpiness = 0.08 + 0.4 * drift(t, 0.13, 0.091, 1.0);

    // Weights: a bump of width ~1 around the dominant frequency, normalized so
    // the bumps never sum past `bumpiness`. Higher harmonics are damped so the
    // lobes' slopes stay comparable whatever m is.
    let total = 0;
    for (let i = 0; i < HARMONICS.length; i++) {
      const d = HARMONICS[i] - state.frequency;
      this.amplitudes[i] = Math.exp(-(d * d) / (2 * 0.9 * 0.9));
      total += this.amplitudes[i];
    }
    for (let i = 0; i < HARMONICS.length; i++) {
      this.amplitudes[i] *= (state.bumpiness / total) * Math.min(1, 7 / HARMONICS[i]);
      this.phases[i] = PHASE_OFFSETS[i] + PHASE_SPEEDS[i] * t;
    }
    this.wobblePhase = 0.3 * t;
  }

  private at(s: number, out: THREE.Vector3): THREE.Vector3 {
    const a = TWO_PI * s;

    let bump = 1;
    for (let i = 0; i < HARMONICS.length; i++) {
      bump += this.amplitudes[i] * Math.cos(HARMONICS[i] * a + this.phases[i]);
    }
    const rho = this.state.radius * bump;

    // A gentle wobble in the angle too, so lobes lean rather than standing
    // straight out. Its derivative stays below 1, so ψ is still monotone.
    const psi = a + 0.12 * Math.sin(2 * a + this.wobblePhase);

    this.local.set(Math.sin(rho) * Math.cos(psi), Math.sin(rho) * Math.sin(psi), Math.cos(rho));
    return out.copy(this.local).applyQuaternion(this.frame);
  }
}
