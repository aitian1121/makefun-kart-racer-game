// Deterministic seeded randomness: the same seed always builds the same
// scenery, grid shuffle and screenshot scenes, so shots are reproducible.

export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return function nextRandom() {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 4294967296;
  };
}

export function rngRange(rng, low, high) {
  return low + rng() * (high - low);
}

export function rngPick(rng, list) {
  return list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
}

export function shuffleWith(rng, list) {
  const copy = list.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export function seedFromQuery() {
  const params = new URLSearchParams(location.search);
  const seed = Number(params.get('seed'));
  return Number.isFinite(seed) && seed > 0 ? Math.floor(seed) : 20261223;
}

export function shotFromQuery() {
  const params = new URLSearchParams(location.search);
  const shot = params.get('shot');
  return ['cover', 'race', 'drift', 'finish'].includes(shot) ? shot : null;
}
