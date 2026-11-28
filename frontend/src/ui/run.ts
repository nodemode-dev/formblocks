import { api, ApiError, type RunAnswer } from '../io/api';
import type { CatalogueCommand } from '../io/catalogue';
import { notice, noticeError } from './notice';
import { ParamForm } from './param-form';
import { S, fill } from './strings';

export async function runCommand(name: string, params: Record<string, unknown> = {}): Promise<boolean> {
  return (await runFor(name, params)) !== null;
}

export async function runFor(name: string, params: Record<string, unknown> = {}): Promise<RunAnswer | null> {
  try {
    return await api.run(name, params);
  } catch (err) {
    tellRefusal(name, err);
    return null;
  }
}

export function tellRefusal(name: string, err: unknown): void {
  if (err instanceof ApiError && err.status !== 0) notice(fill(S.refused, { why: err.message.replace(/\.$/, ''), command: name }), 'error');
  else noticeError(err);
}

export async function undo(): Promise<void> {
  try { await api.undo(); } catch (err) { noticeError(err); }
}

export async function redo(): Promise<void> {
  try { await api.redo(); } catch (err) { noticeError(err); }
}

let form: ParamForm | null = null;

export function invoke(cmd: CatalogueCommand): void {
  if (!cmd.params.length) { void runCommand(cmd.name); return; }
  form ??= new ParamForm(runCommand);
  form.show(cmd);
}
