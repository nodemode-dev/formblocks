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
  edit: {
    all: { title: 'Select All', summary: 'Select every visible part of the submodel being edited.' },
    invert: { title: 'Invert Selection', summary: 'Select every visible part that is not selected and let go of the rest.' },
    escape: { title: 'Step Back', summary: 'Drop the held part, then clear the selection, then leave the submodel being edited.' },
    del: { title: 'Delete', summary: 'Remove the selected parts from the model.' },
    duplicate: { title: 'Duplicate', summary: 'Copy the selection: one part is picked up as a ghost to drop; several are copied one grid step to the right.' },
    drop: { title: 'Drop', summary: 'Put the held part down where its ghost is.' },
    turn: { title: 'Turn', summary: 'Turn the selection or the held part a quarter turn clockwise, seen from above.' },
    turnBack: { title: 'Turn Back', summary: 'Turn the selection or the held part a quarter turn anticlockwise, seen from above.' },
    tip: { title: 'Tip', summary: 'Tip the selection or the held part a quarter turn about the left to right axis.' },
    tipBack: { title: 'Tip Back', summary: 'Tip the selection or the held part back a quarter turn about the left to right axis.' },
    roll: { title: 'Roll', summary: 'Roll the selection or the held part a quarter turn about the front to back axis.' },
    rollBack: { title: 'Roll Back', summary: 'Roll the selection or the held part back a quarter turn about the front to back axis.' },
    left: { title: 'Nudge Left', summary: 'Move the selection one grid step to the left.' },
    right: { title: 'Nudge Right', summary: 'Move the selection one grid step to the right.' },
    in: { title: 'Nudge Back', summary: 'Move the selection one grid step away from the front.' },
    out: { title: 'Nudge Forward', summary: 'Move the selection one grid step towards the front.' },
    up: { title: 'Nudge Up', summary: 'Move the selection one grid step up.' },
    down: { title: 'Nudge Down', summary: 'Move the selection one grid step down.' },
    fineLeft: { title: 'Nudge Left by One LDU', summary: 'Move the selection one LDU to the left.' },
    fineRight: { title: 'Nudge Right by One LDU', summary: 'Move the selection one LDU to the right.' },
    fineIn: { title: 'Nudge Back by One LDU', summary: 'Move the selection one LDU away from the front.' },
    fineOut: { title: 'Nudge Forward by One LDU', summary: 'Move the selection one LDU towards the front.' },
    fineUp: { title: 'Nudge Up by One LDU', summary: 'Move the selection one LDU up.' },
    fineDown: { title: 'Nudge Down by One LDU', summary: 'Move the selection one LDU down.' },
    hide: { title: 'Hide', summary: 'Hide the selected parts. Hiding changes only what is drawn and can be undone.' },
    showAll: { title: 'Show All', summary: 'Show every hidden part again.' },
    hideOthers: { title: 'Hide Others', summary: 'Hide every part except the selection.' },
    enter: { title: 'Edit Submodel', summary: 'Enter the selected use of a submodel to edit its parts in place.' },
    notAUse: 'Only a use of a submodel can be entered.',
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
