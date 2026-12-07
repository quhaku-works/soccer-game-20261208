export function makeAudio() {
  let context;
  let bus;
  let muted = false;

  function unlock() {
    if (!context) {
      if (!globalThis.AudioContext) return;
      context = new AudioContext();
      bus = context.createGain();
      bus.gain.value = muted ? 0 : .64;
      bus.connect(context.destination);
    }
    if (context.state === 'suspended') context.resume().catch(() => {});
  }

  function tone(from, to, duration, level, type = 'sine', delay = 0) {
    const time = context.currentTime + delay;
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, time);
    oscillator.frequency.exponentialRampToValueAtTime(to, time + duration);
    envelope.gain.setValueAtTime(.0001, time);
    envelope.gain.exponentialRampToValueAtTime(level, time + .016);
    envelope.gain.exponentialRampToValueAtTime(.0001, time + duration);
    oscillator.connect(envelope).connect(bus);
    oscillator.start(time);
    oscillator.stop(time + duration);
  }

  function noise(duration, filter, level, delay = 0) {
    const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * duration), context.sampleRate);
    const signal = buffer.getChannelData(0);
    let n = 347910;
    for (let i = 0; i < signal.length; i++) {
      n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
      signal[i] = (n / 2147483648 - 1) * Math.sin(Math.PI * i / signal.length) ** .7;
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    const band = context.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = filter;
    band.Q.value = .45;
    const gain = context.createGain();
    gain.gain.value = level;
    source.connect(band).connect(gain).connect(bus);
    source.start(context.currentTime + delay);
  }

  function play(kind) {
    if (!context || muted || context.state !== 'running') return;
    if (kind === 'kick') { tone(115, 38, .19, .55); noise(.09, 320, .43); }
    if (kind === 'click') tone(590, 340, .085, .09, 'triangle');
    if (kind === 'goal') {
      noise(.24, 950, .42);
      noise(1.08, 550, .47, .05);
      tone(190, 325, .46, .095, 'triangle', .04);
      tone(255, 388, .58, .07, 'triangle', .11);
    }
    if (kind === 'save') { tone(145, 69, .12, .27); noise(.17, 460, .26); }
    if (kind === 'whistle') {
      tone(2120, 1870, .28, .15);
      tone(2160, 1910, .28, .085);
      tone(1940, 2240, .34, .15, 'sine', .35);
    }
  }

  function mute(value) {
    muted = value;
    if (bus) bus.gain.setTargetAtTime(muted ? 0 : .64, context.currentTime, .02);
  }

  return { unlock, play, mute };
}
