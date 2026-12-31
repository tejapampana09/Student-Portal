// The five strokes of portal-logo.png, traced clockwise on its 512 × 512 grid.
// The offsets open small gaps between the strokes at the crest of the turn.
const strokes = [
  {
    offset: [-4, -32, 6],
    xy: [
      169, 38, 343, 38, 434, 108, 341, 180, 307, 154, 367, 107, 337, 83, 175, 83, 145, 106, 300, 227, 300, 294, 256, 328,
      63, 178, 63, 124, 256, 274, 256, 247, 78, 108,
    ],
  },
  {
    offset: [-1, -21, 2],
    xy: [
      331, 106, 307, 125, 236, 125, 340, 207, 340, 360, 256, 424, 172, 359, 172, 289, 256, 353, 321, 302, 321, 217, 180,
      106,
    ],
  },
  {
    offset: [0, 26, 0],
    xy: [
      449, 124, 449, 147, 379, 201, 379, 379, 256, 475, 133, 379, 133, 282, 63, 228, 63, 204, 152, 273, 152, 370, 256,
      450, 360, 370, 360, 192,
    ],
  },
  { offset: [42, 10, -8], xy: [449, 174, 449, 346, 403, 382, 403, 209] },
  { offset: [-48, 16, 10], xy: [63, 255, 109, 291, 109, 382, 63, 346] },
];

export const INTRO_MS = 1850;

// Smoothstep keeps position and velocity continuous where beats meet.
export function ease(ms: number, from: number, to: number) {
  const t = Math.max(0, Math.min(1, (ms - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

type Point = { x: number; y: number };
const xy = ({ x, y }: Point) => x.toFixed(1) + ' ' + y.toFixed(1);

export function projectMark(ms: number) {
  const swing = ease(ms, 0, 475) - ease(ms, 475, 990);
  const recoil = ease(ms, 475, 990) - ease(ms, 990, 1310);
  const yaw = -0.89 * swing + 0.29 * recoil;
  const pitch = -0.27 * swing + 0.15 * recoil;
  const cy = Math.cos(yaw),
    sy = Math.sin(yaw);
  const cx = Math.cos(pitch),
    sx = Math.sin(pitch);
  const spread = ease(ms, 50, 480) - ease(ms, 480, 970);
  const depth = 24 * (ease(ms, 0, 300) - ease(ms, 990, 1310));

  // Perspective projection of both caps. Positive Z points toward the camera.
  function project(x: number, y: number, z: number): Point {
    const rz = z * cy - x * sy;
    const zoom = 1150 / (1150 - (rz * cx + y * sx));
    return { x: (x * cy + z * sy) * zoom, y: (y * cx - rz * sx) * zoom };
  }

  let face = '';
  const sides = ['', '', ''];
  for (const { offset, xy: vertices } of strokes) {
    const front: Point[] = [],
      back: Point[] = [];
    for (let i = 0; i < vertices.length; i += 2) {
      const x = vertices[i] - 256 + spread * offset[0];
      const y = vertices[i + 1] - 256 + spread * offset[1];
      front.push(project(x, y, spread * offset[2] + depth));
      back.push(project(x, y, spread * offset[2] - depth));
    }
    face += 'M' + front.map(xy).join('L') + 'Z';

    // Cull hidden walls, then batch the visible quads by light direction.
    // At most three native paths are needed for the walls.
    for (let i = 0; i < front.length; i++) {
      const j = (i + 1) % front.length;
      const a = front[i],
        b = front[j],
        c = back[i];
      const dx = b.x - a.x,
        dy = b.y - a.y;
      if (dx * (c.y - a.y) >= dy * (c.x - a.x)) continue;
      const light = (dx - 0.38 * dy) / Math.hypot(dx, dy);
      const shade = light < -0.15 ? 0 : light < 0.45 ? 1 : 2;
      sides[shade] += 'M' + [a, b, back[j], c].map(xy).join('L') + 'Z';
    }
  }
  return { face, sides };
}
