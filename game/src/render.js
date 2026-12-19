// Skyward Atlas II — software 3D renderer on Canvas 2D. Perspective
// projection, painter-sorted shaded polygons, layered terrain, water with
// sun glitter, lit city blocks, a moving carrier, detailed aircraft models
// per type, weather (rain, lightning, aurora, stars) and the full HUD:
// compass tape with objective bug, speed/altitude tapes, lit gauges,
// minimap, objective banner, warnings and the carrier meatball.
import { clamp, lerp, wrapAngle, headingDeg, terrainHeight, hash2 } from './sim.js';

function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16 & 255, n >> 8 & 255, n & 255];
}
function shade(hex, f, fogHex, fogT) {
  const [r, g, b] = hexRgb(hex);
  let R = r * f, G = g * f, B = b * f;
  if (fogT > 0) { const [fr, fg, fb] = hexRgb(fogHex); R = lerp(R, fr, fogT); G = lerp(G, fg, fogT); B = lerp(B, fb, fogT); }
  return `rgb(${clamp(R, 0, 255) | 0},${clamp(G, 0, 255) | 0},${clamp(B, 0, 255) | 0})`;
}
function mixHex(a, b, t) {
  const A = hexRgb(a), B = hexRgb(b);
  return `rgb(${lerp(A[0], B[0], t) | 0},${lerp(A[1], B[1], t) | 0},${lerp(A[2], B[2], t) | 0})`;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.W = 1280; this.H = 800;
    this.cam = { x: 0, y: 200, z: 0, heading: 0, pitch: 0, roll: 0 };
    this.focal = 700;
  }
  resize(w, h) {
    this.W = w; this.H = h;
    this.canvas.width = w; this.canvas.height = h;
    this.focal = h * 0.92;
  }
  // Camera basis from heading/pitch/roll.
  basis() {
    const { heading: h, pitch: p, roll: r } = this.cam;
    const f = [Math.sin(h) * Math.cos(p), Math.sin(p), -Math.cos(h) * Math.cos(p)];
    let right = [Math.cos(h), 0, Math.sin(h)];
    let up = [
      right[1] * f[2] - right[2] * f[1],
      right[2] * f[0] - right[0] * f[2],
      right[0] * f[1] - right[1] * f[0],
    ];
    const cr = Math.cos(r), sr = Math.sin(r);
    const R = right.map((v, i) => v * cr + up[i] * sr);
    const U = up.map((v, i) => v * cr - right[i] * sr);
    this.f = f; this.r = R; this.u = U;
  }
  project(x, y, z) {
    const dx = x - this.cam.x, dy = y - this.cam.y, dz = z - this.cam.z;
    const cz = dx * this.f[0] + dy * this.f[1] + dz * this.f[2];
    if (cz < 1.2) return null;
    const cx = dx * this.r[0] + dy * this.r[1] + dz * this.r[2];
    const cy = dx * this.u[0] + dy * this.u[1] + dz * this.u[2];
    return { x: this.W / 2 + cx / cz * this.focal, y: this.H / 2 - cy / cz * this.focal, z: cz, s: this.focal / cz };
  }
  poly(pts, fill, stroke) {
    const ctx = this.ctx;
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.stroke(); }
  }
  // World-space polygon; returns false if any vertex is behind the camera.
  wpoly(worldPts, fill, stroke) {
    const pts = [];
    for (const [x, y, z] of worldPts) {
      const p = this.project(x, y, z);
      if (!p) return false;
      pts.push(p);
    }
    this.poly(pts, fill, stroke);
    return true;
  }
  depthOf(x, y, z) {
    return (x - this.cam.x) * this.f[0] + (y - this.cam.y) * this.f[1] + (z - this.cam.z) * this.f[2];
  }

  // -------------------------------------------------------------- sky
  drawSky(biome, time, lightning) {
    const ctx = this.ctx, { W, H } = this;
    const horizonY = H / 2 + Math.tan(-this.cam.pitch) * this.focal * 0.85;
    const g = ctx.createLinearGradient(0, 0, 0, Math.max(H, horizonY + 60));
    g.addColorStop(0, biome.skyTop);
    g.addColorStop(0.45, biome.skyMid);
    g.addColorStop(0.74, biome.horizon);
    g.addColorStop(1, biome.fog);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    if (lightning > 0) { ctx.fillStyle = `rgba(220,232,255,${lightning * 0.55})`; ctx.fillRect(0, 0, W, H); }

    const night = biome.time === 'night';
    if (night || biome.id === 'volcano') {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (let i = 0; i < 160; i++) {
        const az = hash2(i, 7) * Math.PI * 2, el = 0.12 + hash2(i, 8) * 1.2;
        const p = this.project(
          this.cam.x + Math.sin(az) * Math.cos(el) * 4000,
          this.cam.y + Math.sin(el) * 4000,
          this.cam.z - Math.cos(az) * Math.cos(el) * 4000);
        if (p && p.y < horizonY) ctx.fillRect(p.x, p.y, hash2(i, 9) > 0.85 ? 2.4 : 1.4, 1.4);
      }
    }
    if (biome.id === 'aurora') this.drawAurora(time, horizonY);
    // Sun or moon disc with glow.
    const az = biome.sunAz, el = biome.sunEl;
    const sp = this.project(
      this.cam.x + Math.sin(az) * Math.cos(el) * 4000,
      this.cam.y + Math.sin(el) * 4000,
      this.cam.z - Math.cos(az) * Math.cos(el) * 4000);
    if (sp) {
      const glow = ctx.createRadialGradient(sp.x, sp.y, 4, sp.x, sp.y, night ? 90 : 240);
      glow.addColorStop(0, night ? 'rgba(220,235,255,0.5)' : 'rgba(255,240,190,0.85)');
      glow.addColorStop(1, 'rgba(255,240,190,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(sp.x - 260, sp.y - 260, 520, 520);
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, night ? 26 : 34, 0, Math.PI * 2);
      ctx.fillStyle = biome.sun; ctx.fill();
      if (night) { // crescent shadow
        ctx.beginPath(); ctx.arc(sp.x + 13, sp.y - 6, 22, 0, Math.PI * 2);
        ctx.fillStyle = biome.skyMid; ctx.fill();
      }
    }
  }
  drawAurora(time, horizonY) {
    const ctx = this.ctx;
    for (let band = 0; band < 3; band++) {
      ctx.beginPath();
      const baseY = this.H * (0.10 + band * 0.07);
      for (let x = 0; x <= this.W; x += 32) {
        const y = baseY + Math.sin(x * 0.004 + time * 0.25 + band * 1.7) * 34
          + Math.sin(x * 0.011 - time * 0.4) * 12;
        x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      for (let x = this.W; x >= 0; x -= 32) {
        const y = baseY + 90 + band * 26 + Math.sin(x * 0.004 + time * 0.25 + band * 1.7) * 34;
        ctx.lineTo(x, y);
      }
      ctx.closePath();
      const g = ctx.createLinearGradient(0, baseY - 40, 0, baseY + 150);
      g.addColorStop(0, 'rgba(64,255,170,0)');
      g.addColorStop(0.45, `rgba(64,255,170,${0.20 - band * 0.05})`);
      g.addColorStop(0.8, 'rgba(120,90,255,0.10)');
      g.addColorStop(1, 'rgba(120,90,255,0)');
      ctx.fillStyle = g; ctx.fill();
    }
  }

  // -------------------------------------------------------------- terrain
  drawTerrain(biome, time) {
    const cell = 72, R = 23;
    const cx = Math.round(this.cam.x / cell) * cell;
    const cz = Math.round(this.cam.z / cell) * cell;
    const heights = [];
    for (let j = -R; j <= R; j++) {
      heights.push([]);
      for (let i = -R; i <= R; i++) {
        heights[j + R].push(terrainHeight(biome, cx + i * cell, cz + j * cell));
      }
    }
    const quads = [];
    const sunX = Math.sin(biome.sunAz), sunZ = -Math.cos(biome.sunAz);
    for (let j = 0; j < R * 2; j++) for (let i = 0; i < R * 2; i++) {
      const x0 = cx + (i - R) * cell, z0 = cz + (j - R) * cell;
      const h00 = heights[j][i], h10 = heights[j][i + 1], h01 = heights[j + 1][i], h11 = heights[j + 1][i + 1];
      const midH = (h00 + h10 + h01 + h11) / 4;
      const depth = this.depthOf(x0 + cell / 2, midH, z0 + cell / 2);
      if (depth < -cell) continue;
      quads.push({ x0, z0, h00, h10, h01, h11, midH, depth });
    }
    quads.sort((a, b) => b.depth - a.depth);
    for (const q of quads) {
      const fogT = clamp((q.depth - 700) / 2400, 0, 0.88);
      const isWater = biome.water > -20 && q.midH < biome.water + 0.5;
      if (isWater) {
        const wy = biome.water;
        const sparkle = hash2(Math.floor(q.x0 / cell), Math.floor(q.z0 / cell) + Math.floor(time * 2));
        const base = biome.time === 'night' ? '#0d2242' : biome.id === 'storm' ? '#2c4453'
          : biome.id === 'volcano' ? '#3d2c33' : '#1f6f9e';
        const glint = sparkle > 0.9 ? 0.30 : sparkle * 0.07;
        this.wpoly([[q.x0, wy, q.z0], [q.x0 + cell, wy, q.z0], [q.x0 + cell, wy, q.z0 + cell], [q.x0, wy, q.z0 + cell]],
          shade(base, 0.9 + glint, biome.fog, fogT));
        continue;
      }
      const slope = Math.abs(q.h10 - q.h00) + Math.abs(q.h01 - q.h00);
      const n = hash2(Math.floor(q.x0 / cell), Math.floor(q.z0 / cell), 3);
      let col;
      if (q.midH > biome.base + biome.relief * 0.92 && biome.id !== 'desert' && biome.id !== 'canyon') col = biome.snow;
      else if (slope > 34) col = biome.rock;
      else if (biome.water > -20 && q.midH < biome.water + 4) col = biome.sand;
      else col = biome.ground[Math.floor(n * biome.ground.length) % biome.ground.length];
      if (biome.id === 'volcano' && n > 0.93 && q.midH > 40) col = '#ff6a1f'; // lava seams
      // Lambert-ish shading from the height gradient against the sun.
      const gx = (q.h10 - q.h00) / cell, gz = (q.h01 - q.h00) / cell;
      const light = clamp(biome.ambient + (-gx * sunX - gz * sunZ) * 1.5 + 0.28, 0.3, 1.25);
      const y = (h) => Math.max(h, biome.water - 2);
      this.wpoly([[q.x0, y(q.h00), q.z0], [q.x0 + cell, y(q.h10), q.z0],
                  [q.x0 + cell, y(q.h11), q.z0 + cell], [q.x0, y(q.h01), q.z0 + cell]],
        shade(col, light, biome.fog, fogT));
    }
  }

  // -------------------------------------------------------------- scatter
  drawScatter(biome, time, queue) {
    const cell = 82, range = 1550;
    const cx = Math.round(this.cam.x / cell), cz = Math.round(this.cam.z / cell);
    const n = Math.ceil(range / cell);
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
      const gx = cx + i, gz = cz + j;
      const x = gx * cell + hash2(gx, gz, 1) * 60, z = gz * cell + hash2(gx, gz, 2) * 60;
      if (Math.hypot(x, z) < 330) continue; // keep the airfield clear
      const h = terrainHeight(biome, x, z);
      const depth = this.depthOf(x, h, z);
      if (depth < 10 || depth > range) continue;
      const roll = hash2(gx, gz, 4);
      if (biome.buildings > 0 && roll < biome.buildings * 0.88 && h > biome.water + 1) {
        queue.push({ depth, draw: () => this.drawBuilding(biome, x, h, z, gx, gz, time) });
      } else if (roll < biome.trees * 0.8 && h > biome.water + 2) {
        queue.push({ depth, draw: () => this.drawTree(biome, x, h, z, gx, gz) });
      } else if (biome.id === 'desert' && roll > 0.94 && h > 10) {
        queue.push({ depth, draw: () => this.drawPalm(x, h, z, gx, gz) });
      }
    }
  }
  drawTree(biome, x, h, z, gx, gz) {
    const s = 9 + hash2(gx, gz, 5) * 10;
    const fogT = clamp((this.depthOf(x, h, z) - 700) / 2400, 0, 0.85);
    const leaf = biome.id === 'aurora' || biome.id === 'storm' ? '#1e4034'
      : biome.id === 'volcano' ? '#2e2a26' : '#256b38';
    this.wpoly([[x - s * 0.16, h, z], [x + s * 0.16, h, z], [x + s * 0.1, h + s * 0.4, z], [x - s * 0.1, h + s * 0.4, z]],
      shade('#5a4230', 0.9, biome.fog, fogT));
    for (let tier = 0; tier < 3; tier++) {
      const w = s * (0.62 - tier * 0.16), y0 = h + s * (0.3 + tier * 0.34), y1 = y0 + s * 0.62;
      this.wpoly([[x - w, y0, z], [x + w, y0, z], [x, y1, z]], shade(leaf, 0.85 + tier * 0.22, biome.fog, fogT));
    }
  }
  drawPalm(x, h, z, gx, gz) {
    const s = 11 + hash2(gx, gz, 6) * 6;
    this.wpoly([[x - 0.5, h, z], [x + 0.5, h, z], [x + 2.2, h + s, z], [x + 1.4, h + s, z]], '#7a5c38');
    const top = this.project(x + 1.8, h + s, z);
    if (!top) return;
    const ctx = this.ctx;
    ctx.strokeStyle = '#2e8a4a'; ctx.lineWidth = Math.max(1.5, top.s * 0.5);
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2;
      ctx.beginPath(); ctx.moveTo(top.x, top.y);
      ctx.quadraticCurveTo(top.x + Math.cos(a) * top.s * 4, top.y - top.s * 2.2,
        top.x + Math.cos(a) * top.s * 6.5, top.y + top.s * 1.6);
      ctx.stroke();
    }
  }
  drawBuilding(biome, x, h, z, gx, gz, time) {
    const w = 26 + hash2(gx, gz, 7) * 30, d = 26 + hash2(gx, gz, 8) * 30;
    const bh = 34 + Math.pow(hash2(gx, gz, 9), 1.6) * 150;
    const fogT = clamp((this.depthOf(x, h, z) - 600) / 2200, 0, 0.85);
    const night = biome.time === 'night';
    const wall = night ? '#2a3854' : '#8b93a3';
    const wall2 = night ? '#1e2a42' : '#6f7787';
    const roof = night ? '#35466a' : '#565e6e';
    // Two visible walls + roof, painter order handled by the queue.
    this.wpoly([[x - w / 2, h, z + d / 2], [x + w / 2, h, z + d / 2], [x + w / 2, h + bh, z + d / 2], [x - w / 2, h + bh, z + d / 2]],
      shade(wall, 1, biome.fog, fogT));
    this.wpoly([[x + w / 2, h, z - d / 2], [x + w / 2, h, z + d / 2], [x + w / 2, h + bh, z + d / 2], [x + w / 2, h + bh, z - d / 2]],
      shade(wall2, 1, biome.fog, fogT));
    this.wpoly([[x - w / 2, h + bh, z - d / 2], [x + w / 2, h + bh, z - d / 2], [x + w / 2, h + bh, z + d / 2], [x - w / 2, h + bh, z + d / 2]],
      shade(roof, 1, biome.fog, fogT));
    if (night) {
      // Lit windows on the south face + a neon roof edge.
      const ctx = this.ctx;
      const cols = 5, rows = Math.max(3, Math.floor(bh / 16));
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        if (hash2(gx * 31 + c, gz * 17 + r, 12) < 0.32) continue;
        const wx = x - w / 2 + (c + 0.5) * w / cols, wy = h + (r + 0.6) * bh / rows;
        const p = this.project(wx, wy, z + d / 2 + 0.4);
        if (!p) continue;
        ctx.fillStyle = hash2(c, r, 13) > 0.8 ? '#7df0ff' : '#ffd98a';
        const s = clamp(p.s * 2.3, 1.2, 6.5);
        ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s * 1.3);
      }
      const neon = ['#ff4fa3', '#37e0c8', '#ffb020', '#7d8cff'][Math.floor(hash2(gx, gz, 14) * 4)];
      const a = this.project(x - w / 2, h + bh, z + d / 2), b = this.project(x + w / 2, h + bh, z + d / 2);
      if (a && b) { ctx.strokeStyle = neon; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
    }
  }

  // -------------------------------------------------------------- airfield
  drawRunway(biome, time) {
    const y = Math.max(biome.water + 3, 4) + 0.4;
    const L = 620, W = 46;
    this.wpoly([[-W / 2, y, -L / 2], [W / 2, y, -L / 2], [W / 2, y, L / 2], [-W / 2, y, L / 2]], '#333a42');
    this.wpoly([[-W / 2 - 14, y - 0.2, -L / 2 - 30], [W / 2 + 14, y - 0.2, -L / 2 - 30],
                [W / 2 + 14, y - 0.2, L / 2 + 30], [-W / 2 - 14, y - 0.2, L / 2 + 30]], 'rgba(0,0,0,0.18)');
    // Threshold piano keys, centreline dashes, touchdown zone marks.
    for (let i = -3; i <= 3; i++) {
      if (!i) continue;
      this.wpoly([[i * 5.4 - 1.6, y + 0.15, L / 2 - 8], [i * 5.4 + 1.6, y + 0.15, L / 2 - 8],
                  [i * 5.4 + 1.6, y + 0.15, L / 2 - 42], [i * 5.4 - 1.6, y + 0.15, L / 2 - 42]], '#eef2f6');
    }
    for (let z = -L / 2 + 30; z < L / 2 - 60; z += 52) {
      this.wpoly([[-1.1, y + 0.15, z], [1.1, y + 0.15, z], [1.1, y + 0.15, z + 26], [-1.1, y + 0.15, z + 26]], '#f5f8fb');
    }
    for (const sx of [-11, 11]) {
      this.wpoly([[sx - 2.4, y + 0.15, L / 2 - 150], [sx + 2.4, y + 0.15, L / 2 - 150],
                  [sx + 2.4, y + 0.15, L / 2 - 105], [sx - 2.4, y + 0.15, L / 2 - 105]], '#f5f8fb');
    }
    // Edge lights + PAPI.
    const ctx = this.ctx;
    for (let z = -L / 2; z <= L / 2; z += 62) for (const sx of [-W / 2 - 3, W / 2 + 3]) {
      const p = this.project(sx, y + 1, z);
      if (p) { ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.s * 0.8, 1, 4), 0, 7); ctx.fill(); }
    }
    // Hangars and a tower beside the strip.
    for (let i = 0; i < 3; i++) {
      const hx = 95 + i * 62, hz = 120 - i * 30;
      this.wpoly([[hx - 24, y, hz + 18], [hx + 24, y, hz + 18], [hx + 24, y + 15, hz + 18], [hx - 24, y + 15, hz + 18]], '#7d8894');
      this.wpoly([[hx - 26, y + 15, hz - 18], [hx + 26, y + 15, hz - 18], [hx + 26, y + 15, hz + 18], [hx - 26, y + 15, hz + 18]], '#4d5866');
    }
    const tx = -110, tz = 60;
    this.wpoly([[tx - 7, y, tz + 7], [tx + 7, y, tz + 7], [tx + 7, y + 42, tz + 7], [tx - 7, y + 42, tz + 7]], '#aab4c0');
    this.wpoly([[tx - 10, y + 42, tz - 10], [tx + 10, y + 42, tz - 10], [tx + 10, y + 42, tz + 10], [tx - 10, y + 42, tz + 10]], '#22344a');
    const beacon = this.project(tx, y + 50, tz);
    if (beacon && Math.sin(time * 3) > 0) {
      ctx.fillStyle = '#37e0c8'; ctx.beginPath(); ctx.arc(beacon.x, beacon.y, 4, 0, 7); ctx.fill();
    }
  }

  // -------------------------------------------------------------- carrier
  drawCarrier(deck, time) {
    const ctx = this.ctx;
    const fx = Math.sin(deck.heading), fz = -Math.cos(deck.heading);
    const rx = -fz, rz = fx;
    const P = (along, lateral, y) => [deck.x + fx * along + rx * lateral, y, deck.z + fz * along + rz * lateral];
    const L = deck.length, W = deck.width, dy = deck.deckY;
    // Wake: foam V trailing astern.
    for (let i = 0; i < 7; i++) {
      const a0 = -L / 2 - i * 46, spread = W * 0.30 + i * 12;
      const alpha = 0.20 - i * 0.022;
      this.wpoly([P(a0, -spread, 0.6), P(a0, spread, 0.6), P(a0 - 48, spread + 15, 0.6), P(a0 - 48, -spread - 15, 0.6)],
        `rgba(235,248,255,${alpha})`);
    }
    // Hull sides and bow.
    this.wpoly([P(-L / 2, -W / 2 + 6, 0), P(L / 2 - 40, -W / 2 + 6, 0), P(L / 2, 0, dy - 6), P(L / 2 - 30, -W / 2, dy), P(-L / 2, -W / 2, dy)], '#39434e');
    this.wpoly([P(-L / 2, W / 2 - 6, 0), P(-L / 2, W / 2, dy), P(L / 2 - 30, W / 2, dy), P(L / 2, 0, dy - 6), P(L / 2 - 40, W / 2 - 6, 0)], '#2c343e');
    this.wpoly([P(-L / 2, -W / 2 + 6, 0), P(-L / 2, W / 2 - 6, 0), P(-L / 2, W / 2, dy), P(-L / 2, -W / 2, dy)], '#454f5a');
    // Flight deck with angled landing strip.
    this.wpoly([P(-L / 2, -W / 2, dy), P(L / 2 - 30, -W / 2, dy), P(L / 2, 0, dy), P(L / 2 - 30, W / 2, dy), P(-L / 2, W / 2, dy)], '#2e353d');
    const ang = 0.16, ax = Math.cos(ang), az = Math.sin(ang);
    const strip = (along, lat) => P(along * ax - lat * az, along * az + lat * ax - 6, dy + 0.25);
    this.wpoly([strip(-L / 2 + 6, -15), strip(L / 2 - 70, -15), strip(L / 2 - 70, 15), strip(-L / 2 + 6, 15)], '#39424c');
    for (let a = -L / 2 + 26; a < L / 2 - 90; a += 34) {
      this.wpoly([strip(a, -1.2), strip(a + 17, -1.2), strip(a + 17, 1.2), strip(a, 1.2)], '#f2f5f8');
    }
    // Arrestor wires, wire 3 highlighted.
    [-55, -43, -31, -19].forEach((w, i) => {
      this.wpoly([strip(w - 1, -15), strip(w + 1, -15), strip(w + 1, 15), strip(w - 1, 15)],
        i === 2 ? '#ffd23e' : '#c8d2dc');
    });
    // Deck edge lights.
    for (let a = -L / 2; a <= L / 2 - 30; a += 26) for (const lat of [-W / 2, W / 2]) {
      const p = this.project(...P(a, lat, dy + 1));
      if (p) { ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.s * 0.9, 1, 4), 0, 7); ctx.fill(); }
    }
    // Island superstructure with lit bridge windows and mast.
    const ix = 30, iz = W / 2 - 9;
    this.wpoly([P(ix - 34, iz - 7, dy), P(ix + 34, iz - 7, dy), P(ix + 34, iz - 7, dy + 30), P(ix - 34, iz - 7, dy + 30)], '#4a545f');
    this.wpoly([P(ix - 34, iz + 7, dy), P(ix - 34, iz + 7, dy + 30), P(ix + 34, iz + 7, dy + 30), P(ix + 34, iz + 7, dy)], '#39434e');
    this.wpoly([P(ix - 34, iz - 7, dy + 30), P(ix + 34, iz - 7, dy + 30), P(ix + 34, iz + 7, dy + 30), P(ix - 34, iz + 7, dy + 30)], '#57626e');
    for (let i = 0; i < 8; i++) {
      const p = this.project(...P(ix - 28 + i * 8, iz - 7.6, dy + 25));
      if (p) { ctx.fillStyle = '#bfe9ff'; const s = clamp(p.s * 2.4, 1.5, 7); ctx.fillRect(p.x - s / 2, p.y - s / 3, s, s * 0.66); }
    }
    const mastTop = this.project(...P(ix, iz, dy + 58));
    const mastBase = this.project(...P(ix, iz, dy + 30));
    if (mastTop && mastBase) {
      ctx.strokeStyle = '#20262e'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(mastBase.x, mastBase.y); ctx.lineTo(mastTop.x, mastTop.y); ctx.stroke();
      if (Math.sin(time * 4) > 0.3) { ctx.fillStyle = '#ff4f4f'; ctx.beginPath(); ctx.arc(mastTop.x, mastTop.y, 4, 0, 7); ctx.fill(); }
    }
    // Parked jets on deck.
    for (const [pa, pl] of [[95, 22], [130, 24], [-105, 24]]) {
      const c = P(pa, pl, dy + 2.2);
      this.drawAircraftModel({ x: c[0], y: c[1], z: c[2], heading: deck.heading, pitch: 0, roll: 0, gear: true },
        { body: '#9fb2c4', accent: '#d63a2f', wing: '#8799ac', kind: 'sport jet' }, time, 0.8);
    }
  }

  // -------------------------------------------------------------- objectives
  drawRing(ring, state, time) {
    const ctx = this.ctx;
    const seg = 22, r = ring.radius, tube = Math.max(1.1, r * 0.055);
    const fx = Math.sin(ring.heading), fz = -Math.cos(ring.heading);
    const rx = -fz, rz = fx;
    const col = state === 'next' ? '#ffb020' : state === 'done' ? '#3ddc84' : '#37c8e0';
    const pulse = state === 'next' ? 1 + Math.sin(time * 5) * 0.03 : 1;
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
      const pt = (a, rr) => [ring.x + rx * Math.cos(a) * rr * pulse, ring.y + Math.sin(a) * rr * pulse, ring.z + rz * Math.cos(a) * rr * pulse];
      const light = 0.72 + 0.4 * Math.max(0, Math.sin(a0));
      this.wpoly([pt(a0, r - tube), pt(a1, r - tube), pt(a1, r + tube), pt(a0, r + tube)],
        shade(col, light, '#000000', 0));
    }
    const c = this.project(ring.x, ring.y, ring.z);
    if (c && state === 'next') {
      ctx.strokeStyle = 'rgba(255,176,32,0.9)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(c.x, c.y, clamp(c.s * 2.2, 3, 14), 0, 7); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(c.x, c.y, 2.4, 0, 7); ctx.fill();
    }
  }
  drawGate(gate, state, time) {
    // Beacon gate: two pylons + light beam arch (storm / alpine).
    const fx = Math.sin(gate.heading), fz = -Math.cos(gate.heading);
    const rx = -fz, rz = fx, r = gate.radius;
    const col = state === 'next' ? '#ffd23e' : state === 'done' ? '#3ddc84' : '#7d8cff';
    for (const s of [-1, 1]) {
      const x = gate.x + rx * r * s, z = gate.z + rz * r * s;
      const gy = gate.y - r - 30;
      this.wpoly([[x - 2, gy, z], [x + 2, gy, z], [x + 1.2, gate.y + r * 0.4, z], [x - 1.2, gate.y + r * 0.4, z]], '#3a4350');
      const p = this.project(x, gate.y + r * 0.4, z);
      if (p) {
        this.ctx.fillStyle = col;
        this.ctx.beginPath(); this.ctx.arc(p.x, p.y, clamp(p.s * 2.4, 2.5, 10) * (state === 'next' ? 1 + Math.sin(time * 6) * 0.25 : 1), 0, 7); this.ctx.fill();
      }
    }
    const a = this.project(gate.x - rx * r, gate.y + r * 0.4, gate.z - rz * r);
    const b = this.project(gate.x + rx * r, gate.y + r * 0.4, gate.z + rz * r);
    if (a && b) {
      this.ctx.strokeStyle = col; this.ctx.globalAlpha = state === 'next' ? 0.95 : 0.55; this.ctx.lineWidth = 3;
      this.ctx.setLineDash([10, 7]); this.ctx.beginPath(); this.ctx.moveTo(a.x, a.y); this.ctx.lineTo(b.x, b.y); this.ctx.stroke();
      this.ctx.setLineDash([]); this.ctx.globalAlpha = 1;
    }
    this.drawRing({ ...gate, radius: r * 0.92 }, state, time);
  }
  drawPad(pad, state, time) {
    // Rooftop cargo pad: platform, ring, H, beacon column of light.
    const y = pad.y, r = pad.radius;
    const col = state === 'next' ? '#ffb020' : state === 'done' ? '#3ddc84' : '#37e0c8';
    // Tower under the pad so it reads as a rooftop, with lit windows at night.
    const baseY = Math.max(0, y - 190);
    this.wpoly([[pad.x - r, baseY, pad.z + r], [pad.x + r, baseY, pad.z + r], [pad.x + r, y, pad.z + r], [pad.x - r, y, pad.z + r]], '#141d2e');
    this.wpoly([[pad.x + r, baseY, pad.z - r], [pad.x + r, baseY, pad.z + r], [pad.x + r, y, pad.z + r], [pad.x + r, y, pad.z - r]], '#0f1624');
    for (let wy = baseY + 14; wy < y - 8; wy += 15) {
      for (let i = -2; i <= 2; i++) {
        if (hash2(pad.x + i * 7, wy, 15) < 0.4) continue;
        const p = this.project(pad.x + i * r * 0.36, wy, pad.z + r + 0.4);
        if (p) {
          this.ctx.fillStyle = hash2(i, wy, 16) > 0.8 ? '#7df0ff' : '#ffd98a';
          const s = clamp(p.s * 1.8, 1, 5);
          this.ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s * 1.3);
        }
      }
    }
    this.wpoly([[pad.x - r, y, pad.z - r], [pad.x + r, y, pad.z - r], [pad.x + r, y, pad.z + r], [pad.x - r, y, pad.z + r]], '#222b3d');
    const seg = 20;
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
      this.wpoly([
        [pad.x + Math.cos(a0) * r * 0.78, y + 0.5, pad.z + Math.sin(a0) * r * 0.78],
        [pad.x + Math.cos(a1) * r * 0.78, y + 0.5, pad.z + Math.sin(a1) * r * 0.78],
        [pad.x + Math.cos(a1) * r * 0.92, y + 0.5, pad.z + Math.sin(a1) * r * 0.92],
        [pad.x + Math.cos(a0) * r * 0.92, y + 0.5, pad.z + Math.sin(a0) * r * 0.92]], col);
    }
    this.wpoly([[pad.x - 6, y + 0.6, pad.z - 9], [pad.x - 2.6, y + 0.6, pad.z - 9], [pad.x - 2.6, y + 0.6, pad.z + 9], [pad.x - 6, y + 0.6, pad.z + 9]], '#f2f5f8');
    this.wpoly([[pad.x + 2.6, y + 0.6, pad.z - 9], [pad.x + 6, y + 0.6, pad.z - 9], [pad.x + 6, y + 0.6, pad.z + 9], [pad.x + 2.6, y + 0.6, pad.z + 9]], '#f2f5f8');
    this.wpoly([[pad.x - 2.6, y + 0.6, pad.z - 2], [pad.x + 2.6, y + 0.6, pad.z - 2], [pad.x + 2.6, y + 0.6, pad.z + 2], [pad.x - 2.6, y + 0.6, pad.z + 2]], '#f2f5f8');
    if (state === 'next') {
      const top = this.project(pad.x, y + 150, pad.z), bot = this.project(pad.x, y, pad.z);
      if (top && bot) {
        const g = this.ctx.createLinearGradient(bot.x, bot.y, top.x, top.y);
        g.addColorStop(0, 'rgba(255,176,32,0.5)'); g.addColorStop(1, 'rgba(255,176,32,0)');
        this.ctx.fillStyle = g;
        const wdt = clamp(bot.s * 7, 4, 46);
        this.ctx.fillRect(bot.x - wdt / 2, top.y, wdt, bot.y - top.y);
      }
    }
  }
  drawRescueTarget(t, state, time) {
    // Stranded crew: raft/boat, orange flare smoke, pulsing ring.
    const y = t.y;
    this.wpoly([[t.x - 9, y + 1, t.z - 4], [t.x + 9, y + 1, t.z - 4], [t.x + 6, y + 3.4, t.z + 4], [t.x - 6, y + 3.4, t.z + 4]], '#e8641f');
    this.wpoly([[t.x - 3, y + 3.4, t.z - 2.4], [t.x + 3, y + 3.4, t.z - 2.4], [t.x + 3, y + 6.4, t.z + 2.4], [t.x - 3, y + 6.4, t.z + 2.4]], '#f2f5f8');
    const seg = 18, r = 30 + Math.sin(time * 3) * 4;
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
      this.wpoly([
        [t.x + Math.cos(a0) * r, y + 1.2, t.z + Math.sin(a0) * r],
        [t.x + Math.cos(a1) * r, y + 1.2, t.z + Math.sin(a1) * r],
        [t.x + Math.cos(a1) * (r + 3), y + 1.2, t.z + Math.sin(a1) * (r + 3)],
        [t.x + Math.cos(a0) * (r + 3), y + 1.2, t.z + Math.sin(a0) * (r + 3)]],
        state === 'done' ? '#3ddc84' : '#ffb020');
    }
    const flare = this.project(t.x, y + 16 + Math.sin(time * 2.2) * 2, t.z);
    if (flare) {
      this.ctx.fillStyle = 'rgba(255,110,40,0.9)';
      this.ctx.beginPath(); this.ctx.arc(flare.x, flare.y, clamp(flare.s * 2, 2, 9), 0, 7); this.ctx.fill();
    }
  }
  drawOrb(orb, state, time) {
    const p = this.project(orb.x, orb.y + Math.sin(time * 2 + orb.x) * 3, orb.z);
    if (!p) return;
    const r = clamp(p.s * 5.5, 3, 30);
    const g = this.ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, r * 2.1);
    g.addColorStop(0, 'rgba(255,240,180,0.95)');
    g.addColorStop(0.35, state === 'done' ? 'rgba(61,220,132,0.55)' : 'rgba(255,190,60,0.55)');
    g.addColorStop(1, 'rgba(255,190,60,0)');
    this.ctx.fillStyle = g;
    this.ctx.beginPath(); this.ctx.arc(p.x, p.y, r * 2.1, 0, 7); this.ctx.fill();
    this.ctx.fillStyle = '#fff7dd';
    this.ctx.beginPath(); this.ctx.arc(p.x, p.y, r * 0.42, 0, 7); this.ctx.fill();
  }
  drawCrowd(time) {
    // Airshow crowd line + tents + flags along the display line.
    const ctx = this.ctx;
    for (let i = 0; i < 46; i++) {
      const x = -420 + i * 19, z = 210 + (i % 3) * 9;
      const p = this.project(x, 6, z);
      if (!p) continue;
      const bob = Math.abs(Math.sin(time * 3 + i * 1.7)) * clamp(p.s * 1.4, 0, 5);
      ctx.fillStyle = ['#e84f4f', '#4f8ae8', '#f2c94c', '#3ddc84', '#f2f5f8'][i % 5];
      const s = clamp(p.s * 2.2, 1.5, 8);
      ctx.fillRect(p.x - s / 2, p.y - bob, s, s * 1.5);
      ctx.fillStyle = '#f0c8a0';
      ctx.beginPath(); ctx.arc(p.x, p.y - bob - s * 0.4, s * 0.42, 0, 7); ctx.fill();
    }
    for (let i = 0; i < 5; i++) {
      const x = -360 + i * 180, z = 262;
      this.wpoly([[x - 26, 4, z], [x + 26, 4, z], [x, 26, z]], i % 2 ? '#e84f4f' : '#f2f5f8');
      const fp = this.project(x, 44, z);
      const fb = this.project(x, 24, z);
      if (fp && fb) {
        ctx.strokeStyle = '#333'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(fb.x, fb.y); ctx.lineTo(fp.x, fp.y); ctx.stroke();
        ctx.fillStyle = ['#ffb020', '#37e0c8', '#ff4fa3'][i % 3];
        ctx.beginPath(); ctx.moveTo(fp.x, fp.y);
        ctx.lineTo(fp.x + 20 + Math.sin(time * 6 + i) * 4, fp.y + 5);
        ctx.lineTo(fp.x, fp.y + 11); ctx.closePath(); ctx.fill();
      }
    }
  }

  // -------------------------------------------------------------- aircraft
  // Detailed polygon model per aircraft type: tapered fuselage, canopy,
  // wings (long glider wing, biplane double wing + struts, cargo high wing),
  // tail, prop disc or jet intake, gear legs, seaplane floats, livery.
  drawAircraftModel(plane, ac, time, scale = 1) {
    const h = plane.heading, p = plane.pitch, r = plane.roll;
    const fx = Math.sin(h) * Math.cos(p), fy = Math.sin(p), fz = -Math.cos(h) * Math.cos(p);
    let rx = Math.cos(h), ry = 0, rz = Math.sin(h);
    let ux = ry * fz - rz * fy, uy = rz * fx - rx * fz, uz = rx * fy - ry * fx;
    const cr = Math.cos(r), sr = Math.sin(r);
    const R = [rx * cr + ux * sr, ry * cr + uy * sr, rz * cr + uz * sr];
    const U = [ux * cr - rx * sr, uy * cr - ry * sr, uz * cr - rz * sr];
    const F = [fx, fy, fz];
    // Local: x right, y up, z aft (nose at -z). World = pos + R*x + U*y - F*z.
    const V = (x, y, z) => [
      plane.x + (R[0] * x + U[0] * y - F[0] * z) * scale,
      plane.y + (R[1] * x + U[1] * y - F[1] * z) * scale,
      plane.z + (R[2] * x + U[2] * y - F[2] * z) * scale,
    ];
    const parts = [];
    const box = (cx, cy, cz, sx, sy, sz, col, colTop) => {
      const x0 = cx - sx / 2, x1 = cx + sx / 2, y0 = cy - sy / 2, y1 = cy + sy / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
      const faces = [
        [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], // top
        [[x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0]], // bottom
        [[x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1]], // left
        [[x1, y0, z1], [x1, y1, z1], [x1, y1, z0], [x1, y0, z0]], // right
        [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], // nose side
        [[x1, y0, z1], [x0, y0, z1], [x0, y1, z1], [x1, y1, z1]], // tail side
      ];
      faces.forEach((f, i) => {
        const c = f.reduce((a, v) => [a[0] + v[0] / 4, a[1] + v[1] / 4, a[2] + v[2] / 4], [0, 0, 0]);
        const w = V(...c);
        parts.push({ depth: this.depthOf(...w), pts: f.map((v) => V(...v)),
          fill: shade(i === 0 && colTop ? colTop : col, [1.12, 0.55, 0.82, 0.95, 1.0, 0.7][i], '#000000', 0) });
      });
    };
    const jet = ac.kind.includes('jet') || ac.kind.includes('courier');
    const span = ac.kind.includes('glider') ? 21 : ac.kind.includes('cargo') ? 16.5
      : ac.kind.includes('biplane') ? 10.5 : ac.kind.includes('seaplane') ? 14 : 12.5;
    const len = ac.kind.includes('cargo') ? 15 : ac.kind.includes('glider') ? 11 : 12;
    // Fuselage: nose, cabin, tapering tail cone.
    box(0, 0, -len * 0.30, 1.7, 1.9, len * 0.42, ac.body, ac.body);
    box(0, 0.15, len * 0.05, 2.0, 2.2, len * 0.34, ac.body, ac.body);
    box(0, 0.35, len * 0.36, 1.15, 1.35, len * 0.34, ac.body, ac.body);
    // Canopy glass.
    box(0, 1.15, -len * 0.10, 1.35, 0.95, len * 0.26, '#17384f', '#7fd4ff');
    // Main wing(s).
    const wingY = ac.kind.includes('cargo') || ac.kind.includes('seaplane') ? 1.25 : -0.25;
    box(0, wingY, -len * 0.04, span, 0.34, 2.5, ac.wing, ac.wing);
    box(-span / 2 + 0.7, wingY, -len * 0.04, 1.5, 0.4, 2.5, ac.accent, ac.accent);
    box(span / 2 - 0.7, wingY, -len * 0.04, 1.5, 0.4, 2.5, ac.accent, ac.accent);
    if (ac.biplane) {
      box(0, wingY + 2.3, -len * 0.04, span * 0.94, 0.32, 2.3, ac.wing, ac.wing);
      for (const sx of [-span * 0.36, -span * 0.14, span * 0.14, span * 0.36]) {
        box(sx, wingY + 1.15, -len * 0.04, 0.22, 2.3, 0.22, '#3a2c20', '#3a2c20');
      }
    }
    // Tailplane + fin with accent flash.
    box(0, 0.75, len * 0.46, span * 0.36, 0.28, 1.7, ac.wing, ac.wing);
    box(0, 1.7, len * 0.46, 0.3, 2.2, 2.0, ac.body, ac.accent);
    // Engine: prop disc + spinner, or jet intake + exhaust glow.
    if (jet) {
      box(0, -0.15, -len * 0.52, 1.5, 1.5, 0.7, '#141a21', '#232c36');
      box(0, 0.2, len * 0.53, 0.85, 0.85, 0.45, '#c65a24', '#e88a4a');
    } else {
      const nose = V(0, 0, -len * 0.55);
      const np = this.project(...nose);
      if (np) {
        const pr = clamp(np.s * (ac.kind.includes('cargo') ? 2.6 : 3.1) * scale, 2, 130);
        parts.push({ depth: this.depthOf(...nose) - 0.5, draw: () => {
          const ctx = this.ctx;
          ctx.fillStyle = 'rgba(210,225,238,0.20)';
          ctx.beginPath(); ctx.ellipse(np.x, np.y, pr, pr * 0.96, 0, 0, 7); ctx.fill();
          ctx.strokeStyle = 'rgba(40,48,58,0.75)'; ctx.lineWidth = Math.max(2, pr * 0.07);
          const a = time * 41;
          for (let i = 0; i < 3; i++) {
            const aa = a + i * Math.PI * 2 / 3;
            ctx.beginPath(); ctx.moveTo(np.x, np.y);
            ctx.lineTo(np.x + Math.cos(aa) * pr, np.y + Math.sin(aa) * pr * 0.96); ctx.stroke();
          }
          ctx.fillStyle = ac.accent;
          ctx.beginPath(); ctx.arc(np.x, np.y, Math.max(2.5, pr * 0.14), 0, 7); ctx.fill();
        } });
      }
      if (ac.kind.includes('cargo')) { // wing-mounted twin props
        for (const sx of [-span * 0.3, span * 0.3]) {
          box(sx, wingY - 0.3, -len * 0.16, 1.2, 1.3, 3.4, ac.body, ac.accent);
          const ep = this.project(...V(sx, wingY - 0.3, -len * 0.34));
          if (ep) parts.push({ depth: this.depthOf(...V(sx, wingY, -len * 0.3)), draw: () => {
            const ctx = this.ctx;
            ctx.fillStyle = 'rgba(210,225,238,0.18)';
            ctx.beginPath(); ctx.arc(ep.x, ep.y, clamp(ep.s * 2.4 * scale, 2, 90), 0, 7); ctx.fill();
          } });
        }
      }
    }
    // Gear legs + wheels, or seaplane floats.
    if (ac.floats) {
      for (const sx of [-1.9, 1.9]) {
        box(sx, -2.5, -len * 0.02, 0.95, 1.0, len * 0.72, ac.accent, ac.body);
        box(sx * 0.55, -1.3, -len * 0.18, 0.24, 1.7, 0.24, '#3a4350', '#3a4350');
        box(sx * 0.55, -1.3, len * 0.16, 0.24, 1.7, 0.24, '#3a4350', '#3a4350');
      }
    } else if (plane.gear) {
      for (const sx of [-1.7, 1.7]) {
        box(sx, -1.65, -len * 0.05, 0.3, 1.9, 0.3, '#c8d2dc', '#c8d2dc');
        box(sx, -2.75, -len * 0.05, 0.62, 1.05, 1.05, '#161c22', '#2c343e');
      }
      box(0, -1.8, -len * 0.38, 0.26, 1.7, 0.26, '#c8d2dc', '#c8d2dc');
      box(0, -2.8, -len * 0.38, 0.5, 0.85, 0.85, '#161c22', '#2c343e');
    }
    // Navigation lights: red left, green right, white tail strobe.
    const nav = [[-span / 2, wingY, -len * 0.04, '#ff3b30'], [span / 2, wingY, -len * 0.04, '#30ff70'],
                 [0, 0.8, len * 0.55, Math.sin(time * 7) > 0.6 ? '#ffffff' : '#8899aa']];
    for (const [lx, ly, lz, col] of nav) {
      const w = V(lx, ly, lz), pp = this.project(...w);
      if (pp) parts.push({ depth: this.depthOf(...w) - 0.4, draw: () => {
        this.ctx.fillStyle = col;
        this.ctx.beginPath(); this.ctx.arc(pp.x, pp.y, clamp(pp.s * 0.42 * scale, 1.6, 7), 0, 7); this.ctx.fill();
      } });
    }
    parts.sort((a, b) => b.depth - a.depth);
    for (const part of parts) {
      if (part.draw) part.draw();
      else this.wpoly(part.pts, part.fill);
    }
  }

  // -------------------------------------------------------------- atmosphere
  drawClouds(biome, time) {
    if (biome.cloud < 0.05) return;
    const ctx = this.ctx;
    const cell = 620, range = 3;
    const cx = Math.round(this.cam.x / cell), cz = Math.round(this.cam.z / cell);
    const dark = biome.id === 'storm';
    for (let j = -range; j <= range; j++) for (let i = -range; i <= range; i++) {
      const gx = cx + i, gz = cz + j;
      if (hash2(gx, gz, 21) > biome.cloud) continue;
      const x = gx * cell + hash2(gx, gz, 22) * 380 + Math.sin(time * 0.02 + gx) * 12;
      const z = gz * cell + hash2(gx, gz, 23) * 380;
      const y = dark ? 330 + hash2(gx, gz, 24) * 90 : 400 + hash2(gx, gz, 24) * 170;
      const p = this.project(x, y, z);
      if (!p || p.z < 120) continue;
      const w = clamp(p.s * (150 + hash2(gx, gz, 25) * 130), 30, 620);
      const alpha = clamp(1.25 - p.z / 2600, 0.16, 0.82);
      ctx.fillStyle = dark ? `rgba(52,64,78,${alpha})`
        : biome.time === 'night' ? `rgba(38,52,84,${alpha * 0.8})` : `rgba(255,255,255,${alpha})`;
      for (let puff = 0; puff < 5; puff++) {
        const px = p.x + (puff - 2) * w * 0.24, py = p.y + Math.sin(puff * 2.1 + gx) * w * 0.045;
        ctx.beginPath();
        ctx.ellipse(px, py, w * (0.30 - Math.abs(puff - 2) * 0.045), w * 0.115, 0, 0, 7);
        ctx.fill();
      }
      if (!dark && biome.time !== 'night') {
        ctx.fillStyle = `rgba(255,214,170,${alpha * 0.35})`;
        ctx.beginPath(); ctx.ellipse(p.x, p.y + w * 0.07, w * 0.52, w * 0.07, 0, 0, 7); ctx.fill();
      }
    }
  }
  drawWeather(weather, time) {
    const ctx = this.ctx;
    if (weather.rain > 0) {
      ctx.strokeStyle = 'rgba(190,215,240,0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      const n = Math.floor(240 * weather.rain);
      for (let i = 0; i < n; i++) {
        const x = (hash2(i, Math.floor(time * 9)) * (this.W + 220)) - 110;
        const y = (hash2(i, 31) * this.H + time * 980) % this.H;
        ctx.moveTo(x, y); ctx.lineTo(x - 9 - weather.wind * 14, y + 26);
      }
      ctx.stroke();
    }
    if (weather.snow > 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (let i = 0; i < 130; i++) {
        const x = (hash2(i, 41) * this.W + Math.sin(time + i) * 22 + this.W) % this.W;
        const y = (hash2(i, 42) * this.H + time * 95) % this.H;
        ctx.fillRect(x, y, 2.4, 2.4);
      }
    }
  }
  drawParticles(particles) {
    const ctx = this.ctx;
    const sorted = [...particles].sort((a, b) => this.depthOf(b.x, b.y, b.z) - this.depthOf(a.x, a.y, a.z));
    for (const pt of sorted) {
      const p = this.project(pt.x, pt.y, pt.z);
      if (!p) continue;
      const r = clamp(p.s * pt.size, 1, 90);
      ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1) * (pt.alpha ?? 0.8);
      ctx.fillStyle = pt.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  drawSmokeTrail(trail, color) {
    const ctx = this.ctx;
    for (let i = 1; i < trail.length; i++) {
      const a = this.project(trail[i - 1].x, trail[i - 1].y, trail[i - 1].z);
      const b = this.project(trail[i].x, trail[i].y, trail[i].z);
      if (!a || !b) continue;
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.10 + 0.42 * (i / trail.length);
      ctx.lineWidth = clamp(b.s * (0.9 + (trail.length - i) * 0.07), 1.2, 15);
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // -------------------------------------------------------------- cockpit
  drawCockpit(plane, ac, time) {
    const ctx = this.ctx, { W, H } = this;
    // Nose hint over the glareshield.
    ctx.fillStyle = shade(ac.body, 0.9, '#000000', 0);
    ctx.beginPath();
    ctx.moveTo(W * 0.40, H * 0.86); ctx.lineTo(W * 0.485, H * 0.70);
    ctx.lineTo(W * 0.515, H * 0.70); ctx.lineTo(W * 0.60, H * 0.86);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = ac.accent;
    ctx.fillRect(W * 0.494, H * 0.70, W * 0.012, H * 0.16);
    // Dashboard.
    const dashY = H * 0.80;
    const g = ctx.createLinearGradient(0, dashY, 0, H);
    g.addColorStop(0, '#2b333e'); g.addColorStop(1, '#12171e');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, H); ctx.lineTo(0, dashY + 34);
    ctx.quadraticCurveTo(W * 0.5, dashY - 42, W, dashY + 34);
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#0d1117';
    ctx.fillRect(0, dashY + 26, W, 5);
    // Lit gauges: airspeed, attitude, altimeter, heading, VSI, fuel.
    const gauges = [
      { label: 'KTS', value: plane.speed * 1.94, max: ac.vmax * 2.1 },
      { label: 'ATT', attitude: true },
      { label: 'ALT', value: plane.y * 3.28, max: 4000 },
      { label: 'HDG', value: headingDeg(plane.heading), max: 360 },
      { label: 'VSI', value: plane.vspeed * 197, max: 3000, bipolar: true },
      { label: 'FUEL', value: plane.fuel, max: ac.fuel },
    ];
    gauges.forEach((gauge, i) => {
      const gx = W * (0.185 + i * 0.126), gy = H * 0.915, gr = Math.min(W, H) * 0.052;
      ctx.beginPath(); ctx.arc(gx, gy, gr, 0, 7);
      ctx.fillStyle = '#0a0f16'; ctx.fill();
      ctx.strokeStyle = '#5d6d7e'; ctx.lineWidth = 3; ctx.stroke();
      ctx.strokeStyle = 'rgba(125,240,255,0.85)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(gx, gy, gr - 3, 0, 7); ctx.stroke();
      if (gauge.attitude) {
        ctx.save();
        ctx.beginPath(); ctx.arc(gx, gy, gr - 5, 0, 7); ctx.clip();
        ctx.translate(gx, gy); ctx.rotate(-plane.roll);
        const pitchPx = clamp(plane.pitch, -0.7, 0.7) * gr * 1.15;
        ctx.fillStyle = '#3d8fd9'; ctx.fillRect(-gr, -gr + pitchPx, gr * 2, gr);
        ctx.fillStyle = '#8a6a42'; ctx.fillRect(-gr, pitchPx, gr * 2, gr);
        ctx.fillStyle = '#fff'; ctx.fillRect(-gr, pitchPx - 1.5, gr * 2, 3);
        ctx.restore();
        ctx.strokeStyle = '#ffd23e'; ctx.lineWidth = 3.4;
        ctx.beginPath();
        ctx.moveTo(gx - gr * 0.62, gy); ctx.lineTo(gx - gr * 0.2, gy); ctx.lineTo(gx, gy + gr * 0.18);
        ctx.lineTo(gx + gr * 0.2, gy); ctx.lineTo(gx + gr * 0.62, gy); ctx.stroke();
      } else {
        for (let t = 0; t <= 10; t++) {
          const a = Math.PI * 0.75 + t / 10 * Math.PI * 1.5;
          ctx.strokeStyle = '#c8d6e4'; ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(gx + Math.cos(a) * (gr - 9), gy + Math.sin(a) * (gr - 9));
          ctx.lineTo(gx + Math.cos(a) * (gr - 4), gy + Math.sin(a) * (gr - 4));
          ctx.stroke();
        }
        const frac = gauge.bipolar ? clamp(gauge.value / gauge.max, -1, 1) * 0.5 + 0.5
          : clamp(gauge.value / gauge.max, 0, 1);
        const a = Math.PI * 0.75 + frac * Math.PI * 1.5;
        ctx.strokeStyle = '#ffd23e'; ctx.lineWidth = 3.4;
        ctx.beginPath(); ctx.moveTo(gx, gy);
        ctx.lineTo(gx + Math.cos(a) * (gr - 11), gy + Math.sin(a) * (gr - 11)); ctx.stroke();
        ctx.fillStyle = '#e8f2fa';
        ctx.beginPath(); ctx.arc(gx, gy, 4.5, 0, 7); ctx.fill();
      }
      ctx.fillStyle = '#9fd8f0';
      ctx.font = `700 ${Math.max(11, gr * 0.34)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(gauge.label, gx, gy + gr + 17);
    });
    // Annunciators.
    const lamps = [
      ['GEAR', plane.gear, '#3ddc84'], ['FLAP', plane.flaps > 0, '#ffd23e'],
      ['STALL', plane.stalled, '#ff4f4f'], ['FUEL LO', plane.fuel < ac.fuel * 0.18, '#ffb020'],
    ];
    lamps.forEach(([label, on, col], i) => {
      const lx = W * 0.40 + i * W * 0.062, ly = H * 0.825;
      ctx.fillStyle = on ? col : 'rgba(70,84,100,0.55)';
      ctx.beginPath(); ctx.roundRect(lx - 30, ly - 12, 60, 24, 5); ctx.fill();
      ctx.fillStyle = on ? '#10151c' : '#8fa3b8';
      ctx.font = '800 12px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(label, lx, ly + 4);
    });
    // Windshield pillars.
    ctx.fillStyle = 'rgba(16,21,28,0.92)';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W * 0.075, 0); ctx.lineTo(W * 0.16, H * 0.84); ctx.lineTo(0, H * 0.88); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(W, 0); ctx.lineTo(W * 0.925, 0); ctx.lineTo(W * 0.84, H * 0.84); ctx.lineTo(W, H * 0.88); ctx.closePath(); ctx.fill();
    ctx.fillRect(0, 0, W, H * 0.035);
  }

  // -------------------------------------------------------------- scene
  drawScene(G) {
    const { biome, plane, aircraft } = G;
    // Camera placement.
    if (G.camera === 'cockpit') {
      this.cam.x = plane.x + Math.sin(plane.heading) * 2.5;
      this.cam.y = plane.y + 2.1;
      this.cam.z = plane.z - Math.cos(plane.heading) * 2.5;
      this.cam.heading = plane.heading;
      this.cam.pitch = plane.pitch;
      this.cam.roll = plane.roll;
    } else {
      const back = G.camBack ?? 27, up = G.camUp ?? 8.5;
      const ch = plane.heading + (G.camYaw ?? 0);
      this.cam.x = plane.x - Math.sin(ch) * back;
      this.cam.y = plane.y + up - Math.sin(plane.pitch) * back * 0.55;
      this.cam.z = plane.z + Math.cos(ch) * back;
      this.cam.heading = plane.heading + (G.camYaw ?? 0) * 0.82;
      this.cam.pitch = plane.pitch * 0.62 - 0.10;
      this.cam.roll = plane.roll * 0.55;
    }
    // Keep the chase camera out of the ground.
    const camGround = Math.max(terrainHeight(biome, this.cam.x, this.cam.z), biome.water) + 3.5;
    if (this.cam.y < camGround) this.cam.y = camGround;
    this.basis();
    this.drawSky(biome, G.time, G.lightning || 0);
    this.drawTerrain(biome, G.time);
    const queue = [];
    this.drawScatter(biome, G.time, queue);
    // Landmarks per biome.
    queue.push({ depth: this.depthOf(0, 0, 0), draw: () => { if (G.showRunway) this.drawRunway(biome, G.time); } });
    if (G.carrier) queue.push({ depth: this.depthOf(G.carrier.x, G.carrier.deckY, G.carrier.z), draw: () => this.drawCarrier(G.carrier, G.time) });
    if (G.crowd) queue.push({ depth: this.depthOf(0, 10, 230), draw: () => this.drawCrowd(G.time) });
    // Objectives.
    (G.objectives || []).forEach((obj, i) => {
      const state = obj.done ? 'done' : i === G.objIndex ? 'next' : 'future';
      if (state === 'done' && G.kind !== 'orbs') return;
      queue.push({ depth: this.depthOf(obj.x, obj.y, obj.z), draw: () => {
        if (G.kind === 'rings' || G.kind === 'slalom') this.drawRing(obj, state, G.time);
        else if (G.kind === 'gates') this.drawGate(obj, state, G.time);
        else if (G.kind === 'cargo') this.drawPad(obj, state, G.time);
        else if (G.kind === 'rescue') this.drawRescueTarget(obj, state, G.time);
        else if (G.kind === 'orbs') this.drawOrb(obj, state, G.time);
      } });
    });
    for (const crate of G.crates || []) {
      queue.push({ depth: this.depthOf(crate.x, crate.y, crate.z), draw: () => {
        const s = 2.6;
        this.wpoly([[crate.x - s, crate.y, crate.z], [crate.x + s, crate.y, crate.z],
                    [crate.x + s, crate.y + s * 1.6, crate.z], [crate.x - s, crate.y + s * 1.6, crate.z]], '#c98d45');
        const chute = this.project(crate.x, crate.y + 9, crate.z);
        if (chute && !crate.landed) {
          this.ctx.fillStyle = '#ff7a3c';
          this.ctx.beginPath();
          this.ctx.ellipse(chute.x, chute.y, clamp(chute.s * 6, 3, 60), clamp(chute.s * 2.4, 1.5, 24), 0, Math.PI, 0);
          this.ctx.fill();
        }
      } });
    }
    queue.sort((a, b) => b.depth - a.depth);
    for (const item of queue) if (item.depth > -60) item.draw();
    if (G.smokeTrail && G.smokeTrail.length > 1) this.drawSmokeTrail(G.smokeTrail, G.smokeColor || 'rgba(255,255,255,1)');
    this.drawParticles(G.particles || []);
    if (G.camera !== 'cockpit') this.drawAircraftModel(plane, aircraft, G.time);
    this.drawClouds(biome, G.time);
    this.drawWeather(G.weather || {}, G.time);
    if (G.camera === 'cockpit') this.drawCockpit(plane, aircraft, G.time);
  }

  // -------------------------------------------------------------- HUD
  drawHUD(G) {
    const ctx = this.ctx, { W, H } = this;
    const plane = G.plane, ac = G.aircraft;
    const ink = 'rgba(8,18,28,0.62)', line = 'rgba(125,240,255,0.75)';
    const panel = (x, y, w, h, r = 10) => {
      ctx.fillStyle = ink; ctx.strokeStyle = line; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); ctx.stroke();
    };
    ctx.textBaseline = 'middle';

    // Objective banner, top centre: mode objective + live progress.
    if (G.banner) {
      ctx.font = '800 25px system-ui, sans-serif';
      const tw = ctx.measureText(G.banner).width;
      panel(W / 2 - tw / 2 - 22, 16, tw + 44, 46, 12);
      ctx.fillStyle = '#ffd23e'; ctx.textAlign = 'center';
      ctx.fillText(G.banner, W / 2, 40);
    }
    if (G.subBanner) {
      ctx.font = '700 16px system-ui, sans-serif';
      const tw = ctx.measureText(G.subBanner).width;
      panel(W / 2 - tw / 2 - 16, 68, tw + 32, 32, 9);
      ctx.fillStyle = '#dff4ff'; ctx.textAlign = 'center';
      ctx.fillText(G.subBanner, W / 2, 85);
    }

    // Compass tape with objective bug.
    const cw = 430, cx0 = W / 2 - cw / 2, cy0 = G.subBanner ? 108 : 70;
    panel(cx0, cy0, cw, 40, 9);
    const hdg = headingDeg(plane.heading);
    ctx.save();
    ctx.beginPath(); ctx.roundRect(cx0 + 3, cy0 + 3, cw - 6, 34, 7); ctx.clip();
    ctx.font = '800 17px system-ui, sans-serif'; ctx.textAlign = 'center';
    for (let d = -60; d <= 60; d += 5) {
      const deg = Math.round((hdg + d) / 5) * 5;
      const x = W / 2 + (deg - hdg) * 3.4;
      if (x < cx0 + 8 || x > cx0 + cw - 8) continue;
      const norm = ((deg % 360) + 360) % 360;
      ctx.fillStyle = 'rgba(200,230,250,0.9)';
      ctx.fillRect(x - 1, cy0 + 26, 2, norm % 30 === 0 ? 10 : 6);
      if (norm % 30 === 0) {
        const label = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[norm] || String(norm / 10).padStart(2, '0');
        ctx.fillStyle = norm % 90 === 0 ? '#ffd23e' : '#dff4ff';
        ctx.fillText(label, x, cy0 + 15);
      }
    }
    if (G.objectivePos) {
      const bearing = headingDeg(Math.atan2(G.objectivePos.x - plane.x, -(G.objectivePos.z - plane.z)));
      let rel = bearing - hdg;
      if (rel > 180) rel -= 360; if (rel < -180) rel += 360;
      const bx = clamp(W / 2 + rel * 3.4, cx0 + 14, cx0 + cw - 14);
      ctx.fillStyle = '#ffb020';
      ctx.beginPath(); ctx.moveTo(bx, cy0 + 34); ctx.lineTo(bx - 8, cy0 + 22); ctx.lineTo(bx + 8, cy0 + 22); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath(); ctx.moveTo(W / 2, cy0 + 40); ctx.lineTo(W / 2 - 8, cy0 + 50); ctx.lineTo(W / 2 + 8, cy0 + 50); ctx.closePath(); ctx.fill();
    ctx.font = '800 15px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillStyle = '#dff4ff';
    ctx.fillText(`${String(Math.round(hdg)).padStart(3, '0')}°`, cx0 + cw + 10, cy0 + 20);

    // Speed tape (left) and altitude tape (right).
    const tape = (x, value, step, fmt, label, color) => {
      const th = 300, ty = H / 2 - th / 2;
      panel(x, ty, 86, th, 10);
      ctx.save();
      ctx.beginPath(); ctx.roundRect(x + 3, ty + 3, 80, th - 6, 8); ctx.clip();
      ctx.font = '700 15px system-ui, sans-serif'; ctx.textAlign = 'center';
      const base = Math.round(value / step) * step;
      for (let d = -4; d <= 4; d++) {
        const v = base + d * step;
        const y = H / 2 - (v - value) / step * 36;
        ctx.fillStyle = 'rgba(200,230,250,0.85)';
        ctx.fillRect(x + 58, y - 1, 16, 2);
        ctx.fillStyle = '#dff4ff';
        ctx.fillText(fmt(v), x + 34, y);
      }
      ctx.restore();
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.roundRect(x + 6, H / 2 - 19, 74, 38, 7); ctx.fill();
      ctx.fillStyle = '#0a141f';
      ctx.font = '900 21px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(fmt(value), x + 43, H / 2 + 1);
      ctx.fillStyle = '#9fd8f0'; ctx.font = '800 12px system-ui, sans-serif';
      ctx.fillText(label, x + 43, ty + th + 14);
    };
    tape(18, plane.speed * 1.94, 20, (v) => String(Math.max(0, Math.round(v))), 'KNOTS', '#7df0ff');
    tape(W - 104, Math.max(0, plane.y * 3.28), 200, (v) => String(Math.max(0, Math.round(v))), 'FEET', '#ffd23e');

    // Score / combo / timer, top left.
    panel(18, 16, 218, 86, 11);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#9fd8f0'; ctx.font = '800 13px system-ui, sans-serif';
    ctx.fillText(G.modeName.toUpperCase(), 34, 36);
    ctx.fillStyle = '#ffffff'; ctx.font = '900 30px system-ui, sans-serif';
    ctx.fillText(String(Math.round(G.score)).padStart(6, '0'), 34, 66);
    ctx.font = '800 15px system-ui, sans-serif';
    ctx.fillStyle = G.combo > 1 ? '#ffd23e' : 'rgba(200,230,250,0.65)';
    ctx.fillText(`COMBO ×${G.combo}`, 150, 66);
    ctx.fillStyle = '#dff4ff'; ctx.font = '700 14px system-ui, sans-serif';
    const mm = String(Math.floor(G.elapsed / 60)).padStart(2, '0');
    const ss = String(Math.floor(G.elapsed % 60)).padStart(2, '0');
    ctx.fillText(`${mm}:${ss}`, 34, 90);
    ctx.fillText(G.aircraft.name, 92, 90);

    // Fuel / hull / throttle bars, bottom left.
    const bar = (x, y, w, frac, label, col) => {
      ctx.fillStyle = 'rgba(8,18,28,0.62)';
      ctx.beginPath(); ctx.roundRect(x, y, w, 17, 6); ctx.fill();
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.roundRect(x + 2, y + 2, Math.max(0, (w - 4) * clamp(frac, 0, 1)), 13, 5); ctx.fill();
      ctx.fillStyle = '#eaf6ff'; ctx.font = '800 11px system-ui, sans-serif'; ctx.textAlign = 'left';
      ctx.fillText(label, x + 8, y + 9);
    };
    bar(18, H - 88, 196, plane.fuel / ac.fuel, `FUEL ${Math.round(plane.fuel)}`, plane.fuel < ac.fuel * 0.18 ? '#ff6a3c' : '#3ddc84');
    bar(18, H - 64, 196, plane.hull / ac.hull, `HULL ${Math.round(plane.hull)}`, plane.hull < 35 ? '#ff4f4f' : '#37c8e0');
    bar(18, H - 40, 196, plane.throttle, `THR ${Math.round(plane.throttle * 100)}%`, '#ffd23e');

    // Gear / flap / brake chips, bottom centre-left.
    const chips = [['GEAR ' + (plane.gear ? 'DOWN' : 'UP'), plane.gear], ['FLAP ' + plane.flaps, plane.flaps > 0], ['BRAKE', plane.brake]];
    chips.forEach(([label, on], i) => {
      const x = 230 + i * 104, y = H - 40;
      ctx.fillStyle = on ? 'rgba(61,220,132,0.85)' : 'rgba(8,18,28,0.62)';
      ctx.beginPath(); ctx.roundRect(x, y, 96, 24, 7); ctx.fill();
      ctx.fillStyle = on ? '#0a141f' : '#9fd8f0';
      ctx.font = '800 12px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(label, x + 48, y + 13);
    });

    // Minimap, bottom right: north-up, objectives, carrier, runway.
    const ms = 168, mx = W - ms - 18, my = H - ms - 18;
    panel(mx, my, ms, ms, 12);
    ctx.save();
    ctx.beginPath(); ctx.roundRect(mx + 3, my + 3, ms - 6, ms - 6, 10); ctx.clip();
    ctx.fillStyle = G.biome.water > -20 ? 'rgba(18,64,96,0.85)' : 'rgba(52,66,44,0.85)';
    ctx.fillRect(mx, my, ms, ms);
    const scale = ms / 3600;
    const mapPt = (x, z) => [mx + ms / 2 + (x - plane.x) * scale, my + ms / 2 + (z - plane.z) * scale];
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath(); ctx.moveTo(mx + ms * i / 4, my); ctx.lineTo(mx + ms * i / 4, my + ms); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(mx, my + ms * i / 4); ctx.lineTo(mx + ms, my + ms * i / 4); ctx.stroke();
    }
    if (G.showRunway) {
      const [rx2, ry2] = mapPt(0, 0);
      ctx.fillStyle = '#eef2f6'; ctx.fillRect(rx2 - 2.5, ry2 - 15, 5, 30);
    }
    if (G.carrier) {
      const [cx2, cy2] = mapPt(G.carrier.x, G.carrier.z);
      ctx.save(); ctx.translate(cx2, cy2); ctx.rotate(G.carrier.heading);
      ctx.fillStyle = '#ffd23e'; ctx.fillRect(-4, -20, 8, 40); ctx.restore();
    }
    (G.objectives || []).forEach((obj, i) => {
      if (obj.done) return;
      const [ox, oy] = mapPt(obj.x, obj.z);
      ctx.fillStyle = i === G.objIndex ? '#ffb020' : 'rgba(125,240,255,0.8)';
      ctx.beginPath(); ctx.arc(ox, oy, i === G.objIndex ? 5.5 : 3.6, 0, 7); ctx.fill();
    });
    ctx.save();
    ctx.translate(mx + ms / 2, my + ms / 2); ctx.rotate(plane.heading);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(7, 8); ctx.lineTo(0, 3.5); ctx.lineTo(-7, 8); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.restore();
    ctx.fillStyle = '#ffd23e'; ctx.font = '900 14px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('N', mx + ms / 2, my + 13);

    // Objective marker + distance in the 3D view.
    if (G.objectivePos) {
      const p = this.project(G.objectivePos.x, G.objectivePos.y, G.objectivePos.z);
      const dist = Math.hypot(G.objectivePos.x - plane.x, G.objectivePos.y - plane.y, G.objectivePos.z - plane.z);
      if (p && p.x > 40 && p.x < W - 40 && p.y > 90 && p.y < H - 60) {
        ctx.strokeStyle = '#ffb020'; ctx.lineWidth = 2.4;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(Math.PI / 4);
        ctx.strokeRect(-11, -11, 22, 22); ctx.restore();
        ctx.fillStyle = '#ffd23e'; ctx.font = '800 15px system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(dist >= 1000 ? `${(dist / 1000).toFixed(1)} km` : `${Math.round(dist)} m`, p.x, p.y - 24);
      } else {
        // Edge arrow pointing toward the objective.
        const bearing = Math.atan2(G.objectivePos.x - plane.x, -(G.objectivePos.z - plane.z));
        const rel = wrapAngle(bearing - plane.heading);
        const ex = clamp(W / 2 + Math.sin(rel) * (W / 2 - 90), 70, W - 70);
        const ey = clamp(H / 2 - Math.cos(rel) * (H / 2 - 110), 120, H - 110);
        ctx.save(); ctx.translate(ex, ey); ctx.rotate(rel);
        ctx.fillStyle = '#ffb020';
        ctx.beginPath(); ctx.moveTo(0, -17); ctx.lineTo(12, 11); ctx.lineTo(0, 4); ctx.lineTo(-12, 11); ctx.closePath(); ctx.fill();
        ctx.restore();
        ctx.fillStyle = '#ffd23e'; ctx.font = '800 14px system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(dist >= 1000 ? `${(dist / 1000).toFixed(1)} km` : `${Math.round(dist)} m`, ex, ey + 28);
      }
    }

    // Carrier meatball: glide-slope ball against datum lights.
    if (G.meatball !== null && G.meatball !== undefined) {
      const bx = W - 176, by = H / 2 - 110;
      panel(bx, by, 58, 220, 12);
      ctx.fillStyle = '#9fd8f0'; ctx.font = '800 11px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('BALL', bx + 29, by + 16);
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = i === 2 ? '#3ddc84' : 'rgba(200,230,250,0.5)';
        ctx.beginPath(); ctx.arc(bx + 29, by + 44 + i * 38, i === 2 ? 6 : 4, 0, 7); ctx.fill();
      }
      const ballY = by + 44 + 2 * 38 - clamp(G.meatball, -2.2, 2.2) * 38;
      const onSlope = Math.abs(G.meatball) < 0.45;
      const glow = ctx.createRadialGradient(bx + 29, ballY, 1, bx + 29, ballY, 24);
      glow.addColorStop(0, onSlope ? 'rgba(61,220,132,0.95)' : 'rgba(255,176,32,0.95)');
      glow.addColorStop(1, 'rgba(255,176,32,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(bx + 29, ballY, 24, 0, 7); ctx.fill();
      ctx.fillStyle = onSlope ? '#3ddc84' : '#ffb020';
      ctx.beginPath(); ctx.arc(bx + 29, ballY, 9, 0, 7); ctx.fill();
    }

    // Warnings, centre.
    const warnings = [];
    if (plane.stalled) warnings.push(['STALL', '#ff4f4f']);
    if (G.pullUp) warnings.push(['PULL UP', '#ff4f4f']);
    if (plane.fuel <= 0) warnings.push(['ENGINE OUT — GLIDE', '#ffb020']);
    else if (plane.fuel < ac.fuel * 0.15) warnings.push(['LOW FUEL', '#ffb020']);
    if (plane.hull < 35) warnings.push(['HULL CRITICAL', '#ff4f4f']);
    warnings.slice(0, 2).forEach(([label, col], i) => {
      if (Math.sin(G.time * 7) < -0.35 && col === '#ff4f4f') return;
      ctx.font = '900 30px system-ui, sans-serif';
      const tw = ctx.measureText(label).width;
      ctx.fillStyle = 'rgba(30,6,6,0.72)';
      ctx.beginPath(); ctx.roundRect(W / 2 - tw / 2 - 20, H * 0.30 + i * 52, tw + 40, 44, 10); ctx.fill();
      ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = col; ctx.textAlign = 'center';
      ctx.fillText(label, W / 2, H * 0.30 + i * 52 + 23);
    });

    // Transient centre message (ring quality, trap grade, delivery...).
    if (G.message && G.time < G.messageUntil) {
      const remain = G.messageUntil - G.time;
      ctx.globalAlpha = clamp(remain / 0.5, 0, 1);
      ctx.font = '900 40px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(6,14,22,0.55)';
      const tw = ctx.measureText(G.message).width;
      ctx.beginPath(); ctx.roundRect(W / 2 - tw / 2 - 26, H * 0.20, tw + 52, 60, 14); ctx.fill();
      ctx.fillStyle = G.messageColor || '#ffd23e';
      ctx.fillText(G.message, W / 2, H * 0.20 + 31);
      ctx.globalAlpha = 1;
    }

    // Attitude ladder hint in chase view.
    if (G.camera !== 'cockpit') {
      const cxp = W / 2, cyp = H / 2;
      ctx.strokeStyle = 'rgba(125,240,255,0.8)'; ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(cxp - 46, cyp); ctx.lineTo(cxp - 16, cyp); ctx.lineTo(cxp, cyp + 9);
      ctx.lineTo(cxp + 16, cyp); ctx.lineTo(cxp + 46, cyp); ctx.stroke();
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath(); ctx.arc(cxp, cyp, 3.2, 0, 7); ctx.fill();
    }
    // Wind readout.
    if (G.windLabel) {
      ctx.fillStyle = 'rgba(8,18,28,0.62)';
      ctx.beginPath(); ctx.roundRect(W - 250, 16, 232, 40, 10); ctx.fill();
      ctx.fillStyle = '#dff4ff'; ctx.font = '800 15px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(G.windLabel, W - 134, 37);
    }
  }
}
