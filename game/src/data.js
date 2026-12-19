// Skyward Atlas II — data tables: 8 biomes, 7 aircraft, 9 modes, 18 campaign
// missions, 24 achievements. Every count shown in the menu, README and title
// is read from these tables, so the numbers always match the shipped game.

export const GAME_TITLE = 'Skyward Atlas II';
export const GAME_TAGLINE = '9 modes · 18 campaign missions · 8 biomes · 7 aircraft · 24 achievements';

// ---------------------------------------------------------------- biomes
// Each biome drives sky/light palette, terrain heightfield shape, water,
// vegetation, landmarks and weather defaults in the renderer and simulator.
export const BIOMES = [
  { id: 'coast', name: 'Emerald Coast', water: 0, relief: 26, base: 6, rough: 0.55,
    skyTop: '#2e7fd9', skyMid: '#7ec3ee', horizon: '#dff3e8', fog: '#cfe9dd', sun: '#fff3c4',
    sunAz: 0.7, sunEl: 0.85, ambient: 0.62, time: 'day',
    ground: ['#3f9e57', '#57b96a', '#2f7d46', '#8fd07a'], sand: '#ecd9a0', rock: '#7d8a7a', snow: '#ffffff',
    trees: 0.75, buildings: 0.08, landmark: 'lighthouse', cloud: 0.35 },
  { id: 'alpine', name: 'Alpine Peaks', water: -40, relief: 210, base: 55, rough: 1.0,
    skyTop: '#274f9e', skyMid: '#6fa8dc', horizon: '#e8f2fb', fog: '#d7e6f5', sun: '#ffffff',
    sunAz: -0.9, sunEl: 0.6, ambient: 0.58, time: 'day',
    ground: ['#5d7d5a', '#47624e', '#7c8a7c', '#a9b6ad'], sand: '#cbb98f', rock: '#6d7278', snow: '#ffffff',
    trees: 0.5, buildings: 0.02, landmark: 'summit cross', cloud: 0.45 },
  { id: 'canyon', name: 'Ember Canyon', water: -30, relief: 95, base: 30, rough: 0.8,
    skyTop: '#3a6bc0', skyMid: '#e8a56b', horizon: '#ffd9a8', fog: '#f2c491', sun: '#ffe9b0',
    sunAz: 2.4, sunEl: 0.38, ambient: 0.55, time: 'golden',
    ground: ['#c96f3b', '#b4552c', '#e08b4e', '#8f3f24'], sand: '#eec27f', rock: '#7a3b26', snow: '#f7e3c0',
    trees: 0.06, buildings: 0.0, landmark: 'stone arch', cloud: 0.15 },
  { id: 'harbor', name: 'Neon Harbor City', water: 0, relief: 10, base: 4, rough: 0.3,
    skyTop: '#060b26', skyMid: '#14224d', horizon: '#3b2d5e', fog: '#1b2547', sun: '#dfe9ff',
    sunAz: 0.45, sunEl: 0.62, ambient: 0.38, time: 'night',
    ground: ['#2c3850', '#232f47', '#36445f', '#1e2940'], sand: '#3a4157', rock: '#2a3049', snow: '#8fa3c8',
    trees: 0.05, buildings: 1.0, landmark: 'harbor tower', cloud: 0.2 },
  { id: 'storm', name: 'Storm Isles', water: 0, relief: 55, base: 4, rough: 0.85,
    skyTop: '#26313f', skyMid: '#46586a', horizon: '#7d8fa3', fog: '#5d7085', sun: '#cdd8e4',
    sunAz: 1.8, sunEl: 0.45, ambient: 0.42, time: 'storm',
    ground: ['#3d5c4a', '#2f4a3c', '#55755f', '#24382e'], sand: '#9aa78d', rock: '#4c565e', snow: '#dbe4ea',
    trees: 0.45, buildings: 0.05, landmark: 'storm lighthouse', cloud: 0.95 },
  { id: 'aurora', name: 'Aurora Fjord', water: 0, relief: 150, base: 18, rough: 0.9,
    skyTop: '#04101f', skyMid: '#0b2a33', horizon: '#1d4a44', fog: '#123540', sun: '#e8f4ff',
    sunAz: 2.9, sunEl: 0.55, ambient: 0.36, time: 'night',
    ground: ['#2c4a44', '#1f3833', '#3f635a', '#16281f'], sand: '#5d7268', rock: '#3c4a52', snow: '#eaf6ff',
    trees: 0.55, buildings: 0.03, landmark: 'fjord cabin lights', cloud: 0.25 },
  { id: 'desert', name: 'Desert Dunes', water: -25, relief: 60, base: 22, rough: 0.65,
    skyTop: '#2f7fd0', skyMid: '#9fd0ee', horizon: '#ffe9bd', fog: '#f4dcae', sun: '#fff6cf',
    sunAz: 0.2, sunEl: 1.0, ambient: 0.66, time: 'day',
    ground: ['#e5b96a', '#d9a84f', '#f0cd87', '#c4913e'], sand: '#f6dd9e', rock: '#a9703c', snow: '#fff3d0',
    trees: 0.08, buildings: 0.02, landmark: 'oasis palms', cloud: 0.08 },
  { id: 'volcano', name: 'Volcanic Isles', water: 0, relief: 130, base: 6, rough: 0.95,
    skyTop: '#2b2033', skyMid: '#6e3b3a', horizon: '#e07a3e', fog: '#7a4a3d', sun: '#ffb37a',
    sunAz: -2.6, sunEl: 0.3, ambient: 0.44, time: 'dusk',
    ground: ['#3a3230', '#2c2624', '#4d4038', '#1f1a18'], sand: '#6e5a48', rock: '#241f1e', snow: '#ffb37a',
    trees: 0.12, buildings: 0.0, landmark: 'lava cone', cloud: 0.5 },
];
export const biomeById = (id) => BIOMES.find((b) => b.id === id) || BIOMES[0];

// ---------------------------------------------------------------- aircraft
// Handling numbers feed the flight model directly: cruise/stall speeds,
// climb power, turn agility, drag, fuel burn and hull strength all differ.
export const AIRCRAFT = [
  { id: 'trainer', name: 'Kestrel Trainer', kind: 'trainer prop', cruise: 62, stall: 24, vmax: 95,
    power: 1.0, agility: 1.0, drag: 1.0, fuel: 100, burn: 0.55, hull: 100, gear: true, floats: false, biplane: false, smoke: false,
    body: '#e8eef4', accent: '#d63a2f', wing: '#f4f7fa', blurb: 'Forgiving prop trainer. Gentle stall, honest controls.' },
  { id: 'sportjet', name: 'Vandal Sport Jet', kind: 'sport jet', cruise: 118, stall: 44, vmax: 175,
    power: 1.9, agility: 1.25, drag: 0.62, fuel: 130, burn: 1.25, hull: 85, gear: true, floats: false, biplane: false, smoke: true,
    body: '#1d2733', accent: '#ffb020', wing: '#2b3947', blurb: 'Fast, slippery, thirsty. Built for ring races.' },
  { id: 'glider', name: 'Albatross Motor Glider', kind: 'motor glider', cruise: 48, stall: 17, vmax: 78,
    power: 0.62, agility: 0.8, drag: 0.45, fuel: 70, burn: 0.28, hull: 80, gear: true, floats: false, biplane: false, smoke: false,
    body: '#f2f6fb', accent: '#2e7fd9', wing: '#ffffff', blurb: 'Long wings, tiny engine. Sips fuel, glides forever.' },
  { id: 'cargo', name: 'Mule Cargo Twin', kind: 'cargo twin', cruise: 74, stall: 32, vmax: 110,
    power: 1.25, agility: 0.68, drag: 1.15, fuel: 180, burn: 0.9, hull: 150, gear: true, floats: false, biplane: false, smoke: false,
    body: '#5d6d5a', accent: '#e8c832', wing: '#4c5a4a', blurb: 'Twin props, big bay, tough hull. Hauls anything.' },
  { id: 'courier', name: 'Nightjar Courier', kind: 'night courier', cruise: 88, stall: 30, vmax: 132,
    power: 1.35, agility: 1.1, drag: 0.8, fuel: 120, burn: 0.8, hull: 95, gear: true, floats: false, biplane: false, smoke: false,
    body: '#232946', accent: '#37e0c8', wing: '#2e3560', blurb: 'Quiet, lit, precise. Rooftop drops are its trade.' },
  { id: 'seaplane', name: 'Pelican Seaplane', kind: 'seaplane', cruise: 58, stall: 25, vmax: 92,
    power: 1.05, agility: 0.85, drag: 1.05, fuel: 110, burn: 0.65, hull: 120, gear: false, floats: true, biplane: false, smoke: false,
    body: '#f4ead2', accent: '#1f8a70', wing: '#e9dcbc', blurb: 'Twin floats. Water landings and island hops.' },
  { id: 'biplane', name: 'Firefly Biplane', kind: 'aerobatic biplane', cruise: 56, stall: 21, vmax: 96,
    power: 1.15, agility: 1.55, drag: 1.1, fuel: 80, burn: 0.7, hull: 90, gear: true, floats: false, biplane: true, smoke: true,
    body: '#b81f2d', accent: '#ffd23e', wing: '#d63a2f', blurb: 'Double wings, smoke on tap. Turns on a coin.' },
];
export const aircraftById = (id) => AIRCRAFT.find((a) => a.id === id) || AIRCRAFT[0];

// ---------------------------------------------------------------- modes
export const MODES = [
  { id: 'campaign', name: 'Campaign', icon: '★', biome: 'coast', aircraft: 'trainer',
    goal: '18 missions · 3-star grading · unlock progression',
    desc: 'A tour of all 8 biomes: rings, landings, cargo, rescue and a carrier finale.' },
  { id: 'rings', name: 'Ring Race', icon: '◎', biome: 'canyon', aircraft: 'sportjet',
    goal: '12 rings · centre hits build combo',
    desc: 'Thread the Ember Canyon course against the clock. Rim hits break your combo.' },
  { id: 'landing', name: 'Landing Challenge', icon: '▬', biome: 'coast', aircraft: 'trainer',
    goal: 'Touchdown scored /1000 with grade + notes',
    desc: 'One approach, one flare, one verdict: sink, centreline, speed and zone.' },
  { id: 'courier', name: 'Night Courier', icon: '☾', biome: 'harbor', aircraft: 'courier',
    goal: '6 rooftop cargo drops over Neon Harbor City',
    desc: 'Drop crates onto lit rooftop pads. Wind and altitude bend the fall.' },
  { id: 'storm', name: 'Storm Run', icon: 'ϟ', biome: 'storm', aircraft: 'cargo',
    goal: '8 beacon gates in rain, lightning, crosswind',
    desc: 'Punch through the Storm Isles squall line and reach the far beacon.' },
  { id: 'carrier', name: 'Carrier Ops', icon: '⚓', biome: 'coast', aircraft: 'sportjet',
    goal: 'Trap the wire on a moving carrier at sunset',
    desc: 'Ocean approach, meatball glide slope, arrestor wires 1-4. Bolter if you miss.' },
  { id: 'rescue', name: 'Rescue Hoist', icon: '✚', biome: 'aurora', aircraft: 'seaplane',
    goal: '5 hoist pickups in the Aurora Fjord',
    desc: 'Slow low passes over stranded crews. Winch them up one by one.' },
  { id: 'airshow', name: 'Airshow Slalom', icon: '✈', biome: 'desert', aircraft: 'biplane',
    goal: '10 low gates · smoke trail · crowd line',
    desc: 'Knife through the slalom in front of the crowd. Smoke on, style counts.' },
  { id: 'free', name: 'Free Flight', icon: '∞', biome: 'coast', aircraft: 'glider',
    goal: '14 sky orbs · no fail state · pick any biome',
    desc: 'Wander any of the 8 biomes, gather orbs, land where you like.' },
];
export const modeById = (id) => MODES.find((m) => m.id === id) || MODES[0];

// ---------------------------------------------------------------- campaign
// kind: rings | landing | cargo | rescue | gates | carrier | orbs | slalom
export const MISSIONS = [
  { n: 1, name: 'First Circuit', biome: 'coast', aircraft: 'trainer', kind: 'rings', count: 6, par: 150, brief: 'Six rings over Emerald Coast. Learn the turn.' },
  { n: 2, name: 'Harbor Approach', biome: 'coast', aircraft: 'trainer', kind: 'landing', count: 1, par: 120, brief: 'Land on the coast strip. Gentle does it.' },
  { n: 3, name: 'Canyon Thread', biome: 'canyon', aircraft: 'trainer', kind: 'rings', count: 8, par: 170, brief: 'Eight rings down Ember Canyon.' },
  { n: 4, name: 'Dune Run', biome: 'desert', aircraft: 'biplane', kind: 'slalom', count: 8, par: 150, brief: 'Low gates over the dunes, smoke on.' },
  { n: 5, name: 'Night Delivery', biome: 'harbor', aircraft: 'courier', kind: 'cargo', count: 4, par: 240, brief: 'Four rooftop drops in Neon Harbor City.' },
  { n: 6, name: 'Alpine Crossing', biome: 'alpine', aircraft: 'glider', kind: 'gates', count: 7, par: 260, brief: 'Ride the ridge beacons over the peaks.' },
  { n: 7, name: 'Squall Line', biome: 'storm', aircraft: 'cargo', kind: 'gates', count: 8, par: 280, brief: 'Through the storm, beacon to beacon.' },
  { n: 8, name: 'Fjord Rescue', biome: 'aurora', aircraft: 'seaplane', kind: 'rescue', count: 3, par: 300, brief: 'Three crews waiting under the aurora.' },
  { n: 9, name: 'Ember Sprint', biome: 'canyon', aircraft: 'sportjet', kind: 'rings', count: 10, par: 150, brief: 'Ten rings, jet speed, no rim hits.' },
  { n: 10, name: 'City Lights', biome: 'harbor', aircraft: 'courier', kind: 'cargo', count: 6, par: 300, brief: 'Six pads, tighter rooftops, more wind.' },
  { n: 11, name: 'Volcano Survey', biome: 'volcano', aircraft: 'trainer', kind: 'orbs', count: 10, par: 260, brief: 'Chart the lava cone, orb by orb.' },
  { n: 12, name: 'Short Strip', biome: 'desert', aircraft: 'cargo', kind: 'landing', count: 1, par: 140, brief: 'Put the Mule on the desert strip.' },
  { n: 13, name: 'Storm Rescue', biome: 'storm', aircraft: 'seaplane', kind: 'rescue', count: 4, par: 340, brief: 'Hoist work in rain and crosswind.' },
  { n: 14, name: 'Peak Slalom', biome: 'alpine', aircraft: 'biplane', kind: 'slalom', count: 10, par: 190, brief: 'Ten gates between the summits.' },
  { n: 15, name: 'Aurora Courier', biome: 'aurora', aircraft: 'courier', kind: 'cargo', count: 5, par: 300, brief: 'Cabin drops along the fjord.' },
  { n: 16, name: 'Caldera Run', biome: 'volcano', aircraft: 'sportjet', kind: 'rings', count: 12, par: 180, brief: 'Twelve rings around the caldera.' },
  { n: 17, name: 'Grand Tour', biome: 'coast', aircraft: 'glider', kind: 'orbs', count: 14, par: 320, brief: 'Every orb on the coast, one quiet flight.' },
  { n: 18, name: 'Carrier Finale', biome: 'coast', aircraft: 'sportjet', kind: 'carrier', count: 1, par: 180, brief: 'Trap the wire at sunset. Wire 3 is the grade.' },
];

// ---------------------------------------------------------------- achievements
export const ACHIEVEMENTS = [
  { id: 'first-flight', name: 'First Flight', desc: 'Take off in any mode' },
  { id: 'ring-10', name: 'Ring Bearer', desc: 'Pass 10 rings in total' },
  { id: 'ring-100', name: 'Ring Master', desc: 'Pass 100 rings in total' },
  { id: 'centre-5', name: 'Dead Centre', desc: '5 centre ring hits in one run' },
  { id: 'combo-8', name: 'Combo ×8', desc: 'Reach an 8× combo' },
  { id: 'smooth-900', name: 'Butter', desc: 'Score 900+ on a landing' },
  { id: 'smooth-700', name: 'Greased It', desc: 'Score 700+ on a landing' },
  { id: 'cargo-6', name: 'Night Owl', desc: 'Deliver 6 cargo crates in total' },
  { id: 'cargo-bull', name: 'Bullseye Drop', desc: 'Land a crate within 8 m of pad centre' },
  { id: 'rescue-5', name: 'Guardian', desc: 'Rescue 5 crews in total' },
  { id: 'trap-3', name: 'OK 3-Wire', desc: 'Trap wire 3 on the carrier' },
  { id: 'trap-any', name: 'Tailhook Down', desc: 'Trap any carrier wire' },
  { id: 'bolter', name: 'Bolter!', desc: 'Touch the deck and go around' },
  { id: 'storm-clear', name: 'Storm Rider', desc: 'Finish a Storm Run' },
  { id: 'airshow-10', name: 'Show Stopper', desc: 'Clear all 10 airshow gates' },
  { id: 'orbs-14', name: 'Orb Collector', desc: 'Gather all 14 free-flight orbs' },
  { id: 'campaign-6', name: 'Tourist', desc: 'Complete 6 campaign missions' },
  { id: 'campaign-18', name: 'Atlas Complete', desc: 'Complete all 18 campaign missions' },
  { id: 'three-star', name: 'Three Stars', desc: 'Earn 3 stars on any mission' },
  { id: 'all-biomes', name: 'Eight Skies', desc: 'Fly in all 8 biomes' },
  { id: 'all-aircraft', name: 'Full Hangar', desc: 'Fly all 7 aircraft' },
  { id: 'stall-recover', name: 'Stall Tamer', desc: 'Recover from a stall warning' },
  { id: 'glide-home', name: 'Dead Stick', desc: 'Land with an empty fuel tank' },
  { id: 'endurance', name: 'Long Haul', desc: 'Fly 25 km in total' },
];

export const CONTROLS = [
  ['← → / A D', 'Bank and turn'], ['↑ ↓ / W S', 'Pitch (down = climb, flight-stick style)'],
  ['Shift / Ctrl', 'Throttle up / down'], ['G', 'Landing gear'], ['F', 'Flaps'],
  ['B', 'Wheel brake / air brake'], ['Space', 'Drop cargo · hoist · smoke burst'],
  ['C', 'Chase / cockpit camera'], ['R', 'Restart run'], ['P', 'Pause'],
  ['H', 'Help overlay'], ['M', 'Mute'], ['Mouse drag', 'Optional steering'],
];
