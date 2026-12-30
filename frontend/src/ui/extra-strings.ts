export const XT = {
  export: {
    note: 'Choose what the other program needs. Your choices are kept for the next export.',
    kind: 'File',
    kinds: { glb: 'GLB', obj: 'OBJ', stl: 'STL' },
    kindNotes: {
      glb: 'Colours, submodels, cameras and lights in one file.',
      obj: 'Smoothing groups and quads, with a material file beside it.',
      stl: 'Shape only, for 3D printing.',
    },
    size: 'Size',
    scene: 'Scene',
    real: 'Real',
    sizeNotes: {
      scene: 'A brick is 20 units wide, the size most 3D programs work with well.',
      realMetres: 'True size in metres: a brick is 0.008 wide.',
      realMm: 'True size in millimetres, right for a 3D printer.',
      sceneStl: 'A brick is 20 units wide. A printer would make it 2.5 times too large.',
    },
    quads: 'Quads',
    quadsNote: 'Joins the two triangles of a flat face.',
    path: 'Path',
  },
  stepsTouch: {
    label: 'Buttons for a finger',
    up: 'Move the step or part up',
    down: 'Move the step or part down',
    add: 'Tap to add: each part or step you tap joins the selection',
    remove: 'Tap to take out: each part or step you tap leaves the selection',
  },
};
