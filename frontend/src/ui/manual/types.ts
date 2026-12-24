export type Rect = [number, number, number, number];
export type Point = [number, number];
export type Place = string | Point;

export interface Item {
  kind: 'rect' | 'ellipse' | 'line' | 'arrow' | 'image' | 'text';
  el?: string;
  step?: number;
  submodel?: string | null;
  detail?: number;
  note?: number;
  auto?: boolean;
  about?: string[];
  rect?: Rect;
  from?: Point;
  to?: Point;
  fill?: string | null;
  hex?: string | null;
  stroke?: string | null;
  weight?: number;
  corner?: number;
  head?: number;
  halo?: string | boolean | null;
  leader?: boolean;
  ring?: boolean;
  clip?: string | null;
  main?: boolean;
  zoomed?: number;
  fd_only?: boolean;
  picture?: string;
  ready?: boolean;
  text?: string;
  size?: number;
  color?: string;
  font?: string;
  bold?: boolean;
  align?: string;
  caps?: boolean;
}

export interface StepRef { number: number; step: number; submodel: string | null; group: string | null }
export interface Room { step: number; submodel: string | null; room: Rect }
export interface PageInfo { number: number; kind: string; steps: StepRef[] }
export interface Page extends PageInfo { items: Item[]; rooms: Room[] }

export interface Preview {
  job: number | null;
  title: string;
  style: string;
  size: Point;
  margin: number;
  count: number;
  from: number;
  to: number;
  width: number;
  palette: Record<string, string>;
  fonts: { display: string; text: string };
  outline: PageInfo[];
  pages: Page[];
  missing: number;
}

export type Values = Record<string, unknown>;
export interface Look { style: string; values: Values; title: string }
export interface StyleCard { id: string; name: string; description: string; page: number[]; steps_per_page: number; colours: Record<string, string>; custom: boolean; values: Values }

export interface Detail { number: number; parts: string[]; spot: number[] | null; shape: string | null; zoom: number | null; place: Place; size: number | null; label: string; line: boolean }
export interface Note { number: number; text: string; place: Place; arrow: boolean }
export interface StepLayout {
  number: number;
  parts_list: boolean;
  view: string | null;
  angle: { turn?: number; tilt?: number } | null;
  zoom: number | null;
  layout: Record<string, Record<string, unknown>>;
  details: Detail[];
  notes: Note[];
}

/** One thing on the page a person can pick: its key is the same on every answer for as long as it is there. */
export interface Thing { key: string; el: string; step: number | null; submodel: string | null; n: number; auto: boolean; about: string[]; rect: Rect; zoomed: number | null; drawn?: Rect }
