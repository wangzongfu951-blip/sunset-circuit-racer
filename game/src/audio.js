// Synthesised sound: a small engine hum whose pitch follows speed,
// countdown beeps, pickup chimes, bump thuds and a finish jingle.
// Everything is generated with WebAudio; no audio files ship.

export function makeAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      return false;
    }
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();
    return true;
  }

  function tone(freq, dur, type, gainValue, delay = 0, slideTo = null) {
    if (!ensure() || muted) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(gainValue, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function thud(strength) {
    if (!ensure() || muted) return;
    const dur = 0.12;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 240 + strength * 300;
    const gain = ctx.createGain();
    gain.gain.value = 0.12 + strength * 0.25;
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start();
  }

  return {
    unlock() { if (ensure() && ctx.state === 'suspended') ctx.resume(); },
    toggleMute() { muted = !muted; if (engineGain) engineGain.gain.value = 0; return muted; },
    isMuted() { return muted; },
    setEngine(speedRatio, boosting, running) {
      if (!ctx || !engineOsc) return;
      const target = running && !muted ? 0.028 + speedRatio * 0.05 : 0;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
      engineOsc.frequency.setTargetAtTime(55 + speedRatio * 190 + (boosting ? 35 : 0), ctx.currentTime, 0.06);
    },
    beep(final) { tone(final ? 880 : 440, final ? 0.35 : 0.16, 'square', 0.08); },
    pickup() { tone(660, 0.09, 'sine', 0.1); tone(990, 0.14, 'sine', 0.1, 0.07); },
    bump(strength) { thud(strength); },
    lap() { tone(523, 0.12, 'triangle', 0.1); tone(784, 0.18, 'triangle', 0.1, 0.1); },
    finish() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, 'triangle', 0.11, i * 0.13)); },
  };
}
