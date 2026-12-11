// Painted realm backdrops and skull bumpers for 18 Layers of Hell: original
// generated paintings embedded as static WebP assets under game/assets/.
// Each of the four realms is its own place behind the playfield — the
// Ghost Gate with its lanterns and blood moon, the spider-lily Yellow
// Springs road, the teal Naihe Bridge over mist, and the knife-mountain
// 18th Layer — crossfading as the soul sinks, graded dark so the ball,
// lanes and lamps always read on top. The pop bumpers are the same painted
// skull the bosses' world deserves: ghost-green eyes cold, ember-hot when
// lit.

const REALM_BACKDROP_FILES = [
  'assets/bg-ghostgate.webp', // 鬼门关 Ghost Gate x1
  'assets/bg-yellowsprings.webp', // 黄泉路 Yellow Springs x2
  'assets/bg-naihe.webp', // 奈何桥 Naihe Bridge x3
  'assets/bg-18thlayer.webp', // 十八层地狱 18th Layer x5
];
// Ghost-spirit skull bumpers (Dx's pick over the engraving variant),
// graded down from sticker-white to aged bone so they sit in the painted
// bosses' world instead of pasted on top of it.
const SKULL_FILES = { cold: 'assets/skull-e.webp', hot: 'assets/skull-e-hot.webp' };
// Eye-flare anchor (fraction of drawn size from centre).
const SKULL_EYES = { dx: 0.155, dy: -0.045 }; // v21 volumetric skull sprite

/** Preload backdrops and skulls; `ready` resolves when all have decoded. */
export function loadRealmArt() {
  const load = (src) => {
    const img = new Image();
    const wait = new Promise((resolve) => {
      img.onload = () => resolve();
      img.onerror = () => resolve(); // missing art must never break the game
    });
    img.src = src;
    return { img, wait };
  };
  const backdrops = REALM_BACKDROP_FILES.map(load);
  const skulls = { cold: load(SKULL_FILES.cold), hot: load(SKULL_FILES.hot) };
  const waits = [...backdrops.map((b) => b.wait), skulls.cold.wait, skulls.hot.wait];
  return {
    backdrops: backdrops.map((b) => b.img),
    skulls: { cold: skulls.cold.img, hot: skulls.hot.img },
    ready: Promise.all(waits),
  };
}

/**
 * The realm backdrop presenter: one painted place per realm, crossfading
 * over ~1.2s when the descent crosses into a new realm. Drawn clipped to
 * the table under everything else; a readability sink darkens the centre
 * of the field so gameplay elements keep their contrast in every realm.
 */
export function createRealmBackdropPresenter(backdrops) {
  let current = 0;
  let fadingFrom = -1;
  let fade = 1; // 0..1 progress of current over fadingFrom
  let lastTime = null;

  function paintBackdrop(ctx, img, alpha) {
    if (!img || !img.complete || img.naturalWidth === 0 || alpha <= 0) return;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(8, 4, 584, 792, 26);
    ctx.clip();
    ctx.globalAlpha = alpha;
    ctx.drawImage(img, 0, 0, 600, 800);
    ctx.restore();
  }

  function drawRealmBackdrop(ctx, state, time) {
    const want = Math.min(3, Math.max(0, state.zoneIndex));
    const dt = lastTime === null ? 1 : time - lastTime;
    lastTime = time;
    if (dt > 0.5 || dt < 0) {
      // First frame or screenshot staging: snap to the staged realm.
      current = want;
      fadingFrom = -1;
      fade = 1;
    } else if (want !== current) {
      fadingFrom = current;
      current = want;
      fade = 0;
    } else if (fade < 1) {
      fade = Math.min(1, fade + dt / 1.2);
      if (fade >= 1) fadingFrom = -1;
    }
    if (fadingFrom >= 0 && fade < 1) paintBackdrop(ctx, backdrops[fadingFrom], 1);
    paintBackdrop(ctx, backdrops[current], fade);
    // Readability sink: the deeper the realm, the darker/redder the grade
    // over the middle of the field where the ball lives.
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(8, 4, 584, 792, 26);
    ctx.clip();
    const sink = ctx.createRadialGradient(300, 430, 90, 300, 430, 520);
    const depth = current / 3;
    // v17: sink halved — the paintings carry the thumbnail now, lifted
    // and saturated at warp time; horror stays, mud goes.
    sink.addColorStop(0, `rgba(6,2,5,${0.12 + depth * 0.08})`);
    sink.addColorStop(0.62, `rgba(6,2,5,${0.05 + depth * 0.04})`);
    sink.addColorStop(1, 'rgba(6,2,5,0)');
    ctx.fillStyle = sink;
    ctx.fillRect(0, 0, 600, 800);
    if (current === 3) {
      // The 18th layer smoulders from below.
      const pulse = 0.05 + Math.sin(time * 2.2) * 0.02;
      const g = ctx.createLinearGradient(0, 560, 0, 800);
      g.addColorStop(0, 'rgba(255,59,31,0)');
      g.addColorStop(1, `rgba(255,59,31,${0.12 + pulse})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 560, 600, 240);
    }
    ctx.restore();
  }

  return { drawRealmBackdrop };
}

/**
 * A painted ghost-flame skull pop bumper: the same art language as the
 * boss portraits, alpha-masked so the flames melt into the backdrop.
 * Cold skulls glare ghost-green; the hot skull is regraded ember with
 * flaring eyes, so the lit bumper reads at a glance. Each of the three
 * sits at its own tilt, the middle one mirrored — no two dead alike.
 */
export function drawPaintedSkullBumper(ctx, skulls, spot, flash, hot, time, index) {
  const { x, y } = spot;
  // v16 wide table: counter the x-stretch so skulls stay round, and draw
  // them larger — bumpers are hero furniture on the big table.
  const countered = ctx.__wide ? (ctx.save(), ctx.translate(x, 0),
    ctx.scale(1 / ctx.__wide, 1), ctx.translate(-x, 0), true) : false;
  const img = hot ? skulls.hot : skulls.cold;
  const auraCol = hot ? '#ff3b1f' : ['#12c79a', '#0a9a7a', '#3c9a5e'][index % 3];
  // Ghost-fire glow behind the skull, breathing with the flame.
  const flicker = 1 + Math.sin(time * (8 + index * 1.7) + index * 2.4) * 0.04;
  const glow = ctx.createRadialGradient(x, y - 4, 4, x, y - 4, 40 * flicker);
  glow.addColorStop(0, hot ? 'rgba(255,140,50,0.5)' : 'rgba(61,255,200,0.24)');
  glow.addColorStop(0.55, hot ? 'rgba(255,59,31,0.22)' : 'rgba(18,140,110,0.11)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y - 4, 40 * flicker, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  if (img && img.complete && img.naturalWidth > 0) {
    // ~65% of the v12 visual size: bumpers, not billboards.
    const size = (hot ? 100 : 94) * (1 + flash * 0.09); // v21: taller skull, hero size
    // v18 housing: the skull is mounted in a cast bronze bumper ring —
    // contact shadow, bevelled metal base with rivets, dark socket disc —
    // so it reads as physical table furniture, not a pasted sticker.
    const ringR = size * 0.42;
    ctx.save();
    // Contact shadow thrown down-right, away from the backglass light.
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.beginPath();
    ctx.ellipse(x + 7, y + size * 0.3, ringR * 0.98, ringR * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(x + 12, y + size * 0.36, ringR * 1.05, ringR * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    // Bronze base: lit from the upper left, falling to near-black below.
    const bronze = ctx.createRadialGradient(
      x - ringR * 0.45, y - ringR * 0.55, ringR * 0.15,
      x, y, ringR * 1.12);
    bronze.addColorStop(0, hot ? '#e8a34e' : '#c98a3b');
    bronze.addColorStop(0.45, '#8a5a24');
    bronze.addColorStop(0.8, '#4a2c10');
    bronze.addColorStop(1, '#241204');
    ctx.beginPath();
    ctx.arc(x, y, ringR, 0, Math.PI * 2);
    ctx.fillStyle = bronze;
    ctx.fill();
    // Bevel: bright arc where the rim catches light (upper left), dark
    // arc where it rolls away (lower right).
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = 'rgba(255,214,150,0.85)';
    ctx.beginPath();
    ctx.arc(x, y, ringR - 1.6, Math.PI * 0.95, Math.PI * 1.72);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(10,4,2,0.8)';
    ctx.beginPath();
    ctx.arc(x, y, ringR - 1.6, Math.PI * 0.05, Math.PI * 0.72);
    ctx.stroke();
    // Inner socket: dark disc the skull rises out of, ember/ghost lit.
    const socket = ctx.createRadialGradient(x, y - 4, 2, x, y, ringR * 0.84);
    socket.addColorStop(0, hot ? 'rgba(120,34,12,0.95)' : 'rgba(14,44,38,0.95)');
    socket.addColorStop(0.7, 'rgba(16,8,10,0.97)');
    socket.addColorStop(1, 'rgba(6,3,5,1)');
    ctx.beginPath();
    ctx.arc(x, y, ringR * 0.84, 0, Math.PI * 2);
    ctx.fillStyle = socket;
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = 'rgba(0,0,0,0.65)';
    ctx.stroke();
    // Rivets around the ring, each catching a pinpoint of light.
    for (let r = 0; r < 6; r += 1) {
      const a = (r / 6) * Math.PI * 2 + index * 0.5;
      const rx = x + Math.cos(a) * ringR * 0.92;
      const ry = y + Math.sin(a) * ringR * 0.92;
      ctx.beginPath();
      ctx.arc(rx, ry, 2.3, 0, Math.PI * 2);
      ctx.fillStyle = '#2c1808';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(rx - 0.8, ry - 0.8, 1, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,224,170,0.9)';
      ctx.fill();
    }
    ctx.restore();
    ctx.save();
    ctx.translate(x, y - 10);
    ctx.rotate([-0.05, 0.015, 0.06][index % 3]);
    if (index === 1) ctx.scale(-1, 1); // mirrored middle skull
    // Graded to the table's pulled-back palette, seated in the ring.
    ctx.filter = 'saturate(1.05) contrast(1.05) brightness(1.14)'; // v21: sprite is dark, lift it
    ctx.drawImage(img, -size / 2, -size / 2, size, size);
    ctx.filter = 'none';
    // Specular sheen on the cranium, upper left — same light as the ring.
    ctx.globalCompositeOperation = 'lighter';
    const sheen = ctx.createRadialGradient(
      -size * 0.16, -size * 0.3, 1, -size * 0.16, -size * 0.3, size * 0.3);
    sheen.addColorStop(0, 'rgba(255,240,214,0.12)'); // v21: specular baked into sprite
    sheen.addColorStop(1, 'rgba(255,240,214,0)');
    ctx.fillStyle = sheen;
    ctx.beginPath();
    ctx.arc(-size * 0.16, -size * 0.3, size * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    {
      // Eye-socket ghost flame, always smouldering (green cold, ember
      // hot), flaring on hits — the sockets glow from inside the bone.
      const flare = (hot ? 0.42 : 0.26) + flash * 0.7; // v21: flame baked in sprite, glow is accent only
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const eyes = SKULL_EYES;
      for (const side of [-1, 1]) {
        const ex = x + side * size * eyes.dx * (index === 1 ? -1 : 1);
        const ey = y - 10 + size * eyes.dy;
        const eg = ctx.createRadialGradient(ex, ey, 0, ex, ey, 6.5 + flash * 6);
        if (hot || flash > 0.04) {
          eg.addColorStop(0, `rgba(255,220,170,${Math.min(1, flare)})`);
          eg.addColorStop(0.4, `rgba(255,120,40,${flare * 0.55})`);
          eg.addColorStop(1, 'rgba(255,59,31,0)');
        } else {
          eg.addColorStop(0, `rgba(190,255,230,${flare})`);
          eg.addColorStop(0.4, `rgba(61,255,200,${flare * 0.5})`);
          eg.addColorStop(1, 'rgba(61,255,200,0)');
        }
        ctx.fillStyle = eg;
        ctx.beginPath();
        ctx.arc(ex, ey, 6.5 + flash * 6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }
  if (flash > 0.05) {
    ctx.beginPath();
    ctx.arc(x, y, 32 + (1 - flash) * 20, 0, Math.PI * 2);
    ctx.lineWidth = 3;
    ctx.strokeStyle = `rgba(255,240,220,${flash * 0.8})`;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, 28 + (1 - flash) * 26, 0, Math.PI * 2);
    ctx.lineWidth = 2;
    ctx.strokeStyle = auraCol;
    ctx.globalAlpha = flash * 0.6;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  if (countered) ctx.restore();
}
