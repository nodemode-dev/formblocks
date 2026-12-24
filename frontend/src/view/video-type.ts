const WEBM = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
const MP4 = ['video/mp4'];

/** What a recording is written as: WebM where the window can, but MP4 first on an iPhone or iPad, which plays little else. */
export function videoType(): string | null {
  const wanted = document.documentElement.dataset.os === 'ios' ? [...MP4, ...WEBM] : [...WEBM, ...MP4];
  return wanted.find((t) => MediaRecorder.isTypeSupported(t)) ?? null;
}

export interface VideoFile { name: string; extension: string }

export const videoFile = (blob: Blob): VideoFile => (blob.type.includes('mp4') ? { name: 'MP4', extension: 'mp4' } : { name: 'WebM', extension: 'webm' });
