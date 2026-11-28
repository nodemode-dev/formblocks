export interface Metrics { size: number; gap: number; headGap: number; sectionGap: number }

export interface Section { head: HTMLElement; items: HTMLElement[]; rows?: number }

export function columns(canvas: HTMLElement, m: Metrics): number {
  return Math.max(1, Math.floor((canvas.clientWidth + m.gap) / (m.size + m.gap)));
}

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
  const step = m.size + m.gap;
  const cols = columns(canvas, m);
  let y = 0;
  let first = true;
  for (const section of sections) {
    if (section.items.length === 0 && !section.rows) continue;
    if (!first) y += m.sectionGap;
    first = false;
    place(section.head, 0, y);
    y += section.head.offsetHeight + m.headGap;
    section.items.forEach((item, i) => place(item, (i % cols) * step, y + Math.floor(i / cols) * step));
    y += Math.max(section.rows ?? 0, Math.ceil(section.items.length / cols)) * step - m.gap;
  }
  const height = `${Math.max(0, y)}px`;
  if (canvas.style.height !== height) canvas.style.height = height;
  snapMarks(canvas, Math.ceil(Math.max(0, y) / step), step);
}

function snapMarks(canvas: HTMLElement, rows: number, step: number): void {
  const marks = canvas.getElementsByClassName('cp-mark');
  for (let i = marks.length; i < rows; i++) {
    const mark = document.createElement('span');
    mark.className = 'cp-mark';
    mark.setAttribute('aria-hidden', 'true');
    mark.style.top = `${i * step}px`;
    canvas.appendChild(mark);
  }
  for (let i = 0; i < marks.length; i++) {
    const mark = marks[i] as HTMLElement;
    if (mark.hidden !== i >= rows) mark.hidden = i >= rows;
  }
}
