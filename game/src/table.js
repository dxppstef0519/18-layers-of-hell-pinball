// The 18 Layers of Hell playfield, in table coordinates (600 wide, 800 tall, y down).
// buildHellTable() returns every collider and sensor the physics and rules need:
//   segments  wall pieces (kind: wall | rubber | slingshot | drop | standup, some one-way gates)
//   circles   round bodies (kind: bumper | post)
//   flippers  the two flipper capsules
//   sensors   invisible scoring zones (lanes, ramp mouth, saucer, spinner, outlanes)
//   rampPath / wirePath  elevated routes the ball rides kinematically
//
// Layout, top to bottom: plunger lane on the right feeds the arch; five S-A-T-A-N rollover
// lanes under the hell-gate arch; three ghost-flame skull pop bumpers; a left Yellow Springs ramp
// that loops back to the left inlane; a right Naihe Bridge orbit with a spinner; Yama's
// Court saucer guarded by a four-bowl Meng Po soup drop bank; Book of Life & Death standups;
// slingshots; inlanes, outlanes (left one has Meng Po's kickback); flippers.

import { makeFlipper } from './physics.js';

const DEG = Math.PI / 180;

function seg(x1, y1, x2, y2, opts = {}) {
  return { x1, y1, x2, y2, rest: 0.35, kind: 'wall', ...opts };
}
function post(x, y, r = 7) {
  return { x, y, r, kind: 'post', rest: 0.6 };
}

/** Points along the top arch (an ellipse) from the left wall to the plunger lane. */
export function hellGateArchPoints() {
  const points = [];
  for (let deg = 180; deg >= 0; deg -= 3) {
    const a = deg * DEG;
    points.push({ x: 301 + 275 * Math.cos(a), y: 158 - 136 * Math.sin(a) });
  }
  return points;
}

export const LANE_LETTERS = ['S', 'A', 'T', 'A', 'N'];
export const LANE_CENTERS = [105, 175, 245, 315, 385];
export const BUMPER_SPOTS = [
  { x: 175, y: 294 },
  { x: 305, y: 248 },
  { x: 425, y: 294 },
];
export const DROP_CENTERS = [208, 268, 328, 388];
export const DROP_Y = 558;
export const SAUCER = { x: 300, y: 455, captureRadius: 19 };
export const PLUNGER = { x: 556, restY: 757, floorY: 768 };

/** Catmull-Rom sampling of a path through control points, for ramps and wireforms. */
export function samplePath(points, samplesPerSpan = 24) {
  const pts = [points[0], ...points, points[points.length - 1]];
  const out = [];
  for (let i = 1; i < pts.length - 2; i += 1) {
    const [p0, p1, p2, p3] = [pts[i - 1], pts[i], pts[i + 1], pts[i + 2]];
    for (let j = 0; j < samplesPerSpan; j += 1) {
      const t = j / samplesPerSpan;
      const t2 = t * t, t3 = t2 * t;
      out.push({
        x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
        y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
      });
    }
  }
  out.push({ ...points[points.length - 1] });
  // Cumulative lengths so the ball can ride at a steady speed.
  let total = 0;
  for (let i = 0; i < out.length; i += 1) {
    if (i > 0) total += Math.hypot(out[i].x - out[i - 1].x, out[i].y - out[i - 1].y);
    out[i].dist = total;
  }
  out.totalLength = total;
  return out;
}

/** Position and heading at distance d along a sampled path. */
export function pathPointAt(path, d) {
  const clamped = Math.max(0, Math.min(path.totalLength, d));
  let lo = 0, hi = path.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (path[mid].dist < clamped) lo = mid + 1; else hi = mid;
  }
  const b = path[lo];
  const a = path[Math.max(0, lo - 1)];
  const span = Math.max(0.001, b.dist - a.dist);
  const t = (clamped - a.dist) / span;
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    angle: Math.atan2(b.y - a.y, b.x - a.x),
  };
}

export function buildHellTable() {
  const segments = [];
  const circles = [];

  // Outer walls and the top arch.
  segments.push(seg(26, 158, 26, 712)); // left wall
  segments.push(seg(576, 158, 576, 800)); // right wall (plunger lane outer)
  const arch = hellGateArchPoints();
  for (let i = 0; i < arch.length - 1; i += 1) {
    segments.push(seg(arch[i].x, arch[i].y, arch[i + 1].x, arch[i + 1].y, { rest: 0.12, kind: 'guide' }));
  }
  // Apron slopes that funnel drained balls to the middle.
  segments.push(seg(26, 712, 172, 802, { rest: 0.2 }));
  segments.push(seg(536, 712, 428, 802, { rest: 0.2 }));

  // Plunger lane: divider and floor. The divider top curves left into the inner arch
  // guide (below), forming the channel that bends a plunged ball around the arch and
  // keeps field balls out of the lane.
  segments.push(seg(536, 196, 536, 768, { rest: 0.3 }));
  segments.push(seg(536, 768, 576, 768, { rest: 0.1 }));
  circles.push(post(536, 196, 7));

  // S-A-T-A-N rollover lane dividers, tops following the arch.
  for (const x of [70, 140, 210, 280, 350, 420]) {
    const guideY = 158 - 98 * Math.sqrt(Math.max(0, 1 - ((x - 301) / 237) ** 2));
    segments.push(seg(x, Math.min(146, guideY + 14), x, 148, { rest: 0.3 }));
    circles.push(post(x, 150, 6));
  }

  // Ghost-flame skull pop bumpers and the rubber posts between them.
  BUMPER_SPOTS.forEach((spot, id) => {
    circles.push({ x: spot.x, y: spot.y, r: 33, kind: 'bumper', id, lastHit: -1 });
  });
  circles.push(post(240, 306));
  circles.push(post(370, 306));

  // Yellow Springs ramp mouth funnel (left side); the tube itself is an elevated path.
  segments.push(seg(134, 540, 98, 460, { rest: 0.35 }));
  circles.push(post(98, 458, 6));
  circles.push(post(134, 540, 6));

  // Left return flap: a ball coming around the arch slides off this rail into the
  // rollover lanes instead of draining straight down the left outlane.
  segments.push(seg(30, 112, 116, 172, { rest: 0.25, kind: 'guide', oneWay: true }));

  // Right orbit channel and its spinner; the return wireform crosses over the outlane.
  segments.push(seg(500, 640, 500, 238, { rest: 0.3 }));
  circles.push(post(500, 640, 6));
  circles.push(post(500, 238, 6));

  // Book of Life & Death standup targets flanking and guarding Yama's Court.
  segments.push(seg(212, 426, 212, 470, { kind: 'standup', id: 0, rest: 0.55 }));
  segments.push(seg(388, 426, 388, 470, { kind: 'standup', id: 1, rest: 0.55 }));
  segments.push(seg(276, 366, 324, 366, { kind: 'standup', id: 2, rest: 0.55 }));
  circles.push(post(262, 472));
  circles.push(post(338, 472));

  // Four-bowl Meng Po soup drop target bank guarding Yama's Court.
  const dropSegments = DROP_CENTERS.map((cx, id) =>
    seg(cx - 19, DROP_Y, cx + 19, DROP_Y, { kind: 'drop', id, rest: 0.45 }));
  segments.push(...dropSegments);

  // Inner arch guide: a rail inside the arch forming the channel a plunged or orbited
  // ball rides around the top, exiting over the left lanes.
  for (let deg = 150; deg > 30; deg -= 4) {
    const a1 = deg * DEG;
    const a2 = (deg - 4) * DEG;
    segments.push(seg(
      301 + 237 * Math.cos(a1), 158 - 98 * Math.sin(a1),
      301 + 237 * Math.cos(a2), 158 - 98 * Math.sin(a2),
      { rest: 0.12, kind: 'guide' },
    ));
  }
  circles.push(post(301 + 237 * Math.cos(150 * DEG), 158 - 98 * Math.sin(150 * DEG), 6));
  // The guide's right end sweeps down to the plunger divider, bending the lane exit.
  const guideEnd = { x: 301 + 237 * Math.cos(30 * DEG), y: 158 - 98 * Math.sin(30 * DEG) };
  segments.push(seg(guideEnd.x, guideEnd.y, 526, 150, { rest: 0.12, kind: 'guide' }));
  segments.push(seg(526, 150, 536, 196, { rest: 0.12, kind: 'guide' }));

  // Slingshots: the long diagonal face kicks.
  segments.push(seg(162, 600, 162, 656, { rest: 0.3 }));
  segments.push(seg(162, 656, 228, 656, { rest: 0.3 }));
  segments.push(seg(162, 600, 228, 656, { kind: 'slingshot', id: 0, rest: 0.4 }));
  segments.push(seg(438, 600, 438, 656, { rest: 0.3 }));
  segments.push(seg(438, 656, 372, 656, { rest: 0.3 }));
  segments.push(seg(372, 656, 438, 600, { kind: 'slingshot', id: 1, rest: 0.4 }));
  circles.push(post(162, 600, 6));
  circles.push(post(438, 600, 6));

  // Inlane floor rails (the ball rolls down them to the flipper) and outlane dividers.
  segments.push(seg(64, 676, 222, 724, { rest: 0.3 })); // left inlane floor
  segments.push(seg(64, 580, 64, 700, { rest: 0.3 })); // left outlane divider
  circles.push(post(64, 580, 7));
  segments.push(seg(462, 676, 378, 724, { rest: 0.3 })); // right inlane floor
  segments.push(seg(462, 580, 462, 700, { rest: 0.3 })); // right outlane divider
  circles.push(post(462, 580, 7));

  const flippers = [
    makeFlipper(205, 735, 82, 33 * DEG, -30 * DEG, 'left'),
    makeFlipper(395, 735, 82, 180 * DEG - 33 * DEG, 180 * DEG + 30 * DEG, 'right'),
  ];

  const rampPath = samplePath([
    { x: 68, y: 505 }, { x: 52, y: 385 }, { x: 54, y: 262 }, { x: 78, y: 170 },
    { x: 128, y: 128 }, { x: 172, y: 168 }, { x: 184, y: 272 }, { x: 168, y: 396 },
    { x: 140, y: 522 }, { x: 104, y: 600 }, { x: 86, y: 638 },
  ]);
  const wirePath = samplePath([
    { x: 518, y: 648 }, { x: 514, y: 692 }, { x: 492, y: 716 },
    { x: 466, y: 696 }, { x: 452, y: 648 }, { x: 450, y: 620 },
  ]);

  const sensors = {
    lanes: LANE_CENTERS.map((cx, id) => ({ id, x: cx - 30, y: 92, w: 60, h: 92 })),
    rampMouth: { x: 34, y: 424, w: 114, h: 120 },
    spinner: { x: 498, y: 288, w: 40, h: 24 },
    orbitTop: { x: 396, y: 44, w: 84, h: 96 },
    outlaneLeft: { x: 28, y: 596, w: 34, h: 96 },
    outlaneRight: { x: 464, y: 596, w: 34, h: 96 },
    inlaneLeft: { x: 66, y: 596, w: 84, h: 80 },
    inlaneRight: { x: 440, y: 596, w: 20, h: 80 },
  };

  return { segments, circles, flippers, dropSegments, rampPath, wirePath, sensors };
}
