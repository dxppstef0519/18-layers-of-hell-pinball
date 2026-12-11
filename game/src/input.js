// Keyboard and mouse input for 18 Layers of Hell.
//   Left flipper   Z, A, or ArrowLeft        Right flipper  / , L, or ArrowRight
//   Plunger        hold Space or ArrowDown, release to launch
//   Nudge          , and . (or Shift keys)    Start/restart  Space, Enter, or click
//   Pause P · Mute M
// Mouse: press the left third of the screen for the left flipper, the right third for the
// right flipper; press low in the middle to charge the plunger.

const LEFT_KEYS = new Set(['KeyZ', 'KeyA', 'ArrowLeft']);
const RIGHT_KEYS = new Set(['Slash', 'KeyL', 'ArrowRight']);
const PLUNGER_KEYS = new Set(['Space', 'ArrowDown']);
const CONFIRM_KEYS = new Set(['Space', 'Enter']);
const NUDGE_LEFT = new Set(['Comma', 'ShiftLeft']);
const NUDGE_RIGHT = new Set(['Period', 'ShiftRight']);

export function createInput(canvas, toLogical) {
  const held = { left: false, right: false, plunger: false };
  const mouse = { left: false, right: false, plunger: false };
  let confirmQueued = false;
  let pauseQueued = false;
  let muteQueued = false;
  let nudgeQueued = 0;

  window.addEventListener('keydown', (event) => {
    if (LEFT_KEYS.has(event.code)) held.left = true;
    else if (RIGHT_KEYS.has(event.code)) held.right = true;
    else if (PLUNGER_KEYS.has(event.code)) held.plunger = true;
    else if (NUDGE_LEFT.has(event.code)) { if (!event.repeat) nudgeQueued = -1; }
    else if (NUDGE_RIGHT.has(event.code)) { if (!event.repeat) nudgeQueued = 1; }
    else if (event.code === 'KeyP' || event.code === 'Escape') { if (!event.repeat) pauseQueued = true; }
    else if (event.code === 'KeyM') { if (!event.repeat) muteQueued = true; }
    else return;
    if (CONFIRM_KEYS.has(event.code) && !event.repeat) confirmQueued = true;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT_KEYS.has(event.code)) held.left = false;
    else if (RIGHT_KEYS.has(event.code)) held.right = false;
    else if (PLUNGER_KEYS.has(event.code)) held.plunger = false;
  });
  window.addEventListener('blur', () => {
    held.left = held.right = held.plunger = false;
    mouse.left = mouse.right = mouse.plunger = false;
  });

  function pointerZone(event) {
    const p = toLogical(event.clientX, event.clientY);
    if (p.y > 620 && p.x > 430 && p.x < 850) return 'plunger';
    return p.x < 640 ? 'left' : 'right';
  }
  canvas.addEventListener('pointerdown', (event) => {
    confirmQueued = true;
    mouse[pointerZone(event)] = true;
    canvas.setPointerCapture?.(event.pointerId);
  });
  const release = () => { mouse.left = mouse.right = mouse.plunger = false; };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  return {
    /** Snapshot for one logic step; one-shot actions are consumed. */
    read() {
      const snapshot = {
        leftFlipper: held.left || mouse.left,
        rightFlipper: held.right || mouse.right,
        plungerHeld: held.plunger || mouse.plunger,
        nudge: nudgeQueued,
        confirm: confirmQueued,
        pause: pauseQueued,
        mute: muteQueued,
      };
      nudgeQueued = 0;
      confirmQueued = false;
      pauseQueued = false;
      muteQueued = false;
      return snapshot;
    },
  };
}
