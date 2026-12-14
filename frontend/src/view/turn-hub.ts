import type { PointerRay } from './doc-types';

export const DIAL_CENTRE = 3;

export interface DialAxis {
  name: string;
  axis: number[];
}

export interface DialSpec {
  point: number[];
  axes: DialAxis[];
  reach: number;
  frame?: number[][];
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

let pointPick: ((ray: PointerRay) => boolean) | null = null;

export function setPointPick(next: ((ray: PointerRay) => boolean) | null): void {
  pointPick = next;
}

export function pickPoint(ray: PointerRay): boolean {
  return pointPick?.(ray) ?? false;
}
