// Chase-view renderer: a hand-rolled perspective projection over a dawn
// archipelago. Everything is vector drawing — sea, islands, rings, storm
// cells, the runway and the little mail biplane herself.
import { makeRng } from './random.js';

export const SKIES = [
  { top: '#2b4a7a', mid: '#e8906f', low: '#ffd9a0', sea: '#1d5f74', seaFar: '#7fb3b0', sun: '#fff3c4', sunY: 0.34, dark: 0 },
  { top: '#2e7fc2', mid: '#8fd0e8', low: '#dff4ef', sea: '#146b8a', seaFar: '#6fc3cf', sun: '#ffffff', sunY: 0.16, dark: 0 },
  { top: '#101a3d', mid: '#5b3a6e', low: '#e2703a', sea: '#12283f', seaFar: '#3d5a73', sun: '#ffb37a', sunY: 0.46, dark: 1 },
];

export function project(state, x, y, z) {
  const { plane, W, H } = state;
  const dx = x - plane.x;
  const dz = z - plane.z;
  const dy = y - plane.y;
  const sin = Math.sin(plane.heading);
  const cos = Math.cos(plane.heading);
  const forward = dx * sin + dz * cos;
  const right = dx * cos - dz * sin;
  if (forward < 12) return null;
  const focal = H * 0.92;
  let sx = W / 2 + (right / forward) * focal;
  let sy = state.horizonY - (dy / forward) * focal;
  // Roll the whole world against the bank, so a turn feels like a turn.
  const roll = -plane.bank * 0.38;
  const cx = W / 2;
  const cy = H * 0.52;
  const rx = sx - cx;
  const ry = sy - cy;
  sx = cx + rx * Math.cos(roll) - ry * Math.sin(roll);
  sy = cy + rx * Math.sin(roll) + ry * Math.cos(roll);
  return { x: sx, y: sy, forward, scale: focal / forward };
}

function poly(ctx, points, fill) {
  if (points.length < 3) return;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

export function drawSkyAndSea(ctx, state) {
  const { W, H } = state;
  const sky = SKIES[state.legIndex] || SKIES[0];
  const grad = ctx.createLinearGradient(0, 0, 0, state.horizonY);
  grad.addColorStop(0, sky.top);
  grad.addColorStop(0.62, sky.mid);
  grad.addColorStop(1, sky.low);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, state.horizonY + 2);

  if (sky.dark) {
    const rng = makeRng(99);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 130; i++) {
      const x = rng() * W;
      const y = rng() * state.horizonY * 0.7;
      ctx.globalAlpha = 0.25 + rng() * 0.75;
      ctx.fillRect(x, y, rng() < 0.12 ? 2.4 : 1.4, 1.4);
    }
    ctx.globalAlpha = 1;
  }

  // Sun low over the water, ahead and a little to port.
  const sunX = W * 0.38 - Math.sin(state.plane.heading) * W * 0.35;
  const sunY = H * sky.sunY + (state.horizonY - H * 0.46);
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, H * 0.42);
  glow.addColorStop(0, sky.sun);
  glow.addColorStop(0.12, 'rgba(255,214,150,0.55)');
  glow.addColorStop(1, 'rgba(255,214,150,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, state.horizonY + 2);
  ctx.beginPath();
  ctx.arc(sunX, sunY, H * 0.045, 0, Math.PI * 2);
  ctx.fillStyle = sky.sun;
  ctx.fill();

  const seaGrad = ctx.createLinearGradient(0, state.horizonY, 0, H);
  seaGrad.addColorStop(0, sky.seaFar);
  seaGrad.addColorStop(0.25, sky.sea);
  seaGrad.addColorStop(1, sky.dark ? '#0a1a2c' : '#0e4a63');
  ctx.fillStyle = seaGrad;
  ctx.fillRect(0, state.horizonY, W, H - state.horizonY);

  // Sun glitter and wave dashes, anchored to the world so they stream past.
  ctx.lineWidth = 2;
  for (let row = 0; row < 26; row++) {
    const dist = 260 + row * row * 26;
    const wz = state.plane.z + dist;
    const rng = makeRng(Math.floor(wz / 220) * 31 + row);
    for (let i = 0; i < 9; i++) {
      const wx = state.plane.x + (rng() - 0.5) * dist * 2.4;
      const p = project(state, wx, 0, wz + rng() * 160);
      if (!p) continue;
      const len = Math.max(3, p.scale * 46);
      const nearSun = Math.max(0, 1 - Math.abs(p.x - sunX) / (W * 0.3));
      ctx.strokeStyle = nearSun > 0.25
        ? `rgba(255,220,160,${0.25 + nearSun * 0.55})`
        : 'rgba(210,240,245,0.28)';
      ctx.beginPath();
      ctx.moveTo(p.x - len / 2, p.y);
      ctx.lineTo(p.x + len / 2, p.y);
      ctx.stroke();
    }
  }
}

export function drawIslands(ctx, state) {
  const sorted = [...state.archipelago.islands]
    .map((isle) => ({ isle, d: Math.hypot(isle.x - state.plane.x, isle.z - state.plane.z) }))
    .filter((e) => e.d < 11000)
    .sort((a, b) => b.d - a.d);
  for (const { isle, d } of sorted) {
    const rim = [];
    const steps = 18;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const wobble = 1 + 0.16 * Math.sin(a * 3 + isle.seed % 7);
      const p = project(state,
        isle.x + Math.cos(a) * isle.radius * wobble, 0,
        isle.z + Math.sin(a) * isle.radius * wobble);
      if (p) rim.push(p);
    }
    if (rim.length < 5) continue;
    // Foam collar, sand, then the green shoulder up to the peak.
    poly(ctx, rim, 'rgba(240,250,246,0.75)');
    const sand = rim.map((p) => ({ x: p.x, y: p.y - Math.max(1, p.scale * 6) }));
    poly(ctx, sand, state.legIndex === 2 ? '#8a6a52' : '#e8cf9a');
    const peak = project(state, isle.x, isle.peak, isle.z);
    if (peak) {
      const shoulder = rim.map((p) => ({
        x: p.x + (peak.x - p.x) * 0.34,
        y: p.y + (peak.y - p.y) * 0.34 - Math.max(1, p.scale * 4),
      }));
      poly(ctx, shoulder, `hsl(${118 + isle.hue}, ${state.legIndex === 2 ? 26 : 42}%, ${state.legIndex === 2 ? 20 : 34}%)`);
      const crown = rim.map((p) => ({
        x: p.x + (peak.x - p.x) * 0.68,
        y: p.y + (peak.y - p.y) * 0.68,
      }));
      poly(ctx, crown, `hsl(${126 + isle.hue}, ${state.legIndex === 2 ? 24 : 46}%, ${state.legIndex === 2 ? 16 : 27}%)`);
    }
    // Pine trees and a lighthouse on the home island, when close enough.
    if (d < 5200) {
      const rng = makeRng(isle.seed);
      for (let i = 0; i < isle.trees; i++) {
        const a = rng() * Math.PI * 2;
        const rr = rng() * isle.radius * 0.72;
        const tx = isle.x + Math.cos(a) * rr;
        const tz = isle.z + Math.sin(a) * rr;
        const t = 1 - rr / isle.radius;
        const ty = isle.peak * t * t;
        const p = project(state, tx, ty, tz);
        if (!p) continue;
        const h = Math.max(2, p.scale * 26);
        ctx.fillStyle = state.legIndex === 2 ? '#12291c' : '#1d4d2e';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - h);
        ctx.lineTo(p.x - h * 0.26, p.y);
        ctx.lineTo(p.x + h * 0.26, p.y);
        ctx.closePath();
        ctx.fill();
      }
    }
    if (isle.name === 'Gullrest' && d < 9000) drawLighthouse(ctx, state, isle);
  }
}

function drawLighthouse(ctx, state, isle) {
  const base = project(state, isle.x + isle.radius * 0.55, 18, isle.z - isle.radius * 0.3);
  if (!base) return;
  const h = Math.max(8, base.scale * 120);
  const w = h * 0.22;
  ctx.fillStyle = '#f4ede0';
  ctx.fillRect(base.x - w / 2, base.y - h, w, h);
  ctx.fillStyle = '#c33d2e';
  ctx.fillRect(base.x - w / 2, base.y - h * 0.72, w, h * 0.18);
  ctx.fillRect(base.x - w / 2, base.y - h * 0.38, w, h * 0.18);
  const lampY = base.y - h - w * 0.4;
  ctx.beginPath();
  ctx.arc(base.x, lampY, w * 0.42, 0, Math.PI * 2);
  ctx.fillStyle = '#ffe9a3';
  ctx.fill();
  if (state.legIndex === 2) {
    const sweep = Math.sin(state.time * 0.7) * 0.7;
    const grad = ctx.createLinearGradient(base.x, lampY, base.x + Math.sin(sweep) * 420, lampY + 90);
    grad.addColorStop(0, 'rgba(255,233,163,0.5)');
    grad.addColorStop(1, 'rgba(255,233,163,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(base.x, lampY);
    ctx.lineTo(base.x + Math.sin(sweep) * 460 - 40, lampY + 130);
    ctx.lineTo(base.x + Math.sin(sweep) * 460 + 60, lampY + 150);
    ctx.closePath();
    ctx.fill();
  }
}

export function drawRunway(ctx, state) {
  const rw = state.course.runway;
  const halfW = rw.width / 2;
  const z0 = rw.z - rw.length / 2;
  const z1 = rw.z + rw.length / 2;
  const corners = [
    project(state, rw.x - halfW, 14, z0), project(state, rw.x + halfW, 14, z0),
    project(state, rw.x + halfW, 14, z1), project(state, rw.x - halfW, 14, z1),
  ];
  if (corners.some((p) => !p)) return;
  poly(ctx, corners, '#3c4148');
  // Centreline dashes and threshold piano keys.
  ctx.strokeStyle = '#f5f2e6';
  for (let i = 0; i < 12; i++) {
    const za = z0 + 90 + i * 115;
    const a = project(state, rw.x, 15, za);
    const b = project(state, rw.x, 15, za + 58);
    if (!a || !b) continue;
    ctx.lineWidth = Math.max(1, a.scale * 7);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue;
    const a = project(state, rw.x + i * 11, 15, z0 + 24);
    const b = project(state, rw.x + i * 11, 15, z0 + 120);
    if (!a || !b) continue;
    ctx.lineWidth = Math.max(1, a.scale * 6);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  // Edge lights, amber at dusk, and green threshold lamps.
  for (let i = 0; i <= 10; i++) {
    const z = z0 + (i / 10) * rw.length;
    for (const side of [-1, 1]) {
      const p = project(state, rw.x + side * (halfW + 7), 17, z);
      if (!p) continue;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(1.4, p.scale * 5), 0, Math.PI * 2);
      ctx.fillStyle = state.legIndex === 2 ? '#ffca6a' : '#ffe9b0';
      ctx.fill();
    }
  }
  // A windsock by the threshold, streaming with the crosswind.
  const sockBase = project(state, rw.x + halfW + 55, 14, z0 + 160);
  if (sockBase) {
    const h = Math.max(4, sockBase.scale * 42);
    ctx.strokeStyle = '#e8e2d2';
    ctx.lineWidth = Math.max(1, sockBase.scale * 3);
    ctx.beginPath(); ctx.moveTo(sockBase.x, sockBase.y); ctx.lineTo(sockBase.x, sockBase.y - h); ctx.stroke();
    const flutter = Math.sin(state.time * 6) * h * 0.08;
    ctx.fillStyle = '#e2703a';
    ctx.beginPath();
    ctx.moveTo(sockBase.x, sockBase.y - h);
    ctx.lineTo(sockBase.x + h * (0.55 + state.wind * 0.05), sockBase.y - h + flutter + h * 0.1);
    ctx.lineTo(sockBase.x, sockBase.y - h + h * 0.22);
    ctx.closePath();
    ctx.fill();
  }
}

export function drawRings(ctx, state) {
  const rings = state.course.rings;
  const nextIndex = rings.findIndex((r) => !r.taken && !r.missed);
  const order = rings.map((r, i) => ({ r, i }))
    .sort((a, b) => Math.hypot(b.r.x - state.plane.x, b.r.z - state.plane.z)
      - Math.hypot(a.r.x - state.plane.x, a.r.z - state.plane.z));
  for (const { r, i } of order) {
    const centre = project(state, r.x, r.y, r.z);
    if (!centre) continue;
    const isNext = i === nextIndex;
    // Beacon column so the next ring reads from a mile out.
    if (isNext) {
      const top = project(state, r.x, r.y + 620, r.z);
      const bottom = project(state, r.x, 0, r.z);
      if (top && bottom) {
        const grad = ctx.createLinearGradient(0, top.y, 0, bottom.y);
        grad.addColorStop(0, 'rgba(255,205,90,0)');
        grad.addColorStop(0.5, 'rgba(255,205,90,0.34)');
        grad.addColorStop(1, 'rgba(255,205,90,0.05)');
        ctx.fillStyle = grad;
        const w = Math.max(3, centre.scale * 26);
        ctx.fillRect(centre.x - w / 2, top.y, w, bottom.y - top.y);
      }
    }
    const points = [];
    for (let k = 0; k <= 36; k++) {
      const a = (k / 36) * Math.PI * 2;
      const p = project(state, r.x + Math.cos(a) * r.radius, r.y + Math.sin(a) * r.radius, r.z);
      if (p) points.push(p);
    }
    if (points.length < 8) continue;
    const pulse = isNext ? 1 + Math.sin(state.time * 4) * 0.16 : 1;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (const p of points) ctx.lineTo(p.x, p.y);
    ctx.closePath();
    ctx.strokeStyle = r.taken ? 'rgba(120,230,160,0.85)'
      : r.missed ? 'rgba(190,120,110,0.55)'
        : isNext ? '#ffd24a' : 'rgba(255,190,80,0.75)';
    ctx.lineWidth = Math.max(2, centre.scale * 13 * pulse);
    ctx.shadowColor = isNext ? 'rgba(255,190,60,0.9)' : 'transparent';
    ctx.shadowBlur = isNext ? 18 : 0;
    ctx.stroke();
    ctx.shadowBlur = 0;
    // Lanterns around the rim, lit on the dusk leg.
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + state.time * (isNext ? 0.5 : 0);
      const p = project(state, r.x + Math.cos(a) * r.radius, r.y + Math.sin(a) * r.radius, r.z);
      if (!p) continue;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(1.6, centre.scale * 8), 0, Math.PI * 2);
      ctx.fillStyle = r.taken ? '#b8ffd2' : '#fff0b8';
      ctx.fill();
    }
    if (isNext && centre.forward > 500) {
      ctx.font = `700 ${Math.max(13, centre.scale * 44)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(20,26,38,0.55)';
      const label = `${Math.round(centre.forward)} m`;
      ctx.fillText(label, centre.x + 1, centre.y - centre.scale * r.radius - 9);
      ctx.fillStyle = '#ffe9a3';
      ctx.fillText(label, centre.x, centre.y - centre.scale * r.radius - 10);
    }
  }
}

export function drawCloudsAndStorms(ctx, state) {
  const puffs = [];
  for (const c of state.course.clouds) puffs.push({ ...c, storm: false });
  for (const s of state.course.storms) puffs.push({ ...s, storm: true, scale: s.radius });
  puffs.sort((a, b) => Math.hypot(b.x - state.plane.x, b.z - state.plane.z)
    - Math.hypot(a.x - state.plane.x, a.z - state.plane.z));
  for (const c of puffs) {
    const centre = project(state, c.x, c.y, c.z);
    if (!centre || centre.forward > 12000) continue;
    const rng = makeRng(c.seed);
    const baseR = centre.scale * c.scale * 0.42;
    if (baseR < 3) continue;
    for (let i = 0; i < (c.storm ? 11 : 7); i++) {
      const ox = (rng() - 0.5) * baseR * 2.4;
      const oy = (rng() - 0.5) * baseR * 0.62;
      const r = baseR * (0.42 + rng() * 0.55);
      const grad = ctx.createRadialGradient(centre.x + ox, centre.y + oy - r * 0.3, r * 0.1,
        centre.x + ox, centre.y + oy, r);
      if (c.storm) {
        grad.addColorStop(0, 'rgba(88,96,118,0.96)');
        grad.addColorStop(0.7, 'rgba(52,58,78,0.94)');
        grad.addColorStop(1, 'rgba(40,46,64,0)');
      } else if (state.legIndex === 2) {
        grad.addColorStop(0, 'rgba(214,170,190,0.92)');
        grad.addColorStop(1, 'rgba(120,90,140,0)');
      } else {
        grad.addColorStop(0, 'rgba(255,250,242,0.95)');
        grad.addColorStop(1, 'rgba(255,244,230,0)');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(centre.x + ox, centre.y + oy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    if (c.storm) {
      // Rain veil and the odd lightning fork.
      ctx.strokeStyle = 'rgba(170,200,225,0.35)';
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 16; i++) {
        const ox = (rng() - 0.5) * baseR * 2.2;
        const oy = baseR * 0.3 + rng() * baseR * 0.5;
        ctx.beginPath();
        ctx.moveTo(centre.x + ox, centre.y + oy);
        ctx.lineTo(centre.x + ox - baseR * 0.12, centre.y + oy + baseR * 0.85);
        ctx.stroke();
      }
      const flash = Math.sin(state.time * 2.7 + c.seed % 10) > 0.985;
      if (flash) {
        ctx.strokeStyle = 'rgba(255,250,200,0.95)';
        ctx.lineWidth = Math.max(2, baseR * 0.05);
        ctx.beginPath();
        let lx = centre.x + (rng() - 0.5) * baseR;
        let ly = centre.y + baseR * 0.2;
        ctx.moveTo(lx, ly);
        for (let i = 0; i < 5; i++) {
          lx += (rng() - 0.5) * baseR * 0.5;
          ly += baseR * 0.42;
          ctx.lineTo(lx, ly);
        }
        ctx.stroke();
      }
    }
  }
}

export function drawBirds(ctx, state) {
  ctx.strokeStyle = 'rgba(24,34,48,0.8)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 7; i++) {
    const t = state.time * 0.05 + i * 0.13;
    const bx = state.plane.x + Math.sin(t * 3 + i) * 900 - 500 + i * 130;
    const bz = state.plane.z + 1400 + Math.cos(t * 2 + i * 2) * 500;
    const by = state.plane.y + 90 + Math.sin(state.time * 1.3 + i * 2.1) * 26;
    const p = project(state, bx, by, bz);
    if (!p) continue;
    const flap = Math.sin(state.time * 9 + i * 1.7) * p.scale * 16;
    const w = Math.max(3, p.scale * 30);
    ctx.beginPath();
    ctx.moveTo(p.x - w, p.y - flap);
    ctx.quadraticCurveTo(p.x, p.y + w * 0.24, p.x + w, p.y - flap);
    ctx.stroke();
  }
}

// The Kestrel herself: a cream-and-crimson mail biplane seen from astern,
// banking with the turn, scarf streaming, prop a translucent disc.
export function drawPlane(ctx, state) {
  const { W, H, plane } = state;
  const cx = W / 2;
  const cy = H * 0.66 - plane.pitch * H * 0.045 + Math.sin(state.time * 2.2) * 3;
  const s = H / 720;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.bank * 0.52);
  ctx.scale(s, s);

  // Shadow of spray and slipstream streaks at speed.
  if (plane.speed > 62) {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const y = -30 + Math.floor(i / 2) * 34;
      ctx.beginPath();
      ctx.moveTo(side * 150, y);
      ctx.lineTo(side * (215 + plane.speed), y + 8);
      ctx.stroke();
    }
  }

  const wing = (y, span, chord, colour) => {
    const grad = ctx.createLinearGradient(-span / 2, y, span / 2, y);
    grad.addColorStop(0, colour);
    grad.addColorStop(0.5, '#f7ead2');
    grad.addColorStop(1, colour);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-span / 2, y + chord * 0.32);
    ctx.quadraticCurveTo(-span / 2, y - chord * 0.4, -span / 2 + 26, y - chord * 0.42);
    ctx.lineTo(span / 2 - 26, y - chord * 0.42);
    ctx.quadraticCurveTo(span / 2, y - chord * 0.4, span / 2, y + chord * 0.32);
    ctx.quadraticCurveTo(0, y + chord * 0.62, -span / 2, y + chord * 0.32);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(90,50,30,0.45)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // Rib stitching.
    ctx.strokeStyle = 'rgba(120,80,50,0.28)';
    ctx.lineWidth = 1;
    for (let x = -span / 2 + 34; x < span / 2 - 20; x += 34) {
      ctx.beginPath();
      ctx.moveTo(x, y - chord * 0.4);
      ctx.lineTo(x, y + chord * 0.42);
      ctx.stroke();
    }
  };

  // Lower wing first, then struts, fuselage, upper wing.
  wing(26, 330, 44, '#d8b98a');
  ctx.strokeStyle = '#6b4a2f';
  ctx.lineWidth = 4;
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(side * 58, 18); ctx.lineTo(side * 82, -52); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(side * 118, 20); ctx.lineTo(side * 132, -50); ctx.stroke();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = 'rgba(60,50,45,0.65)';
    ctx.beginPath(); ctx.moveTo(side * 58, 18); ctx.lineTo(side * 132, -50); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(side * 118, 20); ctx.lineTo(side * 82, -52); ctx.stroke();
    ctx.strokeStyle = '#6b4a2f';
    ctx.lineWidth = 4;
  }

  // Fuselage tapering to the tail, crimson cheatline, mail sacks.
  const bodyGrad = ctx.createLinearGradient(-34, 0, 34, 0);
  bodyGrad.addColorStop(0, '#a83226');
  bodyGrad.addColorStop(0.5, '#e0574a');
  bodyGrad.addColorStop(1, '#93291e');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-30, -34);
  ctx.quadraticCurveTo(-36, 26, -17, 78);
  ctx.quadraticCurveTo(0, 92, 17, 78);
  ctx.quadraticCurveTo(36, 26, 30, -34);
  ctx.quadraticCurveTo(0, -48, -30, -34);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f7ead2';
  ctx.beginPath();
  ctx.ellipse(0, 8, 27, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#274b63';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('POST', 0, 13);

  // Tailplane and fin with the kestrel roundel.
  wing(84, 150, 30, '#c9a06f');
  ctx.fillStyle = '#b23a2c';
  ctx.beginPath();
  ctx.moveTo(-6, 62);
  ctx.quadraticCurveTo(0, 6, 10, 58);
  ctx.quadraticCurveTo(16, 88, 4, 96);
  ctx.quadraticCurveTo(-8, 92, -6, 62);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(2, 66, 11, 0, Math.PI * 2);
  ctx.fillStyle = '#f7ead2';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(2, 66, 6.5, 0, Math.PI * 2);
  ctx.fillStyle = '#274b63';
  ctx.fill();

  wing(-58, 392, 48, '#e3c491');
  // Crimson wingtips.
  ctx.fillStyle = '#b23a2c';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * 182, -62, 17, 15, side * 0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cockpit, pilot and streaming scarf.
  ctx.fillStyle = '#3a2c22';
  ctx.beginPath();
  ctx.ellipse(0, -26, 19, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, -34, 11, 0, Math.PI * 2);
  ctx.fillStyle = '#e8b48c';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, -39, 11.5, Math.PI, Math.PI * 2);
  ctx.fillStyle = '#6b4a2f';
  ctx.fill();
  ctx.strokeStyle = '#f2c14e';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(6, -28);
  const wave = Math.sin(state.time * 11) * 7;
  ctx.quadraticCurveTo(34, -20 + wave, 62 + plane.speed * 0.35, -6 + wave * 1.6);
  ctx.stroke();
  ctx.lineCap = 'butt';

  // Propeller disc ahead of the nose, with two blade ghosts.
  const propR = 56;
  ctx.beginPath();
  ctx.ellipse(0, -52, propR, propR * 0.94, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(240,235,220,0.13)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(240,235,220,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
  const bladeAngle = state.time * (6 + plane.throttle * 42);
  ctx.strokeStyle = 'rgba(70,48,32,0.75)';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(Math.cos(bladeAngle) * -propR * 0.92, -52 + Math.sin(bladeAngle) * -propR * 0.86);
  ctx.lineTo(Math.cos(bladeAngle) * propR * 0.92, -52 + Math.sin(bladeAngle) * propR * 0.86);
  ctx.stroke();
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.arc(0, -52, 9, 0, Math.PI * 2);
  ctx.fillStyle = '#8a5a34';
  ctx.fill();

  // Landing gear and spats.
  ctx.strokeStyle = '#4a3826';
  ctx.lineWidth = 4;
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(side * 16, 44); ctx.lineTo(side * 44, 82); ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(side * 48, 88, 11, 16, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#2c2c30';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(side * 48, 88, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = '#c9c2b2';
    ctx.fill();
  }
  ctx.restore();
}

export function drawParticles(ctx, state) {
  for (const p of state.particles) {
    const proj = project(state, p.x, p.y, p.z);
    if (!proj) continue;
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
    ctx.beginPath();
    ctx.arc(proj.x, proj.y, Math.max(1.4, proj.scale * p.size), 0, Math.PI * 2);
    ctx.fillStyle = p.colour;
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}
