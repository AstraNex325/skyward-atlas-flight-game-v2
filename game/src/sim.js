// Skyward Atlas II — simulation core. Pure functions only (no DOM), so the
// same physics, scoring and course generation run in the browser game and in
// the headless logic tests. World axes: x east, y up, z south. Heading 0 is
// north (-z), increasing clockwise seen from above, like a compass.

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const TAU = Math.PI * 2;
export function wrapAngle(a) { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; }
export function headingDeg(h) { return ((h * 180 / Math.PI) % 360 + 360) % 360; }

// Deterministic hash noise: same seed, same world, every run.
export function hash2(x, z, seed = 0) {
  let n = Math.sin(x * 127.1 + z * 311.7 + seed * 74.7) * 43758.5453;
  return n - Math.floor(n);
}
function smoothNoise(x, z, seed) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  return lerp(lerp(hash2(xi, zi, seed), hash2(xi + 1, zi, seed), u),
              lerp(hash2(xi, zi + 1, seed), hash2(xi + 1, zi + 1, seed), u), v);
}
function fbm(x, z, seed, octaves = 4) {
  let sum = 0, amp = 0.55, freq = 1, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * smoothNoise(x * freq, z * freq, seed + i * 17);
    norm += amp; amp *= 0.5; freq *= 2.13;
  }
  return sum / norm; // 0..1
}

// ---------------------------------------------------------- terrain height
// Analytic heightfield per biome. Flattened near the origin airfield and
// along the carrier lane so runways, pads and courses sit on sane ground.
export function terrainHeight(biome, x, z) {
  const d0 = Math.hypot(x, z);
  let h;
  switch (biome.id) {
    case 'coast': {
      const shore = smoothNoise(x * 0.00045, 3.7, 11); // wavy coastline
      const land = clamp((z + 260 + shore * 520) / 700, 0, 1);
      h = -14 + land * (biome.base + fbm(x * 0.0016, z * 0.0016, 5) * biome.relief);
      break;
    }
    case 'alpine': {
      const r = fbm(x * 0.0009, z * 0.0009, 21, 5);
      h = biome.base + Math.pow(r, 1.7) * biome.relief
        + Math.pow(fbm(x * 0.004, z * 0.004, 22), 2) * 46 - 30;
      break;
    }
    case 'canyon': {
      // A winding gorge carved along a sine path: low floor, high walls.
      const pathX = Math.sin(z * 0.0011) * 420 + Math.sin(z * 0.00037) * 260;
      const dist = Math.abs(x - pathX);
      const wall = clamp((dist - 130) / 420, 0, 1);
      h = 6 + wall * wall * biome.relief + fbm(x * 0.002, z * 0.002, 31) * 26
        + Math.floor(clamp(dist / 150, 0, 3)) * 9; // mesa steps
      break;
    }
    case 'harbor': {
      const land = clamp((720 - z) / 520, 0, 1); // city north, harbor water south
      h = -10 + land * (biome.base + fbm(x * 0.002, z * 0.002, 41) * biome.relief);
      break;
    }
    case 'storm': {
      const isl = fbm(x * 0.0011, z * 0.0011, 51, 4);
      h = -16 + Math.pow(clamp(isl - 0.34, 0, 1) / 0.66, 1.4) * (biome.relief + 30);
      break;
    }
    case 'aurora': {
      // Fjord: a water channel along x≈sin curve between steep walls.
      const pathX = Math.sin(z * 0.0008) * 300;
      const dist = Math.abs(x - pathX);
      const wall = clamp((dist - 180) / 520, 0, 1);
      h = -12 + wall * wall * biome.relief + fbm(x * 0.0016, z * 0.0016, 61) * 34;
      break;
    }
    case 'desert': {
      const dune = Math.sin(x * 0.006 + fbm(x * 0.001, z * 0.001, 71) * 6) * 0.5 + 0.5;
      h = biome.base + dune * 26 + fbm(x * 0.0008, z * 0.0008, 72) * biome.relief;
      const mesa = clamp((fbm(x * 0.00055, z * 0.00055, 73) - 0.62) * 4, 0, 1);
      h += mesa * 55;
      break;
    }
    case 'volcano': {
      // Main cone north-west of origin plus satellite isles.
      const dc = Math.hypot(x + 650, z + 950);
      const cone = Math.max(0, 1 - dc / 780);
      h = -14 + Math.pow(cone, 1.6) * 240
        + Math.pow(clamp(fbm(x * 0.0012, z * 0.0012, 81) - 0.4, 0, 1) / 0.6, 1.5) * 70;
      if (dc < 150) h -= (150 - dc) * 0.55; // caldera bowl
      break;
    }
    default:
      h = biome.base + fbm(x * 0.0015, z * 0.0015, 99) * biome.relief;
  }
  // Airfield flattening: a smooth disc at the origin holds the runway.
  const flat = clamp((d0 - 260) / 420, 0, 1);
  const fieldH = Math.max(biome.water + 3, 4);
  return lerp(fieldH, h, flat * flat * (3 - 2 * flat));
}
export function groundAt(biome, x, z) {
  return Math.max(terrainHeight(biome, x, z), biome.water);
}

// ---------------------------------------------------------- flight model
export function newFlight(aircraft, x, y, z, heading) {
  return {
    x, y, z, heading, pitch: 0, roll: 0,
    speed: aircraft.cruise, vspeed: 0, throttle: 0.72,
    fuel: aircraft.fuel, hull: aircraft.hull, gear: false, flaps: 0,
    brake: false, stalled: false, onGround: false, gLoad: 1, distance: 0,
  };
}

// One physics step. input: {pitch:-1..1, roll:-1..1, throttleDelta, brake}
// env: {windX, windZ, turbulence, groundY, waterY}
export function stepFlight(s, aircraft, input, dt, env) {
  dt = clamp(dt, 0, 0.05);
  const stallSpeed = aircraft.stall * (1 - s.flaps * 0.16);
  // Controls bite harder with airspeed; near the stall they go mushy.
  const authority = clamp((s.speed - stallSpeed * 0.55) / (aircraft.cruise * 0.7), 0.12, 1.15);
  const targetRoll = clamp(input.roll, -1, 1) * 1.15;
  s.roll += (targetRoll - s.roll) * clamp(dt * 3.2 * aircraft.agility, 0, 1);
  const pitchRate = clamp(input.pitch, -1, 1) * 0.85 * aircraft.agility * authority;
  s.pitch = clamp(s.pitch + pitchRate * dt, -0.85, 0.75);
  if (!s.onGround) s.pitch += (0 - s.pitch) * dt * 0.22; // gentle stability

  // Coordinated turn from bank; G load follows the bank angle.
  const turnRate = Math.tan(clamp(s.roll, -1.25, 1.25)) * 9.81 / Math.max(18, s.speed);
  s.heading = wrapAngle(s.heading + turnRate * dt * (s.onGround ? 0.25 : 1));
  s.gLoad = 1 / Math.max(0.35, Math.cos(clamp(s.roll, -1.3, 1.3)));

  // Energy: thrust vs drag vs gravity along the flight path. Climbing
  // bleeds speed, diving gains it; flaps/gear/brake add drag.
  const engineOn = s.fuel > 0;
  const thrust = engineOn ? s.throttle * aircraft.power * 26 : 0;
  const dragK = 0.0016 * aircraft.drag * (1 + s.flaps * 0.55 + (s.gear ? 0.35 : 0) + (s.brake ? 0.9 : 0));
  const drag = dragK * s.speed * s.speed + (s.onGround && s.brake ? 7 : 0);
  const gravityAlongPath = -Math.sin(s.pitch) * 9.81 * 1.55;
  s.speed = clamp(s.speed + (thrust - drag + gravityAlongPath) * dt, 0, aircraft.vmax * 1.25);
  if (engineOn) s.fuel = Math.max(0, s.fuel - aircraft.burn * (0.25 + s.throttle) * dt);

  // Stall: below stall speed the nose drops and the wing stops holding.
  const wasStalled = s.stalled;
  s.stalled = !s.onGround && s.speed < stallSpeed;
  if (s.stalled) s.pitch = clamp(s.pitch - dt * 0.9, -0.85, 0.75);
  s.stallRecovered = wasStalled && !s.stalled;

  const liftSink = s.stalled ? -9 - (stallSpeed - s.speed) * 0.35
    : clamp((s.speed - stallSpeed) * 0.02, -1.2, 1.5);
  const climb = Math.sin(s.pitch) * s.speed + liftSink;
  s.vspeed = lerp(s.vspeed, climb, clamp(dt * 4, 0, 1));

  const fx = Math.sin(s.heading) * Math.cos(s.pitch);
  const fz = -Math.cos(s.heading) * Math.cos(s.pitch);
  const turb = env.turbulence || 0;
  const gust = turb ? Math.sin(env.time * 2.7 + s.x * 0.01) * turb : 0;
  s.x += (fx * s.speed + (env.windX || 0)) * dt;
  s.z += (fz * s.speed + (env.windZ || 0)) * dt;
  s.y += (s.vspeed + gust) * dt;
  s.distance += s.speed * dt;

  // Ground contact.
  const gy = env.groundY;
  s.onGround = false;
  if (s.y <= gy + 1.6) {
    s.y = gy + 1.6;
    s.onGround = true;
    if (s.pitch < 0) s.pitch = Math.min(0, s.pitch + dt * 2);
    s.vspeed = Math.max(0, s.vspeed);
    // Rolling friction; a braked aircraft stops, an unbraked one rolls on.
    s.speed = Math.max(0, s.speed - (s.brake ? 9 : 1.6) * dt * (s.speed > 2 ? 1 : 0));
    if (s.throttle > 0.55 && s.speed > stallSpeed * 1.08 && input.pitch > 0.25) {
      s.onGround = false; s.y += 2.5; // rotate and lift off again
    }
  }
  return s;
}

// ---------------------------------------------------------- scoring rules
// Landing score /1000 from touchdown state. Returns grade + human notes.
export function scoreLanding({ sinkRate, centreOffset, speed, idealSpeed, zoneOffset, gearDown, floats, onWater }) {
  const notes = [];
  let score = 1000;
  const sink = Math.abs(sinkRate);
  const sinkPenalty = clamp((sink - 0.8) * 95, 0, 420);
  score -= sinkPenalty;
  notes.push(sink < 1.2 ? 'Feather touchdown' : sink < 2.6 ? 'Firm arrival' : sink < 4.5 ? 'Heavy sink rate' : 'Slammed it on');
  const centrePenalty = clamp(Math.abs(centreOffset) * 7.5, 0, 240);
  score -= centrePenalty;
  notes.push(Math.abs(centreOffset) < 3 ? 'On the centreline' : Math.abs(centreOffset) < 9 ? 'Slightly off centre' : 'Well off centreline');
  const speedErr = Math.abs(speed - idealSpeed);
  score -= clamp(speedErr * 6, 0, 200);
  notes.push(speedErr < 6 ? 'Speed nailed' : speed > idealSpeed ? 'Fast over the fence' : 'Slow and mushing');
  score -= clamp(Math.abs(zoneOffset) * 1.1, 0, 160);
  notes.push(Math.abs(zoneOffset) < 60 ? 'In the touchdown zone' : zoneOffset > 0 ? 'Floated long' : 'Touched down short');
  if (!gearDown && !floats && !onWater) { score -= 350; notes.push('Gear up! Belly landing'); }
  if (floats && !onWater) { score -= 200; notes.push('Floats on dry land'); }
  score = Math.round(clamp(score, 0, 1000));
  const grade = score >= 900 ? 'S' : score >= 800 ? 'A' : score >= 650 ? 'B' : score >= 450 ? 'C' : score >= 250 ? 'D' : 'F';
  return { score, grade, notes };
}

// Ring crossing: prev->now segment vs ring plane. Returns null, or
// {quality:'centre'|'rim'|'miss', offset} where offset is metres from centre.
export function ringCrossing(prev, now, ring) {
  const nx = Math.sin(ring.heading), nz = -Math.cos(ring.heading);
  const dPrev = (prev.x - ring.x) * nx + (prev.z - ring.z) * nz;
  const dNow = (now.x - ring.x) * nx + (now.z - ring.z) * nz;
  if (dPrev === 0 || (dPrev < 0) === (dNow < 0)) return null;
  const t = dPrev / (dPrev - dNow);
  const cx = lerp(prev.x, now.x, t), cy = lerp(prev.y, now.y, t), cz = lerp(prev.z, now.z, t);
  const offset = Math.hypot(cx - ring.x, cy - ring.y, cz - ring.z);
  const quality = offset <= ring.radius * 0.42 ? 'centre' : offset <= ring.radius ? 'rim' : 'miss';
  return { quality, offset };
}

// Cargo crate under gravity with inherited velocity and wind drift.
export function stepCargo(crate, dt, windX, windZ) {
  crate.vy -= 9.81 * dt;
  crate.vx = lerp(crate.vx, windX, dt * 0.35);
  crate.vz = lerp(crate.vz, windZ, dt * 0.35);
  crate.x += crate.vx * dt; crate.y += crate.vy * dt; crate.z += crate.vz * dt;
  return crate;
}
export function cargoScore(distanceToPad) {
  if (distanceToPad <= 8) return { points: 500, label: 'BULLSEYE DROP' };
  if (distanceToPad <= 22) return { points: 320, label: 'On the pad' };
  if (distanceToPad <= 45) return { points: 160, label: 'Close delivery' };
  return { points: 40, label: 'Delivered nearby' };
}

// Rescue hoist: a slow, low pass inside the pickup cylinder winches one crew.
export function rescueCheck(plane, target) {
  const d = Math.hypot(plane.x - target.x, plane.z - target.z);
  const agl = plane.y - target.y;
  if (target.done) return 'done';
  if (d < 55 && agl > 6 && agl < 65 && plane.speed < 46) return 'pickup';
  if (d < 160 && agl < 90) return 'close';
  return 'far';
}

// Carrier trap: deck-relative touchdown decides wire 1..4, bolter or miss.
// deck: {x,z,heading,speed,length,width,deckY}; wires sit aft of mid-deck.
export function carrierTrap(plane, deck) {
  const dx = plane.x - deck.x, dz = plane.z - deck.z;
  const fwdX = Math.sin(deck.heading), fwdZ = -Math.cos(deck.heading);
  const along = dx * fwdX + dz * fwdZ;           // + toward the bow
  const lateral = dx * -fwdZ + dz * fwdX;
  const onDeck = Math.abs(along) <= deck.length / 2 && Math.abs(lateral) <= deck.width / 2;
  if (!onDeck) return { result: 'miss', along, lateral };
  // Wires are 12 m apart starting 55 m aft of centre; wire 3 is the target.
  const wirePos = [-55, -43, -31, -19];
  let wire = 0, best = 1e9;
  wirePos.forEach((w, i) => { const d = Math.abs(along - w); if (d < best) { best = d; wire = i + 1; } });
  if (along > wirePos[3] + 8) return { result: 'bolter', along, lateral };
  const grade = wire === 3 ? 'OK 3-wire' : wire === 2 || wire === 4 ? 'Fair' : 'No grade';
  const points = [0, 350, 650, 1000, 700][wire];
  return { result: 'trap', wire, grade, points, along, lateral };
}

// Glide slope error in degrees for the carrier meatball: positive = high.
export function glideSlopeError(plane, deck) {
  const dx = plane.x - deck.x, dz = plane.z - deck.z;
  const fwdX = Math.sin(deck.heading), fwdZ = -Math.cos(deck.heading);
  const along = dx * fwdX + dz * fwdZ;
  const distAft = Math.max(1, -along - 31); // distance behind wire 3
  const idealY = deck.deckY + Math.tan(3.5 * Math.PI / 180) * distAft;
  return Math.atan2(plane.y - idealY, distAft) * 180 / Math.PI;
}

// ---------------------------------------------------------- course builder
// Deterministic objective layouts per mode/mission kind. Courses start
// airborne, aimed at the first objective, and stay clear of terrain.
export function buildCourse(kind, count, biome, seed = 1) {
  const rnd = mulberry(seed * 7919 + count * 131);
  const items = [];
  if (kind === 'rings' || kind === 'gates' || kind === 'slalom') {
    let x = 0, z = -420, heading = 0;
    const radius = kind === 'slalom' ? 17 : kind === 'gates' ? 30 : 24;
    for (let i = 0; i < count; i++) {
      heading += (rnd() - 0.5) * (kind === 'slalom' ? 0.85 : 0.62);
      const step = kind === 'slalom' ? 300 : 430;
      x += Math.sin(heading) * step; z += -Math.cos(heading) * step;
      const gy = groundAt(biome, x, z);
      const y = kind === 'slalom' ? gy + 42 + rnd() * 26
        : Math.max(gy + 85, 130 + Math.sin(i * 1.3) * 55 + rnd() * 40);
      items.push({ x, y, z, heading, radius, done: false });
    }
  } else if (kind === 'cargo') {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + rnd() * 0.5;
      const r = 520 + rnd() * 780;
      const x = Math.sin(a) * r, z = -Math.cos(a) * r - 200;
      items.push({ x, y: groundAt(biome, x, z), z, radius: 24, done: false, padHeight: 0 });
    }
  } else if (kind === 'rescue') {
    for (let i = 0; i < count; i++) {
      const a = -0.7 + i * 0.55 + rnd() * 0.2;
      const r = 650 + i * 420;
      const x = Math.sin(a) * r * 0.55, z = -Math.cos(a) * r;
      items.push({ x, y: groundAt(biome, x, z), z, radius: 55, done: false });
    }
  } else if (kind === 'orbs') {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU * 1.6 + rnd() * 0.4;
      const r = 380 + rnd() * 950;
      const x = Math.sin(a) * r, z = -Math.cos(a) * r;
      items.push({ x, y: Math.max(groundAt(biome, x, z) + 70, 110 + rnd() * 130), z, radius: 34, done: false });
    }
  }
  return items;
}
export function mulberry(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Star grading for campaign missions from score ratio and time vs par.
export function missionStars(score, maxScore, timeSec, parSec) {
  const ratio = maxScore > 0 ? score / maxScore : 0;
  let stars = ratio >= 0.55 ? 1 : 0;
  if (ratio >= 0.78) stars = 2;
  if (ratio >= 0.9 && timeSec <= parSec * 1.25) stars = 3;
  return stars;
}
