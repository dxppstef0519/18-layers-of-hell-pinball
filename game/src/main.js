// 18 Layers of Hell boot and main loop: fixed-step rules, canvas rendering, input, sound.
// ?shot=cover|play|multiball|gameover&seed=N stages a deterministic scene instead of
// running the loop, paints it twice and sets window.__shotReady for a screenshot.

import { BEST_KEY, SCORES_KEY, SCREEN, STEP } from './config.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { createRenderer } from './render.js';
import { createGame, SCREEN_ATTRACT, SCREEN_GAMEOVER, SCREEN_PLAY } from './rules.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;
const DEFAULT_SCORES = [
  { name: 'YAMA', score: 4850000 },
  { name: 'SATAN', score: 3620000 },
  { name: 'MENG PO', score: 2740000 },
  { name: 'OX-HEAD', score: 1890000 },
  { name: 'HORSE-FACE', score: 1210000 },
];

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

function createRandom(s) {
  let a = s | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const game = createGame(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
}
window.addEventListener('resize', resize);
resize();

function toLogical(clientX, clientY) {
  const scale = Math.min(canvas.width / SCREEN.width, canvas.height / SCREEN.height);
  const ox = (canvas.width - SCREEN.width * scale) / 2;
  const oy = (canvas.height - SCREEN.height * scale) / 2;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  return {
    x: (clientX * dpr - ox) / scale,
    y: (clientY * dpr - oy) / scale,
  };
}

function readJson(key, fallback) {
  try {
    const value = JSON.parse(window.localStorage.getItem(key) ?? 'null');
    return value ?? fallback;
  } catch {
    return fallback;
  }
}
function writeJson(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can be off; scores then last this visit only.
  }
}

let best = readJson(BEST_KEY, 0);
let scores = readJson(SCORES_KEY, DEFAULT_SCORES);
if (!Array.isArray(scores) || scores.length === 0) scores = DEFAULT_SCORES;
let paused = false;
let recordedGameOver = false;

function recordScore() {
  const score = game.state.score;
  if (score > best) {
    best = score;
    writeJson(BEST_KEY, best);
  }
  if (score > 0) {
    scores = [...scores, { name: 'YOU', score }]
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);
    writeJson(SCORES_KEY, scores);
  }
}

async function runShot(name) {
  stageShot(name, game);
  if (name === 'gameover') recordScore();
  await renderer.ready; // boss portraits decoded before the shutter clicks
  let painted = 0;
  function paint() {
    renderer.draw(game.state, game.table, { best, scores, paused: false, muted: audio.muted });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, toLogical);
  let accumulator = 0;
  let last = performance.now();
  window.addEventListener('pointerdown', () => audio.unlock(), { once: true });
  window.addEventListener('keydown', () => audio.unlock(), { once: true });

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const snap = input.read();
    if (snap.mute) audio.toggleMute();
    if (snap.pause && game.state.screen === SCREEN_PLAY) paused = !paused;
    if (snap.confirm && (game.state.screen === SCREEN_ATTRACT || game.state.screen === SCREEN_GAMEOVER)) {
      paused = false;
      recordedGameOver = false;
      game.startGame();
    }
    if (!paused) {
      let first = true;
      while (accumulator >= STEP) {
        // One-shot actions (nudge) apply to the first step of the frame only.
        game.step(STEP, first ? snap : { ...snap, nudge: 0 });
        first = false;
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    for (const name of game.state.sounds.splice(0)) audio.play(name);
    if (game.state.announce) {
      status.textContent = game.state.announce;
      game.state.announce = '';
    }
    if (game.state.screen === SCREEN_GAMEOVER && !recordedGameOver) {
      recordedGameOver = true;
      recordScore();
    }
    renderer.draw(game.state, game.table, { best, scores, paused, muted: audio.muted });
  }
  status.textContent = '18 Layers of Hell. Press Space to descend.';
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
