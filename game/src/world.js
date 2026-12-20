// The Saltwind archipelago: islands, mail rings, storm cells and the three
// legs of the morning post run. World units are metres; x is east, z is
// north, y is altitude above the sea.
import { makeRng, range } from './random.js';

export const LEGS = [
  {
    name: 'Leg 1 · First Light',
    brief: 'Thread 5 rings over the harbour islands, then land at Gullrest strip.',
    rings: 5, storms: 2, fuel: 100, wind: 2, sky: 0,
  },
  {
    name: 'Leg 2 · The Long Reach',
    brief: 'Six rings across open water. Storm cells are building — give them room.',
    rings: 6, storms: 4, fuel: 92, wind: 5, sky: 1,
  },
  {
    name: 'Leg 3 · Dusk Delivery',
    brief: 'Seven lantern rings home in the dark. Land gentle: the mail is fragile.',
    rings: 7, storms: 5, fuel: 88, wind: 7, sky: 2,
  },
];

const ISLAND_NAMES = [
  'Gullrest', 'Tern Holm', 'Saltmarsh', 'Copper Cay', 'Widow Rock',
  'Puffin Skerry', 'Low Lantern', 'Eelgrass', 'Harbour Nine', 'Kittiwake',
];

export function buildArchipelago(seed) {
  const rng = makeRng(seed * 7919 + 13);
  const islands = [];
  // A loose chain running north, so the run always reads as a journey.
  for (let i = 0; i < 26; i++) {
    const z = -600 + i * 520 + range(rng, -140, 140);
    const x = Math.sin(i * 0.55) * 1500 + range(rng, -700, 700);
    const radius = range(rng, 320, 780);
    islands.push({
      name: ISLAND_NAMES[i % ISLAND_NAMES.length],
      x, z, radius,
      peak: range(rng, 40, 190),
      hue: range(rng, -14, 18),
      trees: Math.floor(range(rng, 14, 42)),
      seed: Math.floor(rng() * 1e9),
    });
  }
  // The home strip sits on its own flat island at the end of the chain.
  const home = { name: 'Gullrest', x: 0, z: 14200, radius: 950, peak: 26, hue: 0, trees: 30, seed: 4242 };
  islands.push(home);
  const start = { name: 'Saltwind Field', x: 0, z: -900, radius: 900, peak: 22, hue: 4, trees: 24, seed: 777 };
  islands.push(start);
  return { islands, home, start };
}

export function buildLeg(seed, legIndex, archipelago) {
  const leg = LEGS[legIndex];
  const rng = makeRng(seed * 104729 + legIndex * 15485863 + 7);
  const rings = [];
  let x = 0;
  for (let i = 0; i < leg.rings; i++) {
    const t = (i + 1) / (leg.rings + 1);
    x += range(rng, -900, 900);
    x = Math.max(-2400, Math.min(2400, x));
    rings.push({
      x,
      y: range(rng, 180, 520),
      z: -200 + t * 13800,
      radius: 95 - legIndex * 10,
      taken: false,
      missed: false,
    });
  }
  const storms = [];
  for (let i = 0; i < leg.storms; i++) {
    storms.push({
      x: range(rng, -2200, 2200),
      y: range(rng, 260, 560),
      z: range(rng, 1500, 12500),
      radius: range(rng, 420, 640),
      seed: Math.floor(rng() * 1e9),
    });
  }
  const clouds = [];
  for (let i = 0; i < 90; i++) {
    clouds.push({
      x: range(rng, -4200, 4200),
      y: range(rng, 620, 980),
      z: range(rng, -1200, 15200),
      scale: range(rng, 160, 460),
      seed: Math.floor(rng() * 1e9),
    });
  }
  return {
    leg, rings, storms, clouds,
    runway: { x: archipelago.home.x, z: archipelago.home.z, heading: 0, length: 1500, width: 90 },
  };
}

export function islandHeightAt(archipelago, x, z) {
  let best = 0;
  for (const isle of archipelago.islands) {
    const d = Math.hypot(x - isle.x, z - isle.z);
    if (d < isle.radius) {
      const t = 1 - d / isle.radius;
      best = Math.max(best, isle.peak * t * t * (3 - 2 * t));
    }
  }
  return best;
}
