// Kestrel Post — the Saltwind Run. Fly the dawn mail over an archipelago:
// thread the golden rings in order, keep out of the storm cells, mind the
// fuel gauge, and land gentle on the Gullrest strip. Three legs, one
// little cream-and-crimson biplane, every sound and pixel made in code.
import { buildArchipelago, buildLeg, islandHeightAt, LEGS } from './world.js';
import { drawSkyAndSea, drawIslands, drawRunway, drawRings, drawCloudsAndStorms, drawBirds, drawPlane, drawParticles } from './render.js';
import { drawHud, drawOverlay } from './hud.js';
import { FlightInput } from './input.js';
import { FlightAudio } from './audio.js';
import { makeRng } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 1) || 1;
const shot = params.get('shot');
const audio = new FlightAudio();
const rng = makeRng(seed * 31 + 5);

const state = {
  W: 1280, H: 720, horizonY: 331, time: 0,
  phase: 'title', legIndex: 0, score: 0, combo: 0,
  fuel: 100, hull: 100, wind: LEGS[0].wind, legTime: 0,
  message: '', messageT: 0, objective: 'Thread the golden rings',
  allRingsDone: false, crashReason: '', landingGrade: '', grade: '',
  showHelp: false, particles: [], shake: 0, stallWarnT: 0, thunderT: 0,
  archipelago: buildArchipelago(seed),
  course: null,
  plane: freshPlane(),
};

function freshPlane() {
  return {
    x: 0, y: 330, z: -500, heading: 0, bank: 0, pitch: 0,
    speed: 47, vy: 0, throttle: 0.62, stalled: false,
  };
}

function startLeg(index, keepScore) {
  state.legIndex = index;
  state.course = buildLeg(seed, index, state.archipelago);
  state.plane = freshPlane();
  state.fuel = state.course.leg.fuel;
  if (!keepScore) { state.score = 0; state.hull = 100; }
  state.hull = Math.min(100, state.hull + (keepScore ? 18 : 0));
  state.wind = state.course.leg.wind;
  state.legTime = 0;
  state.combo = 0;
  state.allRingsDone = false;
  state.objective = 'Thread the golden rings';
  state.particles = [];
  say(state.course.leg.name);
  announce(`${state.course.leg.name}. ${state.course.leg.brief}`);
}

function say(text) {
  state.message = text;
  state.messageT = 2.6;
}

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

function burst(x, y, z, colour, count = 26, size = 7) {
  for (let i = 0; i < count; i++) {
    state.particles.push({
      x: x + (rng() - 0.5) * 60, y: y + (rng() - 0.5) * 60, z: z + (rng() - 0.5) * 30,
      vx: (rng() - 0.5) * 26, vy: rng() * 18, vz: (rng() - 0.5) * 26,
      life: 1, size: size * (0.5 + rng()), colour,
    });
  }
}

const input = new FlightInput(canvas, (key) => {
  audio.ensure();
  if (key === 'm') { audio.muted = !audio.muted; say(audio.muted ? 'Sound off' : 'Sound on'); }
  if (key === 'h') state.showHelp = !state.showHelp;
  if (key === 'p' && (state.phase === 'fly' || state.phase === 'paused')) {
    state.phase = state.phase === 'fly' ? 'paused' : 'fly';
  }
  if (key === 'enter' || key === 'pointer') advance();
  if (key === 'r' && (state.phase === 'crashed' || state.phase === 'won' || state.phase === 'fly')) {
    if (state.phase === 'won') startLeg(0, false);
    else startLeg(state.legIndex, state.phase === 'fly');
    state.phase = 'fly';
  }
});

function advance() {
  if (state.phase === 'title') { startLeg(0, false); state.phase = 'brief'; }
  else if (state.phase === 'brief') state.phase = 'fly';
  else if (state.phase === 'landed') {
    if (state.legIndex >= LEGS.length - 1) {
      state.grade = state.score >= 2600 ? 'S — Postmaster' : state.score >= 2000 ? 'A'
        : state.score >= 1400 ? 'B' : 'C';
      state.phase = 'won';
      audio.fanfare();
    } else {
      startLeg(state.legIndex + 1, true);
      state.phase = 'brief';
    }
  }
}

function crash(reason) {
  state.phase = 'crashed';
  state.crashReason = reason;
  state.shake = 14;
  burst(state.plane.x, state.plane.y + 6, state.plane.z + 40, '#ffb37a', 40, 9);
  audio.thump(true);
  audio.update(0, 0, false);
  announce(`Crashed. ${reason}`);
}

function land() {
  const plane = state.plane;
  const sink = -plane.vy;
  state.landingGrade = sink < 2 ? 'greased it on' : sink < 4 ? 'firm but kind' : 'a proper arrival';
  const bonus = Math.round(300 + state.fuel * 2 + state.hull + (sink < 2 ? 150 : 0));
  state.score += bonus;
  state.phase = 'landed';
  burst(plane.x, 22, plane.z + 60, '#b8ffd2', 34, 7);
  audio.thump(false);
  audio.fanfare();
  announce(`Landed at Gullrest, ${state.landingGrade}. Bonus ${bonus}.`);
}

function stepFlight(dt) {
  const plane = state.plane;
  const steer = input.steer();
  // Bank and pitch ease toward the controls; the Kestrel is gentle.
  plane.bank += (steer.bank - plane.bank) * Math.min(1, dt * 3.4);
  plane.pitch += (steer.pitch - plane.pitch) * Math.min(1, dt * 2.6);
  plane.throttle = Math.max(0, Math.min(1, plane.throttle + input.throttleDelta() * dt * 0.55));

  const inStorm = state.course.storms.some((s) =>
    Math.hypot(plane.x - s.x, plane.y - s.y, plane.z - s.z) < s.radius);
  if (inStorm) {
    plane.bank += Math.sin(state.time * 13) * dt * 1.5;
    plane.pitch += Math.cos(state.time * 11) * dt * 0.9;
    state.hull -= dt * 4.2;
    state.shake = Math.max(state.shake, 5);
    state.thunderT -= dt;
    if (state.thunderT <= 0) { audio.thunder(); state.thunderT = 2.4 + rng() * 2; }
    if (state.hull <= 0) return crash('The storm cell tore a wing panel loose.');
  }

  // Airspeed chases throttle, trades against climb, bleeds in a turn.
  const targetSpeed = 17 + plane.throttle * 54 - plane.pitch * 13
    - Math.abs(plane.bank) * 5 - (input.braking() ? 15 : 0);
  plane.speed += (targetSpeed - plane.speed) * Math.min(1, dt * 0.55);
  plane.stalled = plane.speed < 27;
  if (plane.stalled) {
    plane.pitch -= dt * 1.6;
    state.stallWarnT -= dt;
    if (state.stallWarnT <= 0) { audio.stallHorn(); state.stallWarnT = 0.7; }
  }
  plane.vy = plane.pitch * plane.speed * 0.52 - (plane.stalled ? 11 : 1.6);
  const turnRate = plane.bank * (0.62 - Math.min(0.3, plane.speed / 320));
  plane.heading += turnRate * dt;
  plane.x += (Math.sin(plane.heading) * plane.speed + state.wind * 0.55) * dt;
  plane.z += Math.cos(plane.heading) * plane.speed * dt;
  plane.y += plane.vy * dt;
  plane.y = Math.min(880, plane.y);

  state.fuel -= dt * (0.34 + plane.throttle * 0.85);
  if (state.fuel <= 0) {
    state.fuel = 0;
    plane.throttle = 0;
    if (plane.y <= 4) return crash('Out of fuel, and the sea was closer than the strip.');
  }
  state.legTime += dt;

  // Rings: thread the next one, in order, but a missed ring stays live.
  const next = state.course.rings.find((r) => !r.taken);
  if (next) {
    const dist = Math.hypot(plane.x - next.x, plane.y - next.y, plane.z - next.z);
    if (dist < next.radius * 0.92) {
      next.taken = true;
      next.missed = false;
      state.combo += 1;
      const points = 100 + state.combo * 25;
      state.score += points;
      say(`Ring! +${points}`);
      burst(next.x, next.y, next.z, '#ffd24a', 30, 8);
      audio.ringChime(state.combo);
      const left = state.course.rings.filter((r) => !r.taken).length;
      if (left === 0) {
        state.allRingsDone = true;
        state.objective = 'Land at Gullrest strip';
        say('All rings — bring her home');
      } else {
        state.objective = `${left} ring${left === 1 ? '' : 's'} to thread`;
      }
    } else if (!next.missed && plane.z > next.z + 620 && Math.cos(plane.heading) > 0) {
      next.missed = true;
      state.combo = 0;
      say('Missed it — circle back');
      audio.missBuzz();
    }
  }

  // Ground truth: runway, island, or sea.
  const rw = state.course.runway;
  const overRunway = Math.abs(plane.x - rw.x) < rw.width / 2 + 16
    && plane.z > rw.z - rw.length / 2 - 30 && plane.z < rw.z + rw.length / 2;
  if (plane.y <= 17 && overRunway) {
    const knots = plane.speed * 1.944;
    const aligned = Math.abs(Math.sin(plane.heading)) < 0.38 && Math.cos(plane.heading) > 0;
    if (!state.allRingsDone) return crash('Down safe, but the mail never flew the rings.');
    if (!aligned) return crash('She touched down sideways across the strip.');
    if (knots > 98) return crash(`Too hot at ${Math.round(knots)} kt — she ran off the end.`);
    if (plane.vy < -6.5) return crash('The arrival bent the undercarriage double.');
    if (Math.abs(plane.bank) > 0.42) return crash('A wingtip caught the grass and cartwheeled her.');
    return land();
  }
  const ground = islandHeightAt(state.archipelago, plane.x, plane.z);
  if (plane.y <= ground + 5 && !overRunway) {
    return crash(ground > 12 ? 'The hillside arrived before the runway did.'
      : 'She settled onto the water a long way from home.');
  }
  if (plane.y <= 3) return crash('She settled onto the water a long way from home.');

  audio.update(plane.throttle, plane.speed * 1.944, true);
}

function stepParticles(dt) {
  for (const p of state.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    p.vy -= 9 * dt;
    p.life -= dt * 0.8;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
}

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  state.W = canvas.width;
  state.H = canvas.height;
}
window.addEventListener('resize', resize);
resize();

// Deterministic screenshot states: the same scene the player sees,
// posed at the moments that show the game best.
function poseShot(name) {
  startLeg(name === 'landing' ? 2 : name === 'storm' ? 1 : 0, false);
  const plane = state.plane;
  state.time = 12.4;
  if (name === 'title') {
    state.phase = 'title';
    plane.y = 360; plane.z = 2600; plane.x = -260; plane.bank = 0.34; plane.speed = 54;
    state.course.rings[0].taken = true;
    state.score = 125;
    state.message = '';
  } else if (name === 'rings') {
    state.phase = 'fly';
    const ring = state.course.rings[1];
    state.course.rings[0].taken = true;
    state.score = 275; state.combo = 1; state.legTime = 74;
    plane.x = ring.x - 210; plane.y = ring.y - 55; plane.z = ring.z - 760;
    plane.heading = Math.atan2(ring.x - plane.x, ring.z - plane.z);
    plane.bank = 0.36; plane.speed = 56; plane.throttle = 0.72; plane.pitch = 0.12;
    state.objective = '4 rings to thread';
    state.message = '';
  } else if (name === 'storm') {
    state.phase = 'fly';
    const storm = state.course.storms[0];
    state.course.rings[0].taken = true;
    state.course.rings[1].taken = true;
    state.score = 425; state.hull = 76; state.fuel = 61; state.legTime = 168;
    plane.x = storm.x - 520; plane.y = storm.y - 30; plane.z = storm.z - 1500;
    plane.heading = 0.18; plane.bank = -0.5; plane.speed = 61; plane.throttle = 0.84;
    state.objective = '4 rings to thread';
    say('Storm cell ahead — give it room');
  } else if (name === 'landing') {
    state.phase = 'fly';
    for (const r of state.course.rings) r.taken = true;
    state.allRingsDone = true;
    state.score = 1875; state.fuel = 34; state.hull = 88; state.legTime = 302;
    plane.x = 40; plane.y = 96; plane.z = state.course.runway.z - 1650;
    plane.heading = -0.03; plane.bank = 0.06; plane.speed = 39; plane.throttle = 0.3;
    plane.pitch = -0.18; plane.vy = -3.4;
    state.objective = 'Land at Gullrest strip';
    say('All rings — bring her home');
  }
  state.messageT = 2.6;
}

if (shot) poseShot(shot);
else startLeg(0, false);

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shot) {
    state.time += dt;
    if (state.phase === 'fly' && !state.showHelp) stepFlight(dt);
    else if (state.phase === 'title' || state.phase === 'brief') {
      // The title scene drifts forward so the archipelago breathes.
      state.plane.z += dt * 26;
      state.plane.bank = Math.sin(state.time * 0.4) * 0.22;
      if (state.plane.z > 5200) state.plane.z = -500;
    }
    stepParticles(dt);
    if (state.messageT > 0) state.messageT -= dt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 26);
  }
  state.horizonY = state.H * 0.46 + state.plane.pitch * state.H * 0.16;
  ctx.save();
  if (state.shake > 0) {
    ctx.translate((rng() - 0.5) * state.shake, (rng() - 0.5) * state.shake);
  }
  drawSkyAndSea(ctx, state);
  drawIslands(ctx, state);
  drawRunway(ctx, state);
  drawRings(ctx, state);
  drawCloudsAndStorms(ctx, state);
  drawBirds(ctx, state);
  drawParticles(ctx, state);
  drawPlane(ctx, state);
  ctx.restore();
  drawHud(ctx, state);
  drawOverlay(ctx, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
