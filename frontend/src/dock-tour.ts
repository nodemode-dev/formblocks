export const DOCK_KEY = 'formblocks.agentDock';

export const dockView = { open: (): boolean => false };

const read = (): Record<string, unknown> => {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(DOCK_KEY) ?? 'null');
    return kept && typeof kept === 'object' ? (kept as Record<string, unknown>) : {};
  } catch {
    return {};
  }
};

export function setDockTourSeen(on: boolean): void {
  const { seen: _old, ...rest } = read();
  try { localStorage.setItem(DOCK_KEY, JSON.stringify(on ? { ...rest, seen: true } : rest)); } catch { return; }
}
