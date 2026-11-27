export interface Metrics { size: number; gap: number; headGap: number; sectionGap: number }

export interface Section { head: HTMLElement; items: HTMLElement[] }

export function readMetrics(probe: HTMLElement): Metrics {
  const style = getComputedStyle(probe);
  return {
    size: probe.offsetWidth,
    gap: parseFloat(style.marginRight) || 0,
    headGap: parseFloat(style.paddingBottom) || 0,
    sectionGap: parseFloat(style.marginBottom) || 0,
  };
}

function place(node: HTMLElement, x: number, y: number): void {
  const at = `translate(${x}px, ${y}px)`;
  if (node.style.transform !== at) node.style.transform = at;
}

export function layoutSections(canvas: HTMLElement, sections: Section[], m: Metrics): void {
  const width = canvas.clientWidth;
  const step = m.size + m.gap;
  const cols = Math.max(1, Math.floor((width + m.gap) / step));
  let y = 0;
  let first = true;
  for (const section of sections) {
    if (section.items.length === 0) continue;
    if (!first) y += m.sectionGap;
    first = false;
    place(section.head, 0, y);
    y += section.head.offsetHeight + m.headGap;
    section.items.forEach((item, i) => place(item, (i % cols) * step, y + Math.floor(i / cols) * step));
    y += Math.ceil(section.items.length / cols) * step - m.gap;
  }
  const height = `${Math.max(0, y)}px`;
  if (canvas.style.height !== height) canvas.style.height = height;
}

export function layoutRow(list: HTMLElement, m: Metrics): void {
  const step = m.size + m.gap;
  (Array.from(list.children) as HTMLElement[]).forEach((item, i) => place(item, i * step, 0));
}
