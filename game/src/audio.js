// Match sounds, synthesized with WebAudio: boot on ball, the post's ping, the referee's
// whistle and a crowd that swells when the ball crosses the line. No audio files, so the game
// still loads with no network request. Sound starts on the first user gesture; M mutes it.

export function createAudio() {
  let context = null;
  let master = null;
  let muted = false;

  function ensure() {
    if (context) {
      if (context.state === 'suspended') context.resume();
      return true;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return false;
    context = new AudioCtor();
    master = context.createGain();
    master.gain.value = 0.5;
    master.connect(context.destination);
    return true;
  }

  function tone(freq, seconds, type, gain, slideTo) {
    if (!ensure() || muted) return;
    const now = context.currentTime;
    const osc = context.createOscillator();
    const amp = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + seconds);
    amp.gain.setValueAtTime(gain, now);
    amp.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    osc.connect(amp);
    amp.connect(master);
    osc.start(now);
    osc.stop(now + seconds);
  }

  function noise(seconds, gain, filterFreq) {
    if (!ensure() || muted) return;
    const now = context.currentTime;
    const length = Math.floor(context.sampleRate * seconds);
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const amp = context.createGain();
    amp.gain.setValueAtTime(0.001, now);
    amp.gain.exponentialRampToValueAtTime(gain, now + seconds * 0.25);
    amp.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    source.connect(filter);
    filter.connect(amp);
    amp.connect(master);
    source.start(now);
  }

  return {
    /** Call from a click or keypress so the browser allows sound to start. */
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    kickPass() {
      tone(140, 0.09, 'sine', 0.25, 70);
    },
    kickShoot() {
      tone(110, 0.16, 'sine', 0.4, 48);
      noise(0.08, 0.12, 900);
    },
    tackleThud() {
      tone(85, 0.12, 'triangle', 0.3, 45);
    },
    postPing() {
      tone(1240, 0.35, 'square', 0.08, 1180);
    },
    saveSwell() {
      noise(0.5, 0.18, 700);
    },
    whistle(times = 1) {
      for (let i = 0; i < times; i += 1) {
        setTimeout(() => tone(2350, 0.22, 'square', 0.06, 2250), i * 300);
      }
    },
    crowdCheer() {
      noise(2.4, 0.5, 800);
      noise(1.6, 0.3, 1400);
      tone(523, 0.5, 'triangle', 0.08);
      setTimeout(() => tone(659, 0.5, 'triangle', 0.08), 140);
      setTimeout(() => tone(784, 0.7, 'triangle', 0.09), 280);
    },
    crowdGroan() {
      noise(1.2, 0.22, 420);
      tone(220, 0.6, 'sawtooth', 0.05, 160);
    },
  };
}
