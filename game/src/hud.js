// Instruments and overlays: a lit brass-and-glass panel with altitude,
// airspeed and heading big enough to read at a glance, fuel and hull
// gauges, a compass tape, the mail manifest and the title cards.

function panel(ctx, x, y, w, h, r = 14) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = 'rgba(14,24,38,0.78)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(242,193,78,0.55)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

function gauge(ctx, cx, cy, r, value, min, max, label, unit, warnBelow = null) {
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  const grad = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
  grad.addColorStop(0, '#2c4258');
  grad.addColorStop(1, '#101c2a');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = '#c9a24e';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    const inner = i % 5 === 0 ? r * 0.72 : r * 0.82;
    ctx.strokeStyle = 'rgba(245,238,220,0.85)';
    ctx.lineWidth = i % 5 === 0 ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    ctx.lineTo(cx + Math.cos(a) * r * 0.92, cy + Math.sin(a) * r * 0.92);
    ctx.stroke();
  }
  const t = Math.max(0, Math.min(1, (value - min) / (max - min)));
  const a = Math.PI * 0.75 + t * Math.PI * 1.5;
  ctx.strokeStyle = warnBelow !== null && value < warnBelow ? '#ff6a55' : '#ffd24a';
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r * 0.8);
  ctx.stroke();
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.1, 0, Math.PI * 2);
  ctx.fillStyle = '#e8dcc0';
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f5eedc';
  ctx.font = `700 ${Math.round(r * 0.42)}px system-ui, sans-serif`;
  ctx.fillText(String(Math.round(value)), cx, cy + r * 0.52);
  ctx.font = `600 ${Math.round(r * 0.24)}px system-ui, sans-serif`;
  ctx.fillStyle = 'rgba(245,238,220,0.75)';
  ctx.fillText(`${label} ${unit}`, cx, cy + r * 0.78);
}

function bar(ctx, x, y, w, label, frac, colour) {
  ctx.textAlign = 'left';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillStyle = '#f5eedc';
  ctx.fillText(label, x, y - 5);
  ctx.beginPath();
  ctx.roundRect(x, y, w, 12, 6);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(0, w * Math.max(0, Math.min(1, frac))), 12, 6);
  ctx.fillStyle = frac < 0.22 ? '#ff6a55' : colour;
  ctx.fill();
}

export function headingDegrees(plane) {
  return ((plane.heading * 180) / Math.PI % 360 + 360) % 360;
}

export function drawHud(ctx, state) {
  const { W, H, plane } = state;
  const s = H / 720;

  // Compass tape across the top.
  const tapeW = Math.min(560, W * 0.52);
  panel(ctx, W / 2 - tapeW / 2, 14 * s, tapeW, 44 * s, 10);
  const hdg = headingDegrees(plane);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(W / 2 - tapeW / 2 + 4, 16 * s, tapeW - 8, 40 * s, 8);
  ctx.clip();
  ctx.textAlign = 'center';
  for (let d = -60; d <= 60; d += 15) {
    const deg = ((Math.round((hdg + d) / 15) * 15) % 360 + 360) % 360;
    const offset = ((deg - hdg + 540) % 360) - 180;
    const x = W / 2 + offset * (tapeW / 130);
    const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    ctx.font = `700 ${names[deg] ? 19 : 13}px system-ui, sans-serif`;
    ctx.fillStyle = names[deg] ? '#ffd24a' : 'rgba(245,238,220,0.8)';
    ctx.fillText(names[deg] || String(deg).padStart(3, '0'), x, 42 * s);
    ctx.fillRect(x - 1, 46 * s, 2, 7 * s);
  }
  ctx.restore();
  ctx.fillStyle = '#ff6a55';
  ctx.beginPath();
  ctx.moveTo(W / 2 - 7, 14 * s);
  ctx.lineTo(W / 2 + 7, 14 * s);
  ctx.lineTo(W / 2, 25 * s);
  ctx.closePath();
  ctx.fill();

  // Mail manifest, top left.
  const rings = state.course.rings;
  const done = rings.filter((r) => r.taken).length;
  panel(ctx, 16 * s, 14 * s, 252 * s, 118 * s);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd24a';
  ctx.font = `800 ${17 * s}px system-ui, sans-serif`;
  ctx.fillText(state.course.leg.name.toUpperCase(), 30 * s, 42 * s);
  ctx.fillStyle = '#f5eedc';
  ctx.font = `600 ${15 * s}px system-ui, sans-serif`;
  ctx.fillText(`Rings  ${done} / ${rings.length}`, 30 * s, 68 * s);
  for (let i = 0; i < rings.length; i++) {
    ctx.beginPath();
    ctx.arc((118 + i * 24) * s, 62 * s, 8 * s, 0, Math.PI * 2);
    ctx.strokeStyle = rings[i].taken ? '#7fe6a0' : rings[i].missed ? '#c96a5a' : '#ffd24a';
    ctx.lineWidth = 3 * s;
    ctx.stroke();
  }
  ctx.fillText(`Score  ${state.score}`, 30 * s, 94 * s);
  ctx.fillText(`Time  ${formatTime(state.legTime)}`, 140 * s, 94 * s);
  ctx.fillStyle = 'rgba(245,238,220,0.78)';
  ctx.font = `500 ${13 * s}px system-ui, sans-serif`;
  ctx.fillText(state.objective, 30 * s, 118 * s);

  // Wind and throttle, top right.
  panel(ctx, W - 216 * s, 14 * s, 200 * s, 92 * s);
  ctx.fillStyle = '#f5eedc';
  ctx.font = `700 ${15 * s}px system-ui, sans-serif`;
  ctx.fillText(`Wind  ${state.wind.toFixed(0)} kt →`, W - 200 * s, 42 * s);
  ctx.fillText(`Throttle  ${Math.round(plane.throttle * 100)}%`, W - 200 * s, 66 * s);
  ctx.fillText(plane.stalled ? 'STALL — nose down!' : `V/S  ${plane.vy >= 0 ? '+' : ''}${plane.vy.toFixed(0)} m/s`,
    W - 200 * s, 90 * s);
  if (plane.stalled) {
    ctx.fillStyle = 'rgba(255,90,70,0.9)';
    ctx.fillText('STALL — nose down!', W - 200 * s, 90 * s);
  }

  // Instrument panel, bottom centre: altitude, speed, heading.
  const pw = 520 * s;
  const ph = 148 * s;
  const px = W / 2 - pw / 2;
  const py = H - ph - 14 * s;
  panel(ctx, px, py, pw, ph, 18);
  const knots = plane.speed * 1.944;
  gauge(ctx, px + 92 * s, py + 74 * s, 58 * s, plane.y, 0, 900, 'ALT', 'm');
  gauge(ctx, px + 260 * s, py + 74 * s, 58 * s, knots, 0, 220, 'SPD', 'kt', 52);
  gauge(ctx, px + 428 * s, py + 74 * s, 58 * s, hdg, 0, 360, 'HDG', '°');
  // Artificial horizon pip between the dials.
  ctx.save();
  ctx.translate(px + 176 * s, py + 40 * s);
  ctx.rotate(-plane.bank * 0.6);
  ctx.fillStyle = '#7fc4e8';
  ctx.fillRect(-26 * s, -14 * s, 52 * s, 14 * s);
  ctx.fillStyle = '#8a6a42';
  ctx.fillRect(-26 * s, 0, 52 * s, 14 * s);
  ctx.restore();
  ctx.strokeStyle = '#ffd24a';
  ctx.lineWidth = 2.4 * s;
  ctx.beginPath();
  ctx.moveTo(px + 158 * s, py + 40 * s);
  ctx.lineTo(px + 168 * s, py + 40 * s);
  ctx.moveTo(px + 184 * s, py + 40 * s);
  ctx.lineTo(px + 194 * s, py + 40 * s);
  ctx.stroke();

  // Fuel and hull, bottom left; controls hint, bottom right.
  panel(ctx, 16 * s, H - 118 * s, 216 * s, 104 * s);
  bar(ctx, 32 * s, H - 82 * s, 184 * s, `FUEL ${Math.ceil(state.fuel)}`, state.fuel / 100, '#f2c14e');
  bar(ctx, 32 * s, H - 40 * s, 184 * s, `HULL ${Math.ceil(state.hull)}`, state.hull / 100, '#7fe6a0');
  ctx.textAlign = 'right';
  ctx.font = `500 ${13.5 * s}px system-ui, sans-serif`;
  ctx.fillStyle = 'rgba(245,238,220,0.82)';
  const hints = ['A/D bank · ↑/↓ pitch · W/S throttle', 'hold mouse to steer · Space brake', 'H help · M mute · P pause'];
  hints.forEach((line, i) => ctx.fillText(line, W - 20 * s, H - (64 - i * 22) * s));

  // Centre message, fading.
  if (state.message && state.messageT > 0) {
    ctx.textAlign = 'center';
    ctx.font = `800 ${34 * s}px system-ui, sans-serif`;
    ctx.globalAlpha = Math.min(1, state.messageT);
    ctx.fillStyle = 'rgba(14,24,38,0.6)';
    ctx.fillText(state.message, W / 2 + 2, H * 0.3 + 2);
    ctx.fillStyle = '#ffe9a3';
    ctx.fillText(state.message, W / 2, H * 0.3);
    ctx.globalAlpha = 1;
  }
  // Landing guidance when the strip is the objective.
  if (state.phase === 'fly' && state.allRingsDone) {
    const rw = state.course.runway;
    const dist = Math.hypot(rw.x - plane.x, rw.z - plane.z);
    ctx.textAlign = 'center';
    ctx.font = `700 ${19 * s}px system-ui, sans-serif`;
    ctx.fillStyle = '#b8ffd2';
    ctx.fillText(`Gullrest strip ${Math.round(dist)} m — slow to under 95 kt, sink under 6 m/s, wings level`,
      W / 2, 86 * s);
  }
}

export function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function card(ctx, state, title, lines, footer) {
  const { W, H } = state;
  const s = H / 720;
  ctx.fillStyle = 'rgba(8,16,28,0.42)';
  ctx.fillRect(0, 0, W, H);
  const w = Math.min(760 * s, W * 0.86);
  const h = (150 + lines.length * 34) * s;
  panel(ctx, W / 2 - w / 2, H / 2 - h / 2, w, h, 22);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd24a';
  ctx.font = `900 ${46 * s}px Georgia, serif`;
  ctx.fillText(title, W / 2, H / 2 - h / 2 + 66 * s);
  ctx.fillStyle = '#f5eedc';
  ctx.font = `500 ${19 * s}px system-ui, sans-serif`;
  lines.forEach((line, i) => ctx.fillText(line, W / 2, H / 2 - h / 2 + (112 + i * 34) * s));
  if (footer) {
    ctx.fillStyle = '#ffe9a3';
    ctx.font = `800 ${21 * s}px system-ui, sans-serif`;
    ctx.fillText(footer, W / 2, H / 2 + h / 2 - 26 * s);
  }
}

export function drawOverlay(ctx, state) {
  if (state.phase === 'title') {
    card(ctx, state, 'KESTREL POST', [
      'The Saltwind Run — dawn mail over a waking archipelago.',
      'Thread every golden ring, dodge the storm cells,',
      'then put her down gentle on the Gullrest strip.',
      'Three legs: first light, the long reach, dusk delivery.',
      'A/D bank · ↑/↓ pitch · W/S throttle · mouse steers',
    ], 'Press Enter or click to fly');
  } else if (state.phase === 'brief') {
    card(ctx, state, state.course.leg.name, [
      state.course.leg.brief,
      `Fuel ${state.course.leg.fuel} · wind ${state.course.leg.wind} kt · hull ${Math.ceil(state.hull)}`,
      'Rings in order: the beacon marks the next one.',
      'A missed ring can still be circled back for.',
    ], 'Press Enter to take off');
  } else if (state.phase === 'landed') {
    card(ctx, state, 'MAIL DELIVERED', [
      `${state.course.leg.name} complete in ${formatTime(state.legTime)}.`,
      `Rings ${state.course.rings.filter((r) => r.taken).length}/${state.course.rings.length}`
        + ` · landing ${state.landingGrade} · score ${state.score}`,
      'The kettle is on. Fuel and patches while you wait.',
    ], state.legIndex >= 2 ? 'Press Enter for the final tally' : 'Press Enter for the next leg');
  } else if (state.phase === 'crashed') {
    card(ctx, state, 'DOWN IN THE SALTWIND', [
      state.crashReason,
      `Score ${state.score} · rings ${state.course.rings.filter((r) => r.taken).length}`
        + `/${state.course.rings.length} on ${state.course.leg.name}.`,
      'The gulls will fish the mail out. Probably.',
    ], 'Press R to fly the leg again');
  } else if (state.phase === 'won') {
    card(ctx, state, 'THE RUN IS DONE', [
      'Every letter home before the lamps went out.',
      `Final score ${state.score} · hull ${Math.ceil(state.hull)} · grade ${state.grade}`,
      'Saltwind Field keeps a kettle on for pilots like you.',
    ], 'Press R to fly the whole run again');
  } else if (state.phase === 'paused') {
    card(ctx, state, 'PAUSED', ['The Kestrel hangs in the morning air.'], 'Press P to resume');
  }
  if (state.showHelp && state.phase === 'fly') {
    card(ctx, state, 'FLYING THE KESTREL', [
      'A/D or ←/→ bank — banked wings turn the nose.',
      '↑ climb, ↓ descend. W/S throttle, Space brake.',
      'Hold the mouse and move it to steer like a yoke.',
      'Under 52 kt she stalls: nose down, throttle up.',
      'Storm cells shake and batter the hull. Fuel is finite.',
      'Land on the strip slow, level and sinking gently.',
    ], 'Press H to close');
  }
}
