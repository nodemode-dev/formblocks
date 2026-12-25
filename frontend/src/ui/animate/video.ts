import { api } from '../../io/api';
import { askFolder, askSave, canAsk, inDesktop, savedAt, savedIn } from '../../io/dialog';
import { videoFile } from '../../view/video-type';
import { mobile } from '../android';
import { AN } from '../anim-strings';
import { awake, stayAwake } from '../awake';
import { Dialog } from '../dialogs';
import { el, setDisabled, setHidden, setText } from '../dom';
import { notice, noticeError } from '../notice';
import { panelRow, segmented, selectField } from '../panel-parts';
import { writeVideo } from '../picture-core';
import { tellRefusal } from '../run';
import { S, fill } from '../strings';
import { linkSpeed, record } from './player-link';
import { download } from './preset-files';
import { sequence, stopStage } from './stage';
import { flush, studio } from './studio';

const T = AN.video;
type What = 'view' | 'file' | 'frames';
const SIZES = [[1920, 1080], [1280, 720], [1080, 1920], [1080, 1080]] as const;
const shape = (w: number, h: number): string => (w > h ? T.wide : w < h ? T.tall : T.square);

class VideoDialog extends Dialog {
  private what: What = 'view';
  private ffmpeg = true;
  private busy = false;
  private readonly note = el('<p class="ui-note"></p>');
  private readonly size = selectField<string>({ label: T.size, options: SIZES.map(([w, h]) => ({ value: `${w}x${h}`, label: `${shape(w, h)} · ${w} x ${h}` })), value: '1280x720', onChange: () => undefined });
  private readonly fps = selectField<string>({ label: T.fps, options: ['24', '30', '60'].map((v) => ({ value: v, label: `${v} fps` })), value: '30', onChange: () => undefined });
  private readonly rows = { size: panelRow(T.size, this.size), fps: panelRow(T.fps, this.fps) };
  private readonly folder = el<HTMLInputElement>(`<input class="ui-input" type="text" spellcheck="false" autocomplete="off" placeholder="${T.folderHint}">`);
  private readonly folderRow = panelRow(T.folder, this.folder);
  private readonly ok = el<HTMLButtonElement>(`<button class="ui-btn ui-btn-primary" type="button">${T.go}</button>`);

  constructor() {
    super(T.title);
    const kind = segmented<What>({ label: T.what, options: (['view', 'file', 'frames'] as const).filter((v) => v !== 'file' || !mobile()).map((v) => ({ value: v, label: T.kinds[v] })), value: this.what, onChange: (v) => { this.what = v; this.paint(); } });
    const form = el('<div class="an-form"></div>');
    form.append(kind.node, this.note, this.rows.size.node, this.rows.fps.node, this.folderRow.node);
    const cancel = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${S.cancel}</button>`);
    cancel.addEventListener('click', () => this.close());
    this.ok.addEventListener('click', () => { void this.go(); });
    this.body.append(form);
    this.foot.append(cancel, this.ok);
  }

  ask(): void {
    this.paint();
    this.open(this.ok);
    void api.run('play.kinds').then((a) => { this.ffmpeg = (a.result as { ffmpeg?: boolean }).ffmpeg !== false; this.paint(); }, () => undefined);
  }

  private paint(): void {
    const drawnFrames = this.what !== 'view';
    setText(this.note, this.busy ? T.working : this.what === 'file' && !this.ffmpeg ? T.needs : T.notes[this.what]);
    setHidden(this.rows.size.node, !drawnFrames);
    setHidden(this.rows.fps.node, !drawnFrames);
    setHidden(this.folderRow.node, !drawnFrames || canAsk());
    setDisabled(this.ok, this.busy);
  }

  private async go(): Promise<void> {
    await flush();
    if (!studio.anim?.id) return;
    if (this.what === 'view') { this.close(); await recordView(studio.anim.name); return; }
    const [width, height] = this.size.value().split('x').map(Number) as [number, number];
    const stem = studio.anim.name.replace(/[^\p{L}\p{N} _-]+/gu, '').trim() || 'animation';
    let folder = this.folder.value.trim();
    if (canAsk()) {
      const asked = await askFolder(T.title, stem);
      if (asked.kind !== 'path') return;
      folder = inDesktop() ? `${asked.path.replace(/[\\/]+$/, '')}/${stem}` : asked.path;
    } else if (!folder) { this.folder.focus(); return; }
    stopStage();
    this.busy = true;
    this.paint();
    const rest = stayAwake();
    try {
      const got = (await api.runLong('play.frames', { folder, animation: studio.anim.id, speed: linkSpeed(), fps: Number(this.fps.value()), width, height, view: 'current', ground: false, keep_frames: this.what === 'frames', ...(this.what === 'file' ? { video: `${stem}.mp4` } : {}) })).result as { frames: number; folder: string };
      notice(fill(T.saved, { n: got.frames, name: await savedIn(got.folder) }), 'ok');
      this.busy = false;
      this.close();
    } catch (err) {
      tellRefusal('play.frames', err);
    }
    rest();
    this.busy = false;
    this.paint();
  }
}

async function recordView(title: string): Promise<void> {
  try {
    const blob = await awake(() => record(sequence()));
    const made = videoFile(blob);
    const name = `${title.replace(/[^\p{L}\p{N} _-]+/gu, '').trim() || 'animation'}.${made.extension}`;
    if (!canAsk()) {
      download(blob, name);
      notice(fill(S.play.downloaded, { name }), 'ok');
      return;
    }
    const asked = await askSave(T.title, [{ name: made.name, extensions: [made.extension] }], name);
    if (asked.kind !== 'path') return;
    const path = asked.path.toLowerCase().endsWith(`.${made.extension}`) ? asked.path : `${asked.path}.${made.extension}`;
    await writeVideo(blob, path);
    notice(fill(S.play.saved, { name: await savedAt(path) }), 'ok');
  } catch (err) { noticeError(err); }
}

let dialog: VideoDialog | null = null;
export function saveVideo(): void {
  dialog ??= new VideoDialog();
  dialog.ask();
}

