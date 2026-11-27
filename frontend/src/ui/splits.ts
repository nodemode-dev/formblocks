import { store, stored } from './dom';
import { onShellMounted } from './shell';
import { S } from './strings';

interface Edge { name: 'colours' | 'details'; prop: string; key: string; grows: 1 | -1; node: HTMLElement }

const STEP = 16;

function length(el: HTMLElement, prop: string): number {
  return parseFloat(getComputedStyle(el).getPropertyValue(prop)) || 0;
}

onShellMounted(({ hosts }) => {
  const right = hosts.right;
  const edge = (name: Edge['name'], grows: Edge['grows'], label: string): Edge => {
    const node = document.createElement('div');
    node.className = `ui-split ui-split-${name}`;
    node.tabIndex = 0;
    node.setAttribute('role', 'separator');
    node.setAttribute('aria-orientation', 'horizontal');
    node.setAttribute('aria-label', label);
    node.title = S.split.hint;
    right.append(node);
    return { name, prop: `--ui-${name}-h`, key: `formblocks.split.${name}`, grows, node };
  };
  const edges = [edge('colours', 1, S.split.colours), edge('details', -1, S.split.details)];
  const host = (e: Edge): HTMLElement => (e.name === 'colours' ? hosts.colours : hosts.details);
  const other = (e: Edge): Edge => (e === edges[0] ? edges[1]! : edges[0]!);

  const limits = (e: Edge): [number, number] => {
    const least = length(right, '--split-min');
    const room = right.clientHeight - host(other(e)).offsetHeight - length(right, '--split-tabs-min');
    return [least, Math.max(least, room)];
  };

  const set = (e: Edge, size: number, keep: boolean): void => {
    const [lo, hi] = limits(e);
    const value = `${Math.round(Math.min(hi, Math.max(lo, size)))}px`;
    if (right.style.getPropertyValue(e.prop) !== value) right.style.setProperty(e.prop, value);
    e.node.setAttribute('aria-valuenow', String(parseInt(value, 10)));
    if (keep) store(e.key, value);
  };

  const reset = (e: Edge): void => {
    right.style.removeProperty(e.prop);
    store(e.key, '');
  };

  for (const e of edges) {
    const saved = parseFloat(stored(e.key) ?? '');
    if (Number.isFinite(saved) && saved > 0) set(e, saved, false);
    let start = 0;
    let from = 0;
    e.node.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      e.node.setPointerCapture(event.pointerId);
      start = event.clientY;
      from = host(e).offsetHeight;
      e.node.classList.add('is-dragging');
    });
    e.node.addEventListener('pointermove', (event) => {
      if (!e.node.hasPointerCapture(event.pointerId)) return;
      set(e, from + (event.clientY - start) * e.grows, false);
    });
    const end = (event: PointerEvent): void => {
      if (!e.node.hasPointerCapture(event.pointerId)) return;
      e.node.releasePointerCapture(event.pointerId);
      e.node.classList.remove('is-dragging');
      set(e, host(e).offsetHeight, true);
    };
    e.node.addEventListener('pointerup', end);
    e.node.addEventListener('pointercancel', end);
    e.node.addEventListener('dblclick', () => reset(e));
    e.node.addEventListener('keydown', (event) => {
      const by = event.key === 'ArrowDown' ? STEP : event.key === 'ArrowUp' ? -STEP : 0;
      if (!by) return;
      event.preventDefault();
      event.stopPropagation();
      set(e, host(e).offsetHeight + by * e.grows, true);
    });
  }
  new ResizeObserver(() => {
    for (const e of edges) if (right.style.getPropertyValue(e.prop)) set(e, host(e).offsetHeight, false);
  }).observe(right);
});
