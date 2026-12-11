// Original synthesized sound: every effect is a few oscillators and a noise burst shaped
// by envelopes — ghost-flame wails, temple gongs and minor-key arpeggios, no audio files.
// The context starts on the first user gesture; M toggles mute.

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    // A gentle feedback delay gives the table its cavern echo.
    const delay = ctx.createDelay(0.6);
    delay.delayTime.value = 0.16;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.24;
    const wet = ctx.createGain();
    wet.gain.value = 0.18;
    master.connect(ctx.destination);
    master.connect(delay);
    delay.connect(feedback);
    feedback.connect(delay);
    delay.connect(wet);
    wet.connect(ctx.destination);
    return true;
  }

  function tone(freq, dur, { type = 'sine', gain = 0.2, slideTo = null, delay = 0 } = {}) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    env.gain.setValueAtTime(0, t0);
    env.gain.linearRampToValueAtTime(gain, t0 + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(env);
    env.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noise(dur, { gain = 0.15, freq = 900, delay = 0 } = {}) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + delay;
    const length = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = 0.8;
    const env = ctx.createGain();
    env.gain.setValueAtTime(gain, t0);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(env);
    env.connect(master);
    src.start(t0);
  }

  function arpeggio(notes, step = 0.07, gain = 0.16) {
    notes.forEach((freq, i) => tone(freq, 0.34, { type: 'triangle', gain, delay: i * step }));
  }

  const SOUNDS = {
    flipper: () => noise(0.05, { gain: 0.12, freq: 2400 }),
    rubber: () => tone(180, 0.07, { type: 'triangle', gain: 0.05, slideTo: 120 }),
    bumper: () => { tone(320, 0.16, { gain: 0.22, slideTo: 140 }); noise(0.08, { gain: 0.1, freq: 700 }); },
    bumperLit: () => { tone(520, 0.2, { gain: 0.22, slideTo: 210 }); tone(1040, 0.26, { type: 'triangle', gain: 0.1 }); },
    sling: () => { noise(0.09, { gain: 0.18, freq: 1500 }); tone(240, 0.1, { gain: 0.12, slideTo: 150 }); },
    lane: () => arpeggio([880, 1174], 0.06, 0.12),
    laneLit: () => tone(740, 0.12, { type: 'triangle', gain: 0.1 }),
    skill: () => arpeggio([784, 988, 1175, 1568], 0.08, 0.16),
    drop: () => { noise(0.06, { gain: 0.16, freq: 3200 }); tone(660, 0.14, { type: 'triangle', gain: 0.12 }); },
    standup: () => tone(494, 0.16, { type: 'square', gain: 0.07 }),
    bank: () => arpeggio([587, 740, 880, 1175], 0.07, 0.15),
    rampEnter: () => tone(300, 0.3, { gain: 0.1, slideTo: 720 }),
    ramp: () => arpeggio([659, 880, 1109], 0.06, 0.14),
    orbit: () => tone(440, 0.4, { gain: 0.12, slideTo: 990 }),
    spinner: () => noise(0.05, { gain: 0.07, freq: 4200 }),
    inlane: () => tone(988, 0.1, { type: 'triangle', gain: 0.08 }),
    outlane: () => tone(392, 0.3, { gain: 0.12, slideTo: 196 }),
    saucer: () => tone(196, 0.42, { gain: 0.2, slideTo: 392 }),
    eject: () => { noise(0.14, { gain: 0.16, freq: 500 }); tone(262, 0.24, { gain: 0.14, slideTo: 523 }); },
    lock: () => arpeggio([392, 523, 659], 0.09, 0.16),
    multiball: () => {
      tone(65, 1.1, { gain: 0.34, slideTo: 42 });
      noise(0.9, { gain: 0.2, freq: 320 });
      arpeggio([523, 659, 784, 1047, 1319], 0.1, 0.16);
    },
    jackpot: () => arpeggio([784, 988, 1175, 1568, 2093], 0.08, 0.18),
    spell: () => arpeggio([523, 659, 784, 988, 1175], 0.09, 0.15),
    zoneUp: () => tone(147, 0.8, { gain: 0.2, slideTo: 294 }),
    layerDown: () => { tone(98, 0.5, { gain: 0.16, slideTo: 65 }); noise(0.3, { gain: 0.05, freq: 420 }); },
    oxHorse: () => {
      // The ox bellows low, the horse answers with a descending whinny.
      tone(82, 0.85, { type: 'sawtooth', gain: 0.13, slideTo: 58 });
      tone(1240, 0.5, { gain: 0.1, slideTo: 620, delay: 0.32 });
      tone(1560, 0.34, { gain: 0.07, slideTo: 880, delay: 0.52 });
      arpeggio([392, 466, 587], 0.09, 0.13);
    },
    tenCourts: () => {
      // Ten gongs for ten kings, then the judgment arpeggio an octave of dread up.
      for (let i = 0; i < 5; i += 1) {
        tone(65 + i * 9, 1.7 - i * 0.16, { gain: 0.3 - i * 0.035, slideTo: 55 + i * 7, delay: i * 0.14 });
      }
      noise(0.9, { gain: 0.1, freq: 220 });
      arpeggio([311, 392, 466, 587, 698], 0.12, 0.15);
    },
    impermanence: () => {
      // Two soul-bells, one bright, one muffled, over a ghost wail.
      tone(1568, 0.5, { type: 'triangle', gain: 0.14 });
      tone(392, 0.7, { type: 'triangle', gain: 0.16, delay: 0.18 });
      tone(880, 0.9, { gain: 0.08, slideTo: 440, delay: 0.1 });
      arpeggio([466, 587, 698], 0.1, 0.12);
    },
    kickback: () => { noise(0.12, { gain: 0.2, freq: 900 }); tone(330, 0.3, { gain: 0.16, slideTo: 880 }); },
    launch: () => noise(0.22, { gain: 0.14, freq: 1100 }),
    drain: () => tone(330, 0.55, { gain: 0.14, slideTo: 82 }),
    ballSave: () => arpeggio([659, 784, 1047], 0.08, 0.15),
    extraBall: () => arpeggio([784, 1047, 1319, 1568], 0.1, 0.17),
    nudge: () => noise(0.1, { gain: 0.14, freq: 260 }),
    tilt: () => { tone(220, 0.7, { type: 'square', gain: 0.1, slideTo: 110 }); },
    bonusTick: () => tone(1568, 0.05, { type: 'triangle', gain: 0.06 }),
    bonus: () => arpeggio([523, 659, 784], 0.09, 0.12),
    targetsReset: () => noise(0.07, { gain: 0.1, freq: 2800 }),
    gameOver: () => arpeggio([392, 330, 262, 196], 0.16, 0.14),
    wizard: () => {
      // Yama's gong: a low struck fundamental with inharmonic partials, then a
      // descending minor arpeggio as the court comes to order.
      tone(73, 1.6, { gain: 0.34, slideTo: 65 });
      tone(110, 1.2, { type: 'triangle', gain: 0.18 });
      tone(185, 0.9, { type: 'triangle', gain: 0.1 });
      noise(0.7, { gain: 0.1, freq: 240 });
      arpeggio([587, 466, 392, 311], 0.13, 0.15);
    },
  };

  return {
    unlock() { ensure(); },
    play(name) {
      if (!ctx || muted) return;
      const fn = SOUNDS[name];
      if (fn) fn();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    get muted() { return muted; },
  };
}
