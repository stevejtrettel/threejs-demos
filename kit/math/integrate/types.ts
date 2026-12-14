// Interfaces shared by all integrators.
// From charged-blackholes@e933523, docs/decisions/2026-10-30-integrator-interface.md.

/** A first-order system y′ = f(t, y). Knows nothing about integrators. */
export interface OdeSystem {
  readonly dimension: number;
  /**
   * Error control uses y[0 .. errorDimension). Default: dimension.
   * Layout convention: physical state first, then variational and
   * auxiliary components.
   */
  readonly errorDimension?: number;
  /** Write f(t, y) into out. Must not keep references to y or out. */
  rhs(t: number, y: Float64Array, out: Float64Array): void;
}

export type StepStatus =
  | "ok"
  | "stepTooSmall" //        0.1·|h| ≤ |t|·eps (Hairer's test); state unchanged
  | "tooManyRejections" //   more than maxRejections in one step() call; state unchanged
  | "nonFinite" //           unusable step size or non-finite fixed step; state unchanged
  | "reachedLimit"; //       already at tLimit; nothing to do

export interface StepStats {
  evaluations: number; //    calls to rhs, all causes
  accepted: number;
  rejected: number;
  lastError: number; //      scaled error of the last attempt (≤ 1 if accepted)
}

/** One method, one accepted step at a time. Owns its state and all buffers. */
export interface Stepper {
  readonly system: OdeSystem;
  readonly t: number;
  /** Current state. The same buffer for the stepper's lifetime; read, never write. */
  readonly y: Float64Array;
  /** Start of the last accepted step (equals t after reset or rewind). */
  readonly tPrev: number;
  /** Signed proposed size of the next step. */
  readonly hNext: number;
  readonly stats: Readonly<StepStats>;

  /**
   * Start at (t0, y0), integrating in `direction` (+1 forward, −1 backward).
   * `h0` is a step magnitude (> 0); if omitted, the method chooses one.
   */
  reset(t0: number, y0: Float64Array, direction?: 1 | -1, h0?: number): void;
  /** Take one accepted step, never past tLimit (in the direction of motion). */
  step(tLimit?: number): StepStatus;
  /** State at time t within the last accepted step [tPrev, t]. Writes into out. */
  interpolate(t: number, out: Float64Array): void;
  /** Return to the start of the last accepted step. At most once per step. */
  rewind(): void;
}
