import { api, call } from '../io/api';
import { live } from '../io/live';
import { cameraLink, whenCameraLink, type CameraPose, type SettledPose } from '../view/camera-link';

interface EngineCamera {
  projection: string;
  fov: number;
  stored: boolean;
  scene: { position: number[]; target: number[]; up: number[] };
}

const CLIENT = `w${Math.random().toString(36).slice(2, 12)}`;
let sending: Promise<unknown> = Promise.resolve();

const triple = (v: unknown): v is number[] => Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && Number.isFinite(n));

function poseOf(raw: unknown): CameraPose | null {
  const c = raw as EngineCamera | null;
  if (!c || typeof c !== 'object' || !c.scene || !triple(c.scene.position) || !triple(c.scene.target) || !triple(c.scene.up)) return null;
  return { position: c.scene.position, target: c.scene.target, up: c.scene.up, fov: Number(c.fov), orthographic: c.projection === 'orthographic' };
}

function report(p: SettledPose): void {
  const body = { position: p.position, target: p.target, up: p.up, fov: p.fov, projection: p.orthographic ? 'orthographic' : 'perspective', aspect: p.aspect, client: CLIENT };
  sending = sending.then(() => call('POST', '/api/camera/report', body)).catch(() => undefined);
}

export async function cameraReported(): Promise<void> {
  cameraLink()?.flush();
  await sending;
}

whenCameraLink((link) => {
  link.askOnOpen(async () => {
    const answer = await api.run('camera.get');
    const c = answer.result as EngineCamera | null;
    return c?.stored ? poseOf(c) : null;
  });
  link.onSettle(report);
  live.on('camera', (m) => {
    if (m.client === CLIENT) return;
    const pose = poseOf(m.camera);
    if (pose) link.place(pose, m.slide !== false);
  });
});
