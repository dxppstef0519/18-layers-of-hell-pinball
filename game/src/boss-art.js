// Boss portrait art for 18 Layers of Hell: original generated paintings,
// embedded as static WebP assets under game/assets/ with alpha edge-fade
// masks baked in, so each figure melts into the table darkness instead of
// sitting on it like a pasted photograph. Dark-anime portraits haunt the
// table during play; the gothic-engraving Yama delivers the game-over
// verdict. Exactly ONE boss is ever on screen — swaps fade the old figure
// fully out before the new one rises, because two bosses look crowded.

import { DESCENT_MAX, TABLE } from './config.js';
const SX = TABLE.width / 600; // v16 wide table: counter-scale portraits

const BOSS_FILES = {
  yama: 'assets/boss-yama.webp',
  satan: 'assets/boss-satan.webp',
  mengpo: 'assets/boss-mengpo.webp',
  ox: 'assets/boss-ox.webp',
  horse: 'assets/boss-horse.webp',
  white: 'assets/boss-white.webp',
  black: 'assets/boss-black.webp',
  verdict: 'assets/boss-verdict.webp',
};

// Where each portrait looms: side -1 presses in from the left wall, +1 from
// the right; width is the drawn width in table pixels, crop is the fraction
// pushed off-table, y is the top of the portrait. flip mirrors portraits
// whose face turns away from the table so the glare lands on the player.
const BOSS_PLACEMENT = {
  yama: { side: -1, width: 505, y: 26, crop: 0.34 },
  satan: { side: 1, width: 505, y: 36, crop: 0.30, flip: true },
  mengpo: { side: 1, width: 425, y: 14, crop: 0.30 },
  ox: { side: -1, width: 505, y: 20, crop: 0.19, flip: true, alphaScale: 1.18 },
  horse: { side: 1, width: 480, y: 26, crop: 0.26 },
  white: { side: -1, width: 425, y: -12, crop: 0.20, alphaScale: 0.9 },
  black: { side: 1, width: 495, y: 56, crop: 0.26 },
};

/** Preload every portrait; `ready` resolves when all have decoded (or failed). */
export function loadBossPortraits() {
  const images = {};
  const waits = Object.entries(BOSS_FILES).map(([key, src]) => new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve();
    img.onerror = () => resolve(); // a missing portrait must never break the game
    img.src = src;
    images[key] = img;
  }));
  return { images, ready: Promise.all(waits) };
}

/**
 * The single boss who owns the table right now. Modes outrank realms;
 * the impermanence collectors take turns (one at a time, swapping every
 * four seconds) instead of flanking the table together.
 */
export function bossOnDuty(state) {
  if (state.screen === 'attract') return 'yama';
  if (state.screen !== 'play' && state.screen !== 'bonus') return null;
  if (state.wizard.active) return 'yama';
  if (state.impermanence.active) {
    return Math.floor(state.time / 4) % 2 === 0 ? 'white' : 'black';
  }
  if (state.wrath.active) return 'satan';
  if (state.oxHorse.active) return 'horse';
  return ['ox', 'white', 'mengpo', 'satan'][state.zoneIndex] ?? 'ox';
}

/** How strongly the boss presses: deeper descent, nearer figure. */
function bossIntensity(state) {
  if (state.screen === 'attract') return 0.82;
  let level = 0.5 + (state.descent / DESCENT_MAX) * 0.5;
  if (state.wizard.active || state.impermanence.active) level = 1;
  else if (state.wrath.active || state.oxHorse.active) level = Math.min(1, level + 0.3);
  return level;
}

/** A few embers drifting up across the portrait, deterministic per index. */
function emberDrift(ctx, x, y, w, h, time, seed) {
  ctx.save();
  for (let i = 0; i < 14; i += 1) {
    const cycle = (time * 0.07 + ((i * 37 + seed * 13) % 100) / 100) % 1;
    const ex = x + ((i * 53 + seed * 29) % 100) / 100 * w
      + Math.sin(time * 0.9 + i * 2.1) * 7;
    const ey = y + h - cycle * h * 0.92;
    ctx.globalAlpha = Math.sin(cycle * Math.PI) * 0.5;
    ctx.fillStyle = i % 3 === 0 ? '#ffb347' : '#ff6a2a';
    ctx.beginPath();
    ctx.arc(ex, ey, 1 + (i % 3) * 0.7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * v18 art integration: each portrait is pre-rendered once into a graded,
 * feather-masked canvas so it belongs to the scene instead of reading as
 * a pasted sticker. The grade matches the playfield's light — cool haze
 * from the far end above, ember warmth rising from below, saturation
 * pulled back to the table's pulled-back grade — and the mask melts
 * every edge (sides, crown, shoulders) into the backdrop darkness.
 */
const gradedCache = new Map();
function gradedPortrait(key, img) {
  if (gradedCache.has(key)) return gradedCache.get(key);
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.filter = 'saturate(0.92) contrast(1.1) brightness(1.07)';
  g.drawImage(img, 0, 0);
  g.filter = 'none';
  // Scene light baked onto the figure: cool far-end haze over the crown,
  // warm ember bounce under the chin — same gradient the table wears.
  g.globalCompositeOperation = 'source-atop';
  const light = g.createLinearGradient(0, 0, 0, h);
  light.addColorStop(0, 'rgba(38,66,74,0.30)');
  light.addColorStop(0.38, 'rgba(20,10,16,0.10)');
  light.addColorStop(0.72, 'rgba(60,16,10,0.10)');
  light.addColorStop(1, 'rgba(255,96,36,0.26)');
  g.fillStyle = light;
  g.fillRect(0, 0, w, h);
  // Ember glow pooling low on the figure, from the court fire below.
  const ember = g.createRadialGradient(w / 2, h * 0.98, 10, w / 2, h * 0.98, w * 0.85);
  ember.addColorStop(0, 'rgba(255,120,44,0.30)');
  ember.addColorStop(1, 'rgba(255,120,44,0)');
  g.fillStyle = ember;
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'source-over';
  // Feather mask: elliptical falloff (face stays solid, edges melt) cut
  // by a vertical fade so shoulders dissolve into the playfield.
  const mask = document.createElement('canvas');
  mask.width = w;
  mask.height = h;
  const m = mask.getContext('2d');
  m.save();
  m.translate(w / 2, h * 0.44);
  m.scale(1, h / w);
  const rad = m.createRadialGradient(0, 0, w * 0.16, 0, 0, w * 0.52);
  rad.addColorStop(0, 'rgba(255,255,255,1)');
  rad.addColorStop(0.78, 'rgba(255,255,255,0.97)');
  rad.addColorStop(0.93, 'rgba(255,255,255,0.5)');
  rad.addColorStop(1, 'rgba(255,255,255,0)');
  m.fillStyle = rad;
  m.fillRect(-w / 2, -w / 2, w, w);
  m.restore();
  m.globalCompositeOperation = 'destination-in';
  const vert = m.createLinearGradient(0, 0, 0, h);
  vert.addColorStop(0, 'rgba(255,255,255,0.55)');
  vert.addColorStop(0.14, 'rgba(255,255,255,1)');
  vert.addColorStop(0.74, 'rgba(255,255,255,0.92)');
  vert.addColorStop(1, 'rgba(255,255,255,0)');
  m.fillStyle = vert;
  m.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(mask, 0, 0);
  g.globalCompositeOperation = 'source-over';
  gradedCache.set(key, c);
  return c;
}

export function createSingleBossPresenter(images) {
  let current = null;
  let alpha = 0;
  let lastTime = null;

  function paintBoss(ctx, key, strength, time) {
    const img = images[key];
    if (!img || !img.complete || img.naturalWidth === 0) return;
    const place = BOSS_PLACEMENT[key];
    // Slow breathing: a barely-there scale and bob, never distorting the art.
    const breathe = 1 + Math.sin(time * 0.6) * 0.012;
    const w = place.width * breathe;
    const h = w * img.naturalHeight / img.naturalWidth;
    const x = place.side < 0 ? -w * place.crop : 600 - w * (1 - place.crop);
    const y = place.y + Math.sin(time * 0.45 + 1) * 3 - (h - place.width * img.naturalHeight / img.naturalWidth) / 2;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, 600, 800); // bosses press on the table, never the panels
    ctx.clip();
    // Counter the wide-table x-stretch around the portrait centre: the face
    // keeps its true proportions, just bigger on the wider table.
    ctx.translate(x + w / 2, 0);
    ctx.scale(1 / SX, 1);
    ctx.translate(-(x + w / 2), 0);
    const art = gradedPortrait(key, img);
    const a = strength * (place.alphaScale ?? 1);
    // Local frame at the portrait's top-left, mirrored when flipped, so
    // shadow/rim offsets can be expressed against the table centre.
    ctx.translate(x, y);
    if (place.flip) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    const toCentre = (place.side < 0 ? 1 : -1) * (place.flip ? -1 : 1);
    // Dark aura: the figure darkens the playfield around itself, so the
    // face separates from the bright painted backdrop by value, the way
    // a looming head blocks the light behind it.
    ctx.save();
    ctx.translate(w / 2, h * 0.42);
    ctx.scale(1, h / w);
    const aura = ctx.createRadialGradient(0, 0, w * 0.1, 0, 0, w * 0.58);
    aura.addColorStop(0, `rgba(8,2,6,${0.5 * a})`);
    aura.addColorStop(0.65, `rgba(8,2,6,${0.34 * a})`);
    aura.addColorStop(1, 'rgba(8,2,6,0)');
    ctx.fillStyle = aura;
    ctx.fillRect(-w * 0.6, -w * 0.6, w * 1.2, w * 1.2);
    ctx.restore();
    // Cast shadow: the figure blocks the backglass light and throws a
    // soft dark mass onto the playfield behind it, down and outward.
    ctx.save();
    ctx.globalAlpha = a * 0.42;
    ctx.filter = 'brightness(0) blur(7px)';
    ctx.drawImage(art, -toCentre * 16, 20, w, h);
    ctx.restore();
    // Rim light: a hot copy nudged toward the centre anchor, so only a
    // sliver of ember-lit edge shows on the side facing the court fire.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = a * 0.38;
    ctx.filter = 'brightness(1.75) saturate(1.35) blur(1.5px)';
    ctx.drawImage(art, toCentre * 7, -3, w, h);
    ctx.restore();
    ctx.globalAlpha = a;
    ctx.drawImage(art, 0, 0, w, h);
    ctx.restore();
    emberDrift(ctx, Math.max(0, x), y, Math.min(w, 600), h, time, key.length * 7);
  }

  /** Draw the one boss for this frame, fading sequentially on swaps. */
  function drawBoss(ctx, state, time) {
    const want = bossOnDuty(state);
    const dt = lastTime === null ? 1 : time - lastTime;
    lastTime = time;
    if (dt > 0.5 || dt < 0) {
      // First frame, screenshot staging or a fresh game: snap, no fade.
      current = want;
      alpha = want ? 1 : 0;
    } else if (current !== want) {
      alpha -= dt / 0.35;
      if (alpha <= 0) { current = want; alpha = 0; }
    } else if (alpha < 1) {
      alpha = Math.min(1, alpha + dt / 0.45);
    }
    if (!current || alpha <= 0) return;
    // v18: boss now sits under the furniture inside the warped layer,
    // so it needs more presence to loom through the table dressing.
    const strength = alpha * (0.74 + bossIntensity(state) * 0.26);
    paintBoss(ctx, current, strength, time);
  }

  /** The engraving Yama looming over the game-over verdict card. */
  function drawVerdictYama(ctx, time) {
    const img = images.verdict;
    if (!img || !img.complete || img.naturalWidth === 0) return;
    const breathe = 1 + Math.sin(time * 0.5) * 0.008;
    const w = 580 * breathe;
    const h = w * img.naturalHeight / img.naturalWidth;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, 600, 800);
    ctx.clip();
    ctx.globalAlpha = 0.96;
    ctx.translate(300, 0);
    ctx.scale(1 / SX, 1);
    ctx.translate(-300, 0);
    // Head and glare clear above the card (top y=222); beard flows behind
    // it. Same graded/feathered art as the play bosses, with a soft cast
    // shadow so the engraving sits in the darkened court, not on it.
    const art = gradedPortrait('verdict', img);
    const vy = -288 + Math.sin(time * 0.4) * 2.5;
    ctx.save();
    ctx.globalAlpha = 0.45;
    ctx.filter = 'brightness(0) blur(8px)';
    ctx.drawImage(art, (600 - w) / 2 + 12, vy + 16, w, h);
    ctx.restore();
    ctx.drawImage(art, (600 - w) / 2, vy, w, h);
    ctx.restore();
    emberDrift(ctx, 60, 0, 480, 620, time, 99);
  }


  /** v19: boss as upright bust inside the backglass, facing the player.
   *  Same fade discipline; game-over shows the engraving Yama here. */
  function drawBackglassBoss(ctx, state, time, rect) {
    const want = state.screen === 'gameover' ? 'verdict' : bossOnDuty(state);
    const dt = lastTime === null ? 1 : time - lastTime;
    lastTime = time;
    if (dt > 0.5 || dt < 0) { current = want; alpha = want ? 1 : 0; }
    else if (current !== want) { alpha -= dt / 0.35; if (alpha <= 0) { current = want; alpha = 0; } }
    else if (alpha < 1) alpha = Math.min(1, alpha + dt / 0.45);
    if (!current || alpha <= 0) return;
    const img = images[current];
    if (!img || !img.complete || img.naturalWidth === 0) return;
    const breathe = 1 + Math.sin(time * 0.6) * 0.008;
    // Per-boss framing: face centred in the glass, bust cropped by mist.
    const frame = {
      yama: { scale: 2.35, dy: -196 }, satan: { scale: 2.0, dy: -120 },
      mengpo: { scale: 2.1, dy: -118 }, ox: { scale: 2.1, dy: -130 },
      horse: { scale: 2.1, dy: -140 }, white: { scale: 2.3, dy: -150 },
      black: { scale: 2.0, dy: -110 }, verdict: { scale: 2.2, dy: -170 },
    }[current] ?? { scale: 2.0, dy: -120 };
    const h = rect.h * frame.scale * breathe;
    const w = h * img.naturalWidth / img.naturalHeight;
    const cx = rect.x + rect.w / 2;
    const x = cx - w / 2;
    const y = rect.y + frame.dy + Math.sin(time * 0.45 + 1) * 2;
    const art = gradedPortrait(current, img);
    const flip = BOSS_PLACEMENT[current]?.flip;
    ctx.save();
    ctx.beginPath();
    ctx.rect(rect.x + 7, rect.y + 7, rect.w - 14, rect.h - 14);
    ctx.clip();
    ctx.translate(cx, 0);
    if (flip) ctx.scale(-1, 1);
    ctx.translate(-cx, 0);
    // Cast shadow on the glass scene behind the bust.
    ctx.save();
    ctx.globalAlpha = alpha * 0.4;
    ctx.filter = 'brightness(0) blur(8px)';
    ctx.drawImage(art, x + 14, y + 12, w, h);
    ctx.restore();
    // Rim light from the blood moon behind the head.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha * 0.34;
    ctx.filter = 'brightness(1.8) saturate(1.3) blur(2px)';
    ctx.drawImage(art, x, y - 6, w, h);
    ctx.restore();
    ctx.globalAlpha = alpha;
    ctx.filter = 'brightness(1.22) contrast(1.05)';
    ctx.drawImage(art, x, y, w, h);
    ctx.filter = 'none';
    // Spotlight pool on the bust so the face reads at thumbnail size.
    ctx.globalCompositeOperation = 'lighter';
    const spot = ctx.createRadialGradient(cx, rect.y + 92, 10, cx, rect.y + 92, 190);
    spot.addColorStop(0, `rgba(255,205,160,${0.34 * alpha})`);
    spot.addColorStop(1, 'rgba(255,205,160,0)');
    ctx.fillStyle = spot;
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    ctx.globalCompositeOperation = 'source-over';
    ctx.restore();
    emberDrift(ctx, cx - w / 2, rect.y, w, rect.h, time, current.length * 7);
  }

  return { drawBoss, drawVerdictYama, drawBackglassBoss, currentBoss: () => current };
}
