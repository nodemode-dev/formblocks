import type { CameraItem, CameraSource, Clip } from '../../view/anim-types';
import { AN } from '../anim-strings';
import { fill } from '../strings';
import { partsOf, stepCount, STILL, studio } from './studio';
import { secs } from './time';

const KIND_ICON: Record<string, string> = { rain: 'playRain', steps: 'playSteps', exploded: 'playExploded', macro: 'playMacro', flipbook: 'playFlipbook', layers: 'playLayers', spiral: 'playSpiral', grow: 'playGrow', scatter: 'playScatter', wire: 'playWire', orbit: 'playOrbit', colours: 'playColours', rewind: 'playRewind', slide: 'playSlide', pop: 'playPop' };
const MOVE_ICON: Record<CameraSource['kind'], string> = { orbit: 'orbitCamera', follow: 'followCamera', view: 'view', path: 'cameraPath', free: 'camera' };

export const typeIcon = (type: string): string => (type === STILL ? 'holdEnd' : KIND_ICON[type] ?? 'customType');
export const moveIcon = (kind: CameraSource['kind']): string => MOVE_ICON[kind];

export function moveName(m: CameraItem): string {
  if (m.source.kind === 'view') return m.source.view;
  if (m.source.kind === 'path') { const id = m.source.path; return studio.paths.find((p) => p.id === id)?.name ?? AN.move.missing; }
  return AN.move.kinds[m.source.kind];
}

export function scopeName(c: Clip): string {
  const s = c.scope;
  if (s.what === 'all') return AN.scope.all;
  if (s.what === 'steps') {
    const [a, b] = s.steps ?? [1, stepCount()];
    return a === b ? fill(AN.scope.step, { a }) : fill(AN.scope.steps, { a, b });
  }
  if (s.what === 'colours') return s.colours?.length === 1 ? AN.scope.colour : fill(AN.scope.colours, { n: s.colours?.length ?? 0 });
  const n = partsOf(c).length;
  return n ? n === 1 ? AN.scope.part : fill(AN.scope.parts, { n }) : AN.scope.none;
}

export const time = (n: number): string => fill(AN.library.seconds, { n: secs(n) });
