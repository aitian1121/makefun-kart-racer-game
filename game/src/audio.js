// All sound is synthesized with WebAudio — no audio files, nothing loaded.
// The engine is a sawtooth through a low-pass filter whose pitch follows
// the player's speed; events are short composed blips. M toggles mute.

export function createAudio() {
  let ctx = null;
  let master = null;
  let engineOsc = null;
  let engineGain = null;
  let muted = false;

  function ensureContext() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return false;
    ctx = new AudioCtor();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.55;
    master.connect(ctx.destination);
    return true;
  }

  function tone(freq, startOffset, duration, type = 'sine', volume = 0.22, slideTo = null) {
    if (!ensureContext()) return;
    const t0 = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + duration);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(volume, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain).connect(master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.05);
  }

  function noiseBurst(duration, volume, filterFreq) {
    if (!ensureContext()) return;
    const length = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    source.connect(filter).connect(gain).connect(master);
    source.start();
  }

  return {
    unlock() { ensureContext(); },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.55;
      return muted;
    },
    isMuted() { return muted; },

    startEngine() {
      if (!ensureContext() || engineOsc) return;
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 720;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0.0;
      engineOsc.connect(filter).connect(engineGain).connect(master);
      engineOsc.start();
    },
    updateEngine(speedRatio, drifting) {
      if (!engineOsc || !ctx) return;
      const target = 62 + speedRatio * 210 + (drifting ? 26 : 0);
      engineOsc.frequency.setTargetAtTime(target, ctx.currentTime, 0.06);
      engineGain.gain.setTargetAtTime(0.028 + speedRatio * 0.05, ctx.currentTime, 0.09);
    },
    stopEngine() {
      if (!engineOsc) return;
      try { engineOsc.stop(); } catch { /* already stopped */ }
      engineOsc = null;
      engineGain = null;
    },

    countdownBeep(final) {
      tone(final ? 880 : 440, 0, final ? 0.42 : 0.18, 'square', 0.16);
      if (final) tone(1320, 0.02, 0.4, 'sine', 0.12);
    },
    pickup() { tone(660, 0, 0.1, 'sine', 0.2); tone(880, 0.07, 0.1, 'sine', 0.2); tone(1180, 0.14, 0.16, 'sine', 0.18); },
    itemReady() { tone(990, 0, 0.09, 'triangle', 0.18); tone(1480, 0.06, 0.12, 'triangle', 0.14); },
    boost() { noiseBurst(0.45, 0.24, 900); tone(220, 0, 0.4, 'sawtooth', 0.1, 720); },
    driftBoost(level) { tone(520 + level * 180, 0, 0.22, 'triangle', 0.2, 980 + level * 260); noiseBurst(0.25, 0.14, 1600); },
    hit() { noiseBurst(0.3, 0.34, 320); tone(150, 0, 0.32, 'square', 0.2, 55); },
    shieldPop() { tone(1240, 0, 0.2, 'sine', 0.2, 420); },
    launch() { tone(340, 0, 0.28, 'sawtooth', 0.12, 980); },
    slickDrop() { tone(300, 0, 0.18, 'sine', 0.16, 140); },
    bump() { noiseBurst(0.12, 0.16, 500); },
    lapJingle() { tone(784, 0, 0.12, 'triangle', 0.2); tone(1046, 0.1, 0.2, 'triangle', 0.2); },
    finalLap() { tone(659, 0, 0.12, 'square', 0.14); tone(880, 0.12, 0.12, 'square', 0.14); tone(1174, 0.24, 0.3, 'square', 0.16); },
    finishFanfare() {
      [523, 659, 784, 1046, 784, 1046].forEach((freq, i) => tone(freq, i * 0.14, 0.34, 'triangle', 0.22));
    },
    uiClick() { tone(720, 0, 0.07, 'triangle', 0.14); },
  };
}
