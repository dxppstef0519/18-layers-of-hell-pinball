// Ball physics: gravity, wall segments, round posts and bumpers, rotating flippers.
// Everything is plain 2D in table coordinates (600x800, y down). Collisions push the ball
// out of the surface and reflect its velocity; special surfaces (slingshot faces, drop
// targets, standups, pop bumpers) report an event so the rules can score them.

import { BALL_RADIUS, GRAVITY, MAX_BALL_SPEED } from './config.js';

export function makeBall(x, y) {
  return {
    x, y, vx: 0, vy: 0, r: BALL_RADIUS,
    mode: 'lane', // lane | play | ramp | saucer | drain | gone
    trail: [],
    rampT: 0, rampSpeed: 0,
    saucerTimer: 0,
    spin: 0,
    stuckTime: 0,
    orbitArmedAt: -99,
    lastLane: -1,
  };
}

function clampSpeed(ball) {
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > MAX_BALL_SPEED) {
    ball.vx *= MAX_BALL_SPEED / speed;
    ball.vy *= MAX_BALL_SPEED / speed;
  }
}

/** Reflect velocity about a surface normal with restitution and a whisper of friction. */
function bounce(ball, nx, ny, restitution, friction = 0.015) {
  const vn = ball.vx * nx + ball.vy * ny;
  if (vn >= 0) return false;
  ball.vx -= (1 + restitution) * vn * nx;
  ball.vy -= (1 + restitution) * vn * ny;
  // Tangential friction: rubber and wood steal a little sideways speed.
  const tx = -ny, ty = nx;
  const vt = ball.vx * tx + ball.vy * ty;
  ball.vx -= vt * friction * tx;
  ball.vy -= vt * friction * ty;
  return true;
}

/**
 * Collide the ball with one wall segment {x1,y1,x2,y2,rest,kind,id,oneWay}.
 * A one-way segment only blocks the ball coming from its front side (gates).
 */
export function collideSegment(ball, seg, events) {
  const dx = seg.x2 - seg.x1;
  const dy = seg.y2 - seg.y1;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((ball.x - seg.x1) * dx + (ball.y - seg.y1) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = seg.x1 + dx * t;
  const cy = seg.y1 + dy * t;
  let nx = ball.x - cx;
  let ny = ball.y - cy;
  const dist = Math.hypot(nx, ny);
  if (dist >= ball.r || dist === 0) return;
  nx /= dist; ny /= dist;
  if (seg.oneWay) {
    // Front normal is the left side of the segment direction; pass freely from behind.
    const frontX = dy / Math.sqrt(len2);
    const frontY = -dx / Math.sqrt(len2);
    if (nx * frontX + ny * frontY < 0) return;
  }
  ball.x = cx + nx * ball.r;
  ball.y = cy + ny * ball.r;
  const hit = bounce(ball, nx, ny, seg.rest ?? 0.35, seg.kind === 'guide' ? 0 : 0.015);
  if (!hit) return;
  if (seg.kind === 'slingshot') {
    ball.vx += nx * 560;
    ball.vy += ny * 560;
    events.push({ type: 'slingshot', id: seg.id, x: cx, y: cy });
  } else if (seg.kind === 'drop' || seg.kind === 'standup') {
    events.push({ type: seg.kind, id: seg.id, x: cx, y: cy, power: Math.hypot(ball.vx, ball.vy) });
  } else if (seg.kind === 'rubber') {
    events.push({ type: 'rubber', x: cx, y: cy });
  }
}

/** Collide with a round body {x,y,r,kind,id}: posts bounce, pop bumpers kick hard. */
export function collideCircle(ball, body, events, now) {
  let nx = ball.x - body.x;
  let ny = ball.y - body.y;
  const minDist = ball.r + body.r;
  const dist = Math.hypot(nx, ny);
  if (dist >= minDist || dist === 0) return;
  nx /= dist; ny /= dist;
  ball.x = body.x + nx * minDist;
  ball.y = body.y + ny * minDist;
  if (body.kind === 'bumper') {
    const speed = Math.max(Math.hypot(ball.vx, ball.vy) * 0.92, 510);
    ball.vx = nx * speed;
    ball.vy = ny * speed;
    if (now - (body.lastHit ?? -1) > 0.07) {
      body.lastHit = now;
      events.push({ type: 'bumper', id: body.id, x: body.x, y: body.y });
    }
  } else {
    bounce(ball, nx, ny, body.rest ?? 0.55);
    if (body.kind === 'post') events.push({ type: 'rubber', x: ball.x, y: ball.y });
  }
}

/**
 * A flipper is a capsule rotating about its pivot. The contact point's surface velocity
 * (angular speed x radius) is added to the reflection, which is what snaps the ball away.
 */
export function makeFlipper(px, py, length, restAngle, upAngle, side) {
  return {
    px, py, length, radius: 13, side,
    angle: restAngle, restAngle, upAngle,
    angularVelocity: 0, pressed: false,
  };
}

export function updateFlipper(flipper, dt, powered) {
  const target = flipper.pressed && powered ? flipper.upAngle : flipper.restAngle;
  const speed = flipper.pressed && powered ? 34 : 16; // rad/s up, slower fall back
  const delta = target - flipper.angle;
  const step = Math.sign(delta) * Math.min(Math.abs(delta), speed * dt);
  flipper.angle += step;
  flipper.angularVelocity = dt > 0 ? step / dt : 0;
}

export function flipperTip(flipper) {
  return {
    x: flipper.px + Math.cos(flipper.angle) * flipper.length,
    y: flipper.py + Math.sin(flipper.angle) * flipper.length,
  };
}

export function collideFlipper(ball, flipper, events) {
  const tip = flipperTip(flipper);
  const dx = tip.x - flipper.px;
  const dy = tip.y - flipper.py;
  const len2 = dx * dx + dy * dy;
  let t = ((ball.x - flipper.px) * dx + (ball.y - flipper.py) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = flipper.px + dx * t;
  const cy = flipper.py + dy * t;
  let nx = ball.x - cx;
  let ny = ball.y - cy;
  const minDist = ball.r + flipper.radius;
  const dist = Math.hypot(nx, ny);
  if (dist >= minDist || dist === 0) return;
  nx /= dist; ny /= dist;
  ball.x = cx + nx * minDist;
  ball.y = cy + ny * minDist;
  // Surface velocity at the contact point from the flipper's rotation.
  const rx = cx - flipper.px;
  const ry = cy - flipper.py;
  const svx = -flipper.angularVelocity * ry;
  const svy = flipper.angularVelocity * rx;
  const relVx = ball.vx - svx;
  const relVy = ball.vy - svy;
  const vn = relVx * nx + relVy * ny;
  if (vn < 0) {
    const rest = Math.abs(flipper.angularVelocity) > 2 ? 0.42 : 0.32;
    ball.vx = relVx - (1 + rest) * vn * nx + svx;
    ball.vy = relVy - (1 + rest) * vn * ny + svy;
    if (Math.abs(flipper.angularVelocity) > 4) {
      events.push({ type: 'flipperHit', side: flipper.side, x: cx, y: cy });
    }
  }
}

/** Elastic collision between two balls (multiball). Equal masses swap normal velocity. */
export function collideBalls(a, b) {
  let nx = b.x - a.x;
  let ny = b.y - a.y;
  const minDist = a.r + b.r;
  const dist = Math.hypot(nx, ny);
  if (dist >= minDist || dist === 0) return;
  nx /= dist; ny /= dist;
  const push = (minDist - dist) / 2;
  a.x -= nx * push; a.y -= ny * push;
  b.x += nx * push; b.y += ny * push;
  const rvn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (rvn >= 0) return;
  const impulse = -rvn * 0.92;
  a.vx -= impulse * nx; a.vy -= impulse * ny;
  b.vx += impulse * nx; b.vy += impulse * ny;
}

/** Advance one ball one physics substep against the whole table. */
export function stepBallPhysics(ball, dt, table, events, now) {
  ball.vy += GRAVITY * dt;
  // A breath of air drag keeps top speeds believable.
  ball.vx *= 1 - 0.04 * dt;
  ball.vy *= 1 - 0.04 * dt;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  for (const seg of table.segments) {
    if (seg.disabled) continue;
    collideSegment(ball, seg, events);
  }
  for (const body of table.circles) collideCircle(ball, body, events, now);
  for (const flipper of table.flippers) collideFlipper(ball, flipper, events);
  clampSpeed(ball);
}
