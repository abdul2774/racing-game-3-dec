// A tiny synthesized soundtrack: no audio files, everything is oscillators and filtered noise
// made by the Web Audio API. The engine hums higher with speed, the tyres hiss in a drift, the
// countdown beeps and the finish plays a short arpeggio. Created on the first user gesture;
// M toggles mute. Silent when the tab is hidden.
export function createAudio() {
  let ctx = null;
  let engine = null;
  let engineGain = null;
  let skidGain = null;
  let muted = false;
  let ready = false;

  function ensure() {
    if (ready) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      engine = ctx.createOscillator();
      engine.type = 'sawtooth';
      engine.frequency.value = 60;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engine.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engine.start();
      const noise = ctx.createBufferSource();
      const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      noise.buffer = buffer;
      noise.loop = true;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 900;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      noise.connect(band);
      band.connect(skidGain);
      skidGain.connect(ctx.destination);
      noise.start();
      ready = true;
    } catch {
      ready = false;
    }
  }

  function beep(freq, when, dur, vol) {
    if (!ready || muted) return;
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, ctx.currentTime + when);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + when + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(ctx.currentTime + when);
    osc.stop(ctx.currentTime + when + dur + 0.02);
  }

  return {
    /** Call from a user gesture (start, click) so the context is allowed to run. */
    unlock() { ensure(); if (ctx && ctx.state === 'suspended') ctx.resume(); },
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      if (skidGain) skidGain.gain.value = 0;
      return muted;
    },
    /** Every frame while racing: engine pitch follows speed, hiss follows drift. */
    update(speedKmh, drifting, racing) {
      if (!ready || muted) return;
      const target = racing ? 0.035 + Math.min(0.05, speedKmh / 4000) : 0;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.1);
      engine.frequency.setTargetAtTime(55 + speedKmh * 0.55, ctx.currentTime, 0.08);
      skidGain.gain.setTargetAtTime(drifting && racing ? 0.05 : 0, ctx.currentTime, 0.05);
    },
    countBeep(final) { beep(final ? 880 : 440, 0, final ? 0.5 : 0.18, 0.12); },
    scrape() { beep(180, 0, 0.12, 0.08); },
    fanfare() {
      [523, 659, 784, 1047].forEach((f, i) => beep(f, i * 0.13, 0.22, 0.12));
    },
  };
}
