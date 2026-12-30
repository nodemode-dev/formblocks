import { commands, type WindowCommand } from './commands';
import { S } from './strings';

interface Fold { fold: keyof typeof S.folds; face: string; ids: string }
type Part = string | Fold;

export type Row = { kind: 'command'; cmd: WindowCommand } | { kind: 'fold'; id: string; name: string; icon: string; rows: WindowCommand[] } | { kind: 'rule'; id: string };

const G = S.group;

const ORDER: Record<string, Part[]> = {
  [G.file]: [
    'file.new file.open file.save file.saveAs',
    'file.export file.picture file.render file.video file.manual',
    'file.*',
    'favourites.*',
  ],
  [G.edit]: [
    'edit.undo edit.redo',
    'edit.cut edit.copy edit.paste edit.duplicate edit.duplicateInPlace edit.delete',
    { fold: 'tools', face: 'view.railCustomise', ids: 'edit.handles edit.pivotTool edit.movePivot edit.joinTool edit.hingeTool colours.brush edit.stamp colours.sampler edit.hideTool place.drop' },
    { fold: 'move', face: 'edit.handles', ids: 'edit.nudgeLeft edit.nudgeRight edit.nudgeIn edit.nudgeOut edit.nudgeUp edit.nudgeDown edit.fineLeft edit.fineRight edit.fineIn edit.fineOut edit.fineUp edit.fineDown' },
    { fold: 'turn', face: 'edit.turn', ids: 'edit.turn edit.turnBack edit.tip edit.tipBack edit.roll edit.rollBack edit.turnLeft edit.turnRight edit.turnUp edit.turnDown edit.turnStep edit.turnStepBack edit.tipStep edit.tipStepBack edit.rollStep edit.rollStepBack edit.turnHalfLeft edit.turnHalfRight edit.turnHalfUp edit.turnHalfDown edit.pivotReset' },
    { fold: 'build', face: 'build.panel', ids: 'build.panel flex.panel build.arrayTool build.stackTool build.chainTool build.wallTool build.checkTool' },
    'edit.mirror edit.mirrorZ',
    'edit.hide edit.hideOthers edit.showAll',
    'edit.freeze edit.unfreezeAll',
    'edit.glow edit.materials edit.materialMaker',
    'parts.focus',
    'edit.*',
    'prefs.open prefs.providers',
  ],
  [G.view]: [
    'workspace.build workspace.scene workspace.animate workspace.manual workspace.*',
    'view.fit view.fitSelection view.zoomIn view.zoomOut view.projection',
    { fold: 'cube', face: 'view.iso', ids: 'view.front view.back view.left view.right view.top view.bottom view.iso' },
    { fold: 'layout', face: 'view.layoutQuad', ids: 'view.layoutSingle view.layoutQuad view.layoutHorizontal view.layoutVertical' },
    { fold: 'display', face: 'view.displayPanel', ids: 'view.displayPanel view.wireframe view.xray view.edges view.smooth view.realistic view.connectorRings view.groundGrid scene.marks prefs.space' },
    { fold: 'grid', face: 'snap.toggle', ids: 'snap.toggle grid.next grid.prev angle.next angle.prev edit.arrowsTurn transform.toggle' },
    { fold: 'rules', face: 'overlap.toggle', ids: 'overlap.* floor.toggle joint.limits.toggle' },
    { fold: 'cameras', face: 'scene.addCamera', ids: 'scene.addCamera step.cameraSet step.cameraClear path.*' },
    'view.fullScreen',
    'view.playBuild submodel.alone',
    'view.toolRail view.clear view.shows view.arrange view.railCustomise view.contextMenu view.panelWidthsReset',
    'view.*',
    { fold: 'size', face: 'view.uiActualSize', ids: 'view.uiZoomIn view.uiZoomOut view.uiActualSize' },
  ],
  [G.window]: [
    'panel.* panel.new view.panelsLock view.layout_reset',
    { fold: 'workspaces', face: 'workspace.saveAs', ids: 'workspace.saveAs workspace.update workspace.customise workspaces.*' },
    { fold: 'tabs', face: 'tabs.new', ids: 'tabs.*' },
    'app.home palette.open theme.toggle',
    'dock.toggle dock.assistant dock.terminal dock.tour',
    { fold: 'agents', face: 'dock.install.claude', ids: 'dock.install.*' },
  ],
};

const listed = (area: string): WindowCommand[] => {
  const areas = Object.values(G);
  return commands.all().filter((c) => c.listed?.() !== false && (c.group === area || (area === G.window && !areas.includes(c.group))));
};

export function arranged(area: string): Row[] {
  const left = new Map(listed(area).map((c) => [c.id, c]));
  const parts = ORDER[area] ?? [];
  const named = new Set(parts.flatMap((p) => (typeof p === 'string' ? p : p.ids).split(' ')));
  const take = (ids: string): WindowCommand[] => ids.split(' ').flatMap((id) => {
    const own = id.endsWith('*') ? [...left.values()].filter((c) => c.id.startsWith(id.slice(0, -1)) && !named.has(c.id)) : [left.get(id)];
    return own.filter((c): c is WindowCommand => !!c && left.delete(c.id));
  });
  const blocks: Row[][] = [];
  let folds: Row[] | null = null;
  for (const part of parts) {
    if (typeof part === 'string') {
      const own = take(part);
      if (own.length) blocks.push(own.map((cmd) => ({ kind: 'command', cmd })));
      if (own.length) folds = null;
      continue;
    }
    const rows = take(part.ids);
    const [only] = rows;
    if (!only) continue;
    if (!folds) blocks.push(folds = []);
    folds.push(rows.length === 1 ? { kind: 'command', cmd: only } : { kind: 'fold', id: part.fold, name: S.folds[part.fold], icon: commands.get(part.face)?.icon ?? only.icon, rows });
  }
  const families = new Map<string, WindowCommand[]>();
  for (const c of left.values()) {
    const family = c.id.split('.')[0] ?? '';
    families.set(family, [...families.get(family) ?? [], c]);
  }
  for (const own of families.values()) blocks.push(own.map((cmd) => ({ kind: 'command', cmd })));
  return blocks.flatMap((rows, i): Row[] => (i ? [{ kind: 'rule', id: String(i) }, ...rows] : rows));
}

export const menuAreas = (): string[] => Object.values(G);
