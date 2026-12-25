export const W = {
  bar: 'Workspaces',
  names: { build: 'Build', scene: 'Scene', animate: 'Animate', manual: 'Manual' },
  cmd: {
    build: { title: 'Build Workspace', summary: 'Place parts, colour them and arrange the steps.' },
    scene: { title: 'Scene Workspace', summary: 'Set the lights, the cameras and how the model is shown.' },
    animate: { title: 'Animate Workspace', summary: 'Play the build as an animation and save it as a video.' },
    manual: { title: 'Manual Workspace', summary: 'Lay out the building manual and make it.' },
  },
  empty: {
    scene: 'Choose how the model is shown.',
    animate: 'Watch the model build itself.',
    manual: 'Turn the steps of this model into a building manual.',
  },
  part: {
    left: 'Left panel',
    right: 'Right panel',
    value: '{label}, value',
    colour: 'Six digit colour code',
    move: 'Move {name}',
    moveHint: 'Drag to change the order, or use Alt+Up and Alt+Down',
    moved: '{name} is now {n} of {of}',
    rename: 'New name',
    height: 'Height of the bottom panel',
  },
};
