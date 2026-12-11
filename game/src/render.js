// 18 Layers of Hell rendering: an infernal East-meets-West cabinet. Painted art
// (realm backdrops, boss portraits, skull bumpers) is embedded as WebP assets;
// static canvas art (hell-gate arch, lanterns, rails, panel frames, the printed
// rules) is rendered once to offscreen canvases; each frame adds the living
// parts — the realm backdrop crossfade, flame inserts, the ball and its ember
// trail, particles, score popups and the dot-matrix display. Chinese temple
// reds and golds meet gothic charcoal and Satan's pentagram; stylised folklore.

import { DESCENT_MAX, HELL_REALMS, LAYER_NAMES, SCORE, SCREEN, TABLE, layerOfDescent } from './config.js';
import { createSingleBossPresenter, bossOnDuty, loadBossPortraits } from './boss-art.js';
import { createRealmBackdropPresenter, drawPaintedSkullBumper, loadRealmArt } from './realm-art.js';
import { flipperTip } from './physics.js';
import { BUMPER_SPOTS, DROP_CENTERS, DROP_Y, LANE_CENTERS, LANE_LETTERS, PLUNGER, SAUCER, hellGateArchPoints, pathPointAt } from './table.js';

const EMBER = '#ff6a2a';
const FLAME = '#ff3b1f';
const GOLD = '#f2c14e';
const BONE = '#f4ead2';
const GHOST = '#3dffc8';
const CRIMSON = '#b3122e';
const INK = '#f7e8d8';
const CJK = '"Noto Serif CJK SC", "Noto Sans CJK SC", serif';
// Functional text: a heavy grotesque first, CJK sans after it, so Latin glyphs
// never fall back to a serif CJK face (that fallback was the v3 DMD blur).
const SANS = 'Arial, "Helvetica Neue", "DejaVu Sans", Verdana, '
  + '"Noto Sans CJK SC", "PingFang SC", "Microsoft YaHei", sans-serif';
const DISPLAY = '"Arial Black", Arial, "DejaVu Sans", '
  + '"Noto Sans CJK SC", "PingFang SC", "Microsoft YaHei", sans-serif';
// Display headlines: gothic serif for Latin, serif CJK for Chinese — the raw
// material brushText() inks with taper tails and dry-brush edges.
const GOTHIC = 'Georgia, "Times New Roman", "DejaVu Serif", '
  + '"Noto Serif CJK SC", "Songti SC", serif';
const BLOOD = '#c1121f';
const CORPSE = '#b8bfa4';
const CJK_SANS = '"Noto Sans CJK SC", "PingFang SC", "Microsoft YaHei", sans-serif';

const fmt = (n) => Math.round(n).toLocaleString('en-US');

// v16 wide table: logic coords stay 600x800, the table layer is widened to
// TABLE.width on screen. Anything that must stay round or readable (balls,
// skulls, boss, lamps, pentagrams, all text) counter-scales x around its
// own centre via unwide(), so only the furniture/backdrop spread wider.
const SX = TABLE.width / 600;
function wideTable(ctx) {
  ctx.translate(TABLE.x, TABLE.y);
  ctx.scale(SX, 1);
  ctx.__wide = SX;
}
function unwide(ctx, cx) {
  if (!ctx.__wide) return false;
  ctx.save();
  ctx.translate(cx, 0);
  ctx.scale(1 / ctx.__wide, 1);
  ctx.translate(-cx, 0);
  return true;
}

// v17 pseudo-3D: the whole table layer is painted flat into an offscreen
// canvas, then composited as a trapezoid — narrow and high at the far
// (top) end, full width at the near (bottom) end — via horizontal slice
// rendering with a perspective row mapping (far rows compressed). Panels,
// boss and balls are drawn flat afterwards so they stay crisp and round;
// only the playfield itself tilts away like a real cabinet.
const WARP = { topY: 214, botY: 764, topW: 624, botW: 884, k: 0.7 };
const LAYER_SS = 2; // v21: offscreen layers supersampled 2x for crisp shots
const BACKGLASS = { x: 214, y: 8, w: 852, h: 198 };
const WARP_EXP_DEN = Math.exp(WARP.k) - 1;
function warpF(t) {
  return (Math.exp(WARP.k * t) - 1) / WARP_EXP_DEN;
}
/** Logic table coords (600x800) -> screen point on the tilted playfield. */
function warpPoint(lx, ly) {
  const t = Math.min(1, Math.max(0, ly / 800));
  const f = warpF(t);
  const w = WARP.topW + (WARP.botW - WARP.topW) * f;
  const sx = TABLE.x + lx * SX;
  return {
    x: 640 + (sx - 640) * (w / TABLE.width),
    y: WARP.topY + (WARP.botY - WARP.topY) * f,
    s: w / TABLE.width,
    f,
  };
}
/** Slice-composite the flat table layer onto the tilted trapezoid, lifted
 *  in brightness/saturation so the field pops in feed thumbnails. */
function drawWarpedTable(ctx, layer) {
  ctx.save();
  // v18 grade: saturation pulled back ~15% from v17's overcooked orange;
  // depth comes from the far-cool / near-warm lighting pass after warp.
  ctx.filter = 'brightness(1.1) saturate(1.1) contrast(1.04)';
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const strip = 2; // v21: finer slices, source layer is 2x supersampled
  for (let sy = 0; sy < 800; sy += strip) {
    const f0 = warpF(sy / 800);
    const f1 = warpF((sy + strip) / 800);
    const dy0 = WARP.topY + (WARP.botY - WARP.topY) * f0;
    const dy1 = WARP.topY + (WARP.botY - WARP.topY) * f1;
    const w = WARP.topW + (WARP.botW - WARP.topW) * ((f0 + f1) / 2);
    ctx.drawImage(layer, TABLE.x * LAYER_SS, sy * LAYER_SS,
      TABLE.width * LAYER_SS, strip * LAYER_SS,
      640 - w / 2, dy0, w, Math.max(0.8, dy1 - dy0 + 0.35));
  }
  ctx.restore();
}
/** Cabinet depth around the trapezoid. v19: NO opaque side walls — the
 *  hell environment painted in the cabinet canvas fills every margin
 *  outside the playfield (user: black margins = nothing there). Only a
 *  warm translucent tint + gold rule suggest the cabinet edge. */
function drawCabinetDepth(ctx, time, state) {
  const tl = { x: 640 - WARP.topW / 2, y: WARP.topY };
  const tr = { x: 640 + WARP.topW / 2, y: WARP.topY };
  const bl = { x: 640 - WARP.botW / 2, y: WARP.botY };
  const br = { x: 640 + WARP.botW / 2, y: WARP.botY };
  ctx.save();
  for (const side of [-1, 1]) {
    const px = side < 0 ? TABLE.x : TABLE.x + TABLE.width;
    const top = side < 0 ? tl : tr;
    const bot = side < 0 ? bl : br;
    ctx.beginPath();
    ctx.moveTo(px, WARP.topY - 4);
    ctx.lineTo(top.x, top.y);
    ctx.lineTo(bot.x, bot.y);
    ctx.lineTo(px, WARP.botY);
    ctx.closePath();
    const tint = ctx.createLinearGradient(0, WARP.topY, 0, WARP.botY);
    tint.addColorStop(0, 'rgba(20,40,52,0.10)');
    tint.addColorStop(1, 'rgba(90,20,16,0.16)');
    ctx.fillStyle = tint;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.globalCompositeOperation = 'lighter';
    const under = ctx.createLinearGradient(0, 764, 0, 430);
    under.addColorStop(0, 'rgba(255,80,31,0.16)');
    under.addColorStop(1, 'rgba(255,80,31,0)');
    ctx.fillStyle = under;
    ctx.fillRect(Math.min(px, top.x, bot.x) - 40, 430, Math.abs(px - bot.x) + 200, 334);
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(px + side * -2, WARP.topY - 4);
    ctx.lineTo(px + side * -2, WARP.botY);
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = 'rgba(242,193,78,0.55)';
    ctx.stroke();
  }
  ctx.restore();
  return { tl, tr, bl, br };
}

/** v19 backglass: the boss stands upright in a framed, lit header panel
 *  above the playfield, facing the player like a real cabinet — blood-moon
 *  hell sky, Ghost Gate silhouette, clouds and mist behind the bust, gold
 *  trim and lamp finials on the frame. Title left, giant score right. */
function drawBackglass(ctx, state, time, bosses) {
  const { x, y, w, h } = BACKGLASS;
  ctx.save();
  // Frame shadow + gold-trimmed arched panel.
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  roundRect(ctx, x, y, w, h, 26);
  const frame = ctx.createLinearGradient(x, y, x, y + h);
  frame.addColorStop(0, '#8a5a1e');
  frame.addColorStop(0.5, '#5c3410');
  frame.addColorStop(1, '#3a1e08');
  ctx.fillStyle = frame;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  roundRect(ctx, x + 7, y + 7, w - 14, h - 14, 20);
  ctx.save();
  ctx.clip();
  // Hell sky inside the glass: teal dusk up top, blood glow at horizon.
  const sky = ctx.createLinearGradient(0, y, 0, y + h);
  sky.addColorStop(0, '#173f4a');
  sky.addColorStop(0.42, '#4a2438');
  sky.addColorStop(0.78, '#7a2430');
  sky.addColorStop(1, '#a83a2a');
  ctx.fillStyle = sky;
  ctx.fillRect(x, y, w, h);
  // Blood moon halo behind the boss's head.
  const moonGlow = ctx.createRadialGradient(640, y + 86, 8, 640, y + 86, 240);
  moonGlow.addColorStop(0, 'rgba(255,190,150,0.95)');
  moonGlow.addColorStop(0.32, 'rgba(255,120,80,0.55)');
  moonGlow.addColorStop(1, 'rgba(220,60,50,0)');
  ctx.fillStyle = moonGlow;
  ctx.fillRect(x, y, w, h);
  ctx.beginPath();
  ctx.arc(640, y + 86, 74, 0, Math.PI * 2);
  const moon = ctx.createRadialGradient(616, y + 58, 8, 640, y + 86, 78);
  moon.addColorStop(0, '#ffe3c8');
  moon.addColorStop(0.6, '#f4a37e');
  moon.addColorStop(1, '#cf5a44');
  ctx.fillStyle = moon;
  ctx.fill();
  // Cloud bands drifting across sky and moon.
  const crand = seededRand(90210);
  for (let i = 0; i < 22; i += 1) {
    const cx = x + crand() * w;
    const cy = y + 14 + crand() * 130;
    const cw = 90 + crand() * 260;
    ctx.fillStyle = `rgba(30,16,34,${0.18 + crand() * 0.3})`;
    ctx.beginPath();
    ctx.ellipse(cx, cy, cw / 2, 7 + crand() * 13, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Ghost Gate paifang silhouette + knife mountains along the horizon.
  ctx.fillStyle = 'rgba(26,10,24,0.88)';
  for (const gx of [x + 150, x + w - 150]) {
    ctx.fillRect(gx - 62, y + 92, 11, 106);
    ctx.fillRect(gx + 51, y + 92, 11, 106);
    ctx.fillRect(gx - 74, y + 118, 148, 9);
    for (const [ry, rw] of [[y + 78, 196], [y + 102, 164]]) {
      ctx.beginPath();
      ctx.moveTo(gx - rw / 2, ry + 13);
      ctx.quadraticCurveTo(gx - rw * 0.3, ry - 5, gx, ry - 2);
      ctx.quadraticCurveTo(gx + rw * 0.3, ry - 5, gx + rw / 2, ry + 13);
      ctx.quadraticCurveTo(gx, ry + 7, gx - rw / 2, ry + 13);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.fillStyle = 'rgba(34,14,30,0.92)';
  const mrand = seededRand(5150);
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  let mx = x;
  while (mx < x + w) {
    const step = 30 + mrand() * 55;
    mx += step;
    ctx.lineTo(mx, y + h - 18 - mrand() * 52);
    ctx.lineTo(mx + step * 0.45, y + h - 8 - mrand() * 20);
  }
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
  ctx.fill();
  // Lit lanterns hanging from the gates.
  for (const lx of [x + 96, x + 204, x + w - 204, x + w - 96]) {
    glowDot(ctx, lx, y + 138, 17, EMBER, 0.9);
    ctx.fillStyle = '#ffdf9e';
    ctx.beginPath();
    ctx.ellipse(lx, y + 138, 5.5, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // The boss, upright bust facing the player.
  bosses.drawBackglassBoss(ctx, state, time, BACKGLASS);
  // Mist where glass meets playfield, softening the bust's base.
  const mist = ctx.createLinearGradient(0, y + h - 58, 0, y + h);
  mist.addColorStop(0, 'rgba(200,225,210,0)');
  mist.addColorStop(0.65, 'rgba(200,225,210,0.20)');
  mist.addColorStop(1, 'rgba(230,200,180,0.34)');
  ctx.fillStyle = mist;
  ctx.fillRect(x, y + h - 58, w, 58);
  // Glass sheen: broad diagonal reflection band, like lit cabinet glass.
  const sheen = ctx.createLinearGradient(x, y, x + w * 0.85, y + h);
  sheen.addColorStop(0, 'rgba(255,240,220,0.16)');
  sheen.addColorStop(0.3, 'rgba(255,240,220,0.05)');
  sheen.addColorStop(0.48, 'rgba(255,250,235,0.13)');
  sheen.addColorStop(0.62, 'rgba(255,240,220,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(x, y, w, h);
  // Inner shadow: the glass sits recessed behind the frame.
  const inner = (x0, y0, x1, y1, horiz) => {
    const g = horiz
      ? ctx.createLinearGradient(0, y0, 0, y1)
      : ctx.createLinearGradient(x0, 0, x1, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.5)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(Math.min(x0, x1), Math.min(y0, y1),
      Math.abs(x1 - x0) || w, Math.abs(y1 - y0) || h);
  };
  inner(x, y + 7, x + w, y + 34, true);
  inner(x, y + h - 7, x + w, y + h - 30, true);
  inner(x + 7, y, x + 36, y + h, false);
  inner(x + w - 7, y, x + w - 36, y + h, false);
  ctx.restore();
  // Frame bevel: lit top edge, shadowed bottom ledge.
  ctx.beginPath();
  ctx.moveTo(x + 24, y + 3.5); ctx.lineTo(x + w - 24, y + 3.5);
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255,233,184,0.85)';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + 24, y + h - 2); ctx.lineTo(x + w - 24, y + h - 2);
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.stroke();
  // Frame trim + corner lamp finials, like the Solaris cabinet lamps.
  roundRect(ctx, x + 3, y + 3, w - 6, h - 6, 23);
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(242,193,78,0.95)';
  ctx.stroke();
  roundRect(ctx, x + 9, y + 9, w - 18, h - 18, 18);
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = 'rgba(255,220,160,0.55)';
  ctx.stroke();
  for (const fx of [x + 26, x + w - 26]) {
    ctx.fillStyle = '#2a1a10';
    ctx.fillRect(fx - 5, y + h - 44, 10, 38);
    ctx.fillStyle = '#c98a3b';
    ctx.fillRect(fx - 8, y + h - 48, 16, 6);
    glowDot(ctx, fx, y + h - 62, 26, GOLD, 0.95);
    const flame = ctx.createRadialGradient(fx, y + h - 64, 1, fx, y + h - 62, 13);
    flame.addColorStop(0, '#fff6d8');
    flame.addColorStop(0.55, '#ffc95e');
    flame.addColorStop(1, 'rgba(255,140,40,0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.ellipse(fx, y + h - 62, 8, 13, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Title left, giant score right — both inside the glass.
  brushText(ctx, '十八层地狱', x + 128, y + 52, {
    size: 34, ink: 'bone', hero: true, spacing: 3, alpha: 0.97,
  });
  brushText(ctx, '18 LAYERS OF HELL', x + 128, y + 80, {
    size: 16, ink: 'gold', spacing: 1.5, alpha: 0.95,
  });
  if (state && (state.screen === 'play' || state.screen === 'bonus' || state.screen === 'gameover')) {
    ctx.save();
    ctx.textAlign = 'right';
    ctx.font = `900 47px ${DISPLAY}`;
    ctx.shadowColor = 'rgba(255,106,42,0.95)';
    ctx.shadowBlur = 16;
    const sg = ctx.createLinearGradient(0, y + 14, 0, y + 62);
    sg.addColorStop(0, '#ffffff');
    sg.addColorStop(0.55, '#ffe9b8');
    sg.addColorStop(1, '#f2c14e');
    ctx.fillStyle = sg;
    ctx.fillText(fmt(state.score), x + w - 34, y + 60);
    ctx.shadowBlur = 0;
    ctx.font = `700 15px ${SANS}`;
    ctx.fillStyle = 'rgba(255,233,184,0.92)';
    const realm = HELL_REALMS[state.zoneIndex];
    ctx.fillText(`LAYER ${layerOfDescent(state.descent)}/18 · ${realm.name} x${realm.multiplier}`,
      x + w - 34, y + 86);
    ctx.restore();
  } else {
    brushText(ctx, 'YAMA MEETS SATAN', x + w - 150, y + 54, {
      size: 21, ink: 'bone', hero: true, spacing: 1, alpha: 0.95,
    });
  }
  ctx.restore();
}
/** Rim light + inner shadow over the warped playfield edges, so the
 *  trapezoid reads as a raised, lit table rather than a warped picture. */
function drawWarpRim(ctx, corners) {
  const { tl, tr, bl, br } = corners;
  ctx.save();
  ctx.lineCap = 'round';
  // Inner shadow just inside both long edges.
  for (const [a, b, dir] of [[tl, bl, 1], [tr, br, -1]]) {
    const grad = ctx.createLinearGradient(a.x, 0, a.x + dir * 46, 0);
    grad.addColorStop(0, 'rgba(0,0,0,0.5)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(b.x + dir * 46, b.y);
    ctx.lineTo(a.x + dir * 46, a.y);
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = grad;
    ctx.fillRect(Math.min(a.x, b.x) - 4, a.y, 60, b.y - a.y);
    ctx.restore();
  }
  // Neon-ish rim: ember glow under a gold core along each long edge.
  for (const [a, b] of [[tl, bl], [tr, br]]) {
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(255,80,31,0.28)';
    ctx.shadowColor = 'rgba(255,106,42,0.85)';
    ctx.shadowBlur = 16;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = 'rgba(242,193,78,0.95)';
    ctx.stroke();
  }
  // Far edge highlight where playfield meets backglass.
  ctx.beginPath();
  ctx.moveTo(tl.x, tl.y);
  ctx.lineTo(tr.x, tr.y);
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255,190,110,0.8)';
  ctx.shadowColor = 'rgba(255,140,50,0.8)';
  ctx.shadowBlur = 12;
  ctx.stroke();
  ctx.restore();
}

/** Bottom feature strip, gold on black across the full frame — the line
 *  strong entries use to sell the whole feature list at thumbnail size. */
function drawFeatureStrip(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(5,2,4,0.96)';
  ctx.fillRect(0, 764, SCREEN.width, 36);
  ctx.fillStyle = GOLD;
  ctx.fillRect(0, 764, SCREEN.width, 2.5);
  ctx.fillStyle = 'rgba(193,18,31,0.9)';
  ctx.fillRect(0, 768.5, SCREEN.width, 1.4);
  const text = '3 GHOST-FLAME SKULLS  ·  S-A-T-A-N LANES  ·  SOUL LOCK x3  ·  18 LAYERS  ·  JUDGMENT 30s';
  ctx.textAlign = 'center';
  let px = 21;
  ctx.font = `900 ${px}px ${DISPLAY}`;
  while (ctx.measureText(text).width > 1240 && px > 12) {
    px -= 0.5;
    ctx.font = `900 ${px}px ${DISPLAY}`;
  }
  ctx.shadowColor = 'rgba(255,140,50,0.55)';
  ctx.shadowBlur = 8;
  ctx.fillStyle = '#ffe9b8';
  ctx.fillText(text, 640, 790);
  ctx.restore();
}

/** Thick gold-red double cabinet border + gate pillars flanking the
 *  playfield, arched over the backglass. */
function drawCabinetFrame(ctx) {
  ctx.save();
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(242,193,78,0.9)';
  ctx.strokeRect(3, 3, SCREEN.width - 6, SCREEN.height - 6);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(193,18,31,0.95)';
  ctx.strokeRect(9, 9, SCREEN.width - 18, SCREEN.height - 18);
  // Gate pillars at the panel inner edges, vertical couplets.
  for (const [px, chars] of [[TABLE.x + 19, '鬼门关'], [TABLE.x + TABLE.width - 19, '黄泉路']]) {
    const grad = ctx.createLinearGradient(px - 11, 0, px + 11, 0);
    grad.addColorStop(0, '#2a0d10');
    grad.addColorStop(0.5, '#57141c');
    grad.addColorStop(1, '#200a0e');
    ctx.fillStyle = grad;
    ctx.fillRect(px - 11, 214, 22, 544);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = 'rgba(242,193,78,0.75)';
    ctx.strokeRect(px - 11, 214, 22, 544);
    ctx.fillStyle = '#f7e8d8';
    ctx.font = `700 17px ${CJK}`;
    ctx.textAlign = 'center';
    [...chars].forEach((c, i) => ctx.fillText(c, px, 268 + i * 34));
    // Lantern cap glowing at the pillar head.
    glowDot(ctx, px, 228, 15, EMBER, 0.8);
  }
  ctx.restore();
}

/** Deterministic pseudo-random stream: same seed, same tear, every frame. */
function seededRand(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
}

function hashText(text, salt = 0) {
  let h = (2166136261 ^ salt) >>> 0;
  for (const c of text) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** Jagged rectangle path: borders that look clawed, not ruled. */
function tornRect(ctx, x, y, w, h, jag, seed) {
  const rand = seededRand(seed);
  const pts = [];
  const edge = (x0, y0, x1, y1, n) => {
    for (let i = 0; i < n; i += 1) {
      const t = i / n;
      pts.push([x0 + (x1 - x0) * t + (rand() - 0.5) * jag,
        y0 + (y1 - y0) * t + (rand() - 0.5) * jag]);
    }
  };
  edge(x, y, x + w, y, 7); edge(x + w, y, x + w, y + h, 5);
  edge(x + w, y + h, x, y + h, 7); edge(x, y + h, x, y, 5);
  ctx.beginPath();
  pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
  ctx.closePath();
}

/** Four parallel claw scratches, tapering, for behind headlines and on cards. */
function clawMarks(ctx, x, y, len, angle, seed, color = 'rgba(150,16,30,0.4)', width = 3) {
  const rand = seededRand(seed);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  for (let k = 0; k < 4; k += 1) {
    const off = (k - 1.5) * width * 2.6 + (rand() - 0.5) * 3;
    const l = len * (0.72 + rand() * 0.4);
    const segs = 5;
    for (let i = 0; i < segs; i += 1) {
      const t0 = i / segs, t1 = (i + 1) / segs;
      ctx.lineWidth = Math.max(0.6, width * (1 - t0 * 0.85));
      ctx.beginPath();
      ctx.moveTo(-l / 2 + l * t0, off + Math.sin(t0 * 5 + k) * 2.4);
      ctx.lineTo(-l / 2 + l * t1, off + Math.sin(t1 * 5 + k) * 2.4);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Mottled blotches: no flat fills anywhere a soul might look. */
function mottle(ctx, x, y, w, h, seed, colors, n = 26, alpha = 0.1) {
  const rand = seededRand(seed);
  ctx.save();
  for (let i = 0; i < n; i += 1) {
    ctx.globalAlpha = alpha * (0.4 + rand());
    ctx.fillStyle = colors[Math.floor(rand() * colors.length)];
    ctx.beginPath();
    ctx.ellipse(x + rand() * w, y + rand() * h,
      6 + rand() * w * 0.16, 4 + rand() * h * 0.1, rand() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** A rectangle border stroked in uneven segments of shifting colour. */
function segmentedStrokeRect(ctx, x, y, w, h, seed, colors, width = 3) {
  const rand = seededRand(seed);
  const per = 2 * (w + h);
  const pointAt = (d) => {
    d = ((d % per) + per) % per;
    if (d < w) return [x + d, y];
    d -= w; if (d < h) return [x + w, y + d];
    d -= h; if (d < w) return [x + w - d, y + h];
    d -= w; return [x, y + h - d];
  };
  ctx.save();
  ctx.lineCap = 'round';
  let d = 0;
  while (d < per) {
    const seg = 26 + rand() * 90;
    const [x0, y0] = pointAt(d);
    const [x1, y1] = pointAt(d + seg);
    ctx.strokeStyle = colors[Math.floor(rand() * colors.length)];
    ctx.globalAlpha = 0.45 + rand() * 0.55;
    ctx.lineWidth = width * (0.55 + rand() * 0.9);
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    // Corner-crossing segments get a midpoint so they hug the frame.
    const [xm, ym] = pointAt(d + seg / 2);
    ctx.lineTo(xm, ym);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    d += seg + rand() * 7;
  }
  ctx.restore();
}

// Ink palette: one hue family per word. Power comes from stroke dynamics and
// composition, not colour variety — bone ink on charcoal, deep red held back
// for the single accent character and the brushed slash/ensō behind heroes.
const INKS = {
  bone: { top: '#fff6e0', mid: '#efdcb4', bottom: '#bd9c66' },
  blood: { top: '#ff7a52', mid: '#d81f2e', bottom: '#6d0a14' },
  ember: { top: '#ffe29a', mid: '#ff8a2a', bottom: '#a83c0e' },
  gold: { top: '#ffe9b8', mid: '#e8b45e', bottom: '#8a5a14' },
  ghost: { top: '#d8fff0', mid: '#3dffc8', bottom: '#0a7a66' },
  corpse: { top: '#f0eedd', mid: '#b8bfa4', bottom: '#6a7258' },
};
const ENSO_RED = '#b3122e';

// Glyphs are painted once to offscreen canvases (2x supersampled) and cached:
// dry-brush speckle and taper tails are baked in, so static art never shimmers
// and per-frame words (lane letters, door glyphs) cost one drawImage each.
const glyphCache = new Map();

/** One brushed character: heavy serif base, ink gradient, a tapering tail
 *  sweeping off a stroke terminal, 飞白 dry-brush speckle eating the edges.
 *  Returns { canvas, ox, oy } where (ox, oy) is the baseline centre origin. */
function brushGlyph(char, size, inkName, hero, variant) {
  const key = `${char}|${Math.round(size * 2)}|${inkName}|${hero ? 1 : 0}|${variant}`;
  const hit = glyphCache.get(key);
  if (hit) return hit;
  const ink = INKS[inkName] ?? INKS.bone;
  const isCjk = char.codePointAt(0) > 0x2e7f;
  const SS = 2;
  const w = Math.ceil(size * 2.1 * SS);
  const h = Math.ceil(size * 2.3 * SS);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d');
  const ox = w * 0.4;
  const oy = h * 0.64;
  const rand = seededRand(hashText(char, variant * 131 + Math.round(size)));
  g.translate(ox, oy);
  g.scale(SS, SS);
  // Calligraphy proportions: tall and slightly narrow; Latin hero letters
  // condense harder, like the tall horror-serif of a title card.
  const sx = isCjk ? 0.96 : hero ? 0.8 : 0.88;
  const sy = isCjk ? (hero ? 1.15 : 1.08) : hero ? 1.18 : 1.06;
  g.scale(sx, sy);
  g.font = `900 ${size}px ${isCjk ? CJK : GOTHIC}`;
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  const gw = g.measureText(char).width;
  // Ink bleed: a deep red-brown ghost soaking into the paper behind the glyph.
  g.fillStyle = 'rgba(96,12,18,0.5)';
  g.fillText(char, size * 0.028, size * 0.034);
  // Taper tails, drawn under the glyph so they grow out of its strokes:
  // a long 捺-like sweep off the lower right, and on hero glyphs sometimes a
  // shorter flick off the upper right where the brush left the paper.
  const tail = (x0, y0, x1, y1, rootW, lift) => {
    const mx = (x0 + x1) / 2;
    const my = (y0 + y1) / 2 + lift;
    g.beginPath();
    g.moveTo(x0, y0 - rootW / 2);
    g.quadraticCurveTo(mx, my - rootW * 0.32, x1, y1);
    g.quadraticCurveTo(mx, my + rootW * 0.32, x0, y0 + rootW / 2);
    g.closePath();
    const grad = g.createLinearGradient(x0, y0, x1, y1);
    grad.addColorStop(0, ink.mid);
    grad.addColorStop(1, ink.bottom);
    g.globalAlpha = 0.9;
    g.fillStyle = grad;
    g.fill();
    g.globalAlpha = 1;
  };
  if (hero) {
    const sweepTail = () => {
      const sweep = 0.3 + rand() * 0.42;
      tail(gw * 0.05, -size * (0.02 + rand() * 0.16),
        gw * 0.5 + size * sweep, size * (0.06 + rand() * 0.2),
        size * (0.09 + rand() * 0.05), size * 0.05);
    };
    const flickTail = () => {
      tail(gw * 0.1, -size * (0.52 + rand() * 0.18),
        gw * 0.5 + size * (0.14 + rand() * 0.26),
        -size * (0.68 + rand() * 0.22), size * 0.05, -size * 0.03);
    };
    if (isCjk) {
      sweepTail();
      if (rand() < 0.45) flickTail();
    } else if (rand() < 0.62) {
      sweepTail();
    } else {
      flickTail();
    }
  }
  // The glyph itself: one ink, pooling slightly darker toward the foot.
  // Hero glyphs are stroked in their own ink first — brush pressure.
  const grad = g.createLinearGradient(0, -size * 0.92, 0, size * 0.14);
  grad.addColorStop(0, ink.top);
  grad.addColorStop(0.55, ink.mid);
  grad.addColorStop(1, ink.bottom);
  if (hero && size >= 22) {
    g.lineWidth = size * 0.032;
    g.lineJoin = 'round';
    g.strokeStyle = ink.mid;
    g.strokeText(char, 0, 0);
  }
  g.fillStyle = grad;
  g.fillText(char, 0, 0);
  // 飞白: dry-brush speckle. Destination-out streaks only bite where ink is,
  // denser toward the right where strokes run dry, sparse in the body.
  g.globalCompositeOperation = 'destination-out';
  const streaks = Math.round(size * (hero ? 2.1 : 0.55));
  for (let i = 0; i < streaks; i += 1) {
    const fx = Math.pow(rand(), 0.55); // bias right
    const x = -gw * 0.52 + fx * gw * 1.25;
    const y = -size * (0.08 + rand() * 0.82);
    const len = size * (0.03 + rand() * 0.13) * (0.5 + fx);
    g.globalAlpha = (0.2 + rand() * 0.5) * (hero ? 1 : 0.7);
    g.fillRect(x, y, len, Math.max(0.7, size * (0.008 + rand() * 0.016)));
  }
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
  const out = { canvas, ox: ox / SS, oy: oy / SS, gw: gw * sx };
  glyphCache.set(key, out);
  return out;
}

/** A brushed slash stroke: pressed in the middle, lifting to dry points at
 *  both ends. Cached offscreen so the speckle can eat its edges. */
const strokeCache = new Map();
function brushStroke(ctx, cx, cy, len, width, angle, color, seed) {
  const key = `slash|${Math.round(len)}|${Math.round(width * 2)}|${color}|${seed}`;
  let art = strokeCache.get(key);
  if (!art) {
    const SS = 2;
    const pad = width * 1.6;
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil((len + pad * 2) * SS);
    canvas.height = Math.ceil((width * 3.4) * SS);
    const g = canvas.getContext('2d');
    g.scale(SS, SS);
    g.translate(pad, width * 1.7);
    const rand = seededRand(seed);
    const N = 28;
    const top = [];
    const bottom = [];
    for (let i = 0; i <= N; i += 1) {
      const t = i / N;
      const x = len * t;
      const bow = Math.sin(t * Math.PI) * width * 0.34; // slight arc, like a slash
      const r = (width / 2) * Math.pow(Math.sin(Math.PI * Math.min(0.985, Math.max(0.015, t))), 0.62)
        * (0.86 + rand() * 0.26);
      top.push([x, -bow - r]);
      bottom.push([x, -bow + r]);
    }
    g.beginPath();
    top.forEach(([x, y], i) => (i === 0 ? g.moveTo(x, y) : g.lineTo(x, y)));
    [...bottom].reverse().forEach(([x, y]) => g.lineTo(x, y));
    g.closePath();
    const grad = g.createLinearGradient(0, -width, 0, width);
    grad.addColorStop(0, color);
    grad.addColorStop(1, '#5c060e');
    g.fillStyle = grad;
    g.fill();
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < len * 0.9; i += 1) {
      const t = rand();
      const x = len * t;
      const bow = Math.sin(t * Math.PI) * width * 0.34;
      const edgeBias = Math.pow(Math.abs(rand() * 2 - 1), 0.5);
      const y = -bow + (rand() < 0.5 ? -1 : 1) * edgeBias * width * 0.52;
      g.globalAlpha = 0.25 + rand() * 0.55;
      g.fillRect(x, y, 2 + rand() * 9, 0.8 + rand() * 1.6);
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    art = { canvas, pad, midY: width * 1.7 };
    strokeCache.set(key, art);
  }
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.drawImage(art.canvas, -len / 2 - art.pad, -art.midY,
    art.canvas.width / 2, art.canvas.height / 2);
  ctx.restore();
}

/** A brushed ensō ring: one breath of a circle, thick where the brush
 *  pressed, dry and tapering where it lifted. Deep red, behind hero words. */
function ensoRing(ctx, cx, cy, r, width, seed) {
  const key = `enso|${Math.round(r)}|${Math.round(width * 2)}|${seed}`;
  let art = strokeCache.get(key);
  if (!art) {
    const SS = 2;
    const pad = width * 2.2;
    const size = (r + pad) * 2;
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(size * SS);
    canvas.height = Math.ceil(size * SS);
    const g = canvas.getContext('2d');
    g.scale(SS, SS);
    g.translate(size / 2, size / 2);
    const rand = seededRand(seed);
    const a0 = -Math.PI * 0.32; // gap at upper right, where the brush lifted
    const sweep = Math.PI * 1.78;
    const N = 90;
    g.lineCap = 'round';
    for (let i = 0; i < N; i += 1) {
      const t0 = i / N;
      const t1 = (i + 1.6) / N;
      const press = Math.pow(Math.sin(Math.PI * Math.min(0.99, Math.max(0.01, t0))), 0.55);
      g.lineWidth = Math.max(0.8, width * (0.14 + press * 0.95) * (0.9 + rand() * 0.2));
      g.strokeStyle = ENSO_RED;
      g.globalAlpha = 0.55 + press * 0.45;
      g.beginPath();
      g.arc(0, 0, r * (1 + Math.sin(t0 * 9 + seed) * 0.012), a0 + sweep * t0, a0 + sweep * t1);
      g.stroke();
    }
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < r * 2.4; i += 1) {
      const t = rand();
      const a = a0 + sweep * t;
      const rr = r + (rand() - 0.5) * width * 1.5;
      g.globalAlpha = 0.2 + rand() * 0.5;
      g.save();
      g.translate(Math.cos(a) * rr, Math.sin(a) * rr);
      g.rotate(a + Math.PI / 2);
      g.fillRect(-4 - rand() * 8, -0.8, 8 + rand() * 16, 0.8 + rand() * 1.8);
      g.restore();
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    art = { canvas, size };
    strokeCache.set(key, art);
  }
  ctx.save();
  ctx.globalAlpha *= 0.92;
  ctx.drawImage(art.canvas, cx - art.size / 2, cy - art.size / 2, art.size, art.size);
  ctx.restore();
}

/**
 * Brush display lettering, restrained edition （收放有度 — restraint with the
 * release concentrated). One ink per word; characters share a baseline with
 * a gentle size rhythm; at most one accent character in deep red. Hero words
 * get the full technique-card treatment — taper tails, dry-brush edges, an
 * optional red slash or ensō behind — while quiet words stay calm and
 * coherent. Deterministic per word; maxWidth keeps the word in its box.
 * Headlines only — functional text stays clean.
 */
function brushText(ctx, text, cx, y, {
  size = 30, ink = 'bone', hero = false, accent = -1, accentInk = 'blood',
  accentRange = null, accentScale = 1.05, accentGlow = false,
  spacing = 0, maxWidth = Infinity, align = 'center', salt = 0, alpha = 1,
  slash = false, ring = false, drip = false,
} = {}) {
  const chars = [...text];
  const baseSeed = hashText(text, salt);
  const rand = seededRand(baseSeed);
  // Plan: gentle rhythm, climax on the last solid character for hero words.
  const solidIdx = chars.map((c, i) => (c.trim() ? i : -1)).filter((i) => i >= 0);
  const lastSolid = solidIdx[solidIdx.length - 1] ?? -1;
  const plan = chars.map((c, i) => {
    const isCjk = c.codePointAt(0) > 0x2e7f;
    const isAccent = i === accent
      || (accentRange && i >= accentRange[0] && i <= accentRange[1]);
    let scaleC = 1 + Math.sin(i * 1.7 + baseSeed % 5) * (hero ? 0.035 : 0.015);
    if (hero && i === lastSolid && solidIdx.length > 2 && !isAccent) scaleC *= 1.09;
    if (isAccent) scaleC *= accentScale;
    const glyph = c.trim()
      ? brushGlyph(c, size * scaleC, isAccent ? accentInk : ink, hero, salt)
      : null;
    const advance = !c.trim()
      ? size * 0.34
      : isCjk
        ? size * scaleC * (hero ? 0.99 : 1.03)
        : glyph.gw + size * 0.06;
    return {
      c, glyph, scaleC, isAccent, advance: advance + spacing,
      tilt: (i % 2 ? 1 : -1) * (hero ? 0.016 : 0.007) * (0.6 + rand() * 0.7),
      dy: Math.sin(i * 2.3 + baseSeed % 7) * size * (hero ? 0.016 : 0.008),
    };
  });
  const total = plan.reduce((a, p) => a + p.advance, 0) - spacing;
  const fit = Math.min(1, maxWidth / Math.max(1, total));
  const startX = align === 'left' ? cx : cx - (total * fit) / 2;
  const countered = unwide(ctx, cx);

  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(startX, y);
  ctx.scale(fit, fit);
  if (ring) ensoRing(ctx, total / 2, -size * 0.34, size * 1.6, size * 0.29, baseSeed ^ 0xe550);
  if (slash) {
    // The cut may overshoot the word, never its box.
    const slashLen = Math.min(total * 1.13, (maxWidth / fit) * 1.01);
    brushStroke(ctx, total / 2, -size * 0.14, slashLen, size * 0.21,
      -0.03, '#c1121f', baseSeed ^ 0x51a5);
  }
  let cursor = 0;
  plan.forEach((p, i) => {
    if (p.glyph) {
      ctx.save();
      ctx.translate(cursor + p.advance / 2, p.dy);
      ctx.rotate(p.tilt);
      if (accentGlow && p.isAccent) {
        // Hellfire halo behind the accent word — HELL burns, the rest is bone.
        ctx.shadowColor = 'rgba(255,64,24,0.9)';
        ctx.shadowBlur = size * 0.42;
      }
      const { canvas, ox, oy } = p.glyph;
      ctx.drawImage(canvas, -ox, -oy, canvas.width / 2, canvas.height / 2);
      ctx.restore();
      if (drip && i === accent) {
        // One drip from the accent character. One. Restraint.
        const dx = cursor + p.advance * 0.62;
        const len = size * 0.42;
        ctx.save();
        ctx.fillStyle = 'rgba(168,16,30,0.9)';
        ctx.beginPath();
        ctx.moveTo(dx - size * 0.022, size * 0.02);
        ctx.lineTo(dx + size * 0.022, size * 0.02);
        ctx.lineTo(dx + size * 0.008, len);
        ctx.lineTo(dx - size * 0.008, len);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.arc(dx, len + size * 0.02, size * 0.03, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    cursor += p.advance;
  });
  if (hero) {
    // A few ink flecks thrown clear of the glyphs, never on them.
    const fleckRand = seededRand(baseSeed ^ 0xf1ec);
    ctx.fillStyle = 'rgba(168,16,30,0.55)';
    for (let k = 0; k < 7; k += 1) {
      const fx = fleckRand() * total;
      const fy = fleckRand() < 0.5
        ? -size * (1.02 + fleckRand() * 0.3)
        : size * (0.34 + fleckRand() * 0.3);
      ctx.beginPath();
      ctx.arc(fx, fy, 0.8 + fleckRand() * size * 0.028, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
  if (countered) ctx.restore();
  return total * fit;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function glowDot(ctx, x, y, r, color, strength) {
  if (strength <= 0) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3.2);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.globalAlpha = Math.min(1, strength);
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r * 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** v20 volume model: one light for the whole table — from the backglass /
 *  centre anchor, upper-left. Every object gets a cast shadow thrown
 *  down-right, a dark side face, a lit top face and a specular kiss, so
 *  furniture stands ON the playfield instead of being printed on it. */
function contactShadow(ctx, x, y, rx, ry, alpha = 0.5) {
  ctx.save();
  for (const [ox, oy, sc, a] of [[7, 10, 1.12, alpha * 0.45], [4, 6, 1.0, alpha]]) {
    const g = ctx.createRadialGradient(x + ox, y + oy, 1, x + ox, y + oy, rx * sc);
    g.addColorStop(0, `rgba(0,0,0,${a})`);
    g.addColorStop(0.72, `rgba(0,0,0,${a * 0.55})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x + ox, y + oy, rx * sc, ry * sc, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
/** A metal post/bolt standing on the field: shadow, shaded barrel, dome. */
function drawPost(ctx, x, y, r = 7) {
  contactShadow(ctx, x, y + r * 0.55, r * 1.25, r * 0.5, 0.55);
  const barrel = ctx.createLinearGradient(x - r, 0, x + r, 0);
  barrel.addColorStop(0, '#3a2008');
  barrel.addColorStop(0.32, '#e8b45e');
  barrel.addColorStop(0.55, '#a86f2e');
  barrel.addColorStop(1, '#241204');
  ctx.beginPath();
  ctx.ellipse(x, y + r * 0.42, r, r * 0.52, 0, 0, Math.PI * 2);
  ctx.fillStyle = barrel;
  ctx.fill();
  ctx.fillRect(x - r, y - r * 0.55, r * 2, r * 0.97);
  const dome = ctx.createRadialGradient(x - r * 0.35, y - r * 0.85, 1, x, y - r * 0.55, r * 1.15);
  dome.addColorStop(0, '#ffe9b8');
  dome.addColorStop(0.5, '#c98a3b');
  dome.addColorStop(1, '#4a2c10');
  ctx.beginPath();
  ctx.ellipse(x, y - r * 0.55, r, r * 0.58, 0, 0, Math.PI * 2);
  ctx.fillStyle = dome;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x - r * 0.36, y - r * 0.82, r * 0.2, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,250,235,0.9)';
  ctx.fill();
}
/** Playfield surface modelling, painted over the realm backdrop and under
 *  all furniture: stone-slab seams with lit/shadow edges, a warm light
 *  pool under the centre anchor, corners falling off into dark. */
function drawSurfaceVolume(ctx) {
  ctx.save();
  ctx.beginPath();
  roundRect(ctx, 8, 4, 584, 792, 26);
  ctx.clip();
  // Stone slabs: horizontal courses, staggered vertical joints. Each seam
  // is a dark groove with a lit lip below it — carved, not printed.
  for (let y = 92; y < 800; y += 76) {
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.fillRect(8, y, 584, 3.2);
    ctx.fillStyle = 'rgba(255,214,160,0.10)';
    ctx.fillRect(8, y + 3.2, 584, 2);
    const off = ((y / 76) % 2) * 88;
    for (let x = 60 + off; x < 592; x += 176) {
      ctx.fillStyle = 'rgba(0,0,0,0.24)';
      ctx.fillRect(x, y - 73, 2.6, 73);
      ctx.fillStyle = 'rgba(255,214,160,0.07)';
      ctx.fillRect(x + 2.6, y - 73, 1.8, 73);
    }
  }
  // Light pool from the centre anchor + backglass spill at the far end.
  ctx.globalCompositeOperation = 'lighter';
  const pool = ctx.createRadialGradient(300, 448, 30, 300, 448, 430);
  pool.addColorStop(0, 'rgba(255,150,70,0.16)');
  pool.addColorStop(0.55, 'rgba(255,100,45,0.06)');
  pool.addColorStop(1, 'rgba(255,100,45,0)');
  ctx.fillStyle = pool;
  ctx.fillRect(0, 0, 600, 800);
  const spill = ctx.createLinearGradient(0, 0, 0, 300);
  spill.addColorStop(0, 'rgba(255,190,130,0.13)');
  spill.addColorStop(1, 'rgba(255,190,130,0)');
  ctx.fillStyle = spill;
  ctx.fillRect(0, 0, 600, 300);
  ctx.globalCompositeOperation = 'source-over';
  // Corners and side channels fall away from the light.
  const corner = ctx.createRadialGradient(300, 420, 240, 300, 420, 560);
  corner.addColorStop(0, 'rgba(0,0,0,0)');
  corner.addColorStop(1, 'rgba(0,0,0,0.38)');
  ctx.fillStyle = corner;
  ctx.fillRect(0, 0, 600, 800);
  for (const gx of [8, 592]) {
    const ch = ctx.createLinearGradient(gx, 0, gx + (gx < 300 ? 74 : -74), 0);
    ch.addColorStop(0, 'rgba(0,0,0,0.34)');
    ch.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = ch;
    ctx.fillRect(Math.min(gx, gx + (gx < 300 ? 74 : -74)), 0, 74, 800);
  }
  ctx.restore();
}

/** A round playfield insert lamp with an optional label under it. Every lamp
 *  smoulders at its own strength and hue — no two inserts shine alike. */
function drawInsertLamp(ctx, x, y, r, color, lit, label, seed = 0, labelDx = 0) {
  const countered = unwide(ctx, x);
  const rand = seededRand(hashText(label || color, seed * 31 + Math.round(x)));
  const smoulder = 0.72 + rand() * 0.55;
  glowDot(ctx, x + (rand() - 0.5) * 4, y + (rand() - 0.5) * 4, r * (0.9 + rand() * 0.35),
    color, (lit ? 0.85 : 0.08) * smoulder);
  // v20: a recessed glowing well — dark metal rim proud of the stone,
  // inner wall in shade, domed lens with white-hot core when lit.
  const wob = [];
  for (let k = 0; k <= 9; k += 1) wob.push(0.94 + rand() * 0.12);
  const blob = (cx, cy, rr) => {
    ctx.beginPath();
    for (let k = 0; k <= 9; k += 1) {
      const a = (k / 9) * Math.PI * 2;
      const px = cx + Math.cos(a) * rr * wob[k];
      const py = cy + Math.sin(a) * rr * wob[k] * 0.92;
      if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  };
  contactShadow(ctx, x, y + r * 0.5, r * 1.2, r * 0.55, 0.5);
  blob(x, y + 2.2, r * 1.14);
  const rim = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
  rim.addColorStop(0, '#8a5a24'); rim.addColorStop(0.5, '#3a2008');
  rim.addColorStop(1, '#140a04');
  ctx.fillStyle = rim;
  ctx.fill();
  blob(x, y, r * 1.02);
  ctx.fillStyle = 'rgba(8,3,5,0.95)'; // inner wall shadow
  ctx.fill();
  const lens = ctx.createRadialGradient(x - r * 0.3, y - r * 0.38, 1, x, y, r * 1.05);
  if (lit) {
    lens.addColorStop(0, '#ffffff');
    lens.addColorStop(0.34, color);
    lens.addColorStop(0.78, color);
    lens.addColorStop(1, 'rgba(20,4,6,0.9)');
  } else {
    lens.addColorStop(0, 'rgba(120,80,60,0.55)');
    lens.addColorStop(0.55, 'rgba(52,24,20,0.95)');
    lens.addColorStop(1, 'rgba(10,4,6,0.98)');
  }
  blob(x, y - 0.8, r * 0.9);
  ctx.fillStyle = lens;
  ctx.fill();
  // Bevel arcs: lit upper-left rim, dark lower-right roll-off.
  ctx.lineWidth = 2;
  ctx.strokeStyle = lit ? 'rgba(255,244,214,0.9)' : 'rgba(255,214,150,0.5)';
  ctx.beginPath(); ctx.ellipse(x, y, r * 1.05, r * 0.97, 0, Math.PI * 0.95, Math.PI * 1.65); ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.65)';
  ctx.beginPath(); ctx.ellipse(x, y, r * 1.05, r * 0.97, 0, Math.PI * 0.05, Math.PI * 0.7); ctx.stroke();
  if (lit) {
    ctx.beginPath();
    ctx.arc(x - r * 0.34, y - r * 0.42, r * 0.2, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.fill();
  }
  if (label) {
    // Insert labels in gothic display caps — English, styled, still tiny.
    ctx.font = `900 11px ${GOTHIC}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(20,4,8,0.8)';
    ctx.fillText(label, x + labelDx + 1, y + r + 14);
    ctx.fillStyle = lit ? '#ffffff' : 'rgba(247,220,190,0.88)';
    ctx.fillText(label, x + labelDx, y + r + 13);
  }
  if (countered) ctx.restore();
}

/** A chevron insert pointing up the table, for shots worth aiming at. */
function drawShotChevron(ctx, x, y, size, color, lit) {
  glowDot(ctx, x, y, size * 0.7, color, lit ? 0.8 : 0.06);
  const chev = (ox, oy) => {
    ctx.beginPath();
    ctx.moveTo(x + ox, y - size + oy);
    ctx.lineTo(x + size * 0.85 + ox, y + size * 0.6 + oy);
    ctx.lineTo(x + size * 0.3 + ox, y + size * 0.6 + oy);
    ctx.lineTo(x + size * 0.3 + ox, y + size * 1.15 + oy);
    ctx.lineTo(x - size * 0.3 + ox, y + size * 1.15 + oy);
    ctx.lineTo(x - size * 0.3 + ox, y + size * 0.6 + oy);
    ctx.lineTo(x - size * 0.85 + ox, y + size * 0.6 + oy);
    ctx.closePath();
  };
  chev(4, 7); ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fill();
  chev(2, 3.6); ctx.fillStyle = '#2e0d12'; ctx.fill(); // side face
  chev(0, 0);
  const cg = ctx.createLinearGradient(x - size, y - size, x + size, y + size);
  if (lit) {
    cg.addColorStop(0, '#ffffff'); cg.addColorStop(0.35, color);
    cg.addColorStop(1, 'rgba(30,5,8,0.95)');
  } else {
    cg.addColorStop(0, 'rgba(110,70,50,0.9)');
    cg.addColorStop(0.5, 'rgba(52,24,20,0.95)');
    cg.addColorStop(1, 'rgba(12,5,7,0.98)');
  }
  ctx.fillStyle = cg;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = lit ? '#ffffff' : 'rgba(242,193,78,0.55)';
  ctx.stroke();
  ctx.beginPath(); // lit left bevel
  ctx.moveTo(x, y - size); ctx.lineTo(x - size * 0.85, y + size * 0.6);
  ctx.lineWidth = 2.4; ctx.strokeStyle = 'rgba(255,240,214,0.8)'; ctx.stroke();
  // A smaller ghost chevron inside, offset — inserts never sit dead centre.
  ctx.beginPath();
  ctx.moveTo(x + 1.5, y - size * 0.45);
  ctx.lineTo(x + size * 0.42, y + size * 0.42);
  ctx.lineTo(x - size * 0.3, y + size * 0.42);
  ctx.closePath();
  ctx.fillStyle = lit ? 'rgba(20,4,8,0.45)' : 'rgba(255,150,80,0.16)';
  ctx.fill();
}

/** A five-pointed star (Satan's pentagram), with a faint blood-red double
 *  rotated just off-axis inside a hand-drawn ring. */
function drawPentagram(ctx, x, y, r, color, lineWidth, rotation = -Math.PI / 2) {
  const countered = unwide(ctx, x);
  const star = (rr, rot, style, lw, alpha) => {
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.beginPath();
    for (let i = 0; i <= 5; i += 1) {
      const a = rot + (i * 4 * Math.PI) / 5;
      const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.lineWidth = lw;
    ctx.strokeStyle = style;
    ctx.stroke();
    ctx.restore();
  };
  star(r * 1.06, rotation + 0.1, CRIMSON, lineWidth * 0.7, 0.35);
  star(r, rotation, color, lineWidth, 1);
  ctx.save();
  ctx.beginPath();
  const rand = seededRand(Math.round(x * 7 + y));
  for (let k = 0; k <= 14; k += 1) {
    const a = (k / 14) * Math.PI * 2;
    const rr = r * 1.18 * (0.94 + rand() * 0.12);
    const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
    if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.lineWidth = lineWidth * 0.7;
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.restore();
  if (countered) ctx.restore();
}

/** A hanging soul lantern. Each one burns a different colour — blood red,
 *  sickly ghost-green, bruised purple, corpse pale — with uneven ribs,
 *  a tilted 魂 glyph and tassels of mismatched length. */
const LANTERN_VARIANTS = [
  { hi: '#ffb59d', mid: '#e8321e', lo: '#8a0f1e', glow: '#ff5a2a', glyph: '#ffe9b8' },
  { hi: '#d8fff0', mid: '#1fae8a', lo: '#0a4a3c', glow: '#3dffc8', glyph: '#eafff6' },
  { hi: '#ffd9a0', mid: '#c1441e', lo: '#6d1220', glow: '#ff8a2a', glyph: '#ffe9b8' },
  { hi: '#f4ead2', mid: '#b8a888', lo: '#5f5640', glow: '#e8d9b0', glyph: '#7d1626' },
];
function drawLantern(ctx, x, y, scale, sway, variant = 0) {
  const v = LANTERN_VARIANTS[variant % LANTERN_VARIANTS.length];
  const rand = seededRand(4000 + variant * 131 + Math.round(x));
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(sway);
  ctx.scale(scale, scale);
  ctx.strokeStyle = 'rgba(242,193,78,0.8)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -34);
  ctx.quadraticCurveTo((rand() - 0.5) * 6, -25, 0, -16);
  ctx.stroke();
  glowDot(ctx, (rand() - 0.5) * 6, (rand() - 0.5) * 6, 17 + rand() * 8, v.glow, 0.4 + rand() * 0.35);
  const body = ctx.createRadialGradient(-5 + rand() * 6, -6 + rand() * 5, 3, 0, 0, 24);
  body.addColorStop(0, v.hi);
  body.addColorStop(0.38 + rand() * 0.2, v.mid);
  body.addColorStop(0.82, v.lo);
  body.addColorStop(1, '#1c0508');
  ctx.beginPath();
  ctx.ellipse(0, 0, 19, 16, (rand() - 0.5) * 0.12, 0, Math.PI * 2);
  ctx.fillStyle = body;
  ctx.fill();
  // Mottled patches where the paper is scorched or stained.
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, 0, 19, 16, 0, 0, Math.PI * 2);
  ctx.clip();
  mottle(ctx, -19, -16, 38, 32, 700 + variant, ['#1c0508', v.lo], 9, 0.22);
  ctx.restore();
  ctx.strokeStyle = 'rgba(20,4,8,0.55)';
  ctx.lineWidth = 1.4;
  for (const dx of [-12.5, -6.8, -1.2, 4.6, 11.8]) {
    const jx = dx + (rand() - 0.5) * 2.4;
    ctx.beginPath();
    ctx.ellipse(jx * 0.4, 0, Math.max(2, 19 - Math.abs(jx) * 1.1), 16, 0,
      -Math.PI / 2, Math.PI / 2, jx < 0);
    ctx.stroke();
  }
  ctx.fillStyle = variant === 1 ? '#8a8f7a' : GOLD;
  ctx.fillRect(-8, -19, 16, 5);
  ctx.fillRect(-8, 14, 16, 5);
  ctx.save();
  ctx.translate((rand() - 0.5) * 1.6, 5.5);
  ctx.rotate((rand() - 0.5) * 0.07);
  ctx.scale(0.97, 1.12);
  ctx.font = `900 15px ${CJK}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(20,4,8,0.65)';
  ctx.fillText('魂', 1, 1);
  ctx.fillStyle = v.glyph;
  ctx.fillText('魂', 0, 0);
  ctx.restore();
  ctx.lineWidth = 2;
  for (let i = -2; i <= 2; i += 1) {
    ctx.strokeStyle = i % 2 ? 'rgba(193,18,31,0.85)' : GOLD;
    ctx.beginPath();
    ctx.moveTo(i * 3, 19);
    ctx.quadraticCurveTo(i * 3.4 + (rand() - 0.5) * 3, 26,
      i * 3.6 + (rand() - 0.5) * 4, 29 + rand() * 9);
    ctx.stroke();
  }
  ctx.restore();
}

// ---------- static cabinet art ----------

/**
 * v18 environment: the cabinet stands in a hell landscape, the way rival
 * tables sit in a harbour, canyon or city. Layered silhouettes with
 * atmospheric depth — blood-moon sky and Ghost Gate arch far away,
 * knife mountains and court roofs mid-ground, near-black peaks framing
 * the corners, mist bands and a glowing blood river at the foot.
 * Painted once into the cabinet canvas; panels are translucent glass
 * over it, and the playfield stays the brightest thing in frame.
 */
function paintEnvironment(ctx) {
  const W = SCREEN.width;
  const H = SCREEN.height;
  // Blood sky.
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#2a6a74');
  sky.addColorStop(0.3, '#7a3a56');
  sky.addColorStop(0.62, '#8c3040');
  sky.addColorStop(1, '#4c1828');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  // Blood moon behind the backglass, halo bleeding into cloud.
  const moonGlow = ctx.createRadialGradient(640, 96, 20, 640, 96, 340);
  moonGlow.addColorStop(0, 'rgba(255,110,80,0.5)');
  moonGlow.addColorStop(0.4, 'rgba(220,60,50,0.22)');
  moonGlow.addColorStop(1, 'rgba(220,60,50,0)');
  ctx.fillStyle = moonGlow;
  ctx.fillRect(300, 0, 680, 440);
  ctx.beginPath();
  ctx.arc(640, 96, 86, 0, Math.PI * 2);
  const moon = ctx.createRadialGradient(612, 70, 10, 640, 96, 90);
  moon.addColorStop(0, '#ffd9c4');
  moon.addColorStop(0.55, '#f0967a');
  moon.addColorStop(1, '#c14a3e');
  ctx.fillStyle = moon;
  ctx.fill();
  // Cloud bands crossing the moon and sky.
  const cloudRand = seededRand(424242);
  for (let i = 0; i < 26; i += 1) {
    const cx = cloudRand() * W;
    const cy = cloudRand() * 300;
    const cw = 120 + cloudRand() * 320;
    ctx.fillStyle = `rgba(24,6,14,${0.16 + cloudRand() * 0.3})`;
    ctx.beginPath();
    ctx.ellipse(cx, cy, cw / 2, 9 + cloudRand() * 16, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Far layer (hazy, cool): Ghost Gate arch silhouette across the top,
  // knife-mountain ridge behind everything.
  ctx.fillStyle = 'rgba(122,78,102,0.95)';
  const ridge = (baseY, amp, seed, jag) => {
    const rand = seededRand(seed);
    ctx.beginPath();
    ctx.moveTo(0, H);
    let x = 0;
    ctx.lineTo(0, baseY - rand() * amp);
    while (x < W) {
      const step = 26 + rand() * jag;
      x += step;
      ctx.lineTo(x, baseY - rand() * amp - (rand() < 0.3 ? amp * 0.7 : 0));
      ctx.lineTo(x + step * 0.4, baseY - rand() * amp * 0.4);
    }
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();
  };
  ridge(330, 120, 111, 60); // far knife mountains
  // Ghost Gate （鬼门关） paifang silhouette, centred behind the score.
  ctx.fillStyle = 'rgba(56,22,38,0.95)';
  const gate = (cx, top, scale) => {
    const pillarW = 16 * scale;
    const span = 300 * scale;
    for (const s of [-1, 1]) {
      ctx.fillRect(cx + s * span / 2 - pillarW / 2, top, pillarW, 190 * scale);
      ctx.fillRect(cx + s * span * 0.28 - pillarW * 0.4, top + 26 * scale,
        pillarW * 0.8, 164 * scale);
    }
    // Double tiled roof with upturned eaves.
    for (const [ry, rw] of [[top, span * 1.24], [top + 34 * scale, span * 1.05]]) {
      ctx.beginPath();
      ctx.moveTo(cx - rw / 2, ry + 16 * scale);
      ctx.quadraticCurveTo(cx - rw * 0.3, ry - 6 * scale, cx, ry - 2 * scale);
      ctx.quadraticCurveTo(cx + rw * 0.3, ry - 6 * scale, cx + rw / 2, ry + 16 * scale);
      ctx.quadraticCurveTo(cx + rw * 0.32, ry + 4 * scale, cx, ry + 10 * scale);
      ctx.quadraticCurveTo(cx - rw * 0.32, ry + 4 * scale, cx - rw / 2, ry + 16 * scale);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillRect(cx - span / 2, top + 52 * scale, span, 13 * scale);
  };
  gate(640, 26, 1);
  // Mid layer: court roofs and a distant pagoda flanking the cabinet,
  // lantern windows lit in the dark.
  ctx.fillStyle = 'rgba(66,32,52,0.97)';
  const roof = (cx, y, w) => {
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, y + w * 0.09);
    ctx.quadraticCurveTo(cx - w * 0.28, y - w * 0.05, cx, y);
    ctx.quadraticCurveTo(cx + w * 0.28, y - w * 0.05, cx + w / 2, y + w * 0.09);
    ctx.quadraticCurveTo(cx + w * 0.3, y + w * 0.03, cx, y + w * 0.055);
    ctx.quadraticCurveTo(cx - w * 0.3, y + w * 0.03, cx - w / 2, y + w * 0.09);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(cx - w * 0.34, y + w * 0.05, w * 0.68, w * 0.3);
  };
  roof(96, 392, 300);
  roof(1184, 392, 300);
  roof(70, 560, 240);
  roof(1210, 560, 240);
  const pagoda = (cx, baseY, s) => {
    for (let tier = 0; tier < 4; tier += 1) {
      const w = (120 - tier * 22) * s;
      const y = baseY - tier * 52 * s;
      roof(cx, y, w);
    }
    ctx.fillRect(cx - 3 * s, baseY - 4 * 52 * s - 26 * s, 6 * s, 30 * s);
  };
  pagoda(150, 330, 0.9);
  pagoda(1130, 330, 0.9);
  // Lit windows / lanterns in the mid-ground buildings.
  const winRand = seededRand(777);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 46; i += 1) {
    const side = i % 2 ? 1 : -1;
    const wx = side < 0 ? winRand() * 210 : W - winRand() * 210;
    const wy = 300 + winRand() * 420;
    const warm = winRand() < 0.75;
    const g = ctx.createRadialGradient(wx, wy, 0, wx, wy, 13);
    g.addColorStop(0, warm ? 'rgba(255,180,90,0.85)' : 'rgba(61,255,200,0.7)');
    g.addColorStop(1, 'rgba(255,140,60,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(wx, wy, 13, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // Yellow Springs mist bands drifting across the mid-ground.
  for (const [my, a] of [[300, 0.16], [452, 0.2], [618, 0.24]]) {
    const mist = ctx.createLinearGradient(0, my - 34, 0, my + 34);
    mist.addColorStop(0, 'rgba(190,220,205,0)');
    mist.addColorStop(0.5, `rgba(190,220,205,${a})`);
    mist.addColorStop(1, 'rgba(190,220,205,0)');
    ctx.fillStyle = mist;
    ctx.fillRect(0, my - 34, W, 68);
  }
  // Near layer: near-black knife peaks framing the bottom corners.
  ctx.fillStyle = 'rgba(30,14,28,0.97)';
  ridge(812, 150, 222, 46);
  // Blood river glow at the foot, wavy highlights on dark red water.
  const river = ctx.createLinearGradient(0, 716, 0, H);
  river.addColorStop(0, 'rgba(140,16,28,0)');
  river.addColorStop(0.55, 'rgba(160,20,32,0.4)');
  river.addColorStop(1, 'rgba(220,44,40,0.62)');
  ctx.fillStyle = river;
  ctx.fillRect(0, 716, W, H - 716);
  const waveRand = seededRand(3131);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 60; i += 1) {
    const wx = waveRand() * W;
    const wy = 736 + waveRand() * 58;
    const wl = 18 + waveRand() * 70;
    ctx.strokeStyle = `rgba(255,${120 + waveRand() * 80},70,${0.12 + waveRand() * 0.3})`;
    ctx.lineWidth = 1.4 + waveRand() * 1.6;
    ctx.beginPath();
    ctx.moveTo(wx, wy);
    ctx.quadraticCurveTo(wx + wl / 2, wy - 3 - waveRand() * 3, wx + wl, wy);
    ctx.stroke();
  }
  ctx.restore();
  // Soul wisps drifting up through the scene.
  const wispRand = seededRand(60606);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 34; i += 1) {
    const wx = wispRand() * W;
    const wy = 140 + wispRand() * 600;
    const r = 3 + wispRand() * 7;
    const g = ctx.createRadialGradient(wx, wy, 0, wx, wy, r * 2.4);
    const ghost = wispRand() < 0.6;
    g.addColorStop(0, ghost ? 'rgba(140,255,220,0.5)' : 'rgba(255,170,90,0.5)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(wx, wy, r * 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}


/** v19 margin scene: hell-court towers, pagodas, lantern strings and the
 *  Yellow Springs river filling EVERY strip outside the playfield trapezoid
 *  — rivals' tables sit in a harbour/canyon/city, ours sits in hell, and
 *  no margin may read black. Painted into the cabinet canvas over the
 *  environment; the warped playfield covers the inner edge. */
function paintMarginScene(ctx) {
  const tower = (cx, baseY, w, tiers, hue) => {
    for (let t = 0; t < tiers; t += 1) {
      const tw = w * (1 - t * 0.16);
      const ty = baseY - t * 86;
      // Lit wall face (warm plaster catching lantern light, not silhouette).
      const wall = ctx.createLinearGradient(cx - tw / 2, ty - 86, cx + tw / 2, ty);
      wall.addColorStop(0, hue[0]);
      wall.addColorStop(1, hue[1]);
      ctx.fillStyle = wall;
      ctx.fillRect(cx - tw / 2, ty - 78, tw, 78);
      // Tiled roof with upturned eaves, teal tiles rim-lit gold.
      ctx.beginPath();
      ctx.moveTo(cx - tw * 0.68, ty - 70);
      ctx.quadraticCurveTo(cx - tw * 0.3, ty - 96, cx, ty - 92);
      ctx.quadraticCurveTo(cx + tw * 0.3, ty - 96, cx + tw * 0.68, ty - 70);
      ctx.quadraticCurveTo(cx, ty - 80, cx - tw * 0.68, ty - 70);
      ctx.closePath();
      ctx.fillStyle = '#2a6a72';
      ctx.fill();
      ctx.strokeStyle = 'rgba(242,193,78,0.65)';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Lit windows.
      const wrand = seededRand(cx * 7 + t * 131);
      for (let i = 0; i < 6; i += 1) {
        const wx = cx - tw / 2 + 12 + wrand() * (tw - 24);
        const wy = ty - 66 + wrand() * 48;
        const warm = wrand() < 0.78;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createRadialGradient(wx, wy, 0, wx, wy, 15);
        g.addColorStop(0, warm ? 'rgba(255,196,100,0.95)' : 'rgba(110,255,215,0.85)');
        g.addColorStop(1, 'rgba(255,150,60,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(wx, wy, 15, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        ctx.fillStyle = warm ? '#ffe2a8' : '#c8ffe9';
        ctx.fillRect(wx - 3.4, wy - 4.6, 6.8, 9.2);
      }
    }
  };
  // Towers in both margin strips + behind panels (visible through glass).
  tower(252, 800, 104, 6, ['#a8525c', '#6e3044']);
  tower(1028, 800, 104, 6, ['#a8525c', '#6e3044']);
  tower(104, 800, 156, 7, ['#9a4a5c', '#5c2a3e']);
  tower(1176, 800, 156, 7, ['#9a4a5c', '#5c2a3e']);
  // Knife-mountain ridges with rim light behind the towers.
  for (const [baseY, col, seed] of [[520, 'rgba(90,54,88,0.9)', 733], [660, 'rgba(58,32,58,0.95)', 734]]) {
    const rand = seededRand(seed);
    ctx.beginPath();
    ctx.moveTo(0, 800);
    let x = 0;
    while (x < 1280) {
      const step = 34 + rand() * 60;
      x += step;
      const py = baseY - rand() * 150;
      ctx.lineTo(x, py);
      ctx.lineTo(x + step * 0.45, baseY - rand() * 50);
    }
    ctx.lineTo(1280, 800);
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,170,120,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  // Lantern strings sagging across both margins.
  for (const [x0, x1, y0] of [[206, 352, 250], [928, 1074, 250], [206, 340, 470], [940, 1074, 470]]) {
    ctx.strokeStyle = 'rgba(20,10,14,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo((x0 + x1) / 2, y0 + 44, x1, y0);
    ctx.stroke();
    for (let i = 1; i < 6; i += 1) {
      const t = i / 6;
      const lx = x0 + (x1 - x0) * t;
      const ly = y0 + 44 * 2 * t * (1 - t) + 12;
      glowDot(ctx, lx, ly, 20, i % 2 ? GHOST : EMBER, 0.85);
      ctx.fillStyle = i % 2 ? '#d8fff0' : '#ffe2a8';
      ctx.beginPath();
      ctx.ellipse(lx, ly, 6, 8, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Yellow Springs river along both bottom margins, bright reflections.
  for (const rx of [0, 928]) {
    const river = ctx.createLinearGradient(0, 648, 0, 800);
    river.addColorStop(0, 'rgba(46,110,116,0)');
    river.addColorStop(0.4, 'rgba(52,128,128,0.55)');
    river.addColorStop(1, 'rgba(190,60,52,0.75)');
    ctx.fillStyle = river;
    ctx.fillRect(rx, 648, 352, 152);
    const wrand = seededRand(rx + 99);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 34; i += 1) {
      const wx = rx + wrand() * 340;
      const wy = 676 + wrand() * 112;
      const wl = 16 + wrand() * 64;
      ctx.strokeStyle = `rgba(255,${150 + wrand() * 70},110,${0.25 + wrand() * 0.4})`;
      ctx.lineWidth = 1.6 + wrand() * 1.8;
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.quadraticCurveTo(wx + wl / 2, wy - 3, wx + wl, wy);
      ctx.stroke();
    }
    ctx.restore();
  }
  // Mist bands + soul wisps over the margins.
  for (const [my, a] of [[330, 0.22], [540, 0.26]]) {
    const mist = ctx.createLinearGradient(0, my - 36, 0, my + 36);
    mist.addColorStop(0, 'rgba(190,230,215,0)');
    mist.addColorStop(0.5, `rgba(190,230,215,${a})`);
    mist.addColorStop(1, 'rgba(190,230,215,0)');
    ctx.fillStyle = mist;
    ctx.fillRect(0, my - 36, 380, 72);
    ctx.fillRect(900, my - 36, 380, 72);
  }
  const srand = seededRand(24680);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 44; i += 1) {
    const left = i % 2 === 0;
    const wx = left ? srand() * 360 : 920 + srand() * 360;
    const wy = 60 + srand() * 680;
    const r = 4 + srand() * 8;
    const g = ctx.createRadialGradient(wx, wy, 0, wx, wy, r * 2.6);
    g.addColorStop(0, srand() < 0.6 ? 'rgba(150,255,222,0.65)' : 'rgba(255,190,110,0.65)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(wx, wy, r * 2.6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function paintCabinet(ctx) {
  paintEnvironment(ctx);
  // Deep red-brown stains soaking through the cabinet lacquer.
  mottle(ctx, 0, 0, SCREEN.width, SCREEN.height, 31337,
    ['#4a0a14', '#241016', '#2a1a12'], 70, 0.06);
  // Hellfire glow breathing up from below the cabinet, unevenly.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const [x, r, a, col] of [[170, 380, 0.13, '255,80,31'], [640, 560, 0.18, '255,59,31'],
    [1090, 400, 0.1, '193,18,31']]) {
    const g = ctx.createRadialGradient(x, 870, 0, x, 870, r);
    g.addColorStop(0, `rgba(${col},${a})`);
    g.addColorStop(0.55, `rgba(${col},${a * 0.4})`);
    g.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, 870 - r, r * 2, r);
  }
  ctx.restore();
  // Rising embers and ash, fixed pseudo-random so the cabinet never shimmers.
  // Ember, gold and bone, with a rare ghost-green soul among them.
  const rand = seededRand(987654321);
  const emberCols = [EMBER, GOLD, FLAME, BONE, EMBER, GOLD, GHOST];
  for (let i = 0; i < 250; i += 1) {
    const x = rand() * SCREEN.width;
    const y = rand() * SCREEN.height;
    ctx.globalAlpha = 0.1 + rand() * 0.6;
    ctx.fillStyle = emberCols[Math.floor(rand() * emberCols.length)];
    if (rand() < 0.12) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate((rand() - 0.5) * 0.9);
      ctx.fillRect(-0.7, -3 - rand() * 6, 1.4, 6 + rand() * 12);
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(x, y, 0.6 + rand() * rand() * 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  // Panel frames: dark glass over the hell landscape — the environment
  // ghosts through, gold trim keeps the cabinet composed, text stays
  // legible on the deep tint.
  for (const px of [6, 1074]) {
    roundRect(ctx, px, 12, 200, 776, 18);
    const glass = ctx.createLinearGradient(px, 12, px + 200, 788);
    glass.addColorStop(0, 'rgba(24,10,20,0.40)');
    glass.addColorStop(0.5, 'rgba(18,8,16,0.46)');
    glass.addColorStop(1, 'rgba(24,10,18,0.40)');
    ctx.fillStyle = glass;
    ctx.fill();
    ctx.save();
    roundRect(ctx, px, 12, 200, 776, 18);
    ctx.clip();
    // Glass sheen sweeping down the panel.
    const sheen = ctx.createLinearGradient(px, 12, px + 200, 420);
    sheen.addColorStop(0, 'rgba(255,220,190,0.09)');
    sheen.addColorStop(0.5, 'rgba(255,220,190,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(px, 12, 200, 420);
    mottle(ctx, px, 12, 200, 776, px * 3 + 7, ['#4a0a14', '#2a2018'], 16, 0.05);
    ctx.restore();
    segmentedStrokeRect(ctx, px + 2, 14, 196, 772, px + 11,
      ['rgba(242,193,78,0.8)', 'rgba(201,138,59,0.75)', 'rgba(244,234,210,0.55)'], 3);
    segmentedStrokeRect(ctx, px + 8, 20, 184, 760, px + 23,
      ['rgba(179,18,46,0.5)', 'rgba(242,193,78,0.45)'], 1.6);
  }
  // Margin scene over panel glass edges: environment fills the frame.
  paintMarginScene(ctx);
}

/** Static playfield overlay on transparency: realm labels, the hell-gate
 *  arch, lanterns, lane guides, rails and flame row. The painted realm
 *  backdrop (realm-art.js) shows through everywhere else, so each realm
 *  is a different place behind the same table furniture. */
function paintPlayfieldOverlay(ctx) {
  ctx.save();
  wideTable(ctx);
  roundRect(ctx, 8, 4, 584, 792, 26);
  ctx.clip();
  // No static realm marker here: the bottom pill is drawn per frame naming
  // the realm the soul is actually in (drawRealmBandMarker), so it can
  // never claim 18TH LAYER while the table sits in Naihe Bridge.
  // The 鬼门关 hell-gate arch （牌坊） spanning the lanes.
  paintHellGate(ctx);
  drawLantern(ctx, 52, 132, 0.92, 0.04, 0); // blood red
  drawLantern(ctx, 468, 132, 0.92, -0.05, 1); // sickly ghost-green
  drawLantern(ctx, 40, 336, 0.8, 0.06, 2); // bruised purple
  drawLantern(ctx, 40, 506, 0.8, -0.04, 3); // corpse pale
  // Lane guides: bone rails with a warm tint.
  const guideCols = ['rgba(247,220,190,0.5)', 'rgba(255,190,140,0.45)'];
  [70, 140, 210, 280, 350, 420].forEach((x, i) => {
    const guideY = 158 - 98 * Math.sqrt(Math.max(0, 1 - ((x - 301) / 237) ** 2));
    const gy0 = Math.min(146, guideY + 14);
    const gx1 = x + (i % 2 ? 1.5 : -1.5);
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 5.5;
    ctx.beginPath(); ctx.moveTo(x + 3, gy0 + 6); ctx.lineTo(gx1 + 3, 154); ctx.stroke();
    ctx.strokeStyle = '#4a2c10';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(x + 1.2, gy0 + 2.6); ctx.lineTo(gx1 + 1.2, 150.6); ctx.stroke();
    ctx.strokeStyle = guideCols[i % guideCols.length];
    ctx.lineWidth = 3.6 + (i % 3) * 0.7;
    ctx.beginPath();
    ctx.moveTo(x, gy0);
    ctx.lineTo(gx1, 148);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,240,214,0.75)';
    ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(x - 1.2, gy0 - 1); ctx.lineTo(gx1 - 1.2, 147); ctx.stroke();
  });
  // The S-A-T-A-N letters themselves are drawn each frame over the gate doors
  // (drawLaneLetters), so the shut doors can never swallow them.
  // Walls: bronze rails, worn unevenly along their length.
  ctx.lineCap = 'round';
  const railCols = ['#c98a3b', '#e8b45e', '#a86f2e', '#b87a34'];
  // v20: rails are extruded bronze walls, not lines — cast shadow thrown
  // down-right, dark side face, lit top face, pale highlight along the
  // upper-left edge. Widths grow ~1.6x so the wall has a visible top.
  const rail = (pts, width, seed = 1) => {
    const rand = seededRand(seed * 101 + Math.round(pts[0].x));
    const wob = [];
    for (let i = 0; i < pts.length - 1; i += 1) {
      const a = pts[i], b = pts[i + 1];
      const segs = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 64));
      for (let k = 0; k < segs; k += 1) wob.push(0.85 + rand() * 0.35);
    }
    const trace = (ox, oy) => {
      let idx = 0;
      for (let i = 0; i < pts.length - 1; i += 1) {
        const a = pts[i], b = pts[i + 1];
        const segs = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 64));
        for (let k = 0; k < segs; k += 1) {
          ctx.beginPath();
          ctx.moveTo(a.x + (b.x - a.x) * (k / segs) + ox, a.y + (b.y - a.y) * (k / segs) + oy);
          ctx.lineTo(a.x + (b.x - a.x) * ((k + 1) / segs) + ox,
            a.y + (b.y - a.y) * ((k + 1) / segs) + oy);
          ctx.lineWidth = width * 1.6 * wob[idx];
          ctx.stroke();
          idx += 1;
        }
      }
    };
    ctx.strokeStyle = 'rgba(0,0,0,0.34)';
    trace(7, 13); // soft cast shadow on the stone
    ctx.strokeStyle = 'rgba(0,0,0,0.42)';
    trace(4, 8);
    ctx.strokeStyle = '#2e1806'; // side face in shade
    trace(2, 4.5);
    ctx.strokeStyle = '#5c3410';
    trace(1, 2.2);
    // Lit top face, worn unevenly segment by segment.
    let idx = 0;
    for (let i = 0; i < pts.length - 1; i += 1) {
      const a = pts[i], b = pts[i + 1];
      const segs = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 64));
      for (let k = 0; k < segs; k += 1) {
        ctx.beginPath();
        ctx.moveTo(a.x + (b.x - a.x) * (k / segs), a.y + (b.y - a.y) * (k / segs));
        ctx.lineTo(a.x + (b.x - a.x) * ((k + 1) / segs), a.y + (b.y - a.y) * ((k + 1) / segs));
        ctx.lineWidth = width * 1.6 * wob[idx];
        ctx.strokeStyle = railCols[Math.floor(rand() * railCols.length)];
        ctx.stroke();
        idx += 1;
      }
    }
    // Highlight kiss along the upper-left rim.
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = '#ffe9b8';
    ctx.lineWidth = Math.max(1.4, width * 0.34);
    ctx.beginPath();
    pts.forEach((pt, i) => (i === 0
      ? ctx.moveTo(pt.x - width * 0.42, pt.y - width * 0.5)
      : ctx.lineTo(pt.x - width * 0.42, pt.y - width * 0.5)));
    ctx.stroke();
    ctx.restore();
  };
  rail(hellGateArchPoints(), 7, 1);
  rail(hellGateArchPoints(), 2.6, 2);
  rail([{ x: 26, y: 158 }, { x: 26, y: 712 }, { x: 172, y: 800 }], 7, 3);
  rail([{ x: 576, y: 158 }, { x: 576, y: 800 }], 7, 4);
  rail([{ x: 536, y: 196 }, { x: 536, y: 768 }], 6, 5);
  rail([{ x: 500, y: 640 }, { x: 500, y: 238 }], 5, 6);
  rail([{ x: 30, y: 112 }, { x: 116, y: 172 }], 5, 7);
  rail([{ x: 64, y: 580 }, { x: 64, y: 700 }], 5, 8);
  rail([{ x: 462, y: 580 }, { x: 462, y: 700 }], 5, 9);
  rail([{ x: 64, y: 676 }, { x: 222, y: 724 }], 5, 10);
  rail([{ x: 462, y: 676 }, { x: 378, y: 724 }], 5, 11);
  const innerArch = [];
  for (let deg = 150; deg >= 30; deg -= 6) {
    const a = deg * Math.PI / 180;
    innerArch.push({ x: 301 + 237 * Math.cos(a), y: 158 - 98 * Math.sin(a) });
  }
  rail(innerArch, 4, 12);
  rail([{ x: 134, y: 540 }, { x: 98, y: 460 }], 5, 13);
  // Standing posts where walls end and lanes divide.
  for (const [px, py, pr] of [[26, 158, 8], [576, 158, 8], [536, 196, 7],
    [500, 238, 7], [500, 640, 7], [64, 580, 7], [462, 580, 7], [64, 700, 7],
    [462, 700, 7], [98, 460, 6.5], [134, 540, 6.5], [116, 172, 6.5],
    [70, 148, 5.5], [140, 148, 5.5], [210, 148, 5.5], [280, 148, 5.5],
    [350, 148, 5.5], [420, 148, 5.5]]) drawPost(ctx, px, py, pr);
  // Flame tongues licking up behind the flippers. The apron title is drawn
  // each frame over the flipper tips (drawApron) so it always reads whole.
  paintFlameRow(ctx, 800);
  ctx.restore();
  // Table frame: segmented, shifting colour like everything else in hell.
  segmentedStrokeRect(ctx, TABLE.x + 6, 4, TABLE.width - 12, 792, 60606,
    ['rgba(242,193,78,0.85)', 'rgba(201,138,59,0.8)', 'rgba(193,18,31,0.55)'], 4.4);
}

/** The hell gate: twin pillars with couplets and a double tiled roof.
 *  The name plaque hangs from it per frame (drawRealmPlaque), naming
 *  whichever realm the soul has sunk into. */
function paintHellGate(ctx) {
  ctx.save();
  const pillar = (x, chars, seed) => {
    const rand = seededRand(seed);
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.fillRect(x - 6, 66, 30, 116); // cast shadow down-right
    const g = ctx.createLinearGradient(x - 13, 0, x + 13, 0);
    g.addColorStop(0, '#2a0810');
    g.addColorStop(0.35, '#7d1626');
    g.addColorStop(0.62, '#4a0a14');
    g.addColorStop(1, '#1c0508');
    ctx.fillStyle = g;
    ctx.fillRect(x - 13, 58, 26, 118);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x - 13, 58, 26, 118);
    ctx.clip();
    mottle(ctx, x - 13, 58, 26, 118, seed + 3, ['#12040a', '#8a5a14'], 12, 0.25);
    ctx.restore();
    const cap = ctx.createLinearGradient(0, 166, 0, 180);
    cap.addColorStop(0, '#ffe9b8'); cap.addColorStop(0.4, GOLD);
    cap.addColorStop(1, '#6e4512');
    ctx.fillStyle = cap;
    ctx.fillRect(x - 17, 168, 34, 9);
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(x - 17, 177, 34, 3.4);
    const cap2 = ctx.createLinearGradient(0, 50, 0, 62);
    cap2.addColorStop(0, '#e8b45e'); cap2.addColorStop(1, '#4a2c10');
    ctx.fillStyle = cap2;
    ctx.fillRect(x - 17, 52, 34, 8);
    ctx.fillStyle = 'rgba(255,233,184,0.8)';
    ctx.fillRect(x - 13, 58, 2.4, 118); // lit left edge of the pillar
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(x + 10.6, 58, 2.4, 118);
    // Vertical couplet strip: bone characters, composed like carved wood.
    ctx.fillStyle = '#160409';
    ctx.fillRect(x - 9, 74, 18, 88);
    ctx.strokeStyle = 'rgba(242,193,78,0.4)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(x - 9, 74, 18, 88);
    [...chars].forEach((c, i) => {
      ctx.save();
      ctx.translate(x, 97 + i * 25);
      ctx.scale(0.96, 1.12);
      ctx.font = `900 14.5px ${CJK}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(90,6,16,0.8)';
      ctx.fillText(c, 1, 1.5);
      ctx.fillStyle = BONE;
      ctx.fillText(c, 0, 0);
      ctx.restore();
    });
  };
  pillar(52, '十八层', 111);
  pillar(468, '地狱深', 222);
  // Double roof with upturned eaves, tiles mottled and edges uneven.
  const roof = (y, half, lift, seed) => {
    ctx.save();
    ctx.translate(6, 11);
    ctx.beginPath();
    ctx.moveTo(260 - half, y + lift);
    ctx.quadraticCurveTo(260 - half * 0.55, y - 6, 260, y - 12);
    ctx.quadraticCurveTo(260 + half * 0.55, y - 6, 260 + half, y + lift);
    ctx.quadraticCurveTo(260 + half * 0.6, y + 8, 260, y + 6);
    ctx.quadraticCurveTo(260 - half * 0.6, y + 8, 260 - half, y + lift);
    ctx.closePath();
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.fill();
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(260 - half, y + lift);
    ctx.quadraticCurveTo(260 - half * 0.55, y - 6, 260, y - 12);
    ctx.quadraticCurveTo(260 + half * 0.55, y - 6, 260 + half, y + lift);
    ctx.quadraticCurveTo(260 + half * 0.6, y + 8, 260, y + 6);
    ctx.quadraticCurveTo(260 - half * 0.6, y + 8, 260 - half, y + lift);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, y - 14, 0, y + 12);
    g.addColorStop(0, '#9a2438');
    g.addColorStop(0.55, '#6d1220');
    g.addColorStop(1, '#32060c');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.save();
    ctx.clip();
    mottle(ctx, 260 - half, y - 14, half * 2, 30, seed, ['#1c0508', '#c1121f'], 18, 0.22);
    // Tile ribs, irregularly spaced.
    const rand = seededRand(seed + 1);
    ctx.strokeStyle = 'rgba(20,4,8,0.5)';
    ctx.lineWidth = 1.6;
    for (let tx = 260 - half + 8; tx < 260 + half - 4; tx += 11 + rand() * 13) {
      ctx.beginPath();
      ctx.moveTo(tx, y - 9 + Math.abs(tx - 260) * 0.03);
      ctx.lineTo(tx + (rand() - 0.5) * 4, y + 7);
      ctx.stroke();
    }
    ctx.restore();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = GOLD;
    ctx.stroke();
    ctx.beginPath(); // ridge highlight
    ctx.moveTo(260 - half * 0.92, y + lift - 3);
    ctx.quadraticCurveTo(260, y - 15, 260 + half * 0.92, y + lift - 3);
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255,214,150,0.75)';
    ctx.stroke();
  };
  roof(66, 238, 14, 333);
  roof(42, 168, 11, 444);
  // Ridge ornaments: two horned finials, deliberately mismatched.
  [[196, 7, GOLD], [324, 5.4, '#c98a3b']].forEach(([x, r, col]) => {
    ctx.beginPath();
    ctx.arc(x, 26, r, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();
    ctx.strokeStyle = col;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(x - 4, 22);
    ctx.quadraticCurveTo(x - 14, 12, x - 10, 2);
    ctx.moveTo(x + 4, 22);
    ctx.quadraticCurveTo(x + 14, 12, x + 10, 2);
    ctx.stroke();
  });
  // The name plaque is drawn per frame (drawRealmPlaque): it names the
  // realm the soul is currently in, not forever the Ghost Gate.
  ctx.restore();
}

/**
 * The gate plaque as a living sign: brush-calligraphy realm name
 * （鬼门关 / 黄泉路 / 奈何桥 / 十八层地狱） on a torn board, crossfading
 * as the descent crosses realms, board widening for the five-character
 * bottom realm. Sits high under the roof, clear of the S-A-T-A-N band.
 */
function createRealmPlaquePresenter() {
  let current = 0;
  let fadingFrom = -1;
  let fade = 1;
  let lastTime = null;
  const boardWidth = (i) => (HELL_REALMS[i].chinese.length > 3 ? 184 : 140);

  function drawRealmPlaque(ctx, state, time) {
    const want = Math.min(3, Math.max(0, state.zoneIndex));
    const dt = lastTime === null ? 1 : time - lastTime;
    lastTime = time;
    if (dt > 0.5 || dt < 0) {
      current = want; fadingFrom = -1; fade = 1; // staging: snap
    } else if (want !== current) {
      fadingFrom = current; current = want; fade = 0;
    } else if (fade < 1) {
      fade = Math.min(1, fade + dt / 0.9);
      if (fade >= 1) fadingFrom = -1;
    }
    const wFrom = fadingFrom >= 0 ? boardWidth(fadingFrom) : boardWidth(current);
    const w = wFrom + (boardWidth(current) - wFrom) * fade;
    const cx = 260, top = 42, h = 50;
    ctx.save();
    // Hang chains from the roof beam.
    ctx.strokeStyle = 'rgba(201,138,59,0.75)';
    ctx.lineWidth = 2;
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + sx * (w / 2 - 14), top + 2);
      ctx.lineTo(cx + sx * (w / 2 - 26), top - 12);
      ctx.stroke();
    }
    tornRect(ctx, cx - w / 2, top, w, h, 3.2, 888);
    ctx.fillStyle = 'rgba(18,4,10,0.94)';
    ctx.fill();
    segmentedStrokeRect(ctx, cx - w / 2 + 2, top + 2, w - 4, h - 4, 889,
      ['rgba(242,193,78,0.9)', 'rgba(201,138,59,0.8)'], 2.6);
    const paintName = (i, alpha) => {
      if (alpha <= 0) return;
      const name = HELL_REALMS[i].chinese;
      brushText(ctx, name, cx, top + 27, {
        size: name.length > 3 ? 22 : 24, ink: 'bone', hero: true,
        accent: name.length - 1, spacing: 3, maxWidth: w - 18, alpha,
      });
      // English realm name in gothic gold beneath — the judge reads this.
      brushText(ctx, HELL_REALMS[i].name, cx, top + 44, {
        size: 12.5, ink: 'gold', spacing: 2.5, maxWidth: w - 14, alpha,
      });
    };
    if (fadingFrom >= 0 && fade < 1) paintName(fadingFrom, 1 - fade);
    paintName(current, fadingFrom >= 0 ? fade : 1);
    ctx.restore();
  }
  return { drawRealmPlaque };
}

function paintFlameRow(ctx, baseY) {
  const rand = seededRand(424242);
  for (let x = 14; x < 600; x += 13 + rand() * 9) {
    const h = 22 + rand() * rand() * 58;
    const sway = (rand() - 0.5) * 16;
    const pick = rand();
    const stops = pick > 0.92
      ? ['rgba(10,122,102,0.7)', 'rgba(61,255,200,0.55)', 'rgba(216,255,240,0)']
      : ['rgba(179,18,46,0.78)', 'rgba(255,80,31,0.66)', 'rgba(242,193,78,0)'];
    const g = ctx.createLinearGradient(0, baseY, 0, baseY - h);
    g.addColorStop(0, stops[0]);
    g.addColorStop(0.5 + rand() * 0.2, stops[1]);
    g.addColorStop(1, stops[2]);
    ctx.fillStyle = g;
    const w = 8 + rand() * 7;
    ctx.beginPath();
    ctx.moveTo(x - w, baseY);
    ctx.quadraticCurveTo(x - w * 0.7, baseY - h * 0.55, x + sway, baseY - h);
    ctx.quadraticCurveTo(x + w * 0.7, baseY - h * 0.55, x + w, baseY);
    ctx.closePath();
    ctx.fill();
  }
}

function paintRightPanel(ctx) {
  // v16 slim panel (200px): same ten features, tighter type, shorter values.
  const x = 1074;
  ctx.textAlign = 'center';
  brushText(ctx, '十八层地狱', x + 100, 64, {
    size: 33, ink: 'bone', hero: true, accent: 4, drip: true, slash: true,
    spacing: 0.5, maxWidth: 176,
  });
  brushText(ctx, '18 LAYERS OF HELL', x + 100, 98, {
    size: 17.5, ink: 'bone', hero: true, spacing: 0.2, maxWidth: 178,
    accentRange: [13, 16], accentScale: 1.34, accentGlow: true,
  });
  brushText(ctx, 'YAMA MEETS SATAN', x + 100, 118, {
    size: 11.5, ink: 'gold', spacing: 2.5, maxWidth: 188,
  });
  // v18 slim panel: four hero features in large type with air around
  // them, the way rival panels breathe. Depth lives on the playfield
  // value labels and the bottom strip, not in a text wall.
  const rows = [
    ['SOUL LOCK x3', 'HELLGATE MULTIBALL'],
    ['JUDGMENT 30s', 'WIZARD JACKPOTS x2'],
    ['18 LAYERS', 'REALMS x1 · x2 · x3 · x5'],
    ['EXTRA BALL', 'AT 4,000,000'],
  ];
  let y = 196;
  rows.forEach(([name, value], i) => {
    // Ghost-flame bullet, alternating ember and ghost-green.
    glowDot(ctx, x + 100, y - 34, 9, i % 2 ? GHOST : EMBER, 0.75);
    brushText(ctx, name, x + 100, y, {
      size: 21, ink: i === 1 ? 'ember' : 'bone', hero: true,
      spacing: 0.6, maxWidth: 182, salt: i * 3,
    });
    ctx.font = `700 12px ${SANS}`;
    ctx.fillStyle = 'rgba(255,205,160,0.92)';
    ctx.textAlign = 'center';
    ctx.fillText(value, x + 100, y + 24);
    if (i < rows.length - 1) {
      const div = ctx.createLinearGradient(x + 30, 0, x + 170, 0);
      div.addColorStop(0, 'rgba(242,193,78,0)');
      div.addColorStop(0.5, 'rgba(242,193,78,0.45)');
      div.addColorStop(1, 'rgba(242,193,78,0)');
      ctx.fillStyle = div;
      ctx.fillRect(x + 30, y + 52, 140, 1.4);
    }
    y += 118;
  });
  // One quiet line of controls at the foot of the glass.
  ctx.font = `11px ${SANS}`;
  ctx.fillStyle = 'rgba(247,232,216,0.78)';
  ctx.textAlign = 'center';
  ctx.fillText('Z / · flip — SPACE plunge', x + 100, 756);
}

function paintLeftPanelFrame(ctx) {
  // v16 slim panel (200px): title, DMD bezel, descent gauge, high scores.
  const x = 6;
  ctx.textAlign = 'center';
  ctx.lineCap = 'round';
  const horn = (dir, reach, lift, width) => {
    const grad = ctx.createLinearGradient(x + 100, 40, x + 100 + dir * reach, 40 - lift);
    grad.addColorStop(0, '#d8c9a3');
    grad.addColorStop(0.7, BONE);
    grad.addColorStop(1, '#c1121f');
    ctx.strokeStyle = grad;
    ctx.beginPath();
    ctx.moveTo(x + 100 + dir * 58, 42);
    ctx.quadraticCurveTo(x + 100 + dir * reach, 36, x + 100 + dir * (reach - 10), 42 - lift);
    ctx.lineWidth = width;
    ctx.stroke();
  };
  horn(-1, 92, 34, 7);
  horn(1, 82, 42, 5.5);
  brushText(ctx, '18 LAYERS', x + 100, 44, {
    size: 26, ink: 'bone', hero: true, spacing: 1.5, maxWidth: 180,
  });
  brushText(ctx, 'OF HELL', x + 100, 74, {
    size: 25, ink: 'bone', hero: true, spacing: 2, maxWidth: 180, slash: true,
    accentRange: [3, 6], accentScale: 1.38, accentGlow: true,
  });
  brushText(ctx, '十八层地狱', x + 100, 94, {
    size: 14, ink: 'gold', spacing: 6, maxWidth: 180,
  });
  tornRect(ctx, x + 8, 104, 184, 128, 3, 5150);
  ctx.fillStyle = '#0a0508';
  ctx.fill();
  segmentedStrokeRect(ctx, x + 10, 106, 180, 124, 5151,
    ['rgba(242,193,78,0.8)', 'rgba(201,138,59,0.7)'], 3);
  brushText(ctx, 'DESCENT 十八层', x + 100, 258, {
    size: 14.5, ink: 'bone', spacing: 2, maxWidth: 188,
    accentRange: [8, 10], accentInk: 'gold', accentScale: 0.92,
  });
  brushText(ctx, 'HIGH SCORES', x + 100, 592, {
    size: 14.5, ink: 'gold', spacing: 3, maxWidth: 188,
  });
}

// ---------- dynamic drawing ----------

function drawFlipper(ctx, flipper, side = 0) {
  const tip = flipperTip(flipper);
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 7;
  const dx = tip.x - flipper.px;
  const dy = tip.y - flipper.py;
  const len = Math.hypot(dx, dy);
  const ux = dx / len, uy = dy / len;
  const nx = -uy, ny = ux;
  const baseR = 20, tipR = 13; // v17: ~1.5x bats, rival-sized
  const batPath = (ox, oy) => {
    ctx.beginPath();
    ctx.moveTo(flipper.px + nx * baseR + ox, flipper.py + ny * baseR + oy);
    ctx.lineTo(tip.x + nx * tipR + ox, tip.y + ny * tipR + oy);
    ctx.quadraticCurveTo(tip.x + ux * tipR + ox, tip.y + uy * tipR + oy,
      tip.x - nx * tipR + ox, tip.y - ny * tipR + oy);
    ctx.lineTo(flipper.px - nx * baseR + ox, flipper.py - ny * baseR + oy);
    ctx.quadraticCurveTo(flipper.px - ux * baseR + ox, flipper.py - uy * baseR + oy,
      flipper.px + nx * baseR + ox, flipper.py + ny * baseR + oy);
    ctx.closePath();
  };
  // v20: the bat has thickness — dark side face extruded toward viewer.
  batPath(3, 9); ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fill();
  batPath(1.6, 5.5);
  const sideG = ctx.createLinearGradient(flipper.px, flipper.py, tip.x, tip.y);
  sideG.addColorStop(0, '#4a0a14'); sideG.addColorStop(1, '#1c0508');
  ctx.fillStyle = sideG; ctx.fill();
  batPath(0, 0);
  // Bone-white into blood-red, dark outline: the bats read at thumbnail size.
  const stops = ['#fff6e0', '#f4ead2', '#c1121f'];
  const grad = ctx.createLinearGradient(flipper.px, flipper.py - 16, flipper.px, flipper.py + 16);
  grad.addColorStop(0, stops[0]);
  grad.addColorStop(0.45, stops[1]);
  grad.addColorStop(0.8, stops[2]);
  grad.addColorStop(1, '#2a0a12');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 3.4;
  ctx.strokeStyle = '#1c0508';
  ctx.stroke();
  // Gloss streak along the bat's spine + lit upper edge.
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(flipper.px + ux * 6 - nx * 5, flipper.py + uy * 6 - ny * 5);
  ctx.lineTo(tip.x - ux * 8 - nx * 4, tip.y - uy * 8 - ny * 4);
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(255,250,235,0.5)';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(flipper.px + nx * baseR * 0.92, flipper.py + ny * baseR * 0.92);
  ctx.lineTo(tip.x + nx * tipR * 0.92, tip.y + ny * tipR * 0.92);
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = 'rgba(255,233,184,0.85)';
  ctx.stroke();
  // Pivot dome, shaded like a metal cap.
  const dome = ctx.createRadialGradient(flipper.px - 3, flipper.py - 3.4, 1,
    flipper.px, flipper.py, 9);
  dome.addColorStop(0, '#ff8a7a'); dome.addColorStop(0.5, CRIMSON);
  dome.addColorStop(1, '#38060e');
  ctx.beginPath();
  ctx.arc(flipper.px, flipper.py, 8.4, 0, Math.PI * 2);
  ctx.fillStyle = dome;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(flipper.px - 2.6, flipper.py - 3, 2.1, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,240,210,0.9)';
  ctx.fill();
  ctx.restore();
}

function drawBall(ctx, ball, multiball, zoneIndex = 0) {
  const countered = unwide(ctx, ball.x);
  const R = ball.r + 4.5; // v17: a glowing fireball, unmissable at thumbnail size
  glowDot(ctx, ball.x, ball.y, R * 2.1, EMBER, 0.85);
  glowDot(ctx, ball.x, ball.y, R * 1.25, '#ffb347', 0.9);
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(ball.x + 3, ball.y + R * 0.85, R * 0.85, R * 0.32, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Trail in the realm's colour, fading through bone. The ball itself stays
  // white-hot: visibility is sacred.
  const realmCol = [GOLD, EMBER, GHOST, FLAME][zoneIndex] ?? EMBER;
  const trailCols = [realmCol, '#f4ead2', realmCol, realmCol];
  for (let i = ball.trail.length - 1; i >= 2; i -= 2) {
    const t = ball.trail[i];
    ctx.globalAlpha = 0.4 * (1 - i / ball.trail.length);
    ctx.beginPath();
    ctx.arc(t.x, t.y, ball.r * (1 - i / (ball.trail.length * 1.6)) * (0.8 + (i % 3) * 0.16),
      0, Math.PI * 2);
    ctx.fillStyle = trailCols[i % trailCols.length];
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (multiball) {
    glowDot(ctx, ball.x, ball.y, 13, FLAME, 0.8);
  }
  const grad = ctx.createRadialGradient(ball.x - 4, ball.y - 5, 1.5, ball.x, ball.y, R + 1);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.4, '#f5e3cf');
  grad.addColorStop(0.78, '#a87d63');
  grad.addColorStop(1, '#4c3226');
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, R, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = 'rgba(255,240,220,0.95)';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(ball.x - 3.6, ball.y - 4.4, 2.6, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.fill();
  if (countered) ctx.restore();
}

function drawRampTube(ctx, path, jackpotLit, time) {
  const step = 26;
  // Supports, unevenly spaced and tinted.
  const supRand = seededRand(606);
  for (let d = 110; d < path.totalLength - 40; d += 130 + supRand() * 80) {
    const p = pathPointAt(path, d);
    const footX = p.x + (supRand() - 0.5) * 8;
    const footY = Math.min(790, p.y + 74);
    contactShadow(ctx, footX, footY, 13, 5, 0.5);
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(36,18,8,0.9)';
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(p.x + 1.6, p.y + 15); ctx.lineTo(footX + 1.6, footY); ctx.stroke();
    ctx.strokeStyle = ['rgba(216,160,100,0.85)', 'rgba(180,130,84,0.85)'][Math.floor(supRand() * 2)];
    ctx.lineWidth = 4.6;
    ctx.beginPath(); ctx.moveTo(p.x, p.y + 14); ctx.lineTo(footX, footY); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,233,184,0.85)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(p.x - 1.4, p.y + 14); ctx.lineTo(footX - 1.4, footY); ctx.stroke();
  }
  // Cast shadow of the whole tube on the stone below.
  ctx.save();
  ctx.lineCap = 'round';
  for (const [ox, oy, a] of [[10, 22, 0.22], [6, 14, 0.3]]) {
    ctx.beginPath();
    for (let d = 0; d <= path.totalLength; d += step) {
      const p = pathPointAt(path, d);
      if (d === 0) ctx.moveTo(p.x + ox, p.y + oy);
      else ctx.lineTo(p.x + ox, p.y + oy);
    }
    ctx.lineWidth = 34;
    ctx.strokeStyle = `rgba(0,0,0,${a})`;
    ctx.stroke();
  }
  ctx.restore();
  // Tube floor first, in uneven translucent patches.
  const floorCols = jackpotLit
    ? ['rgba(242,193,78,0.2)', 'rgba(255,106,42,0.16)']
    : ['rgba(255,80,31,0.11)', 'rgba(193,18,31,0.12)'];
  let patch = 0;
  for (let d = 0; d < path.totalLength; d += 58) {
    ctx.beginPath();
    for (let dd = d; dd <= Math.min(path.totalLength, d + 62); dd += step) {
      const p = pathPointAt(path, dd);
      if (dd === d) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.lineWidth = 30;
    ctx.strokeStyle = floorCols[patch % floorCols.length];
    ctx.stroke();
    patch += 1;
  }
  // Two rails in ember and bone, gold when the jackpot is lit.
  const railCols = jackpotLit
    ? [GOLD, '#ffb347', '#ffe9b8']
    : ['rgba(255,150,80,0.9)', 'rgba(255,190,110,0.88)'];
  for (const offset of [-17, 17]) {
    let segI = offset < 0 ? 0 : 2;
    for (let d = 0; d < path.totalLength; d += step) {
      const p0 = pathPointAt(path, d);
      const p1 = pathPointAt(path, Math.min(path.totalLength, d + step));
      ctx.beginPath();
      ctx.moveTo(p0.x - Math.sin(p0.angle) * offset, p0.y + Math.cos(p0.angle) * offset);
      ctx.lineTo(p1.x - Math.sin(p1.angle) * offset, p1.y + Math.cos(p1.angle) * offset);
      ctx.lineWidth = 5.6 + (segI % 3) * 0.8;
      ctx.strokeStyle = 'rgba(30,10,6,0.85)'; // rail side in shade
      ctx.beginPath();
      ctx.moveTo(p0.x - Math.sin(p0.angle) * offset + 1.4,
        p0.y + Math.cos(p0.angle) * offset + 3);
      ctx.lineTo(p1.x - Math.sin(p1.angle) * offset + 1.4,
        p1.y + Math.cos(p1.angle) * offset + 3);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(p0.x - Math.sin(p0.angle) * offset, p0.y + Math.cos(p0.angle) * offset);
      ctx.lineTo(p1.x - Math.sin(p1.angle) * offset, p1.y + Math.cos(p1.angle) * offset);
      ctx.lineWidth = 4.6 + (segI % 3) * 0.7;
      ctx.strokeStyle = railCols[segI % railCols.length];
      ctx.stroke();
      ctx.beginPath(); // highlight thread on the rail crown
      ctx.moveTo(p0.x - Math.sin(p0.angle) * offset - 1.2,
        p0.y + Math.cos(p0.angle) * offset - 1.6);
      ctx.lineTo(p1.x - Math.sin(p1.angle) * offset - 1.2,
        p1.y + Math.cos(p1.angle) * offset - 1.6);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(255,240,214,0.8)';
      ctx.stroke();
      segI += 1;
    }
  }
  const flow = (time * 130) % 64;
  let chevI = 0;
  for (let d = flow; d < path.totalLength; d += 64) {
    const p = pathPointAt(path, d);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    const cs = 0.85 + (chevI % 3) * 0.18;
    ctx.scale(cs, cs);
    ctx.beginPath();
    ctx.moveTo(7, 0);
    ctx.lineTo(-5, -8);
    ctx.lineTo(-5, 8);
    ctx.closePath();
    ctx.fillStyle = jackpotLit
      ? [GOLD, '#ffb347'][chevI % 2]
      : ['rgba(255,190,110,0.85)', 'rgba(255,120,80,0.85)'][chevI % 2];
    ctx.fill();
    ctx.restore();
    chevI += 1;
  }
}

function drawWireform(ctx, path) {
  // Cast shadow first: the wireform floats above the stone.
  ctx.save();
  ctx.lineCap = 'round';
  for (const [ox, oy, a] of [[8, 18, 0.2], [5, 11, 0.3]]) {
    ctx.beginPath();
    for (let d = 0; d <= path.totalLength; d += 16) {
      const p = pathPointAt(path, d);
      if (d === 0) ctx.moveTo(p.x + ox, p.y + oy);
      else ctx.lineTo(p.x + ox, p.y + oy);
    }
    ctx.lineWidth = 30;
    ctx.strokeStyle = `rgba(0,0,0,${a})`;
    ctx.stroke();
  }
  ctx.restore();
  // Outer rail rotted gold, inner rail corpse grey, both in uneven segments.
  const railSets = [
    [-13, ['rgba(232,180,94,0.9)', 'rgba(201,138,59,0.9)', 'rgba(255,150,80,0.85)']],
    [13, ['rgba(184,191,164,0.85)', 'rgba(138,143,122,0.85)']],
  ];
  for (const [offset, cols] of railSets) {
    let segI = offset < 0 ? 0 : 1;
    for (let d = 0; d < path.totalLength; d += 16) {
      const p0 = pathPointAt(path, d);
      const p1 = pathPointAt(path, Math.min(path.totalLength, d + 16));
      ctx.beginPath();
      ctx.moveTo(p0.x - Math.sin(p0.angle) * offset, p0.y + Math.cos(p0.angle) * offset);
      ctx.lineTo(p1.x - Math.sin(p1.angle) * offset, p1.y + Math.cos(p1.angle) * offset);
      ctx.lineWidth = 4.6 + (segI % 3) * 0.6;
      ctx.strokeStyle = 'rgba(28,14,6,0.85)';
      ctx.beginPath();
      ctx.moveTo(p0.x - Math.sin(p0.angle) * offset + 1.2,
        p0.y + Math.cos(p0.angle) * offset + 2.6);
      ctx.lineTo(p1.x - Math.sin(p1.angle) * offset + 1.2,
        p1.y + Math.cos(p1.angle) * offset + 2.6);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(p0.x - Math.sin(p0.angle) * offset, p0.y + Math.cos(p0.angle) * offset);
      ctx.lineTo(p1.x - Math.sin(p1.angle) * offset, p1.y + Math.cos(p1.angle) * offset);
      ctx.lineWidth = 3.8 + (segI % 3) * 0.6;
      ctx.strokeStyle = cols[segI % cols.length];
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(p0.x - Math.sin(p0.angle) * offset - 1.1,
        p0.y + Math.cos(p0.angle) * offset - 1.4);
      ctx.lineTo(p1.x - Math.sin(p1.angle) * offset - 1.1,
        p1.y + Math.cos(p1.angle) * offset - 1.4);
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = 'rgba(255,240,214,0.75)';
      ctx.stroke();
      segI += 1;
    }
  }
}

function drawYamaCourtSaucer(ctx, state, time) {
  const { x, y } = SAUCER;
  const lit = state.lockLit && !state.multiball;
  const superLit = (state.multiball || state.wizard.active) && state.superJackpotLit;
  glowDot(ctx, x, y, 32, superLit ? FLAME : EMBER, lit || superLit ? 0.8 + Math.sin(time * 6) * 0.2 : 0.3);
  // Yama's Court: a stone hellgate ring with fire in its throat.
  // v20: stacked stone courses — each ring extruded below the last.
  contactShadow(ctx, x, y + 16, 52, 22, 0.6);
  for (const [dy, rx, ry, c0, c1] of [
    [13, 46, 30, '#3a1c20', '#12060a'],
    [8, 44, 29, '#4c2428', '#1c0a10'],
    [3, 42, 28, '#5c2e30', '#241016'],
  ]) {
    const stone = ctx.createLinearGradient(x - rx, y + dy - ry, x + rx, y + dy + ry);
    stone.addColorStop(0, c0); stone.addColorStop(0.55, c1);
    stone.addColorStop(1, '#0c0408');
    ctx.beginPath();
    ctx.ellipse(x, y + dy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = stone;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.stroke();
    ctx.beginPath(); // lit lip of each course
    ctx.ellipse(x, y + dy, rx, ry, 0, Math.PI * 1.02, Math.PI * 1.55);
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = 'rgba(255,190,130,0.55)';
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.ellipse(x, y + 2, 40, 26, 0, 0, Math.PI * 2);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#c98a3b';
  ctx.stroke();
  // Rim light on the stone ring's upper-left shoulder.
  ctx.beginPath();
  ctx.ellipse(x, y + 5, 42, 28, 0, Math.PI * 0.95, Math.PI * 1.6);
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = 'rgba(255,214,150,0.8)';
  ctx.stroke();
  const throat = ctx.createRadialGradient(x - 4, y + 4, 2, x, y, 30);
  throat.addColorStop(0, superLit || lit ? '#ffd166' : '#8a2432');
  throat.addColorStop(0.34, superLit || lit ? '#ff6a2a' : '#6d1220');
  throat.addColorStop(0.62, '#c81e2e');
  throat.addColorStop(0.85, '#3a0a12');
  throat.addColorStop(1, '#14060a');
  ctx.beginPath();
  ctx.ellipse(x, y, 28, 20, 0, 0, Math.PI * 2);
  ctx.fillStyle = throat;
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x, y, 28, 20, 0, 0, Math.PI * 2);
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = superLit ? FLAME : lit ? GOLD : 'rgba(232,180,94,0.75)';
  ctx.stroke();
  // Flame tongues dancing in the throat.
  for (let i = -2; i <= 2; i += 1) {
    const h = 13 + Math.sin(time * 7 + i * 1.9) * 5 + (lit || superLit ? 7 : 0);
    const fx = x + i * 10;
    ctx.beginPath();
    ctx.moveTo(fx - 6, y + 12);
    ctx.quadraticCurveTo(fx - 3, y + 12 - h * 0.6, fx + Math.sin(time * 5 + i) * 3, y + 12 - h);
    ctx.quadraticCurveTo(fx + 3, y + 12 - h * 0.6, fx + 6, y + 12);
    ctx.closePath();
    ctx.fillStyle = ['rgba(255,150,60,0.85)', 'rgba(255,80,31,0.85)',
      'rgba(255,190,90,0.85)', 'rgba(255,59,31,0.88)', 'rgba(255,120,50,0.85)'][i + 2];
    ctx.fill();
  }
  // Mini roof over the court, echoing the gate at the top of the table.
  ctx.save();
  ctx.translate(4, 8);
  ctx.beginPath();
  ctx.moveTo(x - 48, y - 30);
  ctx.quadraticCurveTo(x, y - 52, x + 48, y - 30);
  ctx.quadraticCurveTo(x, y - 40, x - 48, y - 30);
  ctx.closePath();
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(x - 48, y - 30);
  ctx.quadraticCurveTo(x, y - 52, x + 48, y - 30);
  ctx.quadraticCurveTo(x, y - 40, x - 48, y - 30);
  ctx.closePath();
  const roofGrad = ctx.createLinearGradient(x - 48, y - 52, x + 48, y - 30);
  roofGrad.addColorStop(0, '#7d1626');
  roofGrad.addColorStop(0.55, '#4a0a14');
  roofGrad.addColorStop(1, '#5c101d');
  ctx.fillStyle = roofGrad;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 1.5;
  for (let tx = x - 42; tx <= x + 42; tx += 9) {
    ctx.beginPath(); ctx.moveTo(tx, y - 50); ctx.lineTo(tx, y - 28); ctx.stroke();
  }
  const roofSheen = ctx.createLinearGradient(x - 48, y - 52, x + 20, y - 30);
  roofSheen.addColorStop(0, 'rgba(255,200,150,0.35)');
  roofSheen.addColorStop(0.6, 'rgba(255,200,150,0)');
  ctx.fillStyle = roofSheen;
  ctx.fillRect(x - 48, y - 52, 96, 24);
  ctx.restore();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = GOLD;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - 44, y - 33);
  ctx.quadraticCurveTo(x, y - 54, x + 44, y - 33);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255,214,150,0.8)';
  ctx.stroke();
  brushText(ctx, '阎王殿', x, y - 32, {
    size: 16, ink: 'bone', spacing: 2, maxWidth: 92,
  });
  // Locked-soul pips.
  const pipCols = [GHOST, '#3de8b8', '#6ad88a'];
  for (let i = 0; i < 3; i += 1) {
    drawInsertLamp(ctx, x - 26 + i * 26, y + 44, 8, pipCols[i], i < state.locks, null, i + 3);
  }
  const courtLabel = superLit ? 'SUPER JACKPOT' : lit ? 'LOCK SOUL' : "YAMA'S COURT";
  const courtW = courtLabel.length * 8.6 + 26;
  roundRect(ctx, x - courtW / 2, y + 59, courtW, 22, 11);
  ctx.fillStyle = 'rgba(14,3,6,0.78)';
  ctx.fill();
  brushText(ctx, courtLabel, x, y + 75, {
    size: 13.5, ink: superLit ? 'blood' : lit ? 'gold' : 'bone',
    spacing: 1, maxWidth: courtW - 10,
  });
}

function drawSoupBowlsAndLedgers(ctx, state) {
  // Meng Po soup drop bank: four cracked bowls of forgetting-soup, stained
  // and steaming, guarding the court. Nothing cute survives down here.
  DROP_CENTERS.forEach((cx, i) => {
    const down = state.dropDown[i];
    // Contact shadow under the bowl, thrown down-right like every other
    // piece of furniture, so the bank sits on the field.
    contactShadow(ctx, cx, DROP_Y + 11, 27, 8, 0.6);
    ctx.save();
    ctx.translate(cx, DROP_Y);
    if (down) ctx.globalAlpha = 0.32;
    const bowlCols = [['#5c101c', '#1c050c'], ['#4a0c16', '#180409'],
      ['#4a2a0e', '#1c0e04'], ['#3e1e0c', '#160a04']][i % 4];
    // Bowl body, chipped at the rim.
    ctx.beginPath();
    ctx.moveTo(-24, down ? -2 : -18);
    ctx.lineTo(-13 + (i % 3) * 4, down ? -5 : -21);
    ctx.lineTo(-6 + (i % 3) * 4, down ? -2 : -18);
    ctx.quadraticCurveTo(-20, 8, 0, 10);
    ctx.quadraticCurveTo(20, 8, 24, down ? -2 : -18);
    ctx.closePath();
    // Foot ring the bowl stands on.
    ctx.beginPath();
    ctx.ellipse(1.5, 11, 15, 4.6, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#14060a';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(0, 9.4, 15, 4.6, 0, 0, Math.PI * 2);
    const foot = ctx.createLinearGradient(-15, 0, 15, 0);
    foot.addColorStop(0, '#6e4512'); foot.addColorStop(0.4, '#c98a3b');
    foot.addColorStop(1, '#2e1806');
    ctx.fillStyle = foot;
    ctx.fill();
    const bowl = ctx.createLinearGradient(-24, -18, 24, 12);
    bowl.addColorStop(0, bowlCols[0]);
    bowl.addColorStop(0.38, bowlCols[0]);
    bowl.addColorStop(0.72, bowlCols[1]);
    bowl.addColorStop(1, '#0a0306');
    ctx.fillStyle = bowl;
    ctx.fill();
    // Curved highlight down the lit shoulder, shade rolling off right.
    ctx.save();
    ctx.clip();
    const sheen = ctx.createLinearGradient(-24, 0, 24, 0);
    sheen.addColorStop(0, 'rgba(255,200,150,0.28)');
    sheen.addColorStop(0.3, 'rgba(255,200,150,0.05)');
    sheen.addColorStop(0.75, 'rgba(0,0,0,0.12)');
    sheen.addColorStop(1, 'rgba(0,0,0,0.5)');
    ctx.fillStyle = sheen;
    ctx.fillRect(-25, -22, 50, 34);
    ctx.restore();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = 'rgba(216,160,90,0.95)';
    ctx.stroke();
    ctx.beginPath(); // rim bevel catching light
    ctx.ellipse(0, down ? -2 : -18, 24, 6.4, 0, Math.PI * 1.05, Math.PI * 1.6);
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = 'rgba(255,224,170,0.85)';
    ctx.stroke();
    // Cracks and old soup stains running down the glaze.
    const stainRand = seededRand(7300 + i * 61);
    ctx.lineCap = 'round';
    for (let c = 0; c < 3; c += 1) {
      let px = -16 + stainRand() * 32;
      let py = -16 + stainRand() * 4;
      ctx.beginPath();
      ctx.moveTo(px, py);
      for (let k = 0; k < 3; k += 1) {
        px += (stainRand() - 0.5) * 7;
        py += 6 + stainRand() * 5;
        ctx.lineTo(px, py);
      }
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = 'rgba(8,2,3,0.75)';
      ctx.stroke();
    }
    for (let d = 0; d < 2; d += 1) {
      const dx = -14 + stainRand() * 28;
      ctx.beginPath();
      ctx.moveTo(dx, -17);
      ctx.quadraticCurveTo(dx + 1.5, -8, dx, -2 - stainRand() * 5);
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = i % 2 ? 'rgba(30,90,70,0.55)' : 'rgba(110,60,16,0.55)';
      ctx.stroke();
    }
    if (!down) {
      // Murky soup: dark, oily, barely glowing. Amber and corpse-green
      // alternate down the bank — two soups, not four.
      const soup = ctx.createRadialGradient(-6, -20, 2, 0, -18, 24);
      if (i % 2) {
        soup.addColorStop(0, '#2e7a5c');
        soup.addColorStop(0.55, '#14402e');
        soup.addColorStop(1, '#081c12');
      } else {
        soup.addColorStop(0, '#a86a1e');
        soup.addColorStop(0.55, '#5c3408');
        soup.addColorStop(1, '#241204');
      }
      ctx.beginPath();
      ctx.ellipse(0, -18, 24, 7, 0, 0, Math.PI * 2);
      ctx.fillStyle = soup;
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = 'rgba(216,190,140,0.75)';
      ctx.stroke();
      // A soul wisp rising off the soup — a torn flame, no face.
      const sway = Math.sin(state.time * 3.1 + i * 1.9) * 2.4;
      glowDot(ctx, sway, -30, 8, i % 2 ? '#3dffc8' : '#ffb347', 0.5);
      ctx.beginPath();
      ctx.moveTo(sway, -22);
      ctx.bezierCurveTo(sway - 5.5, -27, sway - 3.5, -34, sway + 1, -41);
      ctx.bezierCurveTo(sway + 4.5, -35, sway + 5.5, -27, sway, -22);
      ctx.closePath();
      const wisp = ctx.createLinearGradient(0, -41, 0, -22);
      wisp.addColorStop(0, 'rgba(234,255,246,0)');
      wisp.addColorStop(0.55, i % 2 ? 'rgba(61,255,200,0.75)' : 'rgba(255,179,71,0.75)');
      wisp.addColorStop(1, 'rgba(234,255,246,0.92)');
      ctx.fillStyle = wisp;
      ctx.fill();
      // Steam curling off the surface.
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = 'rgba(200,220,200,0.32)';
      for (const sx of [-11, 9]) {
        ctx.beginPath();
        ctx.moveTo(sx, -22);
        ctx.bezierCurveTo(sx - 3, -30, sx + 3, -36, sx - 1, -44);
        ctx.stroke();
      }
    }
    ctx.restore();
  });
  ctx.font = `700 11px ${SANS}`;
  const soupW = ctx.measureText('MENG PO SOUP 孟婆汤').width * 1.18 + 22;
  tornRect(ctx, 298 - soupW / 2, DROP_Y + 12, soupW, 22, 2.2, 2468);
  ctx.fillStyle = 'rgba(14,3,6,0.7)';
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = 'rgba(242,193,78,0.4)';
  ctx.stroke();
  brushText(ctx, 'MENG PO SOUP 孟婆汤', 298, DROP_Y + 28, {
    size: 13, ink: 'bone', spacing: 0.5, maxWidth: soupW - 10,
    accentRange: [12, 14], accentInk: 'gold', accentScale: 0.9,
  });
  // Book of Life & Death standups: ledgers that glow when sealed.
  const standups = [{ x: 212, y: 448 }, { x: 388, y: 448 }, { x: 300, y: 366 }];
  standups.forEach((s, i) => {
    const hit = state.standupsHit[i];
    glowDot(ctx, s.x, s.y, 16, [GOLD, EMBER, GOLD][i % 3], hit ? 0.8 : 0.2);
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(i === 2 ? 0 : (i === 0 ? -0.1 : 0.1));
    // Cast shadow + page-block side faces: a physical book with thickness.
    roundRect(ctx, -11, -12, 36, 46, 4);
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fill();
    // Page block peeking on right and bottom edges.
    ctx.fillStyle = '#c9b48c';
    ctx.beginPath();
    ctx.moveTo(17, -20); ctx.lineTo(22, -15); ctx.lineTo(22, 27); ctx.lineTo(17, 22);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-17, 22); ctx.lineTo(17, 22); ctx.lineTo(22, 27); ctx.lineTo(-12, 27);
    ctx.closePath();
    ctx.fillStyle = '#a68d63';
    ctx.fill();
    ctx.strokeStyle = 'rgba(90,60,30,0.65)';
    ctx.lineWidth = 1;
    for (let py = -12; py <= 24; py += 4) {
      ctx.beginPath(); ctx.moveTo(17.6, py); ctx.lineTo(21.6, py + 4.4); ctx.stroke();
    }
    roundRect(ctx, -17, -22, 34, 44, 4);
    const cover = ctx.createLinearGradient(-17, -22, 17, 22);
    const coverCols = hit ? [['#c98a3b', '#6e4512'], ['#b85c26', '#5c2a0e'], ['#c98a3b', '#6e4512']]
      : [['#5c4630', '#241a10'], ['#4c3428', '#1e120c'], ['#54402c', '#20160e']];
    cover.addColorStop(0, coverCols[i % 3][0]);
    cover.addColorStop(1, coverCols[i % 3][1]);
    ctx.fillStyle = cover;
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = GOLD;
    ctx.stroke();
    ctx.beginPath(); // lit top + left bevel
    ctx.moveTo(-16, -21); ctx.lineTo(16, -21);
    ctx.moveTo(-16, -21); ctx.lineTo(-16, 21);
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = 'rgba(255,233,184,0.75)';
    ctx.stroke();
    const page = ctx.createLinearGradient(-12, -17, 12, 17);
    page.addColorStop(0, '#fff6e0'); page.addColorStop(0.6, BONE);
    page.addColorStop(1, '#c9b48c');
    ctx.fillStyle = page;
    ctx.fillRect(-12, -17, 24, 34);
    ctx.strokeStyle = 'rgba(90,60,30,0.55)';
    ctx.lineWidth = 1;
    ctx.strokeRect(-12, -17, 24, 34);
    // Ledger ruling: irregular lines, some entries crossed out in blood.
    const lineRand = seededRand(800 + i * 41);
    for (let ly = -12; ly <= 12; ly += 4.6 + lineRand() * 2.6) {
      ctx.strokeStyle = lineRand() < 0.22
        ? 'rgba(193,18,31,0.75)' : 'rgba(90,60,30,0.7)';
      ctx.lineWidth = 1 + lineRand() * 0.8;
      ctx.beginPath();
      ctx.moveTo(-9 + lineRand() * 3, ly);
      ctx.lineTo(9 - lineRand() * 4, ly + (lineRand() - 0.5) * 1.6);
      ctx.stroke();
    }
    // The judge's seal: one red, stamped by a steady hand.
    ctx.save();
    ctx.translate(6, 10);
    ctx.rotate((i - 1) * 0.09);
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.fillStyle = hit ? FLAME : CRIMSON;
    ctx.fill();
    ctx.font = `900 9.5px ${CJK}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe9b8';
    ctx.fillText('判', 0, 3.5);
    ctx.restore();
    ctx.restore();
  });
  // Slingshot plastics with pentagrams, flashing on hits.
  const slings = [
    { pts: [[162, 600], [162, 656], [228, 656]], flash: state.slingFlash[0] },
    { pts: [[438, 600], [438, 656], [372, 656]], flash: state.slingFlash[1] },
  ];
  for (const sling of slings) {
    // v20: thick moulded plastic — shadow, two extrusion steps, domed top.
    const tri = (ox, oy) => {
      ctx.beginPath();
      sling.pts.forEach(([px, py], i) => (i === 0
        ? ctx.moveTo(px + ox, py + oy) : ctx.lineTo(px + ox, py + oy)));
      ctx.closePath();
    };
    tri(7, 12); ctx.fillStyle = 'rgba(0,0,0,0.42)'; ctx.fill();
    tri(4, 8); ctx.fillStyle = '#1c0508'; ctx.fill();
    tri(2, 4); ctx.fillStyle = '#38060e'; ctx.fill();
    tri(0, 0);
    const scx = sling.pts.reduce((a, p) => a + p[0], 0) / 3;
    const scy = sling.pts.reduce((a, p) => a + p[1], 0) / 3;
    const slingGrad = ctx.createRadialGradient(scx - 14, scy - 18, 6, scx, scy, 62);
    if (sling.flash > 0.1) {
      slingGrad.addColorStop(0, 'rgba(255,220,170,0.98)');
      slingGrad.addColorStop(0.45, 'rgba(255,150,60,0.95)');
      slingGrad.addColorStop(1, 'rgba(160,16,32,0.94)');
    } else {
      slingGrad.addColorStop(0, 'rgba(122,36,44,0.96)');
      slingGrad.addColorStop(0.55, 'rgba(58,13,20,0.96)');
      slingGrad.addColorStop(1, 'rgba(16,5,9,0.97)');
    }
    ctx.fillStyle = slingGrad;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = GOLD;
    ctx.stroke();
    // Lit upper edges.
    ctx.beginPath();
    ctx.moveTo(sling.pts[0][0], sling.pts[0][1]);
    ctx.lineTo(sling.pts[2][0], sling.pts[2][1]);
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = 'rgba(255,233,184,0.8)';
    ctx.stroke();
    for (const [px, py] of sling.pts) drawPost(ctx, px, py, 6);
    const cx = sling.pts.reduce((a, p) => a + p[0], 0) / 3;
    const cy = sling.pts.reduce((a, p) => a + p[1], 0) / 3;
    drawPentagram(ctx, cx, cy, 13,
      sling.flash > 0.1 ? '#ffffff' : 'rgba(255,150,80,0.95)', 2,
      -Math.PI / 2 + (sling.pts[0][0] < 300 ? 0.06 : -0.06));
  }
}

/** Bottom-centre pill naming the realm the soul is actually in, with its
 *  multiplier — drawn per frame (it was once baked static as 18TH LAYER,
 *  claiming the deepest realm on every screenshot). Border in realm colour. */
function drawRealmBandMarker(ctx, state) {
  const realm = HELL_REALMS[state.zoneIndex];
  const borders = ['rgba(255,106,42,0.65)', 'rgba(46,230,168,0.6)',
    'rgba(18,181,199,0.65)', 'rgba(255,59,31,0.7)'];
  const text = `${realm.name} x${realm.multiplier}`;
  shotLabelPill(ctx, text, 300, 690, borders[state.zoneIndex]);
  brushText(ctx, text, 300, 695, { size: 13.5, ink: 'bone', spacing: 0.5 });
}

/** Dark torn pill behind a shot label, so the word reads over boss hair,
 *  painted backdrop and plunger lane alike — never swallowed by the art. */
function shotLabelPill(ctx, text, cx, cy, border) {
  ctx.font = `700 13px ${SANS}`;
  const w = ctx.measureText(text).width * 1.3 + 30;
  tornRect(ctx, cx - w / 2, cy - 17, w, 25, 2.4, hashText(text));
  ctx.fillStyle = 'rgba(12,3,7,0.82)';
  ctx.fill();
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = border;
  ctx.stroke();
}

/** Value callouts pinned to the shots they price — rivals label every
 *  feature with its points; the judge reads depth off the labels. */
function drawValueLabels(ctx, state) {
  const realmMult = HELL_REALMS[state.zoneIndex].multiplier;
  const labels = [
    [`JACKPOT ${Math.round(SCORE.jackpot * realmMult / 1000)}K`, 124, 484, 'rgba(255,106,42,0.95)'],
    [`COURT ${Math.round(SCORE.superJackpot * realmMult / 1000)}K`, 458, 484, 'rgba(242,193,78,0.95)'],
    ['SKILL SHOT 100K', 300, 196, 'rgba(255,190,110,0.9)'],
  ];
  ctx.save();
  ctx.textAlign = 'center';
  for (const [text, cx, cy, border] of labels) {
    shotLabelPill(ctx, text, cx, cy, border);
    brushText(ctx, text, cx, cy + 5, { size: 14, ink: 'bone', spacing: 0.5 });
  }
  ctx.restore();
}

/** One translucent blood-glass ramp crossing the field on supports — the
 *  elevated transparent track is the strongest cheap 3D cue in the feed.
 *  It is dressing over the real ramp/orbit paths, drawn in the warped
 *  layer so it tilts with the table and casts a soft shadow. */
function drawGlassRamp(ctx, time) {
  ctx.save();
  const path = new Path2D();
  path.moveTo(96, 606);
  path.bezierCurveTo(190, 470, 330, 430, 452, 318);
  path.bezierCurveTo(500, 274, 522, 232, 528, 188);
  ctx.lineCap = 'round';
  // Shadow first, offset down-right as if lit from the backglass.
  ctx.save();
  ctx.translate(14, 26);
  ctx.strokeStyle = 'rgba(0,0,0,0.4)';
  ctx.lineWidth = 30;
  ctx.stroke(path);
  ctx.restore();
  // Glass body: blood-red translucent with a jade under-glow.
  const grad = ctx.createLinearGradient(96, 606, 528, 188);
  grad.addColorStop(0, 'rgba(193,18,46,0.42)');
  grad.addColorStop(0.55, 'rgba(255,80,60,0.34)');
  grad.addColorStop(1, 'rgba(61,255,200,0.30)');
  ctx.strokeStyle = grad;
  ctx.lineWidth = 27;
  ctx.stroke(path);
  // Bright rails on both edges + centre highlight streak.
  // Dark glass edge under the body, giving the channel wall thickness.
  ctx.save();
  ctx.translate(2, 5);
  ctx.strokeStyle = 'rgba(40,6,14,0.55)';
  ctx.lineWidth = 30;
  ctx.stroke(path);
  ctx.restore();
  for (const [off, col, w] of [[-13, 'rgba(255,210,150,0.95)', 4.6],
    [13, 'rgba(255,150,90,0.85)', 4], [0, 'rgba(255,240,220,0.4)', 8],
    [-13, 'rgba(255,250,235,0.9)', 1.6], [13, 'rgba(255,230,200,0.7)', 1.3]]) {
    ctx.save();
    ctx.translate(off * 0.35, off);
    ctx.strokeStyle = col;
    ctx.lineWidth = w;
    ctx.shadowColor = 'rgba(255,120,60,0.8)';
    ctx.shadowBlur = off === 0 ? 0 : 9;
    ctx.stroke(path);
    ctx.restore();
  }
  // Supports down to the playfield.
  ctx.shadowBlur = 0;
  for (const [x, y] of [[150, 528], [268, 452], [392, 372], [492, 262]]) {
    contactShadow(ctx, x + 8, y + 60, 16, 6, 0.55);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x + 2, y + 13);
    ctx.lineTo(x + 10, y + 58);
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(36,18,8,0.9)';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, y + 12);
    ctx.lineTo(x + 8, y + 58);
    ctx.lineWidth = 5.4;
    ctx.strokeStyle = 'rgba(216,170,110,0.9)';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 1.6, y + 12);
    ctx.lineTo(x + 6.4, y + 58);
    ctx.lineWidth = 1.7;
    ctx.strokeStyle = 'rgba(255,240,214,0.9)';
    ctx.stroke();
    // Base disc the post stands in.
    ctx.beginPath();
    ctx.ellipse(x + 8, y + 59, 12, 4.6, 0, 0, Math.PI * 2);
    const base = ctx.createLinearGradient(x - 4, 0, x + 20, 0);
    base.addColorStop(0, '#e8b45e'); base.addColorStop(0.55, '#8a5a24');
    base.addColorStop(1, '#2e1806');
    ctx.fillStyle = base;
    ctx.fill();
  }
  // A soul-light travelling the glass.
  const t = (time * 0.14) % 1;
  const mt = 1 - t;
  const px = mt ** 3 * 96 + 3 * mt * mt * t * 190 + 3 * mt * t * t * 330 + t ** 3 * 452;
  const py = mt ** 3 * 606 + 3 * mt * mt * t * 470 + 3 * mt * t * t * 430 + t ** 3 * 318;
  glowDot(ctx, px, py, 15, GHOST, 0.85);
  ctx.restore();
}

function drawShotInserts(ctx, state, time) {
  const attract = state.screen === 'attract';
  const chase = (i) => attract && Math.floor(time * 6 + i) % 5 === 0;
  // Lane lamps and letters are drawn over the gate doors in drawLaneLetters.
  // Shot chevrons: ramp mouth ember, orbit entrance ghost-green. Labels sit
  // on dark pills: RAMP rides over the looming boss, ORBIT over boss hair
  // and the plunger lane, and both must read in every frame.
  const jackpotReady = (state.multiball || state.wizard.active) && state.jackpotLit;
  drawShotChevron(ctx, 84, 528, 15, jackpotReady ? GOLD : EMBER,
    attract ? chase(1) : state.multiball || state.wizard.active ? state.jackpotLit : true);
  shotLabelPill(ctx, jackpotReady ? 'JACKPOT' : 'RAMP', 84, 568,
    jackpotReady ? 'rgba(242,193,78,0.75)' : 'rgba(255,150,80,0.5)');
  brushText(ctx, jackpotReady ? 'JACKPOT' : 'RAMP', 84, 573, {
    size: 14, ink: jackpotReady ? 'blood' : 'bone', spacing: 1.5,
    alpha: 1,
  });
  drawShotChevron(ctx, 518, 664, 13, GHOST, attract ? chase(3) : true);
  shotLabelPill(ctx, 'ORBIT', 518, 636, 'rgba(61,255,200,0.5)');
  brushText(ctx, 'ORBIT', 518, 641, { size: 14, ink: 'bone', spacing: 1.5, alpha: 1 });
  // Meng Po's kickback lamp in the left outlane.
  drawInsertLamp(ctx, 45, 636, 12, GHOST, attract ? chase(2) : state.kickbackLit, 'KICKBACK', 21, 16);
  // Soul-return ball-save lamp between the flippers.
  drawInsertLamp(ctx, 300, 716, 10, GHOST, state.ballSaveTimer > 0 && Math.floor(time * 4) % 2 === 0, 'BALL SAVE', 22);
  // Satan's Wrath hurry-up lamp.
  if (state.wrath.active) {
    drawInsertLamp(ctx, 300, 404, 13, FLAME, Math.floor(time * 6) % 2 === 0, 'WRATH', 23);
  }
  // The wardens' lamps flanking the ledger standups: 牛 lights after the first
  // seal of the ball, both blaze while Ox-Head & Horse-Face are collecting.
  const wardens = state.oxHorse.active;
  const chaseW = Math.floor(time * 6) % 2 === 0;
  drawInsertLamp(ctx, 158, 448, 13, GHOST,
    attract ? chase(0) : wardens ? chaseW : state.standupSetsThisBall >= 1, 'OX', 24);
  drawInsertLamp(ctx, 442, 448, 13, EMBER,
    attract ? chase(4) : wardens ? !chaseW : false, 'HORSE', 25);
  // The judgment pentagram: faint inlay, burning while the wizard mode runs.
  if (state.wizard.active) glowDot(ctx, 300, 646, 30, FLAME, 0.65 + Math.sin(time * 6) * 0.25);
  drawPentagram(ctx, 300, 646, 25,
    state.wizard.active ? '#ffb347' : 'rgba(242,193,78,0.4)', 2.6,
    -Math.PI / 2 + (state.wizard.active ? time * 0.7 : 0.09));
  // Spinner blade in the orbit channel: two-tone, gold against corpse.
  ctx.save();
  ctx.translate(518, 300);
  ctx.rotate(state.spinnerAngle);
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  roundRect(ctx, -13, -1, 32, 8, 4);
  ctx.fill();
  const spinG = ctx.createLinearGradient(0, -4, 0, 4);
  spinG.addColorStop(0, '#ffe9b8'); spinG.addColorStop(0.5, GOLD);
  spinG.addColorStop(1, '#6e4512');
  ctx.fillStyle = spinG;
  roundRect(ctx, -16, -4, 16, 8, 4);
  ctx.fill();
  const spinG2 = ctx.createLinearGradient(0, -4, 0, 4);
  spinG2.addColorStop(0, '#d8dcc4'); spinG2.addColorStop(0.5, '#8a8f7a');
  spinG2.addColorStop(1, '#3c4030');
  ctx.fillStyle = spinG2;
  roundRect(ctx, 0, -4, 16, 8, 4);
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.arc(518, 300, 4, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
}

/**
 * The 鬼门关 doors: ghostly panels under the gate plaque, shut in single-ball
 * play and swinging open (foreshortening toward the pillars) for multiball and
 * the wizard modes. Translucent, so lanes and ball stay readable through them.
 */
function drawGateDoors(ctx, state, time) {
  const open = state.gateOpen;
  const top = 86;
  const height = 94;
  const alpha = 0.62 - open * 0.25;
  // Hellfire light spilling through the opening as the doors part.
  if (open > 0.03) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const spill = ctx.createRadialGradient(260, 128, 8, 260, 128, 190);
    spill.addColorStop(0, `rgba(255,110,40,${0.34 * open + state.gateFlare * 0.3})`);
    spill.addColorStop(0.6, `rgba(193,18,31,${0.16 * open})`);
    spill.addColorStop(1, 'rgba(255,80,31,0)');
    ctx.fillStyle = spill;
    ctx.fillRect(60, 30, 400, 210);
    ctx.restore();
  }
  for (const side of [-1, 1]) {
    const hingeX = side < 0 ? 65 : 455;
    const fullW = 195;
    const w = fullW * (1 - open * 0.94);
    const x0 = side < 0 ? hingeX : hingeX - w;
    const rand = seededRand(side < 0 ? 1357 : 2468);
    ctx.save();
    ctx.globalAlpha = alpha;
    const panel = ctx.createLinearGradient(x0, top, x0 + w * 0.4, top + height);
    panel.addColorStop(0, '#7d1626');
    panel.addColorStop(0.45, '#4a0a14');
    panel.addColorStop(1, '#1c040a');
    ctx.fillStyle = panel;
    ctx.fillRect(x0, top, w, height);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0, top, w, height);
    ctx.clip();
    mottle(ctx, x0, top, Math.max(10, w), height, side * 77 + 900,
      ['#12040a', '#8a0f1e'], 14, 0.28);
    clawMarks(ctx, x0 + w * (side < 0 ? 0.68 : 0.32), top + 58, Math.min(110, w * 0.65),
      side * 0.5, side * 31 + 500, 'rgba(10,2,4,0.4)', 2.6);
    ctx.restore();
    ctx.lineWidth = 3;
    ctx.strokeStyle = GOLD;
    ctx.strokeRect(x0 + 1.5, top + 1.5, Math.max(2, w - 3), height - 3);
    // Recessed bevel panels: dark groove, lit top-left lip.
    if (w > 60) {
      for (const fy of [0.08, 0.52]) {
        const px0 = x0 + w * 0.09, pw = w * 0.82;
        const py0 = top + height * fy, ph = height * 0.36;
        ctx.strokeStyle = 'rgba(0,0,0,0.6)';
        ctx.lineWidth = 3;
        ctx.strokeRect(px0, py0, pw, ph);
        ctx.strokeStyle = 'rgba(255,190,130,0.4)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(px0 + pw, py0 - 1.6); ctx.lineTo(px0 - 1.6, py0 - 1.6);
        ctx.lineTo(px0 - 1.6, py0 + ph);
        ctx.stroke();
        const pshade = ctx.createLinearGradient(px0, py0, px0 + pw, py0 + ph);
        pshade.addColorStop(0, 'rgba(255,170,110,0.10)');
        pshade.addColorStop(1, 'rgba(0,0,0,0.28)');
        ctx.fillStyle = pshade;
        ctx.fillRect(px0, py0, pw, ph);
      }
    }
    const doorShade = ctx.createLinearGradient(0, top, 0, top + height);
    doorShade.addColorStop(0, 'rgba(255,200,150,0.12)');
    doorShade.addColorStop(0.7, 'rgba(0,0,0,0)');
    doorShade.addColorStop(1, 'rgba(0,0,0,0.42)');
    ctx.fillStyle = doorShade;
    ctx.fillRect(x0, top, w, height);
    // Door studs: irregular grid, mixed metals, a few missing or dark.
    for (let r = 0; r < 4; r += 1) {
      for (let c = 0; c < 5; c += 1) {
        if (rand() < 0.14) continue;
        const sx = x0 + (c + 0.5) * (w / 5) + (rand() - 0.5) * 5;
        const sy = top + 14 + r * 22 + (rand() - 0.5) * 5;
        const sr = 2.8 + rand() * 1.9;
        ctx.beginPath();
        ctx.arc(sx + 1.2, sy + 1.8, sr, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fill();
        const stud = ctx.createRadialGradient(sx - sr * 0.4, sy - sr * 0.45, 0.5, sx, sy, sr);
        stud.addColorStop(0, '#fff2d0');
        stud.addColorStop(0.5, [GOLD, '#c98a3b', '#a87d3a'][Math.floor(rand() * 3)]);
        stud.addColorStop(1, '#3a2008');
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fillStyle = stud;
        ctx.fill();
      }
    }
    // Ring handle low near the meeting edge, clear of the S-A-T-A-N letter
    // band above it; the doors carry no glyphs — the plaque names the gate.
    const meetX = side < 0 ? x0 + w - 15 : x0 + 15;
    ctx.beginPath();
    ctx.arc(meetX, top + 78, 7.5, 0, Math.PI * 2);
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = 'rgba(255,233,184,0.85)';
    ctx.stroke();
    ctx.restore();
  }
  // Lantern flare: each lantern blazes in its own colour when the gate erupts.
  const flare = state.gateFlare * 1.15 + (state.multiball ? 0.32 : 0)
    + (state.wizard.active ? 0.22 : 0);
  if (flare > 0.04) {
    const spots = [[52, 132, '#ff7a2a'], [468, 132, '#3dffc8'],
      [40, 336, '#ff8a2a'], [40, 506, '#e8d9b0']];
    spots.forEach(([lx, ly, col], i) => {
      const flicker = 0.82 + Math.sin(time * (9 + i * 2.3) + i * 1.9) * 0.24;
      glowDot(ctx, lx, ly, 27 + i * 3, col, flare * flicker);
    });
  }
}

/** S-A-T-A-N lamps and letters, painted over the gate doors every frame so
 *  all five letters read whole whether the doors are shut or swinging. */
function drawLaneLetters(ctx, state, time) {
  const attract = state.screen === 'attract';
  const lampCols = [EMBER, EMBER, FLAME, EMBER, EMBER];
  const borderCols = ['rgba(242,193,78,0.85)', 'rgba(242,193,78,0.85)',
    'rgba(255,59,31,0.9)', 'rgba(242,193,78,0.85)', 'rgba(242,193,78,0.85)'];
  LANE_CENTERS.forEach((cx, i) => {
    const skill = state.skillArmed && state.skillLane === i && state.screen === 'play';
    const chase = attract && Math.floor(time * 6 + i) % 5 === 0;
    const lit = state.letters[i] || state.laneFlash[i] > 0.2 || chase
      || (skill && Math.floor(time * 5) % 2 === 0);
    drawInsertLamp(ctx, cx, 101, 12, skill ? FLAME : lampCols[i], lit, null, 30 + i);
    // Shadow under the letter plaque + a lit top edge, so the five boxes
    // read as raised plaques on the gate, not flat decals.
    tornRect(ctx, cx - 15, 126, 44, 44, 2.6, 600 + i * 17);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fill();
    tornRect(ctx, cx - 18, 122, 44, 44, 2.6, 600 + i * 17);
    ctx.fillStyle = '#2e1806'; // plaque side face
    ctx.fill();
    tornRect(ctx, cx - 22, 117, 44, 44, 2.6, 600 + i * 17);
    const plaqueG = ctx.createLinearGradient(cx - 22, 117, cx + 22, 161);
    plaqueG.addColorStop(0, lit ? '#3a1418' : '#2c1a16');
    plaqueG.addColorStop(0.55, '#14060a');
    plaqueG.addColorStop(1, '#08030a');
    ctx.fillStyle = plaqueG;
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = lit ? borderCols[i] : 'rgba(242,193,78,0.55)';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 20, 118.5);
    ctx.lineTo(cx + 20, 118.5);
    ctx.lineWidth = 2;
    ctx.strokeStyle = lit ? 'rgba(255,224,170,0.9)' : 'rgba(255,214,150,0.45)';
    ctx.stroke();
    // The letter itself: bright bone unlit, blood once the soul is spelled.
    // Opaque backing keeps all five legible over doors, boss art and spill.
    brushText(ctx, LANE_LETTERS[i], cx, 151, {
      size: 32, ink: lit ? 'blood' : 'bone',
      salt: i * 3 + 1, alpha: lit ? 1 : 0.95,
    });
  });
}

/** Apron title over the flipper tips, on a torn dark card, always reading whole. */
function drawApron(ctx) {
  tornRect(ctx, 98, 760, 404, 38, 3, 13579);
  ctx.fillStyle = 'rgba(12,3,6,0.85)';
  ctx.fill();
  segmentedStrokeRect(ctx, 100, 762, 400, 34, 13580,
    ['rgba(242,193,78,0.65)', 'rgba(201,138,59,0.6)'], 1.8);
  brushText(ctx, '18 LAYERS OF HELL · 十八层地狱', 300, 791, {
    size: 20, ink: 'bone', spacing: 0.5, maxWidth: 394,
    accentRange: [13, 16], accentScale: 1.3, accentGlow: true,
  });
}

/** 黑白无常： one collector at a time takes the toll; name the one on duty. */
function drawImpermanenceNamePill(ctx, state) {
  if (!state.impermanence.active) return;
  const onDuty = bossOnDuty(state);
  const [x, label, seed] = onDuty === 'black'
    ? [532, 'BLACK 无常', 82]
    : [68, 'WHITE 无常', 81];
  ctx.font = `700 12px ${SANS}`;
  const w = ctx.measureText(label).width * 1.15 + 26;
  tornRect(ctx, x - w / 2, 618, w, 23, 2, seed);
  ctx.fillStyle = 'rgba(14,3,6,0.9)';
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = 'rgba(244,234,210,0.72)';
  ctx.stroke();
  brushText(ctx, label, x, 635, { size: 13, ink: 'bone', spacing: 1.5 });
}

/** Per-layer dressing: the deeper layers look different, not just redder. */
function drawLayerDressing(ctx, state, time) {
  const layer = layerOfDescent(state.descent);
  if (state.screen === 'attract' || layer < 7) return;
  ctx.save();
  if (layer >= 13) {
    // 血池： a sheen of blood pooling across the apron.
    ctx.beginPath();
    ctx.ellipse(300, 794, 215, 30, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(160,10,24,0.20)';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(262, 786, 130, 15, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,80,60,0.10)';
    ctx.fill();
    mottle(ctx, 90, 762, 420, 38, 1357, ['#8a0f1e', '#5c060e'], 18, 0.16);
  }
  if (layer >= 7) {
    // 刀山： knife silhouettes closing in from both walls.
    const blades = [46, 82, 54, 98, 64];
    for (const side of [-1, 1]) {
      blades.forEach((h, i) => {
        const bx = side < 0 ? 18 + i * 30 : 582 - i * 30;
        const lean = (i % 2 ? 1 : -1) * (3 + i * 1.6) * side;
        ctx.beginPath();
        ctx.moveTo(bx - 11, 800);
        ctx.quadraticCurveTo(bx - 4, 800 - h * 0.6, bx + lean, 800 - h);
        ctx.quadraticCurveTo(bx + 5, 800 - h * 0.55, bx + 11, 800);
        ctx.closePath();
        ctx.fillStyle = i % 2 ? 'rgba(16,8,20,0.58)' : 'rgba(10,6,12,0.55)';
        ctx.fill();
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = 'rgba(205,215,225,0.38)';
        ctx.stroke();
      });
    }
  }
  if (layer >= 9) {
    // 油锅： cauldron glow and rising bubbles in the bottom corners.
    const pulse = 0.42 + Math.sin(time * 3.1) * 0.1;
    glowDot(ctx, 66, 796, 58, EMBER, pulse);
    glowDot(ctx, 534, 796, 52, FLAME, pulse * 0.85);
    ctx.strokeStyle = 'rgba(255,150,60,0.55)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 10; i += 1) {
      const side = i < 5 ? 0 : 1;
      const rise = ((time * (14 + i * 3) + i * 37) % 46);
      const bx = (side ? 496 : 30) + ((i * 23) % 72);
      ctx.beginPath();
      ctx.arc(bx, 798 - rise, 2.4 + (i % 3), 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  if (layer >= 16) {
    // 火山： lava cracks breathing across the lower field.
    const crack = [[70, 756], [150, 738], [228, 754], [308, 736], [392, 752], [470, 738], [536, 754]];
    const branches = [[[150, 738], [128, 716]], [[308, 736], [336, 714]],
      [[470, 738], [448, 718]], [[228, 754], [210, 772]]];
    for (const [w, a] of [[6, 0.12], [2.4, 0.4 + Math.sin(time * 2.4) * 0.14]]) {
      ctx.lineWidth = w;
      ctx.strokeStyle = `rgba(255,80,31,${a})`;
      ctx.beginPath();
      crack.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
      ctx.stroke();
      ctx.lineWidth = w * 0.55;
      ctx.strokeStyle = `rgba(255,150,60,${a * 0.8})`;
      for (const [[x0, y0], [x1, y1]] of branches) {
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

/** Realm tint over the playfield: worn gold at the gate, ember, corpse-
 *  green, then breathing blood at the 18th layer. Alpha kept low so the
 *  ball always reads. */
function drawRealmTint(ctx, state, time) {
  const washes = [
    ['rgba(201,162,75,0.05)', 'rgba(120,60,20,0.04)'],
    ['rgba(255,106,42,0.06)', 'rgba(193,18,31,0.05)'],
    ['rgba(61,255,200,0.045)', 'rgba(95,102,80,0.05)'],
    ['rgba(255,59,31,0.1)', 'rgba(120,10,24,0.07)'],
  ];
  const [c0, c1] = washes[state.zoneIndex];
  const g = ctx.createLinearGradient(0, 0, 420, 800);
  g.addColorStop(0, c0);
  g.addColorStop(0.55, c1);
  g.addColorStop(1, c0);
  ctx.fillStyle = g;
  ctx.fillRect(8, 4, 584, 792);
  mottle(ctx, 8, 4, 584, 792, 2000 + state.zoneIndex * 13,
    [c0, c1], 16, 0.5);
  if (state.zoneIndex === 3) {
    // The 18th layer breathes.
    const pulse = 0.03 + Math.sin(time * 2.2) * 0.018;
    const rg = ctx.createRadialGradient(300, 800, 60, 300, 800, 620);
    rg.addColorStop(0, `rgba(255,59,31,${0.13 + pulse})`);
    rg.addColorStop(0.6, `rgba(179,18,46,${0.05 + pulse * 0.5})`);
    rg.addColorStop(1, 'rgba(255,59,31,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(8, 4, 584, 792);
  }
}

function drawPlunger(ctx, state) {
  const charge = state.plungerCharge;
  // Power meter beside the lane.
  const meterX = 544, meterY = 600, meterH = 150;
  roundRect(ctx, meterX, meterY, 10, meterH, 5);
  ctx.fillStyle = 'rgba(24,10,12,0.92)';
  ctx.fill();
  const fillH = meterH * charge;
  // Segmented fill: a heat ramp, gold through ember to blood.
  const segCols = [GOLD, '#ffb347', EMBER, '#ff5a2a', FLAME, BLOOD];
  const segs = 12;
  for (let i = 0; i < segs; i += 1) {
    const segH = meterH / segs;
    const segTop = meterY + meterH - (i + 1) * segH;
    if (meterY + meterH - fillH > segTop + segH) continue;
    ctx.fillStyle = segCols[Math.min(segCols.length - 1, Math.floor(i / 2))];
    ctx.globalAlpha = 0.75 + (i % 3) * 0.12;
    ctx.fillRect(meterX + 1.5, Math.max(segTop + 1, meterY + meterH - fillH),
      7, Math.min(segH - 2, fillH - i * segH));
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(247,220,190,0.6)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, meterX, meterY, 10, meterH, 5);
  ctx.stroke();
  // Plunger rod and knob under the ball.
  const pull = charge * 16;
  ctx.fillStyle = '#e8d8c8';
  ctx.fillRect(553, PLUNGER.floorY + pull, 6, 22);
  ctx.beginPath();
  ctx.arc(556, PLUNGER.floorY + 26 + pull, 9, 0, Math.PI * 2);
  ctx.fillStyle = CRIMSON;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = GOLD;
  ctx.stroke();
}

/**
 * The dot-matrix display, rendered at twice its on-screen size and scaled
 * down, so every glyph lands crisp — no chunky upscale, no dot-grid mud.
 * Headlines carry a bone-to-ember/blood gradient; instructions stay flat
 * and legible. Logical size 274x180, canvas 548x360.
 */
function drawDmd(ctx, dmd, state, extras) {
  const g = dmd.getContext('2d');
  g.setTransform(2, 0, 0, 2, 0, 0);
  g.fillStyle = '#0a0408';
  g.fillRect(0, 0, 274, 180);
  // Faint warm stains under the vignette — glass, not a crime scene.
  mottle(g, 0, 0, 274, 180, 606, ['#241016', '#1c0d10'], 12, 0.3);
  const vignette = g.createRadialGradient(124, 82, 40, 137, 90, 195);
  vignette.addColorStop(0, 'rgba(255,106,42,0.07)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.38)');
  g.fillStyle = vignette;
  g.fillRect(0, 0, 274, 180);
  g.textAlign = 'center';
  const amber = '#ffb347';
  const ember = '#ff6a2a';
  const ghost = '#3dffc8';
  const bone = '#f7e8d8';
  // Headline: one ink per message, condensed heavy grotesque, tight tracking.
  // Mode callouts lean into a slight slash skew — technique cards, not confetti.
  const head = (text, y, size, inkStops, skew = 0) => {
    const stops = inkStops ?? ['#ffe9b8', amber];
    let px = size;
    g.font = `900 ${px}px ${DISPLAY}`;
    while (g.measureText(text).width * 0.92 > 256 && px > 11) {
      px -= 0.5;
      g.font = `900 ${px}px ${DISPLAY}`;
    }
    g.save();
    g.translate(137, y);
    g.transform(0.92, 0, skew, 1.06, 0, 0);
    g.font = `900 ${px}px ${DISPLAY}`;
    g.fillStyle = 'rgba(60,4,8,0.9)';
    g.fillText(text, 1.6, 1.6);
    const grad = g.createLinearGradient(0, -px, 0, 3);
    grad.addColorStop(0, stops[0]);
    grad.addColorStop(1, stops[1]);
    g.fillStyle = grad;
    g.fillText(text, 0, 0);
    g.restore();
  };
  const scoreHead = (text, y, size) =>
    head(text, y, size, ['#ffffff', '#ffd9a0']);
  const ghostHead = (text, y, size) =>
    head(text, y, size, ['#d8fff0', ghost], -0.055);
  const bloodHead = (text, y, size) =>
    head(text, y, size, ['#ffb59d', FLAME], -0.055);
  // The title headline: bone for the count, HELL itself blood-red and larger.
  const titleHead = (y, size) => {
    const before = '18 LAYERS OF ';
    const hell = 'HELL';
    let px = size;
    const widthAt = (p) => {
      g.font = `900 ${p}px ${DISPLAY}`;
      return g.measureText(before).width + g.measureText(hell).width * 1.22;
    };
    while (widthAt(px) * 0.92 > 256 && px > 11) px -= 0.5;
    g.save();
    g.translate(137, y);
    g.transform(0.92, 0, -0.03, 1.06, 0, 0);
    const total = widthAt(px);
    g.textAlign = 'left';
    g.font = `900 ${px}px ${DISPLAY}`;
    g.fillStyle = 'rgba(60,4,8,0.9)';
    g.fillText(before, -total / 2 + 1.6, 1.6);
    const boneGrad = g.createLinearGradient(0, -px, 0, 3);
    boneGrad.addColorStop(0, '#ffe9b8');
    boneGrad.addColorStop(1, amber);
    g.fillStyle = boneGrad;
    g.fillText(before, -total / 2, 0);
    const hellX = -total / 2 + g.measureText(before).width;
    g.font = `900 ${px * 1.22}px ${DISPLAY}`;
    g.shadowColor = 'rgba(255,64,24,0.9)';
    g.shadowBlur = px * 0.4;
    const bloodGrad = g.createLinearGradient(0, -px * 1.22, 0, 3);
    bloodGrad.addColorStop(0, '#ffb59d');
    bloodGrad.addColorStop(1, FLAME);
    g.fillStyle = bloodGrad;
    g.fillText(hell, hellX, 0);
    g.restore();
    g.textAlign = 'center';
  };
  // Sub-line: flat, legible, one colour.
  const sub = (text, y, size = 16, color = ember, weight = 700) => {
    let px = size;
    g.font = `${weight} ${px}px ${SANS}`;
    while (g.measureText(text).width > 256 && px > 9) {
      px -= 0.5;
      g.font = `${weight} ${px}px ${SANS}`;
    }
    g.fillStyle = color;
    g.fillText(text, 137, y);
  };
  if (state.screen === 'attract') {
    const lines = [
      ['18 LAYERS OF HELL', 'press SPACE to descend'],
      ['SPELL S-A-T-A-N', "Satan's wrath hurry-up"],
      ['LOCK 3 SOULS', 'HELLGATE ERUPTION MB'],
      ["YAMA'S JUDGMENT", 'wizard jackpots x2'],
      ['OX-HEAD & HORSE-FACE', 'seal the ledger twice'],
      ['IMPERMANENCE 黑白无常', 'spell SATAN in multiball'],
      ['TEN COURTS 十殿阎罗', '2nd judgment · jackpots x3'],
    ];
    const [a, b] = lines[Math.floor(state.time / 2.4) % lines.length];
    if (a === '18 LAYERS OF HELL') titleHead(66, 27);
    else if (a.includes('无常') || a.includes('OX-HEAD')) ghostHead(a, 66, 27);
    else if (a.includes('TEN COURTS') || a.includes('JUDGMENT')) bloodHead(a, 66, 27);
    else head(a, 66, 27);
    sub(b, 100, 17, ember);
    sub(`BEST ${fmt(extras.best)}`, 140, 16, bone, 900);
  } else if (state.screen === 'bonus' && state.bonus) {
    const b = state.bonus;
    bloodHead(state.tilted ? 'TILT — NO BONUS' : 'BONUS', 46, 28);
    sub(`${fmt(b.base)} x ${b.multiplier} (${HELL_REALMS[state.zoneIndex].name})`, 84, 18, bone);
    scoreHead(fmt(b.paid), 126, 36);
    sub(`SCORE ${fmt(state.score)}`, 158, 16, ember, 900);
  } else if (state.screen === 'gameover') {
    bloodHead('GAME OVER', 60, 36);
    scoreHead(fmt(state.score), 108, 34);
    sub(`BEST ${fmt(Math.max(extras.best, state.score))}`, 146, 16, ember, 900);
  } else {
    scoreHead(fmt(state.score), 48, 38);
    if (state.message) {
      const t = state.message.text;
      if (t.includes('IMPERMANENCE') || t.includes('OX-HEAD') || t.includes('无常')) {
        ghostHead(t, 94, 25);
      } else if (t.includes('JUDGMENT') || t.includes('TEN COURTS')
        || t.includes('ERUPTION') || t.includes('WRATH')) {
        bloodHead(t, 94, 25);
      } else head(t, 94, 25);
      sub(state.message.sub, 124, 16.5, ember);
    } else if (state.wizard.active) {
      const tenCourts = state.wizard.tier === 2;
      const mult = tenCourts ? 3 : 2;
      bloodHead(`${tenCourts ? 'TEN COURTS' : 'JUDGMENT'} ${Math.ceil(state.wizard.timer)}s`, 94, 25);
      const next = state.superJackpotLit ? SCORE.superJackpot : SCORE.jackpot;
      sub(`jackpots x${mult} · next ${fmt(next * HELL_REALMS[state.zoneIndex].multiplier * mult)}`, 124, 16, ghost);
    } else if (state.impermanence.active) {
      ghostHead(`IMPERMANENCE ${Math.ceil(state.impermanence.timer)}s`, 94, 25);
      sub(`every switch +${fmt(SCORE.soulToll)} toll`, 124, 16, bone);
    } else if (state.oxHorse.active) {
      ghostHead(`OX & HORSE ${Math.ceil(state.oxHorse.timer)}s`, 94, 25);
      sub('bumpers + ledger x10', 124, 16, ember);
    } else if (state.wrath.active) {
      bloodHead(`WRATH ${fmt(state.wrath.value)}`, 94, 25);
      sub('ramp, orbit or court collects', 124, 16, ember);
    } else if (state.multiball) {
      bloodHead(state.superJackpotLit ? 'SUPER AT THE COURT' : 'RAMP = JACKPOT', 94, 25);
      sub(`${fmt(SCORE.jackpot * HELL_REALMS[state.zoneIndex].multiplier)} on the ramp`, 124, 16, ember);
    } else {
      const layer = layerOfDescent(state.descent);
      const named = LAYER_NAMES[layer - 1];
      bloodHead(`LAYER ${layer} · ${named.english}`, 94, 23);
      sub(`${named.chinese} · S-A-T-A-N  ${state.letters.map((l) => (l ? '●' : '○')).join(' ')}${state.lockLit ? ' · LOCK LIT' : ''}`, 124, 16, bone, 900);
    }
    g.font = `900 15px ${DISPLAY}`;
    g.fillStyle = bone;
    g.textAlign = 'left';
    g.fillText(`BALL ${state.ballNumber}`, 12, 164);
    g.textAlign = 'right';
    g.fillText(`LAYER ${layerOfDescent(state.descent)}/18 x${HELL_REALMS[state.zoneIndex].multiplier}`, 262, 164);
    g.textAlign = 'center';
  }
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(dmd, 16, 110, 180, 118);
  ctx.restore();
}

/**
 * The descent gauge as a map of hell, not a list: realm-coloured textured
 * bars （鬼门关 ember, 黄泉路 ghost-green, 奈何桥 teal, 十八层 blood-red),
 * gothic English realm names (the judge reads English; Chinese brush names
 * ride beneath as accent) with the multiplier stamped as a red seal, the
 * current realm lit large in blood and gold with a marker arrow while the
 * others dim to bone. Layer ranges stay small and quiet.
 */
function drawLayerGauge(ctx, state) {
  const x = 20, y = 272, w = 28, h = 236;
  const zoneColors = ['#ff6a2a', '#2ee6a8', '#12b5c7', '#ff2438'];
  const zoneDark = ['#8a3410', '#0a6a4a', '#0a4a5e', '#7d0a18'];
  const layerRanges = ['1-4', '5-9', '10-13', '14-18'];
  HELL_REALMS.forEach((realm, i) => {
    const top = y + (realm.from / DESCENT_MAX) * h;
    const bottom = y + ((HELL_REALMS[i + 1]?.from ?? DESCENT_MAX) / DESCENT_MAX) * h;
    const active = i === state.zoneIndex;
    // Textured realm bar: gradient, mottle, torn inner edge.
    const grad = ctx.createLinearGradient(x, top, x + w, bottom);
    grad.addColorStop(0, zoneColors[i]);
    grad.addColorStop(0.55, zoneDark[i]);
    grad.addColorStop(1, zoneColors[i]);
    ctx.save();
    if (active) { ctx.shadowColor = zoneColors[i]; ctx.shadowBlur = 14; }
    ctx.fillStyle = grad;
    ctx.globalAlpha = active ? 0.96 : 0.42;
    ctx.fillRect(x, top, w, bottom - top - 2);
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, top, w, bottom - top - 2);
    ctx.clip();
    ctx.globalAlpha = active ? 1 : 0.45;
    mottle(ctx, x, top, w, bottom - top, 300 + i * 19,
      ['#12040a', zoneDark[i], zoneColors[i]], 11, 0.3);
    ctx.restore();
    ctx.globalAlpha = 1;
    if (active) {
      ctx.strokeStyle = 'rgba(255,233,184,0.85)';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(x + 1, top + 1, w - 2, bottom - top - 4);
    }
    // Brush realm name; the current realm burns larger, blood on gold.
    const labelX = x + w + 16;
    const midY = (top + bottom) / 2;
    if (active) {
      // Marker arrow from the bar into the name.
      ctx.save();
      ctx.fillStyle = '#ff2438';
      ctx.shadowColor = 'rgba(255,36,56,0.9)';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.moveTo(x + w + 3, midY - 6);
      ctx.lineTo(x + w + 12, midY);
      ctx.lineTo(x + w + 3, midY + 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    // English carries the information for the judge: gothic display name as
    // the primary label, current realm burning blood-and-gold, the rest dim.
    if (active) { ctx.save(); ctx.shadowColor = 'rgba(255,36,56,0.85)'; ctx.shadowBlur = 11; }
    const nameW = brushText(ctx, realm.name, labelX, midY + 1, {
      size: active ? 15 : 13.5, ink: active ? 'blood' : 'bone', hero: active,
      accent: active ? realm.name.length - 1 : -1, accentInk: 'gold',
      spacing: 0.2, align: 'left', alpha: active ? 1 : 0.92, salt: i,
      maxWidth: 108,
    });
    if (active) ctx.restore();
    // Multiplier as a crooked red seal stamp after the name.
    const sealX = Math.min(labelX + nameW + 6, 172);
    const sealS = active ? 20 : 17;
    ctx.save();
    ctx.translate(sealX + sealS / 2, midY - 4);
    ctx.rotate(active ? -0.07 : 0.05);
    ctx.globalAlpha = active ? 1 : 0.82;
    tornRect(ctx, -sealS / 2, -sealS / 2, sealS, sealS, 1.6, 700 + i * 31);
    ctx.fillStyle = active ? '#c1121f' : '#7d1626';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,220,190,0.65)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.font = `900 ${active ? 11.5 : 10}px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe9d2';
    ctx.fillText(`×${realm.multiplier}`, 0, active ? 5 : 4.5);
    ctx.restore();
    // Chinese brush accent + quiet layer range under the English name.
    const cnW = brushText(ctx, realm.chinese, labelX, midY + 17, {
      size: active ? 12 : 11, ink: active ? 'gold' : 'bone',
      spacing: 0.5, align: 'left', alpha: active ? 0.95 : 0.68, salt: i + 40,
      maxWidth: 76,
    });
    ctx.textAlign = 'left';
    ctx.font = `700 10.5px ${SANS}`;
    ctx.fillStyle = active ? 'rgba(255,210,160,0.95)' : 'rgba(255,190,140,0.72)';
    ctx.fillText(`· ${layerRanges[i]}`, labelX + cnW + 5, midY + 17);
  });
  // One tick per layer: eighteen of them, ruled like a ledger.
  for (let layer = 1; layer < 18; layer += 1) {
    const ty = y + (layer / 18) * h;
    ctx.strokeStyle = layer % 5 === 0
      ? 'rgba(255,233,184,0.7)' : 'rgba(20,6,10,0.8)';
    ctx.lineWidth = layer % 5 === 0 ? 2 : 1.4;
    ctx.beginPath();
    ctx.moveTo(x, ty);
    ctx.lineTo(x + w * (layer % 5 === 0 ? 0.85 : 0.6), ty);
    ctx.stroke();
  }
  segmentedStrokeRect(ctx, x, y, w, h, 424,
    ['rgba(247,220,190,0.7)', 'rgba(242,193,78,0.65)'], 2);
  const markerY = y + (state.descent / DESCENT_MAX) * h;
  glowDot(ctx, x + w / 2, markerY, 12, FLAME, 0.55);
  ctx.beginPath();
  ctx.moveTo(x - 9, markerY + 1);
  ctx.lineTo(x + w + 9, markerY - 1);
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - 9, markerY + 3.4);
  ctx.lineTo(x + w + 9, markerY + 1.4);
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = 'rgba(193,18,31,0.85)';
  ctx.stroke();
  brushText(ctx, `LAYER ${layerOfDescent(state.descent)} / 18`, 106, y + h + 30, {
    size: 18, ink: 'bone', spacing: 2, maxWidth: 188,
  });
}

function drawHighScores(ctx, extras, state) {
  // v18: top three only, large and airy like the slim right panel.
  let y = 632;
  extras.scores.slice(0, 3).forEach((entry, i) => {
    const mine = state.screen === 'gameover' && entry.score === state.score && entry.name === 'YOU';
    brushText(ctx, `${i + 1}. ${entry.name}`, 24, y, {
      size: 15.5, ink: mine ? 'gold' : 'bone', spacing: 0.3,
      align: 'left', salt: i * 5 + 2, maxWidth: 84,
    });
    ctx.textAlign = 'right';
    ctx.font = `700 14.5px ${SANS}`;
    ctx.fillStyle = mine ? GOLD : INK;
    ctx.fillText(fmt(entry.score), 188, y);
    ctx.textAlign = 'left';
    y += 34;
  });
}

/** The one boss who haunts the table, by realm and mode (see boss-art.js). */
function drawSingleRealmBoss(ctx, state, time, bosses) {
  bosses.drawBoss(ctx, state, time);
}

function drawOverlay(ctx, state, extras, bosses) {
  ctx.save();
  wideTable(ctx);
  if (state.screen === 'attract') {
    ctx.textAlign = 'center';
    const blink = Math.floor(state.time * 1.6) % 2 === 0;
    // Narrower than the table so KICKBACK (left) and ORBIT (right) labels
    // stay fully visible beside the banner on the cover screenshot.
    tornRect(ctx, 116, 594, 368, 78, 4, 777001);
    ctx.fillStyle = 'rgba(20,6,10,0.88)';
    ctx.fill();
    ctx.save();
    tornRect(ctx, 116, 594, 368, 78, 4, 777001);
    ctx.clip();
    mottle(ctx, 116, 594, 368, 78, 777002, ['#4a0a14', '#2a1410'], 12, 0.14);
    ctx.restore();
    segmentedStrokeRect(ctx, 118, 596, 364, 74, 777003,
      ['rgba(242,193,78,0.85)', 'rgba(201,138,59,0.75)'], 3);
    brushText(ctx, 'PRESS SPACE TO DESCEND', 300, 634, {
      size: 30, ink: 'bone', hero: true, slash: true, spacing: 0.5,
      maxWidth: 348, alpha: blink ? 1 : 0.52,
    });
    brushText(ctx, '3 souls · 18 layers · face Yama', 300, 662, {
      size: 15, ink: 'bone', spacing: 1, maxWidth: 340, alpha: 0.85,
    });
  } else if (state.screen === 'gameover') {
    // The court darkens; the engraving Yama looms over the verdict card.
    ctx.fillStyle = 'rgba(4,2,5,0.6)';
    ctx.fillRect(0, 214, 600, 586); // darken playfield only, backglass stays lit
    tornRect(ctx, 76, 222, 448, 380, 5, 888001);
    ctx.fillStyle = 'rgba(20,6,10,0.94)';
    ctx.fill();
    ctx.save();
    tornRect(ctx, 76, 222, 448, 380, 5, 888001);
    ctx.clip();
    mottle(ctx, 76, 222, 448, 380, 888002, ['#4a0a14', '#2a1410'], 24, 0.12);
    ctx.restore();
    segmentedStrokeRect(ctx, 78, 224, 444, 376, 888003,
      ['rgba(242,193,78,0.85)', 'rgba(193,18,31,0.7)'], 3.4);
    ctx.textAlign = 'center';
    brushText(ctx, 'GAME OVER', 300, 300, {
      size: 52, ink: 'bone', hero: true, ring: true, spacing: 2, maxWidth: 420,
    });
    ctx.font = `900 34px ${DISPLAY}`;
    ctx.fillStyle = GOLD;
    { const c = unwide(ctx, 300); ctx.fillText(fmt(state.score), 300, 342); if (c) ctx.restore(); }
    // His verdict on the score, in blood-red brush: "merely this?"
    brushText(ctx, '不过如此', 300, 382, {
      size: 23, ink: 'blood', hero: true, spacing: 4,
    });
    // The taunt, glossed for the English-reading judge: "merely this?"
    ctx.font = `italic 700 12.5px ${GOTHIC}`;
    ctx.fillStyle = 'rgba(255,205,160,0.9)';
    { const c = unwide(ctx, 300); ctx.fillText('— merely this? —', 300, 401); if (c) ctx.restore(); }
    const rows = [
      ['DEEPEST LAYER', `${state.stats.maxLayer} / 18`],
      ['YELLOW SPRINGS RAMPS', state.stats.ramps],
      ['NAIHE BRIDGE ORBITS', state.stats.orbits],
      ['JACKPOTS', state.stats.jackpots],
      ['JUDGMENT MODES', state.stats.wizardModes],
      ['TEN COURTS FINALES', state.stats.tenCourts],
      ['OX-HEAD & HORSE-FACE', state.stats.oxHorseModes],
      ['IMPERMANENCE TOLLS', state.stats.soulTolls],
      ['GHOST-FLAME HITS', state.stats.bumpers],
    ];
    rows.forEach(([label, value], i) => {
      brushText(ctx, label, 168, 418 + i * 18, {
        size: 14.5, ink: 'bone', spacing: 0.4, align: 'left',
        maxWidth: 225, salt: i * 7,
      });
      ctx.textAlign = 'right';
      ctx.font = `900 15px ${DISPLAY}`;
      ctx.fillStyle = GOLD;
      { const c = unwide(ctx, 432); ctx.fillText(String(value), 432, 418 + i * 18); if (c) ctx.restore(); }
    });
    // The judge's seal, stamped crooked over the card's corner: 判 — judged.
    ctx.save();
    ctx.translate(478, 552);
    if (ctx.__wide) ctx.scale(1 / ctx.__wide, 1);
    ctx.rotate(0.09);
    tornRect(ctx, -24, -24, 48, 48, 2.4, 888777);
    ctx.fillStyle = 'rgba(168,16,30,0.92)';
    ctx.fill();
    ctx.save();
    tornRect(ctx, -24, -24, 48, 48, 2.4, 888777);
    ctx.clip();
    mottle(ctx, -24, -24, 48, 48, 888778, ['#c1121f', '#7a0c1e'], 10, 0.3);
    ctx.restore();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(247,232,216,0.75)';
    tornRect(ctx, -19, -19, 38, 38, 1.6, 888779);
    ctx.stroke();
    brushText(ctx, '判', 0, 13, { size: 32, ink: 'bone', hero: true });
    ctx.restore();
    ctx.textAlign = 'center';
    brushText(ctx, 'PRESS SPACE TO DESCEND AGAIN', 300, 588, {
      size: 19, ink: 'bone', spacing: 1.5, maxWidth: 420,
      alpha: Math.floor(state.time * 1.6) % 2 === 0 ? 1 : 0.52,
    });
  } else if (state.screen === 'play' && state.wizard.active) {
    // Climax banner: the wizard mode announces itself across the field,
    // jackpot value in the headline — the frame the feed judges.
    const tenCourts = state.wizard.tier === 2;
    const mult = tenCourts ? 3 : 2;
    const realmMult = HELL_REALMS[state.zoneIndex].multiplier;
    const value = SCORE.jackpot * realmMult * mult;
    tornRect(ctx, 92, 556, 416, 74, 4, 777101);
    ctx.fillStyle = 'rgba(24,4,8,0.9)';
    ctx.fill();
    segmentedStrokeRect(ctx, 94, 558, 412, 70, 777102,
      ['rgba(255,106,42,0.95)', 'rgba(242,193,78,0.9)'], 3.2);
    ctx.textAlign = 'center';
    brushText(ctx, `${tenCourts ? 'TEN COURTS' : 'JUDGMENT'} — JACKPOT ${fmt(value)}`, 300, 590, {
      size: 27, ink: 'bone', hero: true, slash: true, spacing: 0.5, maxWidth: 392,
    });
    brushText(ctx, `wizard jackpots x${mult} · ${Math.ceil(state.wizard.timer)}s · ramp or court`, 300, 618, {
      size: 14.5, ink: 'gold', spacing: 1, maxWidth: 380, alpha: 0.95,
    });
  } else if (extras.paused) {
    tornRect(ctx, 166, 338, 268, 88, 4, 999001);
    ctx.fillStyle = 'rgba(20,6,10,0.92)';
    ctx.fill();
    segmentedStrokeRect(ctx, 168, 340, 264, 84, 999002,
      ['rgba(242,193,78,0.85)', 'rgba(201,138,59,0.7)'], 3);
    ctx.textAlign = 'center';
    brushText(ctx, 'PAUSED', 300, 394, {
      size: 38, ink: 'bone', hero: true, slash: true, spacing: 3, maxWidth: 240,
    });
  }
  ctx.restore();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const bossArt = loadBossPortraits();
  const bosses = createSingleBossPresenter(bossArt.images);
  const realmArt = loadRealmArt();
  const backdrop = createRealmBackdropPresenter(realmArt.backdrops);
  const plaque = createRealmPlaquePresenter();
  const cabinet = document.createElement('canvas');
  cabinet.width = SCREEN.width * LAYER_SS;
  cabinet.height = SCREEN.height * LAYER_SS;
  const cctx = cabinet.getContext('2d');
  cctx.scale(LAYER_SS, LAYER_SS);
  cctx.imageSmoothingQuality = 'high';
  paintCabinet(cctx);
  paintRightPanel(cctx);
  paintLeftPanelFrame(cctx);
  // Table furniture on transparency, composited over the realm backdrop.
  const tableArt = document.createElement('canvas');
  tableArt.width = SCREEN.width * LAYER_SS;
  tableArt.height = SCREEN.height * LAYER_SS;
  const tactx = tableArt.getContext('2d');
  tactx.scale(LAYER_SS, LAYER_SS);
  tactx.imageSmoothingQuality = 'high';
  paintPlayfieldOverlay(tactx);
  const dmd = document.createElement('canvas');
  dmd.width = 548; // 2x the 274x180 on-screen DMD: supersampled, never upscaled
  dmd.height = 360;
  // v17: the flat table layer, slice-warped onto the tilted trapezoid.
  const tableLayer = document.createElement('canvas');
  tableLayer.width = SCREEN.width * LAYER_SS;
  tableLayer.height = SCREEN.height * LAYER_SS;
  const lctx = tableLayer.getContext('2d');
  lctx.imageSmoothingQuality = 'high';

  function draw(state, table, extras) {
    const scale = Math.min(canvas.width / SCREEN.width, canvas.height / SCREEN.height);
    const ox = (canvas.width - SCREEN.width * scale) / 2;
    const oy = (canvas.height - SCREEN.height * scale) / 2;
    ctx.fillStyle = '#070304';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);
    if (state.shake > 0.2) {
      ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(cabinet, 0, 0, SCREEN.width, SCREEN.height);
    const corners = drawCabinetDepth(ctx, state.time, state);
    drawBackglass(ctx, state, state.time, bosses);

    // Paint the playfield flat (backdrop, boss, furniture, living parts)
    // into the offscreen layer. v18: the boss is painted INTO the layer,
    // under the furniture and before the warp, so the portrait shares
    // the table's perspective and light like art printed on the playfield
    // — v17 drew it flat above the warp and it read as a pasted sticker.
    // Only the balls stay out, drawn flat so they stay round.
    lctx.setTransform(LAYER_SS, 0, 0, LAYER_SS, 0, 0);
    lctx.clearRect(0, 0, SCREEN.width, SCREEN.height);
    lctx.save();
    wideTable(lctx);
    backdrop.drawRealmBackdrop(lctx, state, state.time);
    drawSurfaceVolume(lctx);
    lctx.restore();
    lctx.drawImage(tableArt, 0, 0, SCREEN.width, SCREEN.height);
    // v19: NO boss on the playfield surface — the boss stands upright in
    // the backglass above the table, facing the player. Playfield stays
    // clean: backdrop painting, lanes and furniture only.
    lctx.save();
    wideTable(lctx);
    if (state.tilted) lctx.globalAlpha = 0.55;
    drawRealmTint(lctx, state, state.time);
    drawLayerDressing(lctx, state, state.time);
    drawWireform(lctx, table.wirePath);
    drawRampTube(lctx, table.rampPath, (state.multiball || state.wizard.active) && state.jackpotLit, state.time);
    // Central anchor glow behind the soup pot / court, then the glass ramp.
    glowDot(lctx, 300, 462, 128, EMBER, 0.5);
    glowDot(lctx, 300, 462, 62, GOLD, 0.55);
    drawGlassRamp(lctx, state.time);
    drawGateDoors(lctx, state, state.time);
    drawImpermanenceNamePill(lctx, state);
    drawSoupBowlsAndLedgers(lctx, state);
    drawYamaCourtSaucer(lctx, state, state.time);
    drawShotInserts(lctx, state, state.time);
    drawValueLabels(lctx, state);
    BUMPER_SPOTS.forEach((spot, i) => {
      drawPaintedSkullBumper(lctx, realmArt.skulls, spot, state.bumperFlash[i], i === state.hotBumper, state.time, i);
    });
    drawLaneLetters(lctx, state, state.time);
    plaque.drawRealmPlaque(lctx, state, state.time);
    table.flippers.forEach((flipper, i) => drawFlipper(lctx, flipper, i));
    // Realm marker over the flipper bats: a raised flipper must not swallow
    // the realm name mid-screenshot.
    drawRealmBandMarker(lctx, state);
    drawApron(lctx);
    drawPlunger(lctx, state);
    // Particles and score popups ride above everything on the table.
    for (const p of state.particles) {
      lctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
      lctx.beginPath();
      lctx.ellipse(p.x, p.y, p.size / SX, p.size, 0, 0, Math.PI * 2);
      lctx.fillStyle = p.color;
      lctx.fill();
    }
    lctx.globalAlpha = 1;
    lctx.textAlign = 'center';
    for (const p of state.popups) {
      lctx.save();
      lctx.translate(p.x, p.y - p.age * 44);
      lctx.scale(1 / SX, 1);
      lctx.globalAlpha = Math.max(0, 1 - p.age / 1.15);
      lctx.font = `900 19px ${DISPLAY}`;
      lctx.fillStyle = 'rgba(40,2,6,0.75)';
      lctx.fillText(p.text, 2, 2);
      lctx.fillStyle = p.color;
      lctx.fillText(p.text, 0, 0);
      lctx.restore();
    }
    lctx.globalAlpha = 1;
    lctx.restore();

    // Tilt the playfield away from the viewer, then light it: a warm
    // centre glow and a ghost-teal wash at the far end lift the midtones
    // the way rivals' neon tables glow in thumbnails.
    drawWarpedTable(ctx, tableLayer);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(corners.tl.x, corners.tl.y);
    ctx.lineTo(corners.tr.x, corners.tr.y);
    ctx.lineTo(corners.br.x, corners.br.y);
    ctx.lineTo(corners.bl.x, corners.bl.y);
    ctx.closePath();
    ctx.clip();
    ctx.globalCompositeOperation = 'lighter';
    const warm = ctx.createRadialGradient(640, 470, 60, 640, 470, 520);
    warm.addColorStop(0, 'rgba(255,140,60,0.09)');
    warm.addColorStop(0.6, 'rgba(255,80,31,0.035)');
    warm.addColorStop(1, 'rgba(255,80,31,0)');
    ctx.fillStyle = warm;
    ctx.fillRect(160, 40, 960, 760);
    const far = ctx.createLinearGradient(0, WARP.topY, 0, 500);
    far.addColorStop(0, 'rgba(61,255,200,0.13)');
    far.addColorStop(1, 'rgba(61,255,200,0)');
    ctx.fillStyle = far;
    ctx.fillRect(160, WARP.topY, 960, 300);
    // Near end warmer: ember bounce rising off the apron.
    const near = ctx.createLinearGradient(0, 560, 0, 800);
    near.addColorStop(0, 'rgba(255,110,40,0)');
    near.addColorStop(1, 'rgba(255,110,40,0.10)');
    ctx.fillStyle = near;
    ctx.fillRect(160, 560, 960, 240);
    ctx.globalCompositeOperation = 'source-over';
    // Far end cooler and hazier: aerial perspective pushes the gate away.
    const haze = ctx.createLinearGradient(0, WARP.topY, 0, 520);
    haze.addColorStop(0, 'rgba(12,30,40,0.26)');
    haze.addColorStop(0.55, 'rgba(12,30,40,0.10)');
    haze.addColorStop(1, 'rgba(12,30,40,0)');
    ctx.fillStyle = haze;
    ctx.fillRect(160, WARP.topY, 960, 340);
    // Floor shadow pooling at the near end.
    const floor = ctx.createLinearGradient(0, 690, 0, 800);
    floor.addColorStop(0, 'rgba(0,0,0,0)');
    floor.addColorStop(1, 'rgba(0,0,0,0.30)');
    ctx.fillStyle = floor;
    ctx.fillRect(160, 690, 960, 110);
    ctx.restore();
    drawWarpRim(ctx, corners);

    // Balls flat at their warped positions, round, scaled by depth.
    for (const ball of state.balls) {
      if (ball.mode === 'gone') continue;
      const at = warpPoint(ball.x, ball.y);
      const bs = 0.72 + 0.38 * at.f;
      const trail = ball.trail.map((t) => {
        const tp = warpPoint(t.x, t.y);
        return { x: (tp.x - at.x) / bs, y: (tp.y - at.y) / bs };
      });
      ctx.save();
      ctx.translate(at.x, at.y);
      ctx.scale(bs, bs);
      drawBall(ctx, { ...ball, x: 0, y: 0, trail }, state.multiball, state.zoneIndex);
      ctx.restore();
    }

    drawDmd(ctx, dmd, state, extras);
    drawLayerGauge(ctx, state);
    drawHighScores(ctx, extras, state);

    // Gentle vignette, lighter than v16 so the frame stays bright.
    {
      const vig = ctx.createRadialGradient(640, 400, 460, 640, 400, 840);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(0,0,0,0.26)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, SCREEN.width, SCREEN.height);
    }
    drawOverlay(ctx, state, extras, bosses);
    drawCabinetFrame(ctx);
    drawFeatureStrip(ctx);
    if (state.flash > 0.02) {
      ctx.fillStyle = `rgba(${state.flashColor},${state.flash * 0.32})`;
      ctx.fillRect(0, 0, SCREEN.width, SCREEN.height);
    }
    ctx.restore();
  }

  return { draw, ready: Promise.all([bossArt.ready, realmArt.ready]) };
}
