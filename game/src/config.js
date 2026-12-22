// Lantern Bay Kart Cup — shared tuning, racer roster and item catalogue.
// Every number the race balance depends on lives here so the other modules
// stay about behaviour, not magic constants.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const TOTAL_LAPS = 3;
export const TRACK_HALF_WIDTH = 104;      // asphalt half-width in world units
export const WORLD_W = 2600;
export const WORLD_H = 1850;

export const KART = {
  radius: 21,
  topSpeed: 468,          // world units per second on asphalt
  boostSpeed: 640,
  reverseSpeed: 150,
  acceleration: 430,
  brakePower: 620,
  grip: 9.5,              // how fast sideways slide is killed when not drifting
  driftGrip: 2.1,         // sideways slide kept while drifting
  turnRate: 2.55,         // radians per second at racing speed
  offTrackDrag: 1.55,     // extra drag on sand and grass
  offTrackTop: 235,
};

// The eight racers. The player is always first in the roster; grid order is
// shuffled by seed so a fresh race never starts from the same slot twice.
export const RACERS = [
  { name: 'YOU',    driver: 'You',    body: '#ffcf3f', trim: '#e4572e', helmet: '#fff3d6', skill: 1.0,  aggression: 0.5 },
  { name: 'MIRA',   driver: 'Mira',   body: '#ef476f', trim: '#8e2450', helmet: '#ffe3ec', skill: 0.985, aggression: 0.8 },
  { name: 'OTTO',   driver: 'Otto',   body: '#06d6a0', trim: '#04735a', helmet: '#d8fff2', skill: 0.972, aggression: 0.4 },
  { name: 'JUNIPER',driver: 'Juniper',body: '#7b61c9', trim: '#43307e', helmet: '#e7defc', skill: 0.965, aggression: 0.65 },
  { name: 'BASIL',  driver: 'Basil',  body: '#4cc9f0', trim: '#1d6f8f', helmet: '#e2f6ff', skill: 0.955, aggression: 0.35 },
  { name: 'PEPPER', driver: 'Pepper', body: '#f4842c', trim: '#9c4a10', helmet: '#ffead6', skill: 0.948, aggression: 0.9 },
  { name: 'WREN',   driver: 'Wren',   body: '#9bc53d', trim: '#56701c', helmet: '#f0f8dc', skill: 0.94,  aggression: 0.3 },
  { name: 'SOL',    driver: 'Sol',    body: '#e8e3d9', trim: '#b23a48', helmet: '#ffffff', skill: 0.932, aggression: 0.55 },
];

// Original item catalogue. `weightByBand` is indexed by race band:
// 0 = leading, 1 = midfield, 2 = trailing — trailing karts draw stronger
// comeback items, the leader mostly draws defence.
export const ITEMS = {
  turbo:  { label: 'Ember Turbo',  icon: '»', colour: '#ff8c42', weightByBand: [3, 5, 4] },
  shield: { label: 'Bubble Shield',icon: '◎', colour: '#57c7e3', weightByBand: [6, 3, 1] },
  orb:    { label: 'Ember Orb',    icon: '●', colour: '#ff5d47', weightByBand: [2, 5, 4] },
  slick:  { label: 'Kelp Slick',   icon: '≋', colour: '#5da85f', weightByBand: [5, 3, 1] },
  comet:  { label: 'Comet Crown',  icon: '★', colour: '#ffd93d', weightByBand: [0, 1, 5] },
};

export function itemBandForPosition(position, fieldSize) {
  if (position <= 2) return 0;
  if (position >= fieldSize - 1) return 2;
  return 1;
}

export function drawItemForPosition(position, fieldSize, rng) {
  const band = itemBandForPosition(position, fieldSize);
  let total = 0;
  for (const item of Object.values(ITEMS)) total += item.weightByBand[band];
  let roll = rng() * total;
  for (const [key, item] of Object.entries(ITEMS)) {
    roll -= item.weightByBand[band];
    if (roll <= 0) return key;
  }
  return 'turbo';
}

export function formatRaceTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '--:--.-';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  return minutes + ':' + rest.toFixed(1).padStart(4, '0');
}

export function ordinal(n) {
  const suffix = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (suffix[(v - 20) % 10] || suffix[v] || suffix[0]);
}
