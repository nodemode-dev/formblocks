export const S = {
  app: 'FormBlocks',
  untitled: 'Untitled',
  unsaved: 'Unsaved changes',
  region: {
    parts: 'Parts palette',
    viewport: 'Viewport',
    right: 'Colours, model and details',
    colours: 'Colour palette',
    tabs: 'Model and steps',
    details: 'Details',
    strip: 'Steps',
    status: 'Status',
    fileTools: 'File',
    editTools: 'Edit and window',
  },
  keys: { ArrowLeft: 'Left', ArrowRight: 'Right', ArrowUp: 'Up', ArrowDown: 'Down', ',': 'Comma', '.': 'Full stop', '\\': 'Backslash', Escape: 'Esc', Delete: 'Delete', Backspace: 'Backspace', Enter: 'Enter', Home: 'Home', End: 'End', Space: 'Space' } as Record<string, string>,
  keyMod: { mac: 'Cmd', other: 'Ctrl' },
  keyAlt: { mac: 'Option', other: 'Alt' },
  group: { file: 'File', edit: 'Edit', view: 'View', select: 'Select', model: 'Model', step: 'Step', window: 'Window', help: 'Help' },
  cmd: {
    searchParts: { title: 'Search Parts', summary: 'Put the cursor in the parts palette\'s search box.' },
  },
  place: {
    holding: 'Holding {part}: click or Space to drop, R to turn, Esc to stop.',
    blocked: 'That place overlaps another part.',
  },
  menu: 'Menu',
  close: 'Close',
  cancel: 'Cancel',
  waiting: 'Waiting for the engine.',
  regionLoading: 'Loading',
};

export function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function fill(text: string, values: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in values ? String(values[k]) : m));
}
