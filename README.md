# Skyward Atlas II — 9 modes · 18 campaign missions · 8 biomes · 7 aircraft · 24 achievements

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/AstraNex325/skyward-atlas-flight-game-v2/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/AstraNex325/skyward-atlas-flight-game-v2/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

Skyward Atlas II is a complete flight game in one static page: **9 modes**,
**18 campaign missions** with 3-star grading and unlock progression,
**8 biomes**, **7 aircraft** with distinct handling and liveries, and
**24 achievements** with lifetime stats saved in the browser. Chase and
cockpit cameras fly over recognisable terrain — canyon gorges, a neon
harbor city, storm isles, an aurora fjord, volcanic isles — with
instruments lit, a compass tape with objective bug, speed and altitude
tapes, a minimap, and altitude, speed and heading always on the HUD.
Every flight starts airborne, aimed at its first objective. No build step,
no network, no external assets: open `game/index.html` in desktop Chrome
and fly.

![Carrier Ops at sunset](screenshots/1-carrier-ops.jpg)
![Night Courier over Neon Harbor City](screenshots/2-night-courier.jpg)
![Ring Race in Ember Canyon](screenshots/3-ring-race.jpg)
![Storm Run cockpit](screenshots/4-storm-cockpit.jpg)

## Modes (9)

| Mode | Objective | Sky / aircraft |
| --- | --- | --- |
| Campaign | 18 missions, 3-star grading, unlock progression | all 8 biomes |
| Ring Race | 12 rings, centre hits build combo | Ember Canyon · Vandal Sport Jet |
| Landing Challenge | touchdown scored /1000 with grade + notes | Emerald Coast · Kestrel Trainer |
| Night Courier | 6 rooftop cargo drops, wind bends the fall | Neon Harbor City · Nightjar Courier |
| Storm Run | 8 beacon gates in rain, lightning, crosswind | Storm Isles · Mule Cargo Twin |
| Carrier Ops | trap the wire on a moving carrier at sunset, meatball glide slope | open ocean · Vandal Sport Jet |
| Rescue Hoist | 5 slow low-pass winch pickups | Aurora Fjord · Pelican Seaplane |
| Airshow Slalom | 10 low gates, smoke trail, crowd line | Desert Dunes · Firefly Biplane |
| Free Flight | 14 sky orbs, no fail state, any biome | your pick · Albatross Motor Glider |

The campaign tours every biome and aircraft: rings, landings, rooftop
cargo, storm gates, fjord rescues, a caldera sprint, and a carrier finale
where wire 3 is the grade.

## Biomes (8)

Emerald Coast (lighthouse, shoreline), Alpine Peaks (snowline ridges),
Ember Canyon (winding gorge, mesa steps), Neon Harbor City (lit towers,
rooftop pads, moon), Storm Isles (rain, lightning, squall cloud),
Aurora Fjord (aurora ribbons, snow, steep walls), Desert Dunes (dunes,
mesas, oasis palms), Volcanic Isles (lava cone, caldera, ash dusk).
Each biome has its own sky, light, terrain heightfield, palette,
landmarks and weather.

## Aircraft (7)

Kestrel Trainer (forgiving prop), Vandal Sport Jet (fast, slippery),
Albatross Motor Glider (long wing, sips fuel), Mule Cargo Twin (twin
props, tough hull), Nightjar Courier (quiet, lit, precise),
Pelican Seaplane (twin floats, water landings), Firefly Biplane
(double wing, smoke, turns on a coin). Cruise and stall speeds, climb
power, agility, drag, fuel burn and hull all differ and feed the flight
model directly.

## Flight model and HUD

Throttle, drag, flaps, gear and brake; climbing bleeds speed, diving
gains it; stall warning with nose drop; bank and G load; fuel burn and
dead-stick gliding; hull damage; wind and turbulence. Scoring covers
ring centre/rim/miss, landing sink/centreline/speed/zone, cargo drop
accuracy, rescue hoist windows, and carrier wires 1–4 with bolter
go-arounds. The HUD shows an objective banner with live progress
(RING 4/12, RESCUE 2/5, TRAP WIRE 3), compass tape with objective bug,
speed/altitude tapes, lit cockpit gauges, minimap, objective marker with
distance, score and combo, fuel/hull/throttle bars, gear/flap/brake
chips, stall and pull-up warnings, wind readout, and the carrier
meatball. Procedural WebAudio provides engine, wind, chimes and thunder.

## Controls

| Keys | Action |
| --- | --- |
| Arrow keys / WASD | bank, turn, pitch (down = climb, flight-stick style) |
| Shift / Ctrl | throttle up / down |
| G / F / B | landing gear / flaps / brake |
| Space | drop cargo · hoist check · smoke toggle |
| C | chase / cockpit camera |
| R / P / H / M | restart / pause / help / mute |
| Mouse drag | optional steering |

## Run it

```sh
node serve.ts          # serves game/ on http://localhost:8080
```

Or open `game/index.html` through any static file server. Progress
(campaign stars, achievements, lifetime stats) persists in
`localStorage`.

## Layout

- `game/index.html` — page shell, menu, briefing/results/help panels
- `game/src/data.js` — 8 biomes, 7 aircraft, 9 modes, 18 missions, 24 achievements
- `game/src/sim.js` — pure simulation: heightfields, flight model, scoring, courses
- `game/src/render.js` — software 3D renderer, terrain, carrier, aircraft models, HUD
- `game/src/main.js` — game shell, mode logic, persistence, screenshot staging
- `game/src/audio.js` — procedural WebAudio engine/wind/chimes/thunder
- `main.ts`, `vendor/makefun-game.ts` — make.fun entry point and vendored dossier builder
- `screenshots/` — four real in-game renders (carrier, night courier, ring race, storm cockpit)

Screenshot scenes are staged deterministically with `?shot=carrier`,
`?shot=night`, `?shot=canyon` and `?shot=storm` (see `shots.json`);
they are honest renders of the shipped game, mid-action with the HUD lit.

## License

MIT — see [LICENSE](LICENSE).
