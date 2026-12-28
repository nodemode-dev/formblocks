export const TL = {
  full: {
    cmd: { title: 'Full Screen', summary: 'Hide Android\'s status bar and navigation bar, or bring them back. Swipe from the edge to see them for a moment.' },
    status: { label: 'Hide the status bar', note: 'The row with the clock at the top. Swipe down from the edge to see it for a moment.' },
    navigation: { label: 'Hide the navigation bar', note: 'The row with Back and Home. Swipe in from the edge to see it for a moment.' },
  },
  pivot: {
    tool: { title: 'Pivot Tool', summary: 'Move the point the selection turns around: choose a stud or any point on a part, or drag the dot or one of its arrows. N again, V or Esc ends it.' },
    rail: 'Pivot',
    sign: 'Choose the new turning point on a part, or drag the dot or an arrow',
    at: 'Pivot at {x}, {y}, {z} LDU',
    first: 'Choose the part whose turning point you want to move',
    stop: 'Stop the pivot tool',
    nothing: 'This part already turns around its own middle or joint. To move that point, use the Pivot Tool.',
  },
  freeze: {
    cmd: { title: 'Freeze Selection', summary: 'Freeze the selected parts: they stay in view in an icy colour, but clicks and boxes go past them, so you can work on what is in front or behind.' },
    all: { title: 'Unfreeze All', summary: 'Let every frozen part be selected again.' },
    short: 'Freeze',
    one: 'Unfreeze This Part',
    count: 'Unfreeze All ({n})',
    row: 'Unfreeze',
    say: 'This part is frozen. Unfreeze it to select it.',
    none: 'No part is frozen.',
    pick: 'Select the parts you want to freeze first.',
  },
  glow: {
    label: 'Glow',
    note: 'How brightly the part shines in its own colour. 0 is off.',
    cmd: { title: 'Glow On or Off', summary: 'Make the selected parts shine in their own colours, or stop them. Details has a slider for how bright.' },
    pick: 'Select the parts you want to glow first.',
  },
};
