interface Brick { x: number; y: number; z: number; w: number; d: number; fill: string }

const HALF_W = 13;
const HALF_H = 7.5;
const TALL = 17;
const STUD = 4;

const BRICKS: Brick[] = [
  { x: 0, y: 0, z: 0, w: 4, d: 2, fill: 'var(--art-green)' },
  { x: 0, y: 2, z: 0, w: 4, d: 2, fill: 'var(--art-green)' },
  { x: 4, y: 0, z: 0, w: 2, d: 4, fill: 'var(--art-blue)' },
  { x: 0, y: 0, z: 1, w: 2, d: 2, fill: 'var(--art-yellow)' },
  { x: 2, y: 0, z: 1, w: 4, d: 2, fill: 'var(--accent-color)' },
];

const at = (x: number, y: number, z: number): [number, number] => [(x - y) * HALF_W, (x + y) * HALF_H - z * TALL];
const path = (points: Array<[number, number]>): string => `M${points.map(([a, b]) => `${a.toFixed(1)} ${b.toFixed(1)}`).join('L')}Z`;

function brick(b: Brick): string {
  const { x, y, z, w, d } = b;
  const top = path([at(x, y, z + 1), at(x + w, y, z + 1), at(x + w, y + d, z + 1), at(x, y + d, z + 1)]);
  const left = path([at(x, y + d, z + 1), at(x + w, y + d, z + 1), at(x + w, y + d, z), at(x, y + d, z)]);
  const right = path([at(x + w, y, z + 1), at(x + w, y + d, z + 1), at(x + w, y + d, z), at(x + w, y, z)]);
  let studs = '';
  for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) {
    const [cx, cy] = at(x + i + 0.5, y + j + 0.5, z + 1);
    const r = HALF_W * 0.52, h = HALF_H * 0.52;
    studs += `<path d="M${cx - r} ${cy - STUD}v${STUD}a${r} ${h} 0 0 0 ${2 * r} 0v-${STUD}z" fill="#000000" fill-opacity=".16"/><ellipse cx="${cx}" cy="${cy - STUD}" rx="${r}" ry="${h}" fill="#ffffff" fill-opacity=".2"/>`;
  }
  return `<g fill="${b.fill}"><path d="${top}"/><path d="${left}"/><path d="${right}"/><path d="${left}" fill="#000000" fill-opacity=".2"/><path d="${right}" fill="#000000" fill-opacity=".38"/>${studs}</g>`;
}

export const homeArt = (): string => `<svg viewBox="-62 -46 150 128" role="presentation" aria-hidden="true">${BRICKS.map(brick).join('')}</svg>`;
