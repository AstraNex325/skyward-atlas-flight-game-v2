// Skyward Atlas II — game shell: menu (9 mode cards, 7 aircraft, 8 biome
// chips, 18 campaign missions, 24 achievements), flight loop, objective
// logic for every mode, persistence, achievements, screenshot staging.
import { BIOMES, AIRCRAFT, MODES, MISSIONS, ACHIEVEMENTS, CONTROLS, GAME_TAGLINE,
         biomeById, aircraftById, modeById } from './data.js';
import { clamp, lerp, wrapAngle, headingDeg, terrainHeight, groundAt, newFlight, stepFlight,
         scoreLanding, ringCrossing, stepCargo, cargoScore, rescueCheck, carrierTrap,
         glideSlopeError, buildCourse, missionStars, hash2 } from './sim.js';
import { Renderer } from './render.js';
import { GameAudio } from './audio.js';

const $ = (id) => document.getElementById(id);
const canvas = $('game-canvas');
const renderer = new Renderer(canvas);
const audio = new GameAudio();
const params = new URLSearchParams(location.search);

// ------------------------------------------------------------ persistence
const SAVE_KEY = 'skyward-atlas-2';
let save = { missions: {}, achievements: [], biomesFlown: [], aircraftFlown: [],
  stats: { flights: 0, rings: 0, centre: 0, cargo: 0, rescues: 0, landings: 0, distanceKm: 0, bestLanding: 0 } };
try {
  const raw = localStorage.getItem(SAVE_KEY);
  if (raw) save = { ...save, ...JSON.parse(raw) };
} catch (e) { /* private mode: play without saving */ }
function persist() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* ignore */ }
}
function unlockedMissions() {
  let n = 1;
  for (const m of MISSIONS) if (save.missions[m.n]) n = Math.max(n, m.n + 1);
  return Math.min(n, MISSIONS.length);
}
let toastTimer = 0;
function toast(text) {
  const el = $('toast');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3400);
}
function unlock(id) {
  if (save.achievements.includes(id)) return;
  save.achievements.push(id);
  persist();
  const ach = ACHIEVEMENTS.find((a) => a.id === id);
  if (ach && !G.shotMode) toast(`Achievement unlocked: ${ach.name}`);
  audio.fanfare();
}

// ------------------------------------------------------------ game state
const G = {
  screen: 'menu', biome: biomeById('coast'), aircraft: aircraftById('trainer'),
  plane: null, camera: 'chase', time: 0, elapsed: 0, score: 0, combo: 1, bestCombo: 1,
  objectives: [], objIndex: 0, kind: 'rings', modeName: 'Free Flight', modeId: 'free',
  banner: '', subBanner: '', message: '', messageUntil: 0, messageColor: '#ffd23e',
  particles: [], crates: [], smokeTrail: [], smokeColor: 'rgba(255,255,255,1)',
  carrier: null, showRunway: true, crowd: false, weather: {}, lightning: 0,
  objectivePos: null, meatball: null, pullUp: false, windLabel: '',
  windX: 0, windZ: 0, turbulence: 0, mission: null, finished: false,
  cratesLeft: 0, rescueProgress: 0, landed: null, bolterCount: 0, centreHits: 0,
  maxScore: 1000, par: 240, paused: false, shotMode: null, camBack: 27, camUp: 8.5, camYaw: 0,
};
let selectedAircraft = null;
let selectedBiome = 'coast';
const keys = {};
let mouseSteer = null;

function message(text, color = '#ffd23e', dur = 2.2) {
  G.message = text; G.messageColor = color; G.messageUntil = G.time + dur;
}

// ------------------------------------------------------------ menu build
function buildMenu() {
  $('menu-tagline').textContent = GAME_TAGLINE;
  const stars = Object.values(save.missions).reduce((a, b) => a + b, 0);
  $('statsbar').innerHTML = [
    `Campaign <b>${Object.keys(save.missions).length}/18</b> missions · <b>${stars}/54</b> stars`,
    `Achievements <b>${save.achievements.length}/24</b>`,
    `Flights <b>${save.stats.flights}</b>`,
    `Distance <b>${save.stats.distanceKm.toFixed(0)} km</b>`,
    `Best landing <b>${save.stats.bestLanding}/1000</b>`,
  ].map((s) => `<span class="stat-chip">${s}</span>`).join('');

  $('mode-cards').innerHTML = '';
  for (const mode of MODES) {
    const btn = document.createElement('button');
    btn.className = 'card';
    btn.dataset.mode = mode.id;
    btn.innerHTML = `<div class="icon">${mode.icon}</div><h3>${mode.name}</h3>
      <div class="goal">${mode.goal}</div><p>${mode.desc}</p>
      <div class="meta">${biomeById(mode.biome).name} · ${aircraftById(mode.aircraft).name}</div>`;
    btn.addEventListener('click', () => { audio.start(); audio.click(); launchMode(mode.id); });
    $('mode-cards').appendChild(btn);
  }
  $('aircraft-cards').innerHTML = '';
  for (const ac of AIRCRAFT) {
    const btn = document.createElement('button');
    btn.className = 'aircraft-card' + (selectedAircraft === ac.id ? ' selected' : '');
    btn.dataset.aircraft = ac.id;
    btn.innerHTML = `<div class="kind">${ac.kind}</div><h4><span class="swatch" style="background:${ac.body}"></span><span class="swatch" style="background:${ac.accent}"></span>${ac.name}</h4>
      <p>${ac.blurb}</p><p>Cruise ${Math.round(ac.cruise * 1.94)} kt · stall ${Math.round(ac.stall * 1.94)} kt · fuel ${ac.fuel}</p>`;
    btn.addEventListener('click', () => {
      selectedAircraft = selectedAircraft === ac.id ? null : ac.id;
      audio.start(); audio.click(); buildMenu();
      toast(selectedAircraft ? `${ac.name} selected for your next flight` : 'Aircraft back to mode default');
    });
    $('aircraft-cards').appendChild(btn);
  }
  $('biome-chips').innerHTML = '';
  for (const biome of BIOMES) {
    const btn = document.createElement('button');
    btn.className = 'chip' + (selectedBiome === biome.id ? ' selected' : '');
    btn.dataset.biome = biome.id;
    btn.textContent = biome.name;
    btn.addEventListener('click', () => {
      selectedBiome = biome.id;
      audio.start(); audio.click(); buildMenu();
      toast(`${biome.name} selected for Free Flight`);
    });
    $('biome-chips').appendChild(btn);
  }
  const unlocked = unlockedMissions();
  $('mission-list').innerHTML = '';
  for (const m of MISSIONS) {
    const btn = document.createElement('button');
    btn.className = 'mission';
    btn.dataset.mission = m.n;
    const earned = save.missions[m.n] || 0;
    btn.disabled = m.n > unlocked;
    btn.innerHTML = `<h4>${m.n}. ${m.name} <span class="stars">${'★'.repeat(earned)}${'☆'.repeat(3 - earned)}</span></h4>
      <p>${m.brief}</p>
      <div class="meta">${biomeById(m.biome).name} · ${aircraftById(m.aircraft).name} · par ${Math.floor(m.par / 60)}:${String(m.par % 60).padStart(2, '0')}${m.n > unlocked ? ' · locked' : ''}</div>`;
    btn.addEventListener('click', () => { audio.start(); audio.click(); launchMission(m.n); });
    $('mission-list').appendChild(btn);
  }
  $('ach-list').innerHTML = ACHIEVEMENTS.map((a) => {
    const got = save.achievements.includes(a.id);
    return `<div class="ach${got ? ' unlocked' : ''}"><b>${got ? '★' : '☆'} ${a.name}</b><span>${a.desc}</span></div>`;
  }).join('');
}

function showScreen(name) {
  G.screen = name;
  $('menu').classList.toggle('hidden', name !== 'menu');
  $('results').classList.toggle('hidden', name !== 'results');
  $('help').classList.toggle('hidden', name !== 'help');
  $('pause').classList.toggle('hidden', name !== 'pause');
  $('briefing').classList.add('hidden');
  if (name === 'menu') buildMenu();
}

// ------------------------------------------------------------ run setup
const MODE_SETUP = {
  rings: { kind: 'rings', count: 12 },
  landing: { kind: 'landing', count: 1 },
  courier: { kind: 'cargo', count: 6 },
  storm: { kind: 'gates', count: 8 },
  carrier: { kind: 'carrier', count: 1 },
  rescue: { kind: 'rescue', count: 5 },
  airshow: { kind: 'slalom', count: 10 },
  free: { kind: 'orbs', count: 14 },
};
function launchMode(modeId) {
  const mode = modeById(modeId);
  if (modeId === 'campaign') { launchMission(Math.min(unlockedMissions(), 18)); return; }
  const setup = MODE_SETUP[modeId];
  startRun({
    modeId, modeName: mode.name, kind: setup.kind, count: setup.count,
    biomeId: modeId === 'free' ? selectedBiome : mode.biome,
    aircraftId: selectedAircraft || mode.aircraft, mission: null,
    par: { rings: 170, landing: 150, courier: 300, storm: 280, carrier: 200, rescue: 340, airshow: 170, free: 420 }[modeId],
  });
}
function launchMission(n) {
  const m = MISSIONS.find((x) => x.n === n);
  if (!m) return;
  startRun({
    modeId: 'campaign', modeName: `Mission ${m.n}: ${m.name}`, kind: m.kind, count: m.count,
    biomeId: m.biome, aircraftId: selectedAircraft || m.aircraft, mission: m, par: m.par,
  });
}

function startRun({ modeId, modeName, kind, count, biomeId, aircraftId, mission, par }) {
  G.modeId = modeId; G.modeName = modeName; G.kind = kind; G.mission = mission; G.par = par;
  G.biome = biomeById(biomeId);
  G.aircraft = aircraftById(aircraftId);
  G.score = 0; G.combo = 1; G.bestCombo = 1; G.elapsed = 0; G.objIndex = 0;
  G.particles = []; G.crates = []; G.smokeTrail = []; G.finished = false;
  G.landed = null; G.bolterCount = 0; G.centreHits = 0; G.rescueProgress = 0;
  G.camera = 'chase'; G.camBack = 27; G.camUp = 8.5; G.camYaw = 0;
  G.carrier = null; G.crowd = kind === 'slalom';
  G.showRunway = !['carrier', 'cargo', 'rescue'].includes(kind);
  G.meatball = null; G.message = '';
  const ac = G.aircraft, biome = G.biome;

  // Weather + wind per biome/kind.
  G.weather = {}; G.turbulence = 0; G.windX = 0; G.windZ = 0;
  if (biome.id === 'storm') { G.weather = { rain: 1, wind: 1 }; G.windX = 11; G.windZ = 4; G.turbulence = 2.6; }
  else if (biome.id === 'harbor') { G.windX = 4.5; G.windZ = -2; }
  else if (biome.id === 'canyon' || biome.id === 'desert') { G.windX = 3; G.turbulence = 0.7; }
  else if (biome.id === 'aurora') { G.weather = { snow: 0.6 }; G.windX = -3.5; }
  else if (biome.id === 'volcano') { G.turbulence = 1.4; G.windZ = 3; }
  else if (biome.id === 'alpine') { G.turbulence = 1.1; G.windX = 5; }
  const windKt = Math.round(Math.hypot(G.windX, G.windZ) * 1.94);
  const windDir = windKt ? String(Math.round(headingDeg(Math.atan2(-G.windX, G.windZ)))).padStart(3, '0') : '---';
  G.windLabel = windKt ? `WIND ${windDir}° ${windKt} KT` : 'WIND CALM';

  // Objectives + start pose: airborne, aimed at the first objective.
  const seed = mission ? mission.n * 3 + 1 : count * 7 + kind.length;
  G.objectives = buildCourse(kind, count, biome, seed);
  if (kind === 'cargo') {
    for (const pad of G.objectives) {
      // Rooftop height: pads sit on towers in the city, cabins in the fjord.
      pad.y = groundAt(biome, pad.x, pad.z) + (biome.id === 'harbor' ? 62 + hash2(pad.x, pad.z, 8) * 58 : 9);
    }
    G.cratesLeft = count + 3;
  }
  let sx = 0, sy = 190, sz = 420, heading = 0, speed = ac.cruise;
  if (G.objectives.length) {
    const first = G.objectives[0];
    heading = Math.atan2(first.x - sx, -(first.z - sz));
    sy = Math.max(first.y + 26, groundAt(biome, sx, sz) + 120);
    if (kind === 'cargo' || kind === 'rescue') sy = first.y + 105;
  }
  if (kind === 'landing') {
    sx = 0; sz = 1520; sy = 185; heading = 0; speed = ac.cruise * 0.88;
    G.objectives = [{ x: 0, y: Math.max(biome.water + 3, 4), z: 182, radius: 30, done: false }];
  }
  if (kind === 'carrier') {
    G.carrier = { x: 0, z: -1250, heading: 0, speed: 13.5, length: 332, width: 76, deckY: 19 };
    G.showRunway = false;
    sx = 0; sz = G.carrier.z + 980; sy = G.carrier.deckY + 62; heading = 0; speed = 64;
    G.objectives = [{ x: 0, y: G.carrier.deckY, z: G.carrier.z - 31, radius: 20, done: false }];
  }
  if (kind === 'slalom') { sx = -640; sz = 60; sy = groundAt(biome, sx, sz) + 95; }
  G.plane = newFlight(ac, sx, sy, sz, heading);
  G.plane.speed = speed;
  G.plane.throttle = kind === 'carrier' || kind === 'landing' ? 0.58 : 0.74;
  if (kind === 'landing' || kind === 'carrier' || kind === 'rescue') {
    G.plane.gear = !!ac.gear; G.plane.flaps = 1;
  }
  G.maxScore = { rings: count * 430, gates: count * 430, slalom: count * 430, cargo: count * 500,
    rescue: count * 420, orbs: count * 150, landing: 1000, carrier: 1000 }[kind] || 1000;

  save.stats.flights++;
  if (!save.biomesFlown.includes(biome.id)) save.biomesFlown.push(biome.id);
  if (!save.aircraftFlown.includes(ac.id)) save.aircraftFlown.push(ac.id);
  persist();
  unlock('first-flight');
  if (save.biomesFlown.length >= 8) unlock('all-biomes');
  if (save.aircraftFlown.length >= 7) unlock('all-aircraft');
  updateBanner();
  showScreen('flight');
}
function doneCount() { return G.objectives.filter((o) => o.done).length; }
function updateBanner() {
  const total = G.objectives.length, done = doneCount();
  const labels = {
    rings: `RING ${Math.min(done + 1, total)}/${total}`,
    gates: `BEACON GATE ${Math.min(done + 1, total)}/${total}`,
    slalom: `SLALOM GATE ${Math.min(done + 1, total)}/${total}`,
    cargo: `CARGO DROP ${Math.min(done + 1, total)}/${total} · CRATES ${G.cratesLeft}`,
    rescue: `RESCUE ${done}/${total}`,
    orbs: `SKY ORBS ${done}/${total}`,
    landing: 'SCORED /1000',
    carrier: 'TRAP WIRE 3',
  };
  G.banner = `${G.modeName.split(':')[0].toUpperCase()} · ${labels[G.kind] || ''}`;
  G.subBanner = {
    rings: 'Centre hits build combo · rim hits break it',
    gates: G.biome.id === 'storm' ? 'Rain · lightning · crosswind — fly the beacons' : 'Follow the beacon gates',
    slalom: 'Low gates, smoke on — style counts',
    cargo: 'Space drops a crate · lead the pad, mind the wind',
    rescue: 'Slow low pass over the raft — hold inside the ring to hoist',
    orbs: 'No fail state — gather orbs, land where you like',
    landing: 'Gear down, flaps set — flare over the touchdown zone',
    carrier: 'Meatball centred = on glide slope · gear + flaps set',
  }[G.kind] || '';
  const next = G.objectives[G.objIndex];
  G.objectivePos = next && !next.done ? next : (G.objectives.find((o) => !o.done) || null);
}

// ------------------------------------------------------------ flight update
function spawnParticles(x, y, z, n, color, spread = 6, up = 4, size = 1.6, life = 1.1) {
  for (let i = 0; i < n; i++) {
    G.particles.push({
      x, y, z,
      vx: (Math.random() - 0.5) * spread, vy: Math.random() * up, vz: (Math.random() - 0.5) * spread,
      life: life * (0.6 + Math.random() * 0.7), maxLife: life, color, size: size * (0.7 + Math.random() * 0.8), alpha: 0.75,
    });
  }
}
function advanceObjective() {
  while (G.objIndex < G.objectives.length && G.objectives[G.objIndex].done) G.objIndex++;
  updateBanner();
  if (doneCount() >= G.objectives.length && G.objectives.length) finishRun(true);
}
function addScore(points) { G.score += points; }

function updateFlight(dt) {
  const plane = G.plane, ac = G.aircraft, biome = G.biome;
  G.elapsed += dt;
  const prev = { x: plane.x, y: plane.y, z: plane.z };
  const prevVspeed = plane.vspeed;
  const wasGround = plane.onGround;

  // Input: keyboard + optional mouse steering. Pitch is flight-stick style:
  // ArrowDown / S pulls back and climbs, ArrowUp / W pushes the nose down.
  let pitchIn = 0, rollIn = 0;
  if (keys.ArrowDown || keys.KeyS) pitchIn += 1;
  if (keys.ArrowUp || keys.KeyW) pitchIn -= 1;
  if (keys.ArrowLeft || keys.KeyA) rollIn -= 1;
  if (keys.ArrowRight || keys.KeyD) rollIn += 1;
  if (mouseSteer) { rollIn += mouseSteer.x; pitchIn += mouseSteer.y; }
  if (G.shotMode) { pitchIn = G.shotPitch ?? 0; rollIn = G.shotRoll ?? 0; }
  if (keys.ShiftLeft || keys.ShiftRight) plane.throttle = clamp(plane.throttle + dt * 0.55, 0, 1);
  if (keys.ControlLeft || keys.ControlRight) plane.throttle = clamp(plane.throttle - dt * 0.55, 0, 1);
  plane.brake = !!(keys.KeyB);

  // Carrier steams ahead; the objective rides wire 3.
  if (G.carrier) {
    G.carrier.x += Math.sin(G.carrier.heading) * G.carrier.speed * dt;
    G.carrier.z += -Math.cos(G.carrier.heading) * G.carrier.speed * dt;
    const wire3 = G.objectives[0];
    if (wire3) {
      wire3.x = G.carrier.x + Math.sin(G.carrier.heading) * -31;
      wire3.z = G.carrier.z - Math.cos(G.carrier.heading) * -31;
      wire3.y = G.carrier.deckY;
    }
    G.meatball = glideSlopeError(plane, G.carrier);
  }

  const groundY = G.carrier && overDeck(plane)
    ? G.carrier.deckY : groundAt(biome, plane.x, plane.z);
  stepFlight(plane, ac, { pitch: pitchIn, roll: clamp(rollIn, -1, 1) }, dt, {
    windX: G.windX, windZ: G.windZ, turbulence: G.turbulence, groundY, time: G.time,
  });
  if (plane.stallRecovered) unlock('stall-recover');
  if (plane.stalled && Math.floor(G.time * 3) !== Math.floor((G.time - dt) * 3)) audio.stallBuzzer();
  G.pullUp = !plane.onGround && plane.vspeed < -6 && (plane.y - groundY) < 65;
  save.stats.distanceKm += plane.speed * dt / 1000;
  if (save.stats.distanceKm >= 25) unlock('endurance');

  // Contrails / smoke trail.
  const wantSmoke = G.kind === 'slalom' || G.smokeOn || (ac.smoke && plane.speed > ac.cruise * 1.25);
  if (wantSmoke && !plane.onGround) {
    G.smokeTrail.push({ x: plane.x, y: plane.y - 0.5, z: plane.z });
    if (G.smokeTrail.length > 90) G.smokeTrail.shift();
    G.smokeColor = G.kind === 'slalom' ? 'rgba(255,90,90,1)' : 'rgba(255,255,255,1)';
  } else if (G.smokeTrail.length) G.smokeTrail.shift();
  if (plane.throttle > 0.9 && !plane.onGround && Math.random() < 0.5) {
    spawnParticles(plane.x, plane.y - 0.4, plane.z, 1, 'rgba(230,240,248,1)', 1.5, 0.4, 1.1, 0.8);
  }

  // Touchdown / impact handling.
  if (plane.onGround && !wasGround && prevVspeed < -1.2) onTouchdown(prevVspeed, groundY);
  if (plane.hull <= 0 && !G.finished) { crash(); return; }

  // Objective logic per kind.
  const obj = G.objectives[G.objIndex];
  if ((G.kind === 'rings' || G.kind === 'gates' || G.kind === 'slalom') && obj && !obj.done) {
    const hit = ringCrossing(prev, plane, obj);
    if (hit) {
      obj.done = true;
      if (hit.quality === 'centre') {
        G.centreHits++;
        G.combo = Math.min(12, G.combo + 1);
        G.bestCombo = Math.max(G.bestCombo, G.combo);
        const pts = 300 + G.combo * 25;
        addScore(pts);
        message(`CENTRE HIT +${pts} · COMBO ×${G.combo}`, '#3ddc84');
        audio.chime('centre');
        spawnParticles(obj.x, obj.y, obj.z, 26, '#ffd23e', 16, 7, 1.7, 1.2);
        save.stats.rings++; save.stats.centre++;
        if (G.centreHits >= 5) unlock('centre-5');
      } else if (hit.quality === 'rim') {
        addScore(150);
        G.combo = 1;
        message('RIM HIT +150 · COMBO LOST', '#ffb020');
        audio.chime('rim');
        spawnParticles(obj.x, obj.y, obj.z, 14, '#7df0ff', 12, 5, 1.5, 1);
        save.stats.rings++;
      } else {
        G.combo = 1;
        message('MISSED THE RING', '#ff8a7a');
        audio.chime('miss');
      }
      if (save.stats.rings >= 10) unlock('ring-10');
      if (save.stats.rings >= 100) unlock('ring-100');
      if (G.bestCombo >= 8) unlock('combo-8');
      if (G.kind === 'slalom' && doneCount() >= G.objectives.length) unlock('airshow-10');
      persist();
      advanceObjective();
    }
  }
  if (G.kind === 'orbs') {
    for (const orb of G.objectives) {
      if (!orb.done && Math.hypot(plane.x - orb.x, plane.y - orb.y, plane.z - orb.z) < orb.radius) {
        orb.done = true;
        addScore(150);
        message(`ORB ${doneCount()}/${G.objectives.length} +150`, '#ffd23e', 1.6);
        audio.chime('centre');
        spawnParticles(orb.x, orb.y, orb.z, 22, '#ffd23e', 13, 6, 1.6, 1.1);
        if (doneCount() >= G.objectives.length) unlock('orbs-14');
        advanceObjective();
      }
    }
  }
  if (G.kind === 'rescue' && obj && !obj.done) {
    const state = rescueCheck(plane, obj);
    if (state === 'pickup') {
      G.rescueProgress += dt;
      G.subBanner = `HOISTING… ${Math.round(clamp(G.rescueProgress / 1.4, 0, 1) * 100)}% — hold her steady`;
      if (G.rescueProgress >= 1.4) {
        obj.done = true;
        G.rescueProgress = 0;
        const pts = plane.speed < 34 ? 420 : 340;
        addScore(pts);
        message(`CREW ABOARD +${pts}`, '#3ddc84');
        audio.fanfare();
        spawnParticles(obj.x, obj.y + 8, obj.z, 20, '#3ddc84', 9, 9, 1.6, 1.2);
        save.stats.rescues++;
        if (save.stats.rescues >= 5) unlock('rescue-5');
        persist();
        advanceObjective();
      }
    } else {
      G.rescueProgress = Math.max(0, G.rescueProgress - dt * 1.6);
      if (state === 'close') G.subBanner = plane.speed >= 46 ? 'TOO FAST — slow below 90 kt to hoist' : 'Get low over the raft to hoist';
    }
  }
  // Cargo crates in flight.
  for (const crate of G.crates) {
    if (crate.landed) continue;
    stepCargo(crate, dt, G.windX, G.windZ);
    const gy = groundAt(biome, crate.x, crate.z);
    let padY = gy;
    let nearest = null, nearestDist = 1e9;
    for (const pad of G.objectives) {
      const d = Math.hypot(crate.x - pad.x, crate.z - pad.z);
      if (d < nearestDist) { nearestDist = d; nearest = pad; }
      if (d < pad.radius) padY = Math.max(padY, pad.y);
    }
    if (crate.y <= padY + 1) {
      crate.y = padY + 1;
      crate.landed = true;
      spawnParticles(crate.x, crate.y + 2, crate.z, 16, '#e8c832', 8, 6, 1.5, 1);
      if (G.kind === 'cargo' && nearest && !nearest.done && nearestDist <= 62) {
        nearest.done = true;
        const scored = cargoScore(nearestDist);
        addScore(scored.points);
        message(`${scored.label} +${scored.points} · ${Math.round(nearestDist)} m`, scored.points >= 320 ? '#3ddc84' : '#ffd23e');
        audio.chime(scored.points >= 320 ? 'centre' : 'rim');
        save.stats.cargo++;
        if (save.stats.cargo >= 6) unlock('cargo-6');
        if (nearestDist <= 8) unlock('cargo-bull');
        persist();
        advanceObjective();
      } else if (G.kind === 'cargo') {
        message('CRATE DOWN — off the pad', '#ff8a7a');
        audio.thud(false);
        updateBanner();
        if (G.cratesLeft <= 0 && G.crates.every((c) => c.landed) && doneCount() < G.objectives.length) {
          finishRun(false, 'Out of crates with pads still waiting.');
        }
      }
    }
  }
  // Particles.
  for (const pt of G.particles) {
    pt.life -= dt;
    pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt;
    pt.vy -= 2.2 * dt;
  }
  G.particles = G.particles.filter((pt) => pt.life > 0);
  // Storm lightning.
  if (biome.id === 'storm' && Math.random() < dt * 0.35) {
    G.lightning = 0.8 + Math.random() * 0.4;
    setTimeout(() => audio.thunder(), 250 + Math.random() * 700);
  }
  G.lightning = Math.max(0, G.lightning - dt * 3.2);
  audio.update(plane.throttle, plane.speed, plane.fuel > 0);
  updateBannerLight();
}
function updateBannerLight() {
  // Keep the objective marker fresh without rebuilding banner text each frame.
  const next = G.objectives[G.objIndex];
  G.objectivePos = next && !next.done ? next : (G.objectives.find((o) => !o.done) || null);
}
function overDeck(plane) {
  if (!G.carrier) return false;
  const dx = plane.x - G.carrier.x, dz = plane.z - G.carrier.z;
  const fx = Math.sin(G.carrier.heading), fz = -Math.cos(G.carrier.heading);
  const along = dx * fx + dz * fz, lateral = dx * -fz + dz * fx;
  return Math.abs(along) <= G.carrier.length / 2 && Math.abs(lateral) <= G.carrier.width / 2
    && plane.y < G.carrier.deckY + 26;
}
function onTouchdown(sinkRate, groundY) {
  const plane = G.plane, ac = G.aircraft;
  const hard = sinkRate < -6.5;
  audio.thud(hard);
  spawnParticles(plane.x, plane.y - 1, plane.z, hard ? 34 : 16,
    G.biome.water > -20 && groundY <= G.biome.water + 0.5 ? '#bfe9ff' : '#d8c9a8', 11, 6, 1.7, 1.1);
  if (hard) {
    plane.hull -= clamp((-sinkRate - 5) * 9, 6, 55);
    message('HARD IMPACT — HULL DAMAGE', '#ff4f4f');
  }
  if (G.kind === 'carrier' && G.carrier && overDeck(plane)) {
    const trap = carrierTrap(plane, G.carrier);
    if (trap.result === 'trap') {
      addScore(trap.points);
      G.objectives[0].done = true;
      message(`TRAP! WIRE ${trap.wire} — ${trap.grade} +${trap.points}`, '#3ddc84', 3.4);
      audio.fanfare();
      unlock('trap-any');
      if (trap.wire === 3) unlock('trap-3');
      plane.speed = Math.min(plane.speed, 16); // arrestor bite
      setTimeout(() => { if (!G.finished) finishRun(true); }, 2600);
    } else if (trap.result === 'bolter') {
      G.bolterCount++;
      message('BOLTER! GO AROUND', '#ffb020', 3);
      unlock('bolter');
      plane.throttle = 1;
    }
    return;
  }
  if (G.kind === 'landing' && !G.landed) {
    const onWater = G.biome.water > -20 && groundY <= G.biome.water + 0.5;
    const result = scoreLanding({
      sinkRate, centreOffset: plane.x, speed: plane.speed,
      idealSpeed: ac.stall * 1.45, zoneOffset: 182 - plane.z,
      gearDown: plane.gear, floats: !!ac.floats, onWater,
    });
    G.landed = result;
    addScore(result.score);
    G.objectives[0].done = true;
    message(`TOUCHDOWN ${result.score}/1000 · GRADE ${result.grade}`, result.score >= 700 ? '#3ddc84' : '#ffd23e', 3.6);
    save.stats.landings++;
    save.stats.bestLanding = Math.max(save.stats.bestLanding, result.score);
    if (result.score >= 700) unlock('smooth-700');
    if (result.score >= 900) unlock('smooth-900');
    if (plane.fuel <= 0) unlock('glide-home');
    persist();
    setTimeout(() => { if (!G.finished) finishRun(true); }, 3400);
  }
}
function crash() {
  spawnParticles(G.plane.x, G.plane.y, G.plane.z, 60, '#ff7a3c', 20, 12, 2.4, 1.8);
  audio.thud(true);
  if (G.kind === 'orbs') {
    // Free Flight has no fail state: put her back in the sky.
    message('ROUGH ARRIVAL — back in the sky', '#ffb020', 3);
    G.plane.hull = G.aircraft.hull;
    G.plane.y = groundAt(G.biome, G.plane.x, G.plane.z) + 220;
    G.plane.speed = G.aircraft.cruise;
    G.plane.pitch = 0; G.plane.roll = 0;
    return;
  }
  finishRun(false, 'The aircraft did not survive that arrival. Hull integrity reached zero.');
}

// ------------------------------------------------------------ results
function finishRun(completed, failReason = '') {
  if (G.finished) return;
  G.finished = true;
  audio.update(0, 0, false);
  let stars = 0;
  if (completed && G.mission) {
    stars = Math.max(1, missionStars(G.score, G.maxScore, G.elapsed, G.par));
    const prevStars = save.missions[G.mission.n] || 0;
    if (stars > prevStars) save.missions[G.mission.n] = stars;
    if (stars >= 3) unlock('three-star');
    const doneMissions = Object.keys(save.missions).length;
    if (doneMissions >= 6) unlock('campaign-6');
    if (doneMissions >= 18) unlock('campaign-18');
    persist();
  }
  if (completed && G.kind === 'gates' && G.biome.id === 'storm') unlock('storm-clear');
  if (completed) audio.fanfare();
  const mm = String(Math.floor(G.elapsed / 60)).padStart(2, '0');
  const ss = String(Math.floor(G.elapsed % 60)).padStart(2, '0');
  const lines = [];
  if (G.kind === 'landing' && G.landed) {
    lines.push(`<div class="big-score">${G.landed.score}<span style="font-size:26px">/1000 · Grade ${G.landed.grade}</span></div>`);
    lines.push(`<ul>${G.landed.notes.map((n) => `<li>${n}</li>`).join('')}</ul>`);
  }
  if (G.mission && completed) {
    lines.push(`<div class="stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</div>`);
  }
  const nextMission = G.mission && completed && G.mission.n < 18 ? G.mission.n + 1 : null;
  $('results-panel').innerHTML = `
    <h2>${completed ? 'Flight complete' : 'Flight over'}</h2>
    <p style="margin-top:6px">${G.modeName} · ${G.biome.name} · ${G.aircraft.name}</p>
    ${failReason ? `<p style="margin-top:8px">${failReason}</p>` : ''}
    ${lines.join('')}
    <table>
      <tr><td>Score</td><td>${Math.round(G.score)} / ${G.maxScore}</td></tr>
      <tr><td>Objectives</td><td>${doneCount()}/${G.objectives.length}</td></tr>
      <tr><td>Time</td><td>${mm}:${ss} (par ${Math.floor(G.par / 60)}:${String(G.par % 60).padStart(2, '0')})</td></tr>
      <tr><td>Best combo</td><td>×${G.bestCombo}</td></tr>
      <tr><td>Hull</td><td>${Math.max(0, Math.round(G.plane.hull))}%</td></tr>
      ${G.bolterCount ? `<tr><td>Bolter${G.bolterCount > 1 ? 's' : ''}</td><td>${G.bolterCount}</td></tr>` : ''}
    </table>
    <div class="btn-row">
      ${nextMission ? `<button class="btn" id="res-next">Next mission ${nextMission}</button>` : ''}
      <button class="btn${nextMission ? ' ghost' : ''}" id="res-again">Fly again (R)</button>
      <button class="btn ghost" id="res-menu">Hangar</button>
    </div>`;
  showScreen('results');
  $('res-again').addEventListener('click', () => restartRun());
  $('res-menu').addEventListener('click', () => showScreen('menu'));
  const nextBtn = $('res-next');
  if (nextBtn) nextBtn.addEventListener('click', () => launchMission(nextMission));
}
function restartRun() {
  if (G.mission) launchMission(G.mission.n);
  else launchMode(G.modeId);
}

// ------------------------------------------------------------ input
window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  keys[e.code] = true;
  audio.start();
  if (e.repeat) return;
  const flying = G.screen === 'flight';
  if (e.code === 'KeyM') {
    audio.setMuted(!audio.muted);
    toast(audio.muted ? 'Sound muted' : 'Sound on');
  }
  if (e.code === 'KeyH') {
    if (G.screen === 'help') showScreen(G.plane && !G.finished ? 'flight' : 'menu');
    else { buildHelp(); showScreen('help'); }
  }
  if (!flying && G.screen !== 'pause' && G.screen !== 'results') return;
  if (e.code === 'KeyP' && (flying || G.screen === 'pause')) {
    showScreen(G.screen === 'pause' ? 'flight' : 'pause');
  }
  if (e.code === 'KeyR') restartRun();
  if (!flying) return;
  const plane = G.plane;
  if (e.code === 'KeyG') {
    if (G.aircraft.floats) message('FLOATS FITTED — no gear to move', '#7df0ff', 1.6);
    else { plane.gear = !plane.gear; message(plane.gear ? 'GEAR DOWN' : 'GEAR UP', '#7df0ff', 1.4); audio.click(); }
  }
  if (e.code === 'KeyF') {
    plane.flaps = (plane.flaps + 1) % 3;
    message(`FLAPS ${plane.flaps}`, '#7df0ff', 1.4); audio.click();
  }
  if (e.code === 'KeyC') {
    G.camera = G.camera === 'chase' ? 'cockpit' : 'chase';
    message(G.camera === 'cockpit' ? 'COCKPIT CAMERA' : 'CHASE CAMERA', '#7df0ff', 1.4);
  }
  if (e.code === 'Space') primaryAction();
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });
function primaryAction() {
  const plane = G.plane;
  if (G.kind === 'cargo') {
    if (G.cratesLeft <= 0) { message('NO CRATES LEFT', '#ff8a7a', 1.6); return; }
    G.cratesLeft--;
    const fx = Math.sin(plane.heading), fz = -Math.cos(plane.heading);
    G.crates.push({
      x: plane.x, y: plane.y - 3, z: plane.z,
      vx: fx * plane.speed * 0.92, vy: plane.vspeed - 2, vz: fz * plane.speed * 0.92,
      landed: false,
    });
    message(`CRATE AWAY · ${G.cratesLeft} LEFT`, '#ffd23e', 1.6);
    audio.tone(520, 0.14, 'triangle', 0.12, 0, 340);
    updateBanner();
  } else if (G.kind === 'rescue') {
    const obj = G.objectives[G.objIndex];
    const state = obj ? rescueCheck(plane, obj) : 'far';
    message(state === 'pickup' ? 'WINCH RUNNING — hold steady'
      : state === 'close' ? 'TOO HIGH OR TOO FAST TO HOIST' : 'NO CREW IN RANGE',
      state === 'pickup' ? '#3ddc84' : '#ffb020', 1.8);
  } else {
    G.smokeOn = !G.smokeOn;
    message(G.smokeOn ? 'SMOKE ON' : 'SMOKE OFF', '#7df0ff', 1.4);
  }
}
canvas.addEventListener('pointerdown', (e) => {
  audio.start();
  mouseSteer = { x: 0, y: 0, ox: e.clientX, oy: e.clientY };
});
window.addEventListener('pointermove', (e) => {
  if (!mouseSteer) return;
  mouseSteer.x = clamp((e.clientX - mouseSteer.ox) / 160, -1, 1);
  mouseSteer.y = clamp((e.clientY - mouseSteer.oy) / 160, -1, 1);
});
window.addEventListener('pointerup', () => { mouseSteer = null; });
$('pause-resume').addEventListener('click', () => showScreen('flight'));
$('pause-restart').addEventListener('click', () => restartRun());
$('pause-menu').addEventListener('click', () => showScreen('menu'));

function buildHelp() {
  $('help-panel').innerHTML = `
    <h2>How to fly</h2>
    <p style="margin-top:8px">${GAME_TAGLINE}. Every flight starts airborne, aimed at its first
    objective (the amber bug on the compass). Altitude, speed and heading are always on the HUD.</p>
    <table>${CONTROLS.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('')}</table>
    <ul>
      <li>Climbing bleeds speed; diving gains it. Below stall speed the nose drops — lower it and add throttle.</li>
      <li>Rings: centre hits build combo, rim hits break it. Cargo drifts with the wind — drop early, upwind.</li>
      <li>Carrier: keep the meatball centred, gear and flaps down, aim for wire 3. Long = bolter, go around.</li>
      <li>Rescue: slow, low pass inside the ring; hold steady while the winch runs.</li>
      <li>Fuel burns with throttle. Empty tanks glide — the seaplane loves water, others do not.</li>
    </ul>
    <div class="btn-row"><button class="btn" id="help-close">Back (H)</button></div>`;
  $('help-close').addEventListener('click', () => showScreen(G.plane && !G.finished ? 'flight' : 'menu'));
}

// ------------------------------------------------------------ backdrop + loop
function setupBackdrop() {
  G.biome = biomeById('coast');
  G.aircraft = aircraftById('sportjet');
  G.carrier = { x: 0, z: -1250, heading: 0, speed: 13.5, length: 332, width: 76, deckY: 19 };
  G.objectives = []; G.kind = 'carrier'; G.showRunway = false; G.crowd = false;
  G.weather = {}; G.banner = ''; G.subBanner = ''; G.objectivePos = null; G.meatball = null;
  G.plane = newFlight(G.aircraft, 0, 90, -260, 0);
  G.plane.gear = true; G.plane.flaps = 1; G.plane.speed = 64;
  G.camera = 'chase'; G.camBack = 30; G.camUp = 9; G.camYaw = 0.35;
}
let lastTs = performance.now();
function frame(ts) {
  requestAnimationFrame(frame);
  const dt = clamp((ts - lastTs) / 1000, 0, 0.05);
  lastTs = ts;
  G.time += dt;
  if (G.screen === 'flight' && !G.finished) {
    updateFlight(dt);
  } else if (G.screen === 'menu' || G.screen === 'help') {
    // Living backdrop: a slow carrier approach behind the menu.
    if (!G.plane || G.plane.z < G.carrier.z - 500) setupBackdrop();
    G.carrier.z += -G.carrier.speed * dt;
    G.plane.z -= 46 * dt;
    G.plane.y = 90 + Math.sin(G.time * 0.5) * 4;
    G.plane.roll = Math.sin(G.time * 0.4) * 0.08;
    if (Math.random() < 0.4) spawnParticles(G.plane.x, G.plane.y - 0.5, G.plane.z, 1, 'rgba(255,255,255,1)', 1, 0.2, 1, 0.9);
    for (const pt of G.particles) { pt.life -= dt; pt.z += 20 * dt; }
    G.particles = G.particles.filter((pt) => pt.life > 0);
  }
  renderer.drawScene(G);
  if (G.screen === 'flight' || G.screen === 'pause' || G.screen === 'results') renderer.drawHUD(G);
}
function resize() {
  renderer.resize(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', resize);
resize();

// ------------------------------------------------------------ screenshot staging
// Deterministic scenes for the entry screenshots: real gameplay state,
// mid-action, HUD lit. ?shot=carrier|night|canyon|storm
function stageShot(name) {
  G.shotMode = name;
  if (name === 'carrier') {
    startRun({ modeId: 'carrier', modeName: 'Carrier Ops', kind: 'carrier', count: 1,
      biomeId: 'coast', aircraftId: 'sportjet', mission: null, par: 200 });
    // Sunset ocean approach: carrier ahead-left, deck + wake + island in frame.
    G.biome = { ...G.biome, skyTop: '#2b3a6e', skyMid: '#c65f3d', horizon: '#ffb37a', fog: '#e89a6b',
      sun: '#ffd9a0', sunAz: -0.55, sunEl: 0.16, ambient: 0.5, time: 'dusk' };
    G.carrier = { x: -40, z: -760, heading: 0.06, speed: 0, length: 332, width: 76, deckY: 19 };
    G.plane.x = 30; G.plane.y = 56; G.plane.z = -280; G.plane.heading = -0.10; G.plane.throttle = 0.5;
    G.plane.pitch = -0.045; G.plane.roll = 0.10; G.plane.speed = 58; G.plane.gear = true; G.plane.flaps = 1;
    G.score = 0; G.elapsed = 74; G.combo = 1;
    G.camBack = 24; G.camUp = 7.5; G.camYaw = 0.30;
    G.shotPitch = 0.02; G.shotRoll = 0.06;
    message('ON GLIDE SLOPE — BALL CENTRED', '#3ddc84', 999);
  } else if (name === 'night') {
    startRun({ modeId: 'courier', modeName: 'Night Courier', kind: 'cargo', count: 6,
      biomeId: 'harbor', aircraftId: 'courier', mission: null, par: 300 });
    const pad = G.objectives[0];
    pad.x = -90; pad.z = -880; pad.y = 118;
    G.objIndex = 0;
    G.plane.x = 30; G.plane.y = 205; G.plane.z = -380; G.plane.heading = -0.08; G.plane.throttle = 0.55;
    G.plane.pitch = -0.03; G.plane.roll = -0.16; G.plane.speed = 82;
    G.score = 1480; G.elapsed = 132; G.combo = 3;
    G.crates = [{ x: -34, y: 168, z: -610, vx: -4, vy: -14, vz: -52, landed: false }];
    G.cratesLeft = 4;
    G.camBack = 25; G.camUp = 8; G.camYaw = -0.28;
    G.shotPitch = 0; G.shotRoll = -0.08;
    message('CRATE AWAY — LEAD THE PAD', '#ffd23e', 999);
    updateBanner();
  } else if (name === 'canyon') {
    startRun({ modeId: 'rings', modeName: 'Ring Race', kind: 'rings', count: 12,
      biomeId: 'canyon', aircraftId: 'sportjet', mission: null, par: 170 });
    // Banked through ring 4 with the next ring ahead down the gorge.
    G.objectives.forEach((o, i) => { o.done = i < 3; });
    G.objIndex = 3;
    const ring = G.objectives[3];
    ring.x = -12; ring.y = 202; ring.z = -770; ring.heading = 0.05; ring.radius = 27;
    const after = G.objectives[4];
    if (after) { after.x = 70; after.y = 228; after.z = -1240; }
    G.plane.x = 16; G.plane.y = 206; G.plane.z = -330; G.plane.heading = -0.07; G.plane.throttle = 0.6;
    G.plane.pitch = 0.02; G.plane.roll = -0.55; G.plane.speed = 106;
    G.score = 2325; G.elapsed = 48; G.combo = 6; G.bestCombo = 6;
    G.camBack = 23; G.camUp = 6.5; G.camYaw = 0.18;
    G.shotPitch = 0.03; G.shotRoll = -0.3;
    message('CENTRE HIT +475 · COMBO ×6', '#3ddc84', 999);
    updateBanner();
  } else if (name === 'storm') {
    startRun({ modeId: 'storm', modeName: 'Storm Run', kind: 'gates', count: 8,
      biomeId: 'storm', aircraftId: 'cargo', mission: null, par: 280 });
    G.objectives.forEach((o, i) => { o.done = i < 2; });
    G.objIndex = 2;
    const gate = G.objectives[2];
    gate.x = -20; gate.y = 190; gate.z = -830; gate.heading = 0.04; gate.radius = 34;
    G.plane.x = 14; G.plane.y = 196; G.plane.z = -320; G.plane.heading = -0.05;
    G.plane.pitch = 0.01; G.plane.roll = 0.14; G.plane.speed = 72; G.plane.throttle = 0.5;
    G.plane.gear = false; G.plane.flaps = 0;
    G.score = 1175; G.elapsed = 96; G.combo = 4;
    G.camera = 'cockpit';
    G.lightning = 0.55;
    G.shotPitch = 0; G.shotRoll = 0.05;
    message('CROSSWIND GUSTING — HOLD THE GATE', '#ffd23e', 999);
    updateBanner();
  }
  G.finished = false;
  showScreen('flight');
}

buildMenu();
setupBackdrop();
showScreen('menu');
const shot = params.get('shot');
if (shot) stageShot(shot);
requestAnimationFrame(frame);

// Test hooks: headless smoke tests drive the real UI and read live state.
window.__game = {
  G, save, launchMode, launchMission, startRun, primaryAction,
  counts: () => ({ modes: MODES.length, missions: MISSIONS.length, biomes: BIOMES.length,
    aircraft: AIRCRAFT.length, achievements: ACHIEVEMENTS.length }),
  unlockedMissions,
};
