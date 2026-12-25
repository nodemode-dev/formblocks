import * as THREE from 'three';
import type { CameraPose } from './camera';
import type { PlayPart, PlayState } from './model-scene';
import { arrived, KIND_MOTIONS, kindContext, type KindContext, type Motion } from './play-kinds';
import { endOf, inBuildOrder, slotOf, type Slot } from './play-tools';

export const PLAY_KINDS = ['rain', 'steps', 'exploded', 'macro', 'flipbook', 'layers', 'spiral', 'grow', 'scatter', 'wire', 'orbit', 'colours', 'rewind', 'slide', 'pop'] as const;
export type PlayKind = typeof PLAY_KINDS[number];

export interface PlayLook {
  /** What stands behind the model, about its middle: outlines are drawn dark or light against it. */
  background: THREE.Color;
  accent: THREE.Color;
  pose: CameraPose;
  box: THREE.Box3;
  /** Width over height of the picture, for plans that move the camera back to hold everything. */
  aspect?: number;
  /** The plan is a clip of a chain: what it takes away is gone at its end, the last part too. */
  chained?: boolean;
}

/** A part begins to move at `at` and is where it goes at `end`; `point` is the middle of where it belongs. */
export interface PlayArrival { at: number; end: number; point: THREE.Vector3 }

/** The clip that is playing and its own seconds, counted from the start of its movement. */
export interface PlayingClip { id: string; time: number; length: number }

/** What a player plays: every part's state and the camera as functions of the time alone, in seconds. The holds at both ends are the player's. */
export interface PlayPlan {
  kind: string;
  duration: number;
  count: number;
  /** Null for a part is not there. The map and its states are reused by the next call. */
  at(t: number): Map<string, PlayState | null>;
  camera(t: number): CameraPose | null;
  label(t: number): string;
  /** Everywhere a part goes, model included. */
  reach?: THREE.Box3;
  /** Real seconds the first frame stays; START_HOLD when left out. */
  startHold?: number;
  arrivals?(): PlayArrival[];
  clip?(t: number): PlayingClip | null;
}

export type PlanMaker = (parts: PlayPart[], look: PlayLook) => PlayPlan;

const PACE_LEAST = 0.02;
const PACE_MOST = 30;
const motionLength = (m: Motion): number => Math.max(1, m.duration ?? endOf(m.slots));

/** The kind paced to last about the seconds asked: its parts keep their own way of moving and come closer together or further apart. */
function motionFor(kind: PlayKind, slots: Slot[], look: PlayLook, seconds: number | null): { motion: Motion; context: KindContext } {
  const build = (pace: number): { motion: Motion; context: KindContext } => {
    const context = kindContext(slots, look, pace);
    return { context, motion: KIND_MOTIONS[kind](context) };
  };
  let made = build(1);
  if (!seconds) return made;
  let pace = 1;
  let length = motionLength(made.motion);
  for (let i = 0, next = seconds / length; i < 4 && Math.abs(length - seconds) > seconds * 0.02; i++) {
    next = THREE.MathUtils.clamp(next, PACE_LEAST, PACE_MOST);
    if (Math.abs(next - pace) < 1e-3) break;
    made = build(next);
    const now = motionLength(made.motion);
    const slope = (now - length) / (next - pace);
    pace = next;
    length = now;
    if (Math.abs(slope) < 1e-6) break;
    next = pace + (seconds - length) / slope;
  }
  return made;
}

export function makePlan(kind: PlayKind, parts: PlayPart[], look: PlayLook, seconds: number | null = null): PlayPlan {
  const { motion, context } = motionFor(kind, inBuildOrder(parts).map(slotOf), look, seconds);
  const label = motion.label ?? arrived(motion.slots);
  const states = new Map<string, PlayState | null>();
  return stretched({
    kind,
    duration: motionLength(motion),
    count: parts.length,
    reach: context.box.clone().expandByScalar(motion.reach),
    at(t) {
      for (const s of motion.slots) {
        s.state.opacity = 1;
        s.state.face = s.state.line = s.state.outline = undefined;
        states.set(s.part.key, motion.frame(s, Math.min(1, s.length > 0 ? (t - s.start) / s.length : 1), t));
      }
      return states;
    },
    camera: (t) => motion.camera?.(t) ?? null,
    label,
    arrivals: () => motion.slots.map((s) => ({ at: s.start, end: s.start + s.length, point: s.mid })),
  }, seconds);
}

/** The same plan in the seconds asked. */
export function stretched(plan: PlayPlan, seconds: number | null): PlayPlan {
  if (!seconds || seconds <= 0 || Math.abs(plan.duration - seconds) < 1e-6) return plan;
  const k = plan.duration / seconds;
  return {
    ...plan, duration: seconds, at: (t) => plan.at(t * k), camera: (t) => plan.camera(t * k), label: (t) => plan.label(t * k),
    arrivals: () => (plan.arrivals?.() ?? []).map((a) => ({ at: a.at / k, end: a.end / k, point: a.point })),
  };
}

export interface Timing {
  speed: number;
  hold: number;
}

/** Seconds the first frame stays before anything moves, whatever the speed. */
export const START_HOLD = 0.3;
export const END_HOLD = 2;
/** As long as a saved animation may hold; the Play Build bar and commands offer less. */
export const HOLD_MOST = 60;
export const LENGTH_LEAST = 1;
export const LENGTH_MOST = 120;

/** Real seconds of a whole run: the start hold, the plan at this speed, the end hold. */
export function runLength(plan: PlayPlan, timing: Timing): number {
  return startHold(plan) + plan.duration / timing.speed + timing.hold;
}

export const startHold = (plan: PlayPlan): number => plan.startHold ?? START_HOLD;

/** The plan's own time at a real time of the run. */
export function planTime(plan: PlayPlan, timing: Timing, clock: number): number {
  return Math.min(plan.duration, Math.max(0, clock - startHold(plan)) * timing.speed);
}

/** The real time of the run at a moment of the plan; what is past the plan's end counts in real seconds, into the hold. */
export function clockAt(plan: PlayPlan, timing: Timing, at: number): number {
  return startHold(plan) + Math.min(at, plan.duration) / timing.speed + Math.max(0, at - plan.duration);
}
