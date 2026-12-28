export const TK = {
  page: 'Touch and handles',
  turnKeys: 'Turning keys',
  moveKeys: 'Moving and editing keys',
  stick: 'Turn the view: push further to turn faster',
  keys: {
    label: 'Keys over the 3D view',
    note: 'Nine keys for tipping, turning, nudging up and down, copying, deleting and stepping back.',
    values: { auto: 'On touch screens', on: 'Always', off: 'Never' } as Record<string, string>,
  },
  side: {
    label: 'Turning keys side',
    note: 'The hand that has the turning keys. The stick and the other keys go to the other hand.',
    values: { right: 'Right hand', left: 'Left hand' } as Record<string, string>,
  },
  size: {
    label: 'Key and stick size',
    values: { small: 'Small', medium: 'Medium', large: 'Large' } as Record<string, string>,
  },
  lift: {
    label: 'Nudge Up and Nudge Down move by',
    note: '8 LDU is one plate high and 24 is one brick. 10 leaves parts between plate heights.',
    values: { grid: 'The grid step ({n} LDU now)', plate: 'One plate, 8 LDU', half_stud: '10 LDU, half a stud', brick: 'One brick, 24 LDU' } as Record<string, string>,
  },
  speed: { label: 'Stick speed', note: 'How fast the view turns with the stick pushed all the way.' },
  mouse: { label: 'Show the stick with a mouse too', note: 'On a touch screen the stick is always there.' },
  wheel: {
    label: 'Two fingers on a trackpad',
    note: 'The wheel of a mouse always zooms. Choose Zoom when your mouse or trackpad is taken for the other.',
    values: { auto: 'Turn the view', zoom: 'Zoom' } as Record<string, string>,
  },
  handles: { label: 'Size of the move and turn handles', note: 'Arrows, squares, rings and the pivot dot. Until you choose, 100% with a mouse and 150% on a touch screen.' },
};
