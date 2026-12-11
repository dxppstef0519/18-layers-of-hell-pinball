// Boss portrait art for 18 Layers of Hell: original generated paintings,
// embedded as static WebP assets under game/assets/ with alpha edge-fade
// masks baked in, so each figure melts into the table darkness instead of
// sitting on it like a pasted photograph. Dark-anime portraits haunt the
// table during play; the gothic-engraving Yama delivers the game-over
// verdict. Exactly ONE boss is ever on screen — swaps fade the old figure
// fully out before the new one rises, because two bosses look crowded.

import { DESCENT_MAX } from './config.js';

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
  yama: { side: -1, width: 425, y: 26, crop: 0.34 },
  satan: { side: 1, width: 425, y: 36, crop: 0.30, flip: true },
  mengpo: { side: 1, width: 355, y: 14, crop: 0.30 },
  ox: { side: -1, width: 425, y: 20, crop: 0.19, flip: true, alphaScale: 1.18 },
  horse: { side: 1, width: 405, y: 26, crop: 0.26 },
  white: { side: -1, width: 355, y: -12, crop: 0.20, alphaScale: 0.9 },
  black: { side: 1, width: 415, y: 56, crop: 0.26 },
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
    ctx.globalAlpha = strength * (place.alphaScale ?? 1);
    if (place.flip) {
      ctx.translate(x + w, y);
      ctx.scale(-1, 1);
      ctx.drawImage(img, 0, 0, w, h);
    } else {
      ctx.drawImage(img, x, y, w, h);
    }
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
    const strength = alpha * (0.55 + bossIntensity(state) * 0.42);
    paintBoss(ctx, current, strength, time);
  }

  /** The engraving Yama looming over the game-over verdict card. */
  function drawVerdictYama(ctx, time) {
    const img = images.verdict;
    if (!img || !img.complete || img.naturalWidth === 0) return;
    const breathe = 1 + Math.sin(time * 0.5) * 0.008;
    const w = 512 * breathe;
    const h = w * img.naturalHeight / img.naturalWidth;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, 600, 800);
    ctx.clip();
    ctx.globalAlpha = 0.96;
    // Head and glare clear above the card (top y=222); beard flows behind it.
    ctx.drawImage(img, (600 - w) / 2, -288 + Math.sin(time * 0.4) * 2.5, w, h);
    ctx.restore();
    emberDrift(ctx, 60, 0, 480, 620, time, 99);
  }

  return { drawBoss, drawVerdictYama, currentBoss: () => current };
}
