// 18 Layers of Hell — shared constants: screen layout, table size, physics feel, scoring.
// The screen is a 1280x800 landscape cabinet: dot-matrix display panel on the left, the
// portrait playfield in the middle, rules and feature art on the right. East meets West:
// the Chinese eighteen layers of hell （十八层地狱） ruled by Yama （阎罗王）, with Satan
// waiting at the bottom — spell S-A-T-A-N and he answers.

export const SCREEN = { width: 1280, height: 800 };
// v16: the table dominates the frame (860 of 1280px, 67%) with slim 210px
// panels. Playfield logic stays 600x800; render.js widens the table layer
// horizontally and counter-scales balls, skulls, boss and text so they
// stay round and undistorted.
export const TABLE = { x: 210, y: 0, width: 860, height: 800 };
export const PANEL_LEFT = { x: 0, width: 210 };
export const PANEL_RIGHT = { x: 1070, width: 210 };

export const BALL_RADIUS = 11;
export const GRAVITY = 1400; // px/s^2, a heavy steel ball on a steep table
export const MAX_BALL_SPEED = 2300;
export const STEP = 1 / 60; // game logic step; physics substeps inside it
export const PHYSICS_SUBSTEPS = 4;

export const BALLS_PER_GAME = 3;
export const BALL_SAVE_SECONDS = 15;
export const EXTRA_BALL_AT = 4000000;
export const TILT_WARNINGS = 3;
export const WIZARD_SECONDS = 30;
export const TEN_COURTS_SECONDS = 45;
export const OX_HORSE_SECONDS = 25;
export const OX_HORSE_MULTIPLIER = 10;
export const IMPERMANENCE_SECONDS = 20;

// Every score in the game, in one place so the rules panel can print the same numbers.
export const SCORE = {
  bumper: 1000,
  bumperLit: 3000,
  slingshot: 500,
  lane: 2500,
  skillShot: 100000,
  dropTarget: 5000,
  dropBank: 50000,
  standup: 3000,
  standupSet: 30000,
  ramp: 10000,
  orbit: 7500,
  spinnerTick: 500,
  gateShot: 25000,
  jackpot: 250000,
  superJackpot: 500000,
  wrathStart: 500000,
  soulToll: 5000,
};

// The signature descent system: shots sink the soul through the 18 layers of hell.
// Four realms multiply the end-of-ball bonus and both jackpots; the layer counter
// (1-18) is the number the whole table is built around.
export const HELL_REALMS = [
  { name: 'GHOST GATE', chinese: '鬼门关', from: 0, multiplier: 1 },
  { name: 'YELLOW SPRINGS', chinese: '黄泉路', from: 1000, multiplier: 2 },
  { name: 'NAIHE BRIDGE', chinese: '奈何桥', from: 2000, multiplier: 3 },
  { name: '18TH LAYER', chinese: '十八层地狱', from: 3000, multiplier: 5 },
];
export const DESCENT_MAX = 4000;
export const LAYER_COUNT = 18;
export const DESCENT_GAIN = {
  bumper: 8,
  lane: 40,
  dropTarget: 60,
  dropBank: 400,
  standup: 50,
  ramp: 250,
  orbit: 150,
  spellSatan: 500,
  gateShot: 200,
};

/** Which of the 18 layers a descent value sits in (1 at the gate, 18 at the bottom). */
export function layerOfDescent(descent) {
  return Math.min(LAYER_COUNT, 1 + Math.floor((descent / DESCENT_MAX) * LAYER_COUNT));
}

// The traditional eighteen layers, in order, named on the DMD as the soul sinks past
// each one. Chinese name plus a short English gloss so the descent reads on camera.
export const LAYER_NAMES = [
  { chinese: '拔舌地狱', english: 'TONGUE-RIPPING' },
  { chinese: '剪刀地狱', english: 'SCISSORS' },
  { chinese: '铁树地狱', english: 'IRON TREE' },
  { chinese: '孽镜地狱', english: 'MIRROR OF SINS' },
  { chinese: '蒸笼地狱', english: 'STEAMER' },
  { chinese: '铜柱地狱', english: 'BRONZE PILLAR' },
  { chinese: '刀山地狱', english: 'MOUNTAIN OF KNIVES' },
  { chinese: '冰山地狱', english: 'ICEBERG' },
  { chinese: '油锅地狱', english: 'BOILING OIL' },
  { chinese: '牛坑地狱', english: 'OX PIT' },
  { chinese: '石压地狱', english: 'CRUSHING STONE' },
  { chinese: '舂臼地狱', english: 'MORTAR' },
  { chinese: '血池地狱', english: 'POOL OF BLOOD' },
  { chinese: '枉死地狱', english: 'WRONGFUL DEATH' },
  { chinese: '磔刑地狱', english: 'DISMEMBERMENT' },
  { chinese: '火山地狱', english: 'VOLCANO' },
  { chinese: '石磨地狱', english: 'STONE MILL' },
  { chinese: '刀锯地狱', english: 'SAWING' },
];

export const BEST_KEY = 'eighteen-layers-best';
export const SCORES_KEY = 'eighteen-layers-scores';
