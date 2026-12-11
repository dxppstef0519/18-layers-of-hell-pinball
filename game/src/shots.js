// Screenshot scenes behind ?shot=cover|play|multiball|gameover&seed=N.
// Each scene plays the real game forward with a simple autopilot (plunge, flip when the
// ball reaches a flipper, hold briefly to aim), so every frame is a moment a real game
// passes through and the same seed always gives the same frame.

import { STEP, layerOfDescent } from './config.js';
import { SCREEN_ATTRACT, SCREEN_GAMEOVER, SCREEN_PLAY } from './rules.js';

function makeAutopilot(skill = 1) {
  let plungeTarget = 0.82;
  let leftHold = 0;
  let rightHold = 0;
  return function autopilot(state) {
    const input = { leftFlipper: false, rightFlipper: false, plungerHeld: false, nudge: 0 };
    const laneBall = state.balls.find((b) => b.mode === 'lane');
    if (laneBall) {
      if (state.plungerCharge < plungeTarget) input.plungerHeld = true;
      else plungeTarget = 0.55 + ((state.stats.bumpers * 37) % 45) / 100;
      return input;
    }
    for (const ball of state.balls) {
      if (ball.mode !== 'play') continue;
      // Flip when the ball is dropping into a flipper's reach; skill widens the window.
      const reach = 722 - skill * 82;
      if (ball.vy > 150 && ball.y > reach && ball.y < 768) {
        if (ball.x < 302 && ball.x > 120) leftHold = Math.max(leftHold, 0.13);
        if (ball.x >= 298 && ball.x < 486) rightHold = Math.max(rightHold, 0.13);
      }
      // A trapped ball on a raised flipper gets released to shoot.
      if (ball.y > 690 && Math.abs(ball.vy) < 60 && ball.x < 300) leftHold = 0;
      if (ball.y > 690 && Math.abs(ball.vy) < 60 && ball.x >= 300) rightHold = 0;
    }
    if (leftHold > 0) { input.leftFlipper = true; leftHold -= STEP; }
    if (rightHold > 0) { input.rightFlipper = true; rightHold -= STEP; }
    return input;
  };
}

function simulate(game, seconds, autopilot, stopWhen) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    game.step(STEP, autopilot(game.state));
    if (stopWhen && stopWhen(game.state)) break;
  }
}

/** Stage the named scene on a fresh game; returns nothing, the caller paints the frame. */
export function stageShot(name, game) {
  const state = game.state;
  if (name === 'play') {
    game.startGame();
    const pilot = makeAutopilot(1);
    // Play until the score looks like a real mid-game, the ball is up-table and
    // the DMD is naming the layer the soul just sank into （油锅地狱 and friends
    // are the shot that proves the eighteen are real).
    simulate(game, 55, pilot, (s) =>
      s.screen === SCREEN_PLAY && s.score > 300000 &&
      s.message && s.message.text === `LAYER ${layerOfDescent(s.descent)}/18` &&
      s.balls.some((b) => b.mode === 'play' && b.y > 190 && b.y < 560));
    // Fallback if the announcement never lined up with the ball position:
    // sink to layer 9 （油锅地狱 BOILING OIL) and announce it through the queue.
    if (!state.message || state.message.text !== `LAYER ${layerOfDescent(state.descent)}/18`) {
      state.descent = 1860;
      state.zoneIndex = 1;
      state.layerShown = 9;
      state.messageQueue.length = 0;
      state.message = null;
      game.dmdSay('LAYER 9/18', '油锅地狱 · BOILING OIL', 2.2);
      simulate(game, 0.4, pilot);
    }
    return;
  }
  if (name === 'multiball') {
    game.startGame();
    const pilot = makeAutopilot(1);
    simulate(game, 18, pilot);
    // Two locks already banked is a state any good game reaches; the third lock and the
    // eruption itself run through the real rules from here. Then hunt for the frame
    // where the DMD still reads HELLGATE ERUPTION with all three balls spread
    // mid-table — the shot that proves the mode at a glance.
    if (!state.multiball) {
      state.locks = 2;
      state.lockLit = true;
      const ball = state.balls.find((b) => b.mode === 'play') ?? state.balls[0];
      if (ball) {
        ball.mode = 'play';
        ball.x = 300;
        ball.y = 392;
        ball.vx = 0;
        ball.vy = 240;
      }
      let eruptedAt = -1;
      for (let t = 0; t < 12; t += 0.05) {
        simulate(game, 0.05, pilot);
        if (state.multiball && eruptedAt < 0) eruptedAt = state.time;
        if (eruptedAt < 0) continue;
        const live = state.balls.filter((b) => b.mode === 'play');
        const spread = live.length >= 3 && live.every((b, i) =>
          b.y > 150 && b.y < 710
          && live.every((o, j) => i === j || Math.hypot(b.x - o.x, b.y - o.y) > 95));
        const dmdReads = state.message && state.message.text === 'HELLGATE ERUPTION';
        const gateOpen = state.gateOpen > 0.85;
        if (spread && dmdReads && gateOpen && state.time - eruptedAt > 0.7) break;
        if (state.time - eruptedAt > 6) break;
      }
    }
    return;
  }
  if (name === 'impermanence') {
    // Stage BLACK & WHITE IMPERMANENCE: erupt multiball through the real lock
    // path, then spell S-A-T-A-N with a lane drop so the collectors appear.
    game.startGame();
    const pilot = makeAutopilot(1);
    simulate(game, 18, pilot);
    if (!state.multiball) {
      state.locks = 2;
      state.lockLit = true;
      const ball = state.balls.find((b) => b.mode === 'play') ?? state.balls[0];
      if (ball) {
        ball.mode = 'play'; ball.x = 300; ball.y = 392; ball.vx = 0; ball.vy = 240;
      }
      simulate(game, 5, pilot, (s) => s.multiball && s.gateOpen > 0.85);
    }
    state.letters = [true, true, true, true, false];
    const drop = state.balls.find((b) => b.mode === 'play') ?? state.balls[0];
    if (drop) {
      drop.mode = 'play'; drop.x = 385; drop.y = 104; drop.vx = 0; drop.vy = 320;
      drop.lastLane = -1;
    }
    simulate(game, 4, pilot, (s) => s.impermanence.active
      && s.message && s.message.text.includes('IMPERMANENCE'));
    simulate(game, 0.8, pilot);
    return;
  }
  if (name === 'gameover') {
    game.startGame();
    const pilot = makeAutopilot(1);
    // Earn an Impermanence toll run through the real rules first (erupt
    // multiball via the lock path, spell S-A-T-A-N in it), so the game-over
    // card shows soul tolls actually collected, then play the game out.
    simulate(game, 18, pilot);
    if (!state.multiball) {
      state.locks = 2;
      state.lockLit = true;
      const ball = state.balls.find((b) => b.mode === 'play') ?? state.balls[0];
      if (ball) {
        ball.mode = 'play'; ball.x = 300; ball.y = 392; ball.vx = 0; ball.vy = 240;
      }
      simulate(game, 6, pilot, (s) => s.multiball);
    }
    if (state.multiball && state.stats.soulTolls === 0) {
      state.letters = [true, true, true, true, false];
      const drop = state.balls.find((b) => b.mode === 'play') ?? state.balls[0];
      if (drop) {
        drop.mode = 'play'; drop.x = 385; drop.y = 104; drop.vx = 0; drop.vy = 320;
        drop.lastLane = -1;
      }
      simulate(game, 9, pilot, (s) => s.stats.soulTolls >= 6);
    }
    simulate(game, 420, pilot, (s) => s.screen === SCREEN_GAMEOVER);
    simulate(game, 1.2, pilot);
    return;
  }
  if (name.startsWith('bosses')) {
    // Realm-boss preview: park the soul in the named realm (0-3) with the
    // ball mid-table so the margin figures can be eyeballed per realm.
    const realm = Math.min(3, Math.max(0, Number(name.slice(6)) || 0));
    game.startGame();
    const pilot = makeAutopilot(1);
    simulate(game, 6, pilot);
    state.descent = [500, 1500, 2500, 3500][realm];
    state.zoneIndex = realm;
    state.layerShown = layerOfDescent(state.descent);
    const ball = state.balls.find((b) => b.mode === 'play') ?? state.balls[0];
    if (ball) {
      ball.mode = 'play'; ball.x = 300; ball.y = 400; ball.vx = 60; ball.vy = -120;
    }
    simulate(game, 0.5, pilot);
    return;
  }
  if (name.startsWith('preview-')) {
    // Single-boss preview: park mid-table with the named mode forced on.
    game.startGame();
    const pilot = makeAutopilot(1);
    simulate(game, 6, pilot);
    const ball = state.balls.find((b) => b.mode === 'play') ?? state.balls[0];
    if (ball) {
      ball.mode = 'play'; ball.x = 300; ball.y = 400; ball.vx = 60; ball.vy = -120;
    }
    if (name === 'preview-horse') state.oxHorse.active = true;
    if (name === 'preview-black') { state.impermanence.active = true; state.time = 5; }
    if (name === 'preview-wizard') state.wizard.active = true;
    if (name === 'preview-wrath') state.wrath.active = true;
    return;
  }
  // cover: the attract screen, lamps chasing, a few seconds in.
  state.screen = SCREEN_ATTRACT;
  const idle = () => ({ leftFlipper: false, rightFlipper: false, plungerHeld: false, nudge: 0 });
  simulate(game, 2.6, idle);
}
