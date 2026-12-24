import type * as THREE from 'three';
import type { CameraPose } from './camera';
import type { PlayPart, PlayState } from './model-scene';
import { arrived, KIND_MOTIONS, kindContext } from './play-kinds';
import { endOf, inBuildOrder, slotOf } from './play-tools';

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
}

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
}

export type PlanMaker = (parts: PlayPart[], look: PlayLook) => PlayPlan;

export function makePlan(kind: PlayKind, parts: PlayPart[], look: PlayLook): PlayPlan {
  const context = kindContext(inBuildOrder(parts).map(slotOf), look);
  const motion = KIND_MOTIONS[kind](context);
  const label = motion.label ?? arrived(motion.slots);
  const states = new Map<string, PlayState | null>();
  return {
    kind,
    duration: Math.max(1, motion.duration ?? endOf(motion.slots)),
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
  };
}

/** The same plan in the seconds asked. */
export function stretched(plan: PlayPlan, seconds: number | null): PlayPlan {
  if (!seconds || seconds <= 0) return plan;
  const k = plan.duration / seconds;
  return { ...plan, duration: seconds, at: (t) => plan.at(t * k), camera: (t) => plan.camera(t * k), label: (t) => plan.label(t * k) };
}

export interface Timing {
  speed: number;
  hold: number;
}

/** Seconds the first frame stays before anything moves, whatever the speed. */
export const START_HOLD = 0.3;
export const END_HOLD = 2;
export const HOLD_MOST = 5;
export const LENGTH_LEAST = 1;
export const LENGTH_MOST = 120;

/** Real seconds of a whole run: the start hold, the plan at this speed, the end hold. */
export function runLength(plan: PlayPlan, timing: Timing): number {
  return START_HOLD + plan.duration / timing.speed + timing.hold;
}

/** The plan's own time at a real time of the run. */
export function planTime(plan: PlayPlan, timing: Timing, clock: number): number {
  return Math.min(plan.duration, Math.max(0, clock - START_HOLD) * timing.speed);
}
