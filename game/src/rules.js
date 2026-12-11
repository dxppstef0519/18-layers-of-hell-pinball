// 18 Layers of Hell rules: the whole game state and what every shot is worth.
//
// Signature system — DESCENT: ramps, orbits, banks and spelling S-A-T-A-N sink the soul
// through the eighteen layers of hell, across four realms (Ghost Gate 鬼门关， Yellow
// Springs 黄泉路， Naihe Bridge 奈何桥， the 18th Layer 十八层地狱）. The realm multiplier
// applies to the end-of-ball bonus and to jackpots, so a deep descent is worth protecting.
// Yama's Court saucer locks souls; the third lock erupts into 3-ball HELLGATE ERUPTION
// multiball with a ramp jackpot and a court super jackpot. When multiball ends, YAMA'S
// JUDGMENT wizard mode begins: 30 seconds of doubled jackpots; the second wizard
// start of a game escalates to TEN COURTS （十殿阎罗）, 45 seconds at triple.
// Spelling S-A-T-A-N starts Satan's Wrath hurry-up and lights Meng Po's kickback —
// but spell it during multiball and BLACK & WHITE IMPERMANENCE （黑白无常） come to
// collect instead: 20 seconds where every switch pays a 5,000 soul toll. Sealing
// the Book of Life & Death twice on one ball summons OX-HEAD & HORSE-FACE
// （牛头马面）, 25 seconds of ten-times bumpers and ledger targets. Every layer of the
// eighteen is named on the DMD as the soul sinks into it.

import {
  BALLS_PER_GAME, BALL_SAVE_SECONDS, DESCENT_GAIN, DESCENT_MAX, HELL_REALMS,
  EXTRA_BALL_AT, IMPERMANENCE_SECONDS, LAYER_NAMES, OX_HORSE_MULTIPLIER, OX_HORSE_SECONDS,
  PHYSICS_SUBSTEPS, SCORE, TEN_COURTS_SECONDS, TILT_WARNINGS, WIZARD_SECONDS, layerOfDescent,
} from './config.js';
import { collideBalls, makeBall, stepBallPhysics, updateFlipper } from './physics.js';
import { buildHellTable, pathPointAt, PLUNGER, SAUCER } from './table.js';

export const SCREEN_ATTRACT = 'attract';
export const SCREEN_PLAY = 'play';
export const SCREEN_BONUS = 'bonus';
export const SCREEN_GAMEOVER = 'gameover';

const fmt = (n) => n.toLocaleString('en-US');

export function createGame(random) {
  const table = buildHellTable();
  const state = {
    screen: SCREEN_ATTRACT,
    time: 0,
    score: 0,
    ballNumber: 1,
    ballsRemaining: BALLS_PER_GAME,
    extraBallAwarded: false,
    balls: [],
    pendingLaunches: [],
    descent: 0,
    zoneIndex: 0,
    letters: [false, false, false, false, false],
    skillLane: 2,
    skillArmed: false,
    dropDown: [false, false, false, false],
    dropResetTimer: 0,
    bankCompletions: 0,
    standupsHit: [false, false, false],
    standupSets: 0,
    standupSetsThisBall: 0,
    lockLit: true,
    locks: 0,
    multiball: false,
    jackpotLit: false,
    superJackpotLit: false,
    wrath: { active: false, value: 0, timer: 0 },
    oxHorse: { active: false, timer: 0 },
    impermanence: { active: false, timer: 0 },
    wizard: { active: false, timer: 0, tier: 1 },
    layerShown: 1,
    gateOpen: 0,
    gateFlare: 0,
    kickbackLit: false,
    ballSaveTimer: 0,
    combo: { count: 0, timer: 0 },
    hotBumper: 1,
    plungerCharge: 0,
    charging: false,
    tiltWarnings: 0,
    tiltDecay: 0,
    tilted: false,
    bonus: null,
    message: null,
    messageQueue: [],
    popups: [],
    particles: [],
    sounds: [],
    shake: 0,
    flash: 0,
    flashColor: '255,106,42',
    spinnerAngle: 0,
    spinnerSpeed: 0,
    bumperFlash: [0, 0, 0],
    slingFlash: [0, 0],
    laneFlash: [0, 0, 0, 0, 0],
    stats: {
      ramps: 0, orbits: 0, jackpots: 0, maxLayer: 1, bumpers: 0, locks: 0,
      wizardModes: 0, oxHorseModes: 0, tenCourts: 0, impermanenceModes: 0, soulTolls: 0,
    },
    announce: '',
  };

  function dmdSay(text, sub = '', seconds = 2.2) {
    state.messageQueue.push({ text, sub, seconds });
  }

  function sound(name) {
    state.sounds.push(name);
  }

  function emberBurst(x, y, color, count = 14, speed = 260) {
    for (let i = 0; i < count; i += 1) {
      const a = random() * Math.PI * 2;
      const v = speed * (0.3 + random() * 0.9);
      state.particles.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60,
        life: 0.5 + random() * 0.7, age: 0, color, size: 2 + random() * 3,
      });
    }
  }

  function scorePopup(x, y, text, color = '#ffd9a0') {
    state.popups.push({ x, y, text, color, age: 0 });
  }

  function addScore(points, x, y, label) {
    state.score += points;
    if (x !== undefined) scorePopup(x, y, `+${fmt(points)}${label ? ' ' + label : ''}`);
    if (!state.extraBallAwarded && state.score >= EXTRA_BALL_AT) {
      state.extraBallAwarded = true;
      state.ballsRemaining += 1;
      dmdSay('EXTRA BALL', `at ${fmt(EXTRA_BALL_AT)}`, 3);
      sound('extraBall');
    }
  }

  function currentRealm() {
    return HELL_REALMS[state.zoneIndex];
  }

  function addDescent(amount) {
    state.descent = Math.min(DESCENT_MAX, state.descent + amount);
    const layer = layerOfDescent(state.descent);
    state.stats.maxLayer = Math.max(state.stats.maxLayer, layer);
    let idx = 0;
    HELL_REALMS.forEach((z, i) => { if (state.descent >= z.from) idx = i; });
    if (idx > state.zoneIndex) {
      state.zoneIndex = idx;
      state.layerShown = layer;
      dmdSay(currentRealm().name, `layer ${layer}/18 · x${currentRealm().multiplier} · ${currentRealm().chinese}`, 2.6);
      sound('zoneUp');
      state.flash = 0.35;
      state.flashColor = '255,106,42';
    } else if (layer > state.layerShown) {
      // Name every layer as the soul sinks into it — the eighteen are the show.
      // The newest layer always wins: a stale announcement never queues behind.
      state.layerShown = layer;
      const named = LAYER_NAMES[layer - 1];
      const announcement = {
        text: `LAYER ${layer}/18`,
        sub: `${named.english} · ${named.chinese}`,
        seconds: 1.7,
      };
      if (state.message && /^LAYER \d+\/18$/.test(state.message.text)) {
        state.message = { ...announcement, age: 0 };
      } else {
        state.messageQueue = state.messageQueue
          .filter((m) => !/^LAYER \d+\/18$/.test(m.text));
        if (state.messageQueue.length < 2) state.messageQueue.push(announcement);
      }
      sound('layerDown');
    }
  }

  function resetBallFeatures() {
    state.descent = 0;
    state.zoneIndex = 0;
    state.letters = [false, false, false, false, false];
    state.dropDown = [false, false, false, false];
    table.dropSegments.forEach((s) => { s.disabled = false; });
    state.standupsHit = [false, false, false];
    state.standupSetsThisBall = 0;
    state.lockLit = true;
    state.kickbackLit = false;
    state.combo = { count: 0, timer: 0 };
    state.tiltWarnings = 0;
    state.tilted = false;
    state.wrath.active = false;
    state.oxHorse.active = false;
    state.oxHorse.timer = 0;
    state.impermanence.active = false;
    state.impermanence.timer = 0;
    state.wizard.active = false;
    state.wizard.timer = 0;
    state.wizard.tier = 1;
    state.layerShown = 1;
  }

  function serveBall() {
    const ball = makeBall(PLUNGER.x, PLUNGER.restY);
    ball.mode = 'lane';
    state.balls.push(ball);
    state.skillArmed = true;
    state.skillLane = Math.floor(random() * 5);
    return ball;
  }

  function launchBall(ball, power) {
    ball.mode = 'play';
    ball.vx = 0;
    ball.vy = -(1180 + power * 1120);
    ball.orbitArmedAt = state.time; // a full plunge around the arch counts as an orbit
    if (state.ballSaveTimer <= 0 && !state.multiball) {
      state.ballSaveTimer = BALL_SAVE_SECONDS;
    }
    sound('launch');
  }

  function startGame() {
    state.score = 0;
    state.ballNumber = 1;
    state.ballsRemaining = BALLS_PER_GAME;
    state.extraBallAwarded = false;
    state.locks = 0;
    state.multiball = false;
    state.jackpotLit = false;
    state.superJackpotLit = false;
    state.balls = [];
    state.pendingLaunches = [];
    state.stats = {
      ramps: 0, orbits: 0, jackpots: 0, maxLayer: 1, bumpers: 0, locks: 0,
      wizardModes: 0, oxHorseModes: 0, tenCourts: 0, impermanenceModes: 0, soulTolls: 0,
    };
    state.wizard.active = false;
    state.wizard.timer = 0;
    state.wizard.tier = 1;
    state.oxHorse.active = false;
    state.oxHorse.timer = 0;
    state.impermanence.active = false;
    state.impermanence.timer = 0;
    state.gateOpen = 0;
    state.gateFlare = 0;
    resetBallFeatures();
    state.screen = SCREEN_PLAY;
    serveBall();
    dmdSay('BALL 1', 'hold SPACE, release to plunge', 2.6);
    state.announce = 'Ball 1. Hold Space and release to plunge.';
  }

  function eruptHellgateMultiball() {
    state.multiball = true;
    state.locks = 0;
    state.jackpotLit = true;
    state.superJackpotLit = false;
    state.ballSaveTimer = BALL_SAVE_SECONDS;
    dmdSay('HELLGATE ERUPTION', '3-ball multiball · ramp = jackpot', 3.4);
    sound('multiball');
    state.gateFlare = 1; // the 鬼门关 doors swing open, lanterns flare
    state.shake = 14;
    state.flash = 0.6;
    state.flashColor = '255,80,31';
    emberBurst(SAUCER.x, SAUCER.y, '#ff6a2a', 60, 420);
    emberBurst(SAUCER.x, SAUCER.y, '#f2c14e', 40, 320);
    // One soul erupts from Yama's Court, two more auto-plunge behind it.
    const erupted = makeBall(SAUCER.x, SAUCER.y - 6);
    erupted.mode = 'play';
    erupted.vx = -210;
    erupted.vy = -840;
    state.balls.push(erupted);
    state.pendingLaunches.push({ timer: 0.7, power: 0.92 });
    state.pendingLaunches.push({ timer: 1.5, power: 0.78 });
    state.announce = 'Hellgate eruption multiball. Ramp is jackpot.';
  }

  // YAMA'S JUDGMENT: the wizard mode that follows every multiball. Thirty seconds
  // where the ramp and the court alternate as jackpot shots at double value; the
  // timer pauses if another multiball starts inside it. The second wizard start
  // of a game escalates to TEN COURTS （十殿阎罗）: all ten kings sit, 45 seconds,
  // jackpots tripled — a finale a strong game actually reaches.
  function startYamasJudgment() {
    const tier = state.stats.wizardModes + state.stats.tenCourts >= 1 ? 2 : 1;
    state.wizard = {
      active: true,
      timer: tier === 2 ? TEN_COURTS_SECONDS : WIZARD_SECONDS,
      tier,
    };
    if (tier === 2) state.stats.tenCourts += 1;
    else state.stats.wizardModes += 1;
    state.jackpotLit = true;
    state.superJackpotLit = false;
    if (tier === 2) {
      dmdSay('TEN COURTS 十殿阎罗', 'finale wizard · jackpots x3 · 45s', 3.6);
      sound('tenCourts');
      state.announce = 'Ten Courts finale wizard mode. Jackpots are tripled.';
    } else {
      dmdSay("YAMA'S JUDGMENT", 'wizard mode · jackpots x2 · 30s', 3.4);
      sound('wizard');
      state.announce = "Yama's Judgment wizard mode. Jackpots are doubled.";
    }
    state.shake = Math.max(state.shake, 8);
    state.flash = 0.5;
    state.flashColor = '242,193,78';
    emberBurst(SAUCER.x, SAUCER.y, '#f2c14e', 44, 380);
  }

  function endJudgment(expired) {
    if (!state.wizard.active) return;
    const wasTenCourts = state.wizard.tier === 2;
    state.wizard.active = false;
    state.wizard.timer = 0;
    state.wizard.tier = 1;
    if (!state.multiball) {
      state.jackpotLit = false;
      state.superJackpotLit = false;
    }
    if (expired) dmdSay(wasTenCourts ? 'THE COURTS ADJOURN' : 'JUDGMENT PASSED', 'the court rests', 2);
  }

  function jackpotValue(base) {
    const wizardMult = state.wizard.active ? (state.wizard.tier === 2 ? 3 : 2) : 1;
    return base * currentRealm().multiplier * wizardMult;
  }

  // OX-HEAD & HORSE-FACE （牛头马面）: seal the Book of Life & Death twice on one
  // ball and hell's two wardens come to collect — 25 seconds where ghost-flame
  // bumpers and ledger standups pay ten times. A different scoring surface from
  // Satan's Wrath (which pays one decaying hurry-up at ramp/orbit/court).
  function startOxHorse() {
    state.oxHorse = { active: true, timer: OX_HORSE_SECONDS };
    state.stats.oxHorseModes += 1;
    dmdSay('OX-HEAD & HORSE-FACE', `bumpers + ledger x${OX_HORSE_MULTIPLIER} · ${OX_HORSE_SECONDS}s · 牛头马面`, 3.2);
    sound('oxHorse');
    state.flash = 0.45;
    state.flashColor = '61,255,200';
    emberBurst(212, 448, '#3dffc8', 30, 320);
    emberBurst(388, 448, '#3dffc8', 30, 320);
    state.announce = 'Ox-Head and Horse-Face mode. Bumpers and ledger targets pay ten times.';
  }

  // BLACK & WHITE IMPERMANENCE （黑白无常）: spell S-A-T-A-N during multiball and
  // hell's two soul-collectors take their posts at the table sides — 20 seconds
  // where every switch on the table pays a flat soul toll on top of its value.
  function startImpermanence() {
    const already = state.impermanence.active;
    state.impermanence = { active: true, timer: IMPERMANENCE_SECONDS };
    if (!already) state.stats.impermanenceModes += 1;
    dmdSay('IMPERMANENCE 黑白无常', `every switch +${fmt(SCORE.soulToll)} toll · ${IMPERMANENCE_SECONDS}s`, 3.2);
    sound('impermanence');
    state.flash = 0.45;
    state.flashColor = '61,255,200';
    emberBurst(44, 430, '#f4ead2', 26, 300);
    emberBurst(556, 430, '#3dffc8', 26, 300);
    state.announce = 'Black and White Impermanence. Every switch pays a soul toll.';
  }

  // The collectors' cut: a flat toll on every scoring switch while they watch.
  function soulToll(x, y) {
    if (!state.impermanence.active || state.tilted) return;
    state.stats.soulTolls += 1;
    addScore(SCORE.soulToll, x, y, '无常 TOLL');
  }

  function collectWrath(x, y) {
    if (!state.wrath.active) return false;
    const value = Math.max(50000, Math.round(state.wrath.value / 1000) * 1000);
    state.wrath.active = false;
    addScore(value, x, y, 'WRATH');
    dmdSay('WRATH COLLECTED', fmt(value), 2.6);
    sound('jackpot');
    emberBurst(x, y, '#ff3b1f', 36, 360);
    return true;
  }

  function comboMultiplier() {
    return Math.min(5, Math.max(1, state.combo.count));
  }

  function registerComboShot(kind, basePoints, x, y) {
    if (state.combo.timer > 0) state.combo.count += 1;
    else state.combo.count = 1;
    state.combo.timer = 7;
    const mult = comboMultiplier();
    addScore(basePoints * mult, x, y, mult > 1 ? `COMBO x${mult}` : kind);
    if (mult >= 3) dmdSay(`COMBO x${mult}`, kind === 'RAMP' ? 'Yellow Springs ramp' : 'Naihe Bridge orbit', 1.6);
  }

  function checkSatanSpelling() {
    if (!state.letters.every(Boolean)) return;
    state.letters = [false, false, false, false, false];
    addDescent(DESCENT_GAIN.spellSatan);
    state.kickbackLit = true;
    state.lockLit = true;
    if (state.multiball) {
      // Spelled in the eruption, the name summons the collectors, not the wrath.
      startImpermanence();
    } else {
      state.wrath = { active: true, value: SCORE.wrathStart, timer: 20 };
      dmdSay('S-A-T-A-N', "Satan's wrath · kickback lit · lock lit", 3);
      sound('spell');
    }
    state.flash = 0.4;
    state.flashColor = '255,59,31';
  }

  function onGhostSkullBumper(id, x, y) {
    state.bumperFlash[id] = 1;
    state.stats.bumpers += 1;
    const lit = id === state.hotBumper;
    const wardens = state.oxHorse.active ? OX_HORSE_MULTIPLIER : 1;
    addScore((lit ? SCORE.bumperLit : SCORE.bumper) * wardens, x, y - 44,
      wardens > 1 ? 'WARDENS' : undefined);
    soulToll(x, y - 66);
    addDescent(DESCENT_GAIN.bumper);
    sound(lit ? 'bumperLit' : 'bumper');
    emberBurst(x, y, lit ? '#ff3b1f' : '#3dffc8', 10, 220);
    if (lit) state.hotBumper = (id + 1 + Math.floor(random() * 2)) % 3;
  }

  function onLane(id, ball) {
    state.laneFlash[id] = 1;
    const wasSkill = state.skillArmed && id === state.skillLane;
    state.skillArmed = false;
    if (!state.letters[id]) {
      state.letters[id] = true;
      sound('lane');
    } else {
      sound('laneLit');
    }
    addScore(SCORE.lane, ball.x, ball.y - 30);
    soulToll(ball.x, ball.y - 52);
    addDescent(DESCENT_GAIN.lane);
    if (wasSkill) {
      addScore(SCORE.skillShot, ball.x, ball.y - 58, 'SKILL SHOT');
      dmdSay('SKILL SHOT', fmt(SCORE.skillShot), 2.4);
      sound('skill');
    }
    checkSatanSpelling();
  }

  function onDropTarget(id, x, y) {
    if (state.dropDown[id]) return;
    state.dropDown[id] = true;
    table.dropSegments[id].disabled = true;
    addScore(SCORE.dropTarget, x, y - 26, 'SOUP');
    soulToll(x, y - 48);
    addDescent(DESCENT_GAIN.dropTarget);
    sound('drop');
    emberBurst(x, y, '#f2c14e', 12, 200);
    if (state.dropDown.every(Boolean)) {
      state.bankCompletions += 1;
      addScore(SCORE.dropBank, 300, 520, 'MENG PO SOUP');
      addDescent(DESCENT_GAIN.dropBank);
      state.lockLit = true;
      state.dropResetTimer = 1.4;
      dmdSay('MENG PO SOUP', "lock lit at Yama's Court", 2.6);
      sound('bank');
    }
  }

  function onStandup(id, x, y) {
    const wardens = state.oxHorse.active ? OX_HORSE_MULTIPLIER : 1;
    addScore(SCORE.standup * wardens, x, y - 30, 'LEDGER');
    soulToll(x, y - 52);
    addDescent(DESCENT_GAIN.standup);
    sound('standup');
    emberBurst(x, y, '#ff6a2a', 10, 200);
    if (!state.standupsHit[id]) {
      state.standupsHit[id] = true;
      if (state.standupsHit.every(Boolean)) {
        state.standupSets += 1;
        state.standupSetsThisBall += 1;
        state.standupsHit = [false, false, false];
        addScore(SCORE.standupSet, 300, 400, 'LEDGER SEALED');
        state.lockLit = true;
        sound('bank');
        if (state.standupSetsThisBall >= 2 && !state.oxHorse.active) {
          state.standupSetsThisBall = 0;
          startOxHorse();
        } else {
          dmdSay('LEDGER SEALED',
            state.standupSetsThisBall === 1
              ? 'seal it again: the wardens come'
              : "lock lit at Yama's Court", 2.4);
        }
      }
    }
  }

  function onRampComplete(ball) {
    state.stats.ramps += 1;
    soulToll(ball.x, ball.y - 30);
    addDescent(DESCENT_GAIN.ramp);
    sound('ramp');
    if ((state.multiball || state.wizard.active) && state.jackpotLit) {
      const value = jackpotValue(SCORE.jackpot);
      state.jackpotLit = false;
      state.superJackpotLit = true;
      state.stats.jackpots += 1;
      addScore(value, 300, 300, 'JACKPOT');
      dmdSay('JACKPOT', `${fmt(value)} · super at the court`, 3);
      sound('jackpot');
      state.shake = 10;
      state.flash = 0.5;
      state.flashColor = '242,193,78';
      emberBurst(ball.x, ball.y, '#f2c14e', 44, 400);
    } else if (!collectWrath(160, 300)) {
      registerComboShot('RAMP', SCORE.ramp, 150, 330);
    }
  }

  function onOrbitComplete(ball) {
    state.stats.orbits += 1;
    soulToll(ball.x, ball.y - 30);
    addDescent(DESCENT_GAIN.orbit);
    sound('orbit');
    if (!collectWrath(470, 200)) {
      registerComboShot('ORBIT', SCORE.orbit, 462, 210);
    }
  }

  function onYamaCourtCapture(ball) {
    soulToll(SAUCER.x, SAUCER.y - 84);
    ball.mode = 'saucer';
    ball.x = SAUCER.x;
    ball.y = SAUCER.y;
    ball.vx = 0;
    ball.vy = 0;
    ball.saucerTimer = 1.0;
    sound('saucer');
    emberBurst(SAUCER.x, SAUCER.y, '#ff6a2a', 22, 240);
    if ((state.multiball || state.wizard.active) && state.superJackpotLit) {
      const value = jackpotValue(SCORE.superJackpot);
      state.superJackpotLit = false;
      state.jackpotLit = true;
      state.stats.jackpots += 1;
      addScore(value, SAUCER.x, SAUCER.y - 60, 'SUPER JACKPOT');
      dmdSay('SUPER JACKPOT', fmt(value), 3.2);
      sound('jackpot');
      state.shake = 12;
      state.flash = 0.55;
      state.flashColor = '255,59,31';
    } else if (!state.multiball && state.lockLit) {
      state.locks += 1;
      state.stats.locks += 1;
      ball.saucerTimer = 1.1;
      ball.pendingLock = true;
      dmdSay(state.locks >= 3 ? 'THIRD SOUL LOCKED' : `SOUL ${state.locks} LOCKED`,
        state.locks >= 3 ? 'the hellgate is about to erupt' : 'lock lit again: soup gate or S-A-T-A-N', 2.8);
      sound('lock');
    } else if (!collectWrath(SAUCER.x, SAUCER.y - 50)) {
      addScore(SCORE.gateShot, SAUCER.x, SAUCER.y - 52, 'COURT');
      addDescent(DESCENT_GAIN.gateShot);
    }
  }

  function ejectSoulFromCourt(ball) {
    ball.mode = 'play';
    ball.x = SAUCER.x;
    ball.y = SAUCER.y - 8;
    ball.vx = -195;
    ball.vy = -815;
    sound('eject');
  }

  function endBall() {
    state.oxHorse.active = false;
    state.oxHorse.timer = 0;
    state.impermanence.active = false;
    state.impermanence.timer = 0;
    const lettersLit = state.letters.filter(Boolean).length;
    const base = 25000 + lettersLit * 10000 + state.bankCompletions * 25000 + state.standupSets * 10000;
    const total = state.tilted ? 0 : base * currentRealm().multiplier;
    state.bonus = {
      base, multiplier: currentRealm().multiplier, total,
      paid: 0, timer: 0, lettersLit,
    };
    state.screen = SCREEN_BONUS;
    sound('bonus');
    state.announce = state.tilted ? 'Tilt. No bonus.' : `Bonus ${fmt(total)}.`;
  }

  function nextBallOrGameOver() {
    state.bonus = null;
    state.ballsRemaining -= 1;
    if (state.ballsRemaining <= 0) {
      state.screen = SCREEN_GAMEOVER;
      dmdSay('GAME OVER', `final score ${fmt(state.score)}`, 4);
      sound('gameOver');
      state.announce = `Game over. Final score ${fmt(state.score)}.`;
      return;
    }
    state.ballNumber += 1;
    state.locks = 0;
    resetBallFeatures();
    state.screen = SCREEN_PLAY;
    serveBall();
    dmdSay(`BALL ${state.ballNumber}`, state.ballsRemaining === 1 ? 'last soul — descend to 18' : 'hold SPACE, release to plunge', 2.6);
    state.announce = `Ball ${state.ballNumber}.`;
  }

  function drainBall(ball) {
    ball.mode = 'gone';
    sound('drain');
    if (state.multiball) {
      const alive = state.balls.filter((b) => b.mode !== 'gone' && b !== ball);
      if (alive.length >= 2) {
        dmdSay('BALL LOST', `${alive.length} balls still live`, 1.8);
        return;
      }
      if (alive.length === 1) {
        state.multiball = false;
        state.jackpotLit = false;
        state.superJackpotLit = false;
        dmdSay('MULTIBALL OVER', 'back to one ball', 2.2);
        startYamasJudgment();
        return;
      }
      // Last multiball ball drained in the same moment: fall through to ball end.
      state.multiball = false;
      state.jackpotLit = false;
      state.superJackpotLit = false;
    }
    if (state.ballSaveTimer > 0 && !state.tilted) {
      state.ballSaveTimer = 0;
      dmdSay('SOUL RETURNED', 'ball save — play on', 2.4);
      sound('ballSave');
      state.pendingLaunches.push({ timer: 0.5, power: 0.85, serve: true });
      return;
    }
    endJudgment(false);
    endBall();
  }

  function handlePhysicsEvent(ev) {
    if (state.tilted && ev.type !== 'rubber') return;
    switch (ev.type) {
      case 'bumper': onGhostSkullBumper(ev.id, ev.x, ev.y); break;
      case 'slingshot':
        state.slingFlash[ev.id] = 1;
        addScore(SCORE.slingshot, ev.x, ev.y - 24);
        soulToll(ev.x, ev.y - 46);
        sound('sling');
        break;
      case 'drop': onDropTarget(ev.id, ev.x, ev.y); break;
      case 'standup': onStandup(ev.id, ev.x, ev.y); break;
      case 'flipperHit': sound('flipper'); break;
      case 'rubber': sound('rubber'); break;
      default: break;
    }
  }

  function inRect(ball, rect) {
    return ball.x >= rect.x && ball.x <= rect.x + rect.w && ball.y >= rect.y && ball.y <= rect.y + rect.h;
  }

  function stepSensors(ball, dt) {
    const s = table.sensors;
    // Rollover lanes: score once per entry, re-arm after leaving.
    let laneNow = -1;
    for (const lane of s.lanes) if (inRect(ball, lane)) laneNow = lane.id;
    if (laneNow !== -1 && laneNow !== ball.lastLane && ball.vy > -80) onLane(laneNow, ball);
    ball.lastLane = laneNow;

    // Yellow Springs ramp mouth: only a ball travelling up fast enough makes the climb.
    if (inRect(ball, s.rampMouth) && ball.vy < -330) {
      ball.mode = 'ramp';
      ball.rampDist = 0;
      ball.rampSpeed = Math.min(1020, Math.max(640, -ball.vy * 0.78));
      sound('rampEnter');
      return;
    }
    // Yama's Court saucer capture.
    const saucerDist = Math.hypot(ball.x - SAUCER.x, ball.y - SAUCER.y);
    if (saucerDist < SAUCER.captureRadius && Math.hypot(ball.vx, ball.vy) < 980) {
      onYamaCourtCapture(ball);
      return;
    }
    // Orbit spinner ticks and arming.
    if (inRect(ball, s.spinner) && ball.vy < -200 && state.time - (ball.spinnerAt ?? -1) > 0.12) {
      ball.spinnerAt = state.time;
      ball.orbitArmedAt = state.time;
      const ticks = Math.min(14, 2 + Math.floor(-ball.vy / 130));
      addScore(ticks * SCORE.spinnerTick, 518, 262, 'SPINNER');
      soulToll(518, 240);
      state.spinnerSpeed = Math.min(38, 10 + -ball.vy / 45);
      sound('spinner');
    }
    if (inRect(ball, s.orbitTop) && ball.vx < -120 && state.time - ball.orbitArmedAt < 5
      && state.time > (ball.orbitCooldownUntil ?? 0)) {
      ball.orbitArmedAt = -99;
      ball.orbitCooldownUntil = state.time + 8;
      onOrbitComplete(ball);
    }
    // Inlanes pay a little and chirp; outlanes warn (or kick back).
    if (inRect(ball, s.inlaneLeft) && ball.vy > 60 && state.time - (ball.inlaneAt ?? -1) > 1) {
      ball.inlaneAt = state.time;
      addScore(1000, ball.x, ball.y - 24);
      soulToll(ball.x, ball.y - 46);
      sound('inlane');
    }
    if (inRect(ball, s.inlaneRight) && ball.vy > 60 && state.time - (ball.inlaneAt ?? -1) > 1) {
      ball.inlaneAt = state.time;
      addScore(1000, ball.x, ball.y - 24);
      soulToll(ball.x, ball.y - 46);
      sound('inlane');
    }
    if (inRect(ball, s.outlaneLeft) && ball.vy > 40) {
      if (state.kickbackLit && !state.tilted) {
        state.kickbackLit = false;
        ball.vx = 55;
        ball.vy = -1320;
        dmdSay('MENG PO KICKBACK', 'she throws the soul back', 2);
        sound('kickback');
        emberBurst(ball.x, ball.y, '#3dffc8', 26, 320);
        state.shake = Math.max(state.shake, 5);
      } else if (state.time - (ball.outlaneAt ?? -1) > 1.5) {
        ball.outlaneAt = state.time;
        sound('outlane');
      }
    }
    if (inRect(ball, s.outlaneRight) && ball.vy > 40 && state.time - (ball.outlaneAt ?? -1) > 1.5) {
      ball.outlaneAt = state.time;
      sound('outlane');
    }
    // Weak orbit: ball falling back down the channel rides the return wireform to the inlane.
    if (ball.x > 502 && ball.y > 634 && ball.vy > 0 && ball.mode === 'play') {
      ball.mode = 'wire';
      ball.rampDist = 0;
      ball.rampSpeed = Math.max(430, ball.vy * 0.7);
    }
    void dt;
  }

  function stepBall(ball, dt, input, driveFlippers, powered) {
    if (ball.mode === 'lane') {
      ball.x = PLUNGER.x;
      ball.y = PLUNGER.restY + state.plungerCharge * 16;
      return;
    }
    if (ball.mode === 'ramp' || ball.mode === 'wire') {
      const path = ball.mode === 'ramp' ? table.rampPath : table.wirePath;
      const here = pathPointAt(path, ball.rampDist);
      ball.rampSpeed += -Math.sin(here.angle) * 950 * dt;
      ball.rampSpeed = Math.max(360, Math.min(1180, ball.rampSpeed));
      ball.rampDist += ball.rampSpeed * dt;
      const pos = pathPointAt(path, ball.rampDist);
      ball.x = pos.x;
      ball.y = pos.y;
      ball.vx = Math.cos(pos.angle) * ball.rampSpeed;
      ball.vy = Math.sin(pos.angle) * ball.rampSpeed;
      if (ball.rampDist >= path.totalLength) {
        const wasRamp = ball.mode === 'ramp';
        ball.mode = 'play';
        ball.vx = wasRamp ? 6 : -30;
        ball.vy = wasRamp ? 300 : 240;
        if (wasRamp) onRampComplete(ball);
      }
      return;
    }
    if (ball.mode === 'saucer') {
      ball.saucerTimer -= dt;
      if (ball.saucerTimer <= 0) {
        if (ball.pendingLock) {
          ball.pendingLock = false;
          ball.mode = 'gone';
          if (state.locks >= 3) eruptHellgateMultiball();
          else serveBall();
        } else {
          ejectSoulFromCourt(ball);
        }
      }
      return;
    }
    if (ball.mode !== 'play') return;

    const events = [];
    const subDt = dt / PHYSICS_SUBSTEPS;
    for (let i = 0; i < PHYSICS_SUBSTEPS; i += 1) {
      // Flippers sweep inside the substep loop: a 34 rad/s flipper checked only once
      // per frame jumps clean past a resting ball without ever touching it.
      if (driveFlippers) {
        updateFlipper(table.flippers[0], subDt, powered);
        updateFlipper(table.flippers[1], subDt, powered);
      }
      stepBallPhysics(ball, subDt, table, events, state.time);
      if (ball.mode !== 'play') break;
    }
    for (const ev of events) handlePhysicsEvent(ev);
    if (ball.mode === 'play') stepSensors(ball, dt);

    // Drain: below the apron line and not in the plunger lane.
    if (ball.mode === 'play' && ball.y > 790 && ball.x < 530) {
      drainBall(ball);
      return;
    }
    // Ball search: a ball resting somewhere odd gets a gentle current push.
    // A ball trapped on a raised flipper is the player's doing, never searched.
    const speed = Math.hypot(ball.vx, ball.vy);
    const flipperHeld = input && (input.leftFlipper || input.rightFlipper);
    if (speed < 26 && ball.y < 760 && !flipperHeld) {
      ball.stuckTime += dt;
      if (ball.stuckTime > 2.2) {
        ball.stuckTime = 0;
        ball.vx += (ball.x < 300 ? 210 : -210);
        ball.vy -= 340;
        dmdSay('BALL SEARCH', 'a ghost flame nudges it free', 1.6);
      }
    } else {
      ball.stuckTime = 0;
    }
    void input;
  }

  function applyNudge(direction) {
    if (state.screen !== SCREEN_PLAY || state.tilted) return;
    for (const ball of state.balls) {
      if (ball.mode === 'play') {
        ball.vx += direction * 175;
        ball.vy -= 55;
      }
    }
    state.shake = Math.max(state.shake, 6);
    sound('nudge');
    state.tiltWarnings += 1;
    state.tiltDecay = 4;
    if (state.tiltWarnings >= TILT_WARNINGS) {
      state.tilted = true;
      dmdSay('TILT', 'flippers dead · no bonus', 3);
      sound('tilt');
      state.announce = 'Tilt.';
    } else {
      dmdSay('DANGER', `tilt warning ${state.tiltWarnings} of ${TILT_WARNINGS}`, 1.4);
    }
  }

  function step(dt, input) {
    state.time += dt;
    // Timers and decay.
    if (state.ballSaveTimer > 0) state.ballSaveTimer -= dt;
    if (state.combo.timer > 0) {
      state.combo.timer -= dt;
      if (state.combo.timer <= 0) state.combo.count = 0;
    }
    if (state.tiltDecay > 0) {
      state.tiltDecay -= dt;
      if (state.tiltDecay <= 0 && !state.tilted) state.tiltWarnings = 0;
    }
    if (state.wrath.active) {
      state.wrath.timer -= dt;
      state.wrath.value = Math.max(50000, state.wrath.value - (SCORE.wrathStart - 50000) * dt / 20);
      if (state.wrath.timer <= 0) {
        state.wrath.active = false;
        dmdSay('WRATH FADES', 'Satan loses interest', 1.8);
      }
    }
    if (state.wizard.active && !state.multiball) {
      state.wizard.timer -= dt;
      if (state.wizard.timer <= 0) endJudgment(true);
    }
    if (state.oxHorse.active) {
      state.oxHorse.timer -= dt;
      if (state.oxHorse.timer <= 0) {
        state.oxHorse.active = false;
        state.oxHorse.timer = 0;
        dmdSay('WARDENS DEPART', 'the ledger closes · 牛头马面', 1.8);
      }
    }
    if (state.impermanence.active) {
      state.impermanence.timer -= dt;
      if (state.impermanence.timer <= 0) {
        state.impermanence.active = false;
        state.impermanence.timer = 0;
        dmdSay('THE COLLECTORS LEAVE', 'the toll booth closes · 黑白无常', 1.8);
      }
    }
    // The hell-gate doors swing open for multiball and the wizard modes, and
    // creak shut again for single-ball play; the lantern flare decays after.
    const gateTarget = state.multiball || state.wizard.active ? 1 : 0;
    state.gateOpen += Math.sign(gateTarget - state.gateOpen)
      * Math.min(Math.abs(gateTarget - state.gateOpen), dt * 1.5);
    state.gateFlare = Math.max(0, state.gateFlare - dt * 0.55);
    // Ambient embers rise off the playfield, thicker and faster the deeper the
    // soul has sunk. Capped so particles never crowd out the ball.
    if (state.screen !== SCREEN_BONUS && state.particles.length < 240) {
      const rate = 2.5 + state.zoneIndex * 3.2;
      if (random() < rate * dt) {
        state.particles.push({
          x: 30 + random() * 540,
          y: 795,
          vx: (random() - 0.5) * 26,
          vy: -(46 + state.zoneIndex * 30 + random() * 50),
          life: 1.6 + random() * 1.6,
          age: 0,
          color: ['#3dffc8', '#ff6a2a', '#f2c14e', '#8a0f1e', '#c1121f', '#b8bfa4', '#e8d9b0'][Math.floor(random() * 7)],
          size: 1.4 + random() * 2.2,
        });
      }
    }
    if (state.dropResetTimer > 0) {
      state.dropResetTimer -= dt;
      if (state.dropResetTimer <= 0) {
        state.dropDown = [false, false, false, false];
        table.dropSegments.forEach((s) => { s.disabled = false; });
        sound('targetsReset');
      }
    }
    state.shake = Math.max(0, state.shake - dt * 26);
    state.flash = Math.max(0, state.flash - dt * 1.6);
    state.spinnerAngle += state.spinnerSpeed * dt;
    state.spinnerSpeed = Math.max(0, state.spinnerSpeed - dt * 16);
    for (let i = 0; i < 3; i += 1) state.bumperFlash[i] = Math.max(0, state.bumperFlash[i] - dt * 5);
    for (let i = 0; i < 2; i += 1) state.slingFlash[i] = Math.max(0, state.slingFlash[i] - dt * 6);
    for (let i = 0; i < 5; i += 1) state.laneFlash[i] = Math.max(0, state.laneFlash[i] - dt * 4);
    state.particles = state.particles.filter((p) => (p.age += dt) < p.life);
    for (const p of state.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy -= 130 * dt; // embers and ghost flames drift up through the smoke
      p.vx *= 1 - 1.6 * dt;
    }
    state.popups = state.popups.filter((p) => (p.age += dt) < 1.15);
    if (!state.message && state.messageQueue.length > 0) {
      state.message = { ...state.messageQueue.shift(), age: 0 };
    }
    if (state.message) {
      state.message.age += dt;
      if (state.message.age >= state.message.seconds) state.message = null;
    }

    if (state.screen === SCREEN_ATTRACT || state.screen === SCREEN_GAMEOVER) return;

    if (state.screen === SCREEN_BONUS) {
      const bonus = state.bonus;
      bonus.timer += dt;
      const target = Math.min(bonus.total, Math.floor(bonus.total * bonus.timer / 1.4));
      if (target > bonus.paid) {
        state.score += target - bonus.paid;
        bonus.paid = target;
        if (Math.floor(bonus.timer * 14) !== Math.floor((bonus.timer - dt) * 14)) sound('bonusTick');
      }
      if (bonus.timer > 1.9) nextBallOrGameOver();
      return;
    }

    // SCREEN_PLAY.
    const powered = !state.tilted;
    const [leftFlipper, rightFlipper] = table.flippers;
    const leftWas = leftFlipper.pressed;
    const rightWas = rightFlipper.pressed;
    leftFlipper.pressed = !!input.leftFlipper;
    rightFlipper.pressed = !!input.rightFlipper;
    // Lane change: flipper taps rotate the lit S-A-T-A-N pattern.
    if (powered && leftFlipper.pressed && !leftWas) {
      state.letters.unshift(state.letters.pop());
    }
    if (powered && rightFlipper.pressed && !rightWas) {
      state.letters.push(state.letters.shift());
    }
    // Flipper motion itself happens in the physics substeps (see stepBall); with no
    // ball in play they still need to fall back to rest.
    if (!state.balls.some((b) => b.mode === 'play')) {
      updateFlipper(leftFlipper, dt, powered);
      updateFlipper(rightFlipper, dt, powered);
    }

    if (input.nudge) applyNudge(input.nudge);

    // Plunger: hold to charge (the skill lane cycles while you hold), release to launch.
    const laneBall = state.balls.find((b) => b.mode === 'lane');
    if (laneBall && input.plungerHeld && !state.tilted) {
      state.charging = true;
      state.plungerCharge = Math.min(1, state.plungerCharge + dt / 1.15);
      state.skillLane = Math.floor(state.time * 2.4) % 5;
    } else if (laneBall && state.charging) {
      state.charging = false;
      launchBall(laneBall, 0.25 + state.plungerCharge * 0.75);
      state.plungerCharge = 0;
    }

    // Queued auto-launches (multiball serves, ball save).
    for (const pending of state.pendingLaunches) {
      pending.timer -= dt;
      if (pending.timer <= 0 && !pending.done) {
        pending.done = true;
        const ball = pending.serve ? serveBall() : (state.balls.find((b) => b.mode === 'lane') ?? serveBall());
        launchBall(ball, pending.power);
      }
    }
    state.pendingLaunches = state.pendingLaunches.filter((p) => !p.done);

    let flippersDriven = false;
    for (const ball of [...state.balls]) {
      const drive = ball.mode === 'play' && !flippersDriven;
      if (drive) flippersDriven = true;
      stepBall(ball, dt, input, drive, powered);
    }
    const live = state.balls.filter((b) => b.mode === 'play');
    for (let i = 0; i < live.length; i += 1) {
      for (let j = i + 1; j < live.length; j += 1) collideBalls(live[i], live[j]);
    }
    for (const ball of state.balls) {
      ball.trail.unshift({ x: ball.x, y: ball.y });
      if (ball.trail.length > 14) ball.trail.pop();
    }
    state.balls = state.balls.filter((b) => b.mode !== 'gone');
  }

  return { state, table, startGame, step, serveBall, launchBall, dmdSay };
}
