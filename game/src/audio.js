// audio.js — a tiny synthesized soundscape. No audio files: every sound
// is an oscillator shaped in code, started only after the pilot's first
// click or keypress (browsers insist on a gesture), and silenced with M.
// If WebAudio is unavailable the game simply plays quiet.

export function createAudio() {
  const audio = {
    ctx: null,
    muted: false,
    humGain: null,
    humOsc: null,

    // Create the context on the first user gesture; safe to call often.
    unlock() {
      if (audio.ctx) {
        if (audio.ctx.state === 'suspended') audio.ctx.resume();
        return;
      }
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return;
      audio.ctx = new Ctor();
      // The engine hum: a low sawtooth through a gain the loop steers.
      audio.humOsc = audio.ctx.createOscillator();
      audio.humOsc.type = 'sawtooth';
      audio.humOsc.frequency.value = 52;
      audio.humGain = audio.ctx.createGain();
      audio.humGain.gain.value = 0;
      const filter = audio.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 220;
      audio.humOsc.connect(filter).connect(audio.humGain).connect(audio.ctx.destination);
      audio.humOsc.start();
    },

    // One short tone. `when` offsets it in seconds for little arpeggios.
    tone(freq, seconds, type = 'sine', volume = 0.12, when = 0) {
      if (!audio.ctx || audio.muted) return;
      const t0 = audio.ctx.currentTime + when;
      const osc = audio.ctx.createOscillator();
      const gain = audio.ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(volume, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
      osc.connect(gain).connect(audio.ctx.destination);
      osc.start(t0);
      osc.stop(t0 + seconds + 0.02);
    },

    scanPing() { audio.tone(880, 0.18, 'sine', 0.10); audio.tone(1320, 0.22, 'sine', 0.06, 0.07); },
    discoveryChime() { [523, 659, 784, 1047].forEach((f, i) => audio.tone(f, 0.34, 'triangle', 0.11, i * 0.09)); },
    warningBuzz() { audio.tone(160, 0.16, 'square', 0.07); audio.tone(150, 0.2, 'square', 0.07, 0.12); },
    dockClunk() { audio.tone(220, 0.1, 'square', 0.08); audio.tone(330, 0.14, 'sine', 0.08, 0.05); },

    // The hum follows the throttle: loud under burn, silent at drift.
    setThrust(level) {
      if (!audio.ctx || !audio.humGain) return;
      const target = audio.muted ? 0 : level * 0.05;
      audio.humGain.gain.setTargetAtTime(target, audio.ctx.currentTime, 0.08);
    },

    toggleMute() {
      audio.muted = !audio.muted;
      if (audio.muted) audio.setThrust(0);
      return audio.muted;
    },
  };
  return audio;
}
