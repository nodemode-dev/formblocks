import type { PointerRay } from './doc-types';

export const DIAL_CENTRE = 3;
export const DIAL_SHIFT = 4;

export const shiftsPivot = (ring: number): boolean => ring >= DIAL_CENTRE && ring < DIAL_SHIFT + 3;

export interface DialAxis {
  name: string;
  axis: number[];
}

export interface DialSpec {
  point: number[];
  axes: DialAxis[];
  reach: number;
  frame?: number[][];
  shift?: boolean;
}

export interface PivotStep {
  across: number;
  up: number;
}

export interface PivotShift {
  point: number[];
  axis: number | null;
  along: number;
  step: number;
}

export interface DialState {
  active: number | null;
  blocked: boolean;
  up: number[];
}

export interface TurnPreview {
  ids: string[];
  axis: number[];
  point: number[];
  degrees: number;
  up: number[];
}

export interface TurnSession {
  move(degrees: number, free: boolean): void;
  drop(): void;
  cancel(): void;
}

export interface TurnPort {
  begin(axis: number): TurnSession | null;
}

interface DialView {
  show(spec: DialSpec | null): void;
  state(state: DialState): void;
  preview(turn: TurnPreview | null): void;
}

const REST: DialState = { active: null, blocked: false, up: [0, 0, 0] };

let port: TurnPort | null = null;
let view: DialView | null = null;
let spec: DialSpec | null = null;
let state: DialState = REST;

export function setTurnPort(next: TurnPort | null): void {
  port = next;
}

export function turnPort(): TurnPort | null {
  return port;
}

export function setDialView(next: DialView | null): void {
  view = next;
  next?.show(spec);
  next?.state(state);
}

const watchers = new Set<(spec: DialSpec | null) => void>();

export function onDial(fn: (spec: DialSpec | null) => void): void {
  watchers.add(fn);
}

export function showDial(next: DialSpec | null): void {
  spec = next;
  view?.show(next);
  for (const fn of watchers) fn(next);
}

export function dialShown(): DialSpec | null {
  return spec;
}

/** The dial without rings is the pivot tool's: the dot and its arrows, and nothing that turns or moves a part. */
export const pivotAlone = (): boolean => spec !== null && spec.shift === true && !spec.axes.length;

export function setDialState(next: Partial<DialState> | null): void {
  state = next ? { ...state, ...next } : REST;
  view?.state(state);
}

export function previewTurn(turn: TurnPreview | null): void {
  view?.preview(turn);
}

let pivotMove: ((point: number[] | null) => boolean) | null = null;

export function setPivotMove(next: ((point: number[] | null) => boolean) | null): void {
  pivotMove = next;
}

export function movePivot(point: number[] | null): boolean {
  return pivotMove?.(point) ?? false;
}

const FIXED_STEP: PivotStep = { across: 10, up: 4 };
let pivotSteps: (() => PivotStep) | null = null;
let pivotShown: ((shift: PivotShift) => void) | null = null;
const stepWatch = new Set<() => void>();

export function setPivotSteps(steps: (() => PivotStep) | null, shown: ((shift: PivotShift) => void) | null = null): void {
  pivotSteps = steps;
  pivotShown = shown;
}

export function pivotStep(): PivotStep {
  return pivotSteps?.() ?? FIXED_STEP;
}

export function onPivotStep(fn: () => void): () => void {
  stepWatch.add(fn);
  return () => { stepWatch.delete(fn); };
}

export function pivotStepChanged(): void {
  for (const fn of stepWatch) fn();
}

export function showPivotShift(shift: PivotShift): void {
  pivotShown?.(shift);
}

let pointPick: ((ray: PointerRay) => boolean) | null = null;

export function setPointPick(next: ((ray: PointerRay) => boolean) | null): void {
  pointPick = next;
}

export function pickPoint(ray: PointerRay): boolean {
  return pointPick?.(ray) ?? false;
}
