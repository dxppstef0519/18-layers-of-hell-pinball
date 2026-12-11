[![make.fun competition](https://make.fun/badge/best-pinball-game-20261208-1600.svg)](https://make.fun/bounty/best-pinball-game-20261208-1600)
[![rank](https://make.fun/badge/best-pinball-game-20261208-1600/dxppstef0519/18-layers-of-hell-pinball/rank.svg)](https://make.fun/bounty/best-pinball-game-20261208-1600)
[![reward](https://make.fun/badge/best-pinball-game-20261208-1600/dxppstef0519/18-layers-of-hell-pinball/reward.svg)](https://make.fun/bounty/best-pinball-game-20261208-1600)

# 18 Layers of Hell: Yama Meets Satan — 3 Ghost-Flame Bumpers, S-A-T-A-N Lanes, Meng Po Soup Drops, Soul-Lock Multiball & a 30-Second Judgment Wizard Mode

East meets West in the underworld: Chinese folklore's eighteen layers of hell,
ruled from Yama's Court, collide with Satan himself. Plunge through the Ghost
Gate （鬼门关）, sink layer by layer through four realms — Ghost Gate x1, Yellow
Springs Road （黄泉路） x2, Naihe Bridge （奈何桥） x3, the 18th Layer （十八层地狱）
x5 — with every one of the eighteen layers named on the dot-matrix display as
you fall into it （拔舌地狱 tongue-ripping, 油锅地狱 boiling oil, 刀锯地狱
sawing…). Spell S-A-T-A-N to unleash Satan's Wrath, seal the Book of Life &
Death twice to summon Ox-Head & Horse-Face （牛头马面）, knock back Meng Po's
soup bowls to open the soul lock, and erupt the hellgate into 3-ball
multiball — spell S-A-T-A-N during the eruption and Black & White
Impermanence （黑白无常） take their posts at the table sides, tolling every
switch for 20 seconds. Survive the eruption and Yama's Judgment begins: a
30-second wizard mode with doubled jackpots; the second Judgment of a game
escalates to the Ten Courts （十殿阎罗） finale, where all ten kings sit for
45 seconds of tripled jackpots.

A complete, original pinball table in dependency-free HTML5 canvas +
JavaScript. The table furniture is drawn in code (a 鬼门关
hell-gate arch with hanging lanterns, ledger books stamped with the judge's
seal, pentagram inlays) over original painted art embedded as static
assets: a different backdrop for each realm — the Ghost Gate under a blood
moon, the spider-lily Yellow Springs road, the lantern-lit Naihe Bridge
over black water,
the knife-mountain 18th Layer — crossfading as you sink, painted
ghost-spirit skull bumpers haunting the field, a gate plaque that renames itself for the realm you have sunk into, and boss portraits — dark-anime Ox-Head, Horse-Face, Black & White
Impermanence, Meng Po and Satan looming one at a time from the table
margin, pressing closer the deeper you sink, Yama himself taking the table
for the Judgment wizard mode, and a gothic-engraving Yama glaring over
the game-over verdict card, seal stamped. Brush display lettering in the
Demon Slayer title-card manner — one bone ink per word, dry-brush edges,
taper tails like blade tips, a single blood-red accent character （狱， and
HELL in the English title) and a brushed red slash or ensō ring behind the
hero words, restraint everywhere else — over a crisp supersampled
dot-matrix display. English carries the information and the styling:
gothic brush realm names head the descent gauge (Chinese brush names
beneath as accent), feature headers, shot labels and verdict stats
are all display-lettered, with Chinese as flavour throughout. Every sound is synthesized with WebAudio (temple
gongs, ghost wails, soul-bells, minor-key arpeggios). No libraries.

## On the table

- 3 ghost-spirit skull （鬼火骷髅） pop bumpers — aged bone, glowing pupils,
  one rotating hot skull that burns ember-red (1,000 / 3,000 lit)
- S-A-T-A-N rollover lanes with flipper lane-change; spelling SATAN starts the
  Satan's Wrath hurry-up (500,000 counting down), lights Meng Po's kickback
  and lights the soul lock
- Skill-shot plunge into the lit lane (100,000)
- Yellow Springs ramp （黄泉路） and Naihe Bridge orbit （奈何桥） with spinner,
  chained by a shared combo multiplier (up to x5)
- 4 Meng Po soup （孟婆汤） drop targets guarding the court; clearing the bank
  pays 50,000 and lights the lock
- 3 Book of Life & Death （生死簿） standup ledgers; sealing the set pays 30,000
- OX-HEAD & HORSE-FACE （牛头马面） mini-mode: seal the ledger twice on one ball
  and hell's wardens collect for 25 seconds — bumpers and ledger targets x10
- Soul lock x3 in Yama's Court （阎王殿） starts HELLGATE ERUPTION 3-ball
  multiball: ramp jackpot 250,000 x realm, court super jackpot 500,000 x realm;
  the 鬼门关 doors swing open and the soul lanterns flare as it erupts
- YAMA'S JUDGMENT wizard mode: when multiball ends, 30 seconds of doubled
  jackpots alternating between ramp and court
- BLACK & WHITE IMPERMANENCE （黑白无常） mini-mode: spell S-A-T-A-N during
  multiball and the soul-collectors take the table side in turn for
  20 seconds — every switch pays a flat 5,000 soul toll on top of its value
- TEN COURTS （十殿阎罗） finale: the second Judgment of a game escalates to
  45 seconds of tripled jackpots
- Descent gauge tracking all 18 layers across the 4 realms, each layer named
  in Chinese and English on the DMD as you sink; bonus multiplier x1/x2/x3/x5,
  extra ball at 4,000,000, 15-second soul-return （还魂） ball save
- Painted realm backdrops, one place per realm, crossfading on descent and
  graded darker/redder the deeper you sink; the gate plaque renames itself
  for the current realm （鬼门关 → 黄泉路 → 奈何桥 → 十八层地狱）, and the
  descent gauge is a brush-lettered map of hell — realm-coloured bars,
  multiplier seal stamps, the current realm burning blood-red
- Painted boss portraits, exactly one on screen at a time, tied to realm
  and mode: Ox-Head at the Ghost Gate, White Impermanence on the Yellow
  Springs road, Meng Po at Naihe Bridge, Satan in the 18th layer;
  Horse-Face, Black Impermanence, Satan and Yama swap in for their modes,
  fading through darkness so the table never crowds
- Nudge with tilt warnings, bonus count-up, persistent local high scores,
  attract mode with a rules cycle on the dot-matrix display

## Controls

- Z / A / Left arrow: left flipper; / / L / Right arrow: right flipper
- Hold Space (or Down), release: plunge
- , and . or Shift: nudge
- Mouse: press the left or right side of the table to flip, hold low to plunge
- P pause, M mute

## Run it

```
node serve.ts
```

then open http://localhost:8080 in desktop Chrome. The game is static files
under `game/` with no build step and no network requests; any static HTTP
server works.

## Source layout

- `game/src/config.js` — screen/table geometry, physics constants, score table, hell realms and layers
- `game/src/table.js` — playfield geometry: walls, lanes, ramp and wireform paths, sensors
- `game/src/physics.js` — ball, segment/circle/flipper collision, substepped physics
- `game/src/rules.js` — descent through the 18 layers, S-A-T-A-N spelling, soul lock,
  Hellgate Eruption multiball, Yama's Judgment / Ten Courts wizard modes, mini-modes
- `game/src/render.js` — painted cabinet, hell-gate playfield art, DMD, layer gauge, lamps, overlays
- `game/src/boss-art.js` — embedded boss portraits: preload, single-boss selection by realm/mode, sequential fades, engraving verdict Yama
- `game/src/realm-art.js` — painted realm backdrops with crossfade presenter, painted skull bumpers (cold ghost-green / hot ember)
- `game/assets/` — original paintings: boss portraits, realm backdrops, skull bumpers (WebP, alpha edge-fades baked in)
- `game/src/audio.js` — WebAudio synthesized sound effects
- `game/src/input.js` — keyboard and mouse controls
- `game/src/shots.js` — deterministic screenshot scenes (`?shot=cover|play|multiball|gameover&seed=7`)
- `game/src/main.js` — boot, main loop, high-score storage
- `main.ts` — hand-in program; `serve.ts` — local static server
