// Scores from Keyboard/Haptics/{linear,tactile,click,space,return,delete}{Key,Release}.ahap.
// Times and durations are seconds. Space's continuous wire excitation tapers at the end.
export const VOICES = Object.freeze(['linear', 'tactile', 'click', 'space', 'return', 'delete']);
const transient = (time, intensity, sharpness) => Object.freeze({ type: 'transient', time, duration: 0, intensity, sharpness });
const wire = Object.freeze({ type: 'continuous', time: .006, duration: .034, intensity: .32, sharpness: .05 });
const scores = {
  linear: [[transient(0, .86, .26)], [transient(0, .34, .52)]],
  tactile: [[transient(0, .44, .22), transient(.010, .86, .46)], [transient(0, .32, .40)]],
  click: [[transient(0, .96, .82), transient(.013, .34, .30)], [transient(0, .46, .88)]],
  space: [[transient(0, .94, .16), wire, transient(.024, .24, .30)], [transient(0, .46, .24), transient(.016, .18, .46)]],
  return: [[transient(0, .58, .28), transient(.014, .94, .48)], [transient(0, .40, .42)]],
  delete: [[transient(0, .78, .56)], [transient(0, .30, .62)]],
};
function score(voice, side) {
  if (!Object.hasOwn(scores, voice) || (side !== 'press' && side !== 'release')) throw RangeError('Unknown stroke');
  return scores[voice][side === 'press' ? 0 : 1];
}
for (const pair of Object.values(scores)) pair.forEach(Object.freeze);

// Modal amplitudes for chassis, plate, cap and housing; body size, ringing time and contact duration.
const materials = {
  linear: { size: 1, ring: [44.1,32.6], contact: [5.1,4.7], mix: [[0.125,1.581,3.717,1.866],[0,10.204,6.531,8.618]], wash: [-31.5, -24] },
  tactile: { size: 0.98, ring: [23.1,67], contact: [1.6,3.3], mix: [[0.19,0.605,1.924,1.107],[0.356,4.677,5.592,2.24]], wash: [-27.5, -33.5] },
  click: { size: 1.04, ring: [63.5,41.9], contact: [4,5.3], mix: [[0.261,0.623,2.17,2.665],[0.059,1.091,0.9,1.67]], wash: [-21.5, -15] },
  space: { size: 0.73, ring: [42.7,22.7], contact: [7.6,5.8], mix: [[0.612,0.591,1.629,1.379],[0.483,0.48,1.311,1.309]], wash: [-28, -31] },
  return: { size: 0.88, ring: [38.9,52.4], contact: [2.5,7.5], mix: [[0.145,0.744,1.544,1.304],[0.317,2.009,0.991,1.199]], wash: [-24, -27.5] },
  delete: { size: 0.95, ring: [53.8,35.6], contact: [2.1,7.5], mix: [[0.187,0.939,1.332,1.293],[0.188,1.187,1.339,1.343]], wash: [-22.5, -23.5] },
};
function generator(seed) {
  return () => {
    seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
    return (seed >>> 0) / 4294967296;
  };
}

function synthesize(voice, side, rate) {
  const up = Number(side === 'release'), material = materials[voice], events = score(voice, side);
  const random = generator(0x1dba7045 ^ ((VOICES.indexOf(voice) + 1) * 193939 + up * 2399));
  const end = Math.max(...events.map(e => e.time + e.duration));
  const data = new Float32Array(Math.ceil(rate * Math.min(.220, end + material.ring[up] * .005 + .012)));
  // A sine impulse response implemented as a two-pole recurrence. Short modes filter
  // the noisy contact; long, weak modes let the plate ring after the stem stops moving.
  function mode(start, excitation, hz, decayMs, amplitude) {
    if (hz > rate * .465) return;
    const theta = 2 * Math.PI * hz / rate, radius = Math.exp(-1000 / (rate * decayMs));
    const a = 2 * radius * Math.cos(theta), b = -radius * radius;
    const drive = amplitude * .5;
    const length = Math.min(data.length - start, excitation.length + Math.ceil(rate * decayMs * .006));
    let last = 0, previous = 0, i = 0;
    const contactEnd = Math.min(length, excitation.length);
    for (; i < contactEnd; i++) {
      const next = a * last + b * previous + drive * excitation[i];
      data[start + i] += next;
      previous = last; last = next;
    }
    for (; i < length; i++) {
      const next = a * last + b * previous;
      data[start + i] += next;
      previous = last; last = next;
    }
  }
  function impact(time, strength, sharpness, isWire = false) {
    const start = Math.round(time * rate);
    const ms = isWire ? .7 : material.contact[up] * (1.35 - .55 * sharpness);
    // Keep contact geometry and subsequent PRNG draws identical at 44.1 and 48 kHz.
    const length = Math.max(4, Math.round(ms * 48));
    const surface = new Float32Array(length);
    // Surface asperities load the resonators over a finite contact patch. A short
    // bipolar tap at the trailing edge represents the two pieces seating together.
    let previous = 0;
    for (let i = 1; i < length - 1; i++) {
      const t = i / length, noise = random() * 2 - 1;
      surface[i] = (noise - .55 * previous) * t * (1 - t) * (1 + t) / Math.sqrt(length / 100);
      previous = noise;
    }
    surface[length - 2] += .5;
    surface[length - 1] -= .28;
    // The linear stem seats against a softer stop, spreading the contact force.
    if (voice === 'linear') {
      let pressure = 0;
      for (let i = 0; i < surface.length; i++) surface[i] = pressure += .37 * (surface[i] - pressure);
    }
    let pulse = surface;
    if (rate !== 48000) {
      pulse = new Float32Array(Math.max(4, Math.round(length * rate / 48000)));
      for (let i = 0; i < pulse.length; i++) {
        const x = i * (length - 1) / (pulse.length - 1), j = Math.floor(x);
        pulse[i] = surface[j] + (surface[Math.min(j + 1, length - 1)] - surface[j]) * (x - j);
      }
    }
    // Antisymmetric numerator feeds velocity into every mode, rejecting DC.
    const drive = new Float32Array(pulse.length + 2);
    for (let i = 0; i < pulse.length; i++) {
      drive[i] += pulse[i]; drive[i + 2] -= pulse[i];
    }
    const pitch = material.size * (up ? 1.14 : 1);
    const plate = voice === 'linear' ? [690, 960, 1340] : [805, 1280, 1600];
    const cap = voice === 'click' || voice === 'space' ? [2440, 3370, 4360] : [2170, 2670, 3520];
    const bands = [[235 * pitch, 338 * pitch], plate.map(f => f * pitch),
      cap, voice === 'space' ? [6370, 8240, 10520] : [6380, 7350, 8960]];
    const decay = [up ? 12 : 17, up ? 5 : 7, 2.6, 1.15];
    const mix = material.mix[up];
    bands.forEach((freqs, band) => {
      const hardness = band < 2 ? 1.15 - .3 * sharpness : .45 + 1.05 * sharpness;
      const energy = mix[band] * hardness * strength * (isWire && band === 0 ? .2 : 1);
      for (const freq of freqs) {
        const detune = .972 + .056 * random();
        mode(start, drive, freq * detune, decay[band] * (.82 + .36 * random()), energy);
      }
    });
    if (!isWire) washes.push({ start, strength, sharpness, pitch });
  }
  // After the strike the case, plate and foam answer as a short diffuse wash, not a held note:
  // band-limited noise coloured by two body resonances, falling away exponentially. Its level is
  // set against the strike, per key, from the tail-to-strike energy measured on the recordings.
  const washes = [];
  function wash({ start, strength, sharpness, pitch }, peak, loudest) {
    const tau = material.ring[up] * .5 / 1000, length = Math.min(data.length - start, Math.ceil(rate * tau * 5.5));
    if (length < 16) return;
    const lowpass = 1 - Math.exp(-2 * Math.PI * (1600 + 4400 * sharpness) / rate);
    const highpass = 1 - Math.exp(-2 * Math.PI * 180 / rate);
    const resonators = [[760 * pitch, 1.1, .65], [1500 * pitch, 1.6, .35]].map(([hz, q, weight]) => {
      const w = 2 * Math.PI * Math.min(hz, rate * .45) / rate, alpha = Math.sin(w) / (2 * q), a0 = 1 + alpha;
      return { b0: alpha / a0, b2: -alpha / a0, a1: -2 * Math.cos(w) / a0, a2: (1 - alpha) / a0, weight, x1: 0, x2: 0, y1: 0, y2: 0 };
    });
    const shaped = new Float32Array(length);
    let low = 0, floor = 0, power = 0;
    const settle = Math.min(length, Math.round(rate * .005));
    for (let i = 0; i < length; i++) {
      low += lowpass * (random() * 2 - 1 - low);
      floor += highpass * (low - floor);
      const x = low - floor;
      let y = .45 * x;
      for (const r of resonators) {
        const out = r.b0 * x + r.b2 * r.x2 - r.a1 * r.y1 - r.a2 * r.y2;
        r.x2 = r.x1; r.x1 = x; r.y2 = r.y1; r.y1 = out;
        y += r.weight * out;
      }
      shaped[i] = y;
      if (i < settle) power += y * y;
    }
    // The wash starts at its measured level below the strike, rises over a millisecond and decays.
    const target = peak * 10 ** (material.wash[up] / 20) * (strength / loudest);
    const gain = target / Math.sqrt(power / settle + 1e-12), rise = rate * .001;
    for (let i = 0; i < length; i++) data[start + i] += shaped[i] * gain * Math.min(1, i / rise) * Math.exp(-i / (rate * tau));
  }
  for (const event of events) {
    if (event.type === 'transient') impact(event.time, event.intensity, event.sharpness);
    else {
      for (let t = 0; t < event.duration; t += .003 + random() * .004) {
        const taper = 1 - t / event.duration;
        impact(event.time + t, event.intensity * (.25 + .45 * random()) * taper, event.sharpness, true);
      }
    }
  }
  let strike = 0;
  for (let i = 0; i < data.length; i++) strike = Math.max(strike, Math.abs(data[i]));
  const loudest = Math.max(...events.filter(e => e.type === 'transient').map(e => e.intensity));
  for (const request of washes) wash(request, strike, loudest);
  // Remove finite-buffer DC with a smooth window that is zero at both endpoints.
  let sum = 0, weight = 0;
  const fade = Math.min(192, data.length / 4);
  for (let i = 0; i < data.length; i++) {
    data[i] *= Math.min(1, (data.length - 1 - i) / fade);
    sum += data[i];
    weight += Math.min(1, i / fade, (data.length - 1 - i) / fade);
  }
  let peak = 0;
  for (let i = 0; i < data.length; i++) {
    data[i] -= sum / weight * Math.min(1, i / fade, (data.length - 1 - i) / fade);
    peak = Math.max(peak, Math.abs(data[i]));
  }
  const gain = (up ? .106 : .2512) / peak;
  for (let i = 0; i < data.length; i++) data[i] *= gain;
  return { data, rate };
}

const cache = new Map(), buffers = new WeakMap(), listeners = new Set();
let context, master, switchLabel, hooksInstalled = false;
// On an iPhone a finger going down is not yet a gesture, and a context resumed on the way up runs
// a moment later. The sounds asked for meanwhile are held, at most one key's press and release,
// so a context that was suspended never lets out a burst of queued keys.
let waiting = [];
let enabled = true;
try { enabled = globalThis.localStorage?.getItem('carriage.sound') !== 'off'; } catch {}
const unlocked = () => context?.state === 'running';
function notify() { for (const cb of listeners) cb({ enabled, unlocked: unlocked() }); }
function setEnabled(value) {
  enabled = Boolean(value);
  try { localStorage.setItem('carriage.sound', enabled ? 'on' : 'off'); } catch {}
  if (enabled) {
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
    void unlock();
  } else if (master) master.gain.value = 0;
  notify();
}
async function unlock() {
  if (!enabled) return false;
  // A key pressed with sound on should be heard, as a <video> on the same page would be, even with
  // the iPhone's silent switch on (Web Audio otherwise follows it). The nav and the instrument both
  // carry a switch that turns every key sound off.
  try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch {}
  try {
    if (!context || context.state === 'closed') {
      const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Audio) return false;
      context = new Audio({ latencyHint: 'interactive' });
      master = context.createGain();
      const limiter = context.createDynamicsCompressor();
      limiter.threshold.value = -12; limiter.knee.value = 8; limiter.ratio.value = 6;
      limiter.attack.value = .002; limiter.release.value = .065;
      master.connect(limiter).connect(context.destination);
      context.addEventListener('statechange', () => { if (unlocked()) waiting = []; notify(); });
    }
    master.gain.value = .84;
    if (context.state !== 'running') await context.resume();
    return unlocked();
  } catch { return false; }
}

function gestureHooks() {
  if (hooksInstalled || typeof document === 'undefined') return;
  hooksInstalled = true;
  const retry = () => { if (context && !unlocked() && !document.hidden) void unlock(); };
  for (const name of ['pointerup', 'touchend', 'click', 'keydown']) {
    document.addEventListener(name, retry, { capture: true, passive: true });
  }
  document.addEventListener('visibilitychange', notify); // Next activation retries suspended/interrupted audio.
}
function tap(voice, side, { gain = 1 } = {}) {
  try {
    if (!matchMedia('(any-pointer: coarse)').matches) return;
    const events = score(voice, side);
    if (navigator.vibrate) {
      // Vibration motors have no amplitude control. Reserve each landing's onset,
      // then fit short wire pulses in the gaps the motor can actually separate.
      const contacts = events.filter(e => e.type === 'transient').map(e => ({
        start: Math.round(e.time * 1000), length: Math.round(6 + 10 * e.intensity * gain),
      }));
      for (const e of events.filter(e => e.type === 'continuous')) {
        const end = Math.round((e.time + e.duration) * 1000);
        for (let start = Math.round(e.time * 1000); start + 6 <= end; start += 10) {
          if (contacts.every(c => Math.abs(start - c.start) >= 8)) contacts.push({ start, length: 6 });
        }
      }
      contacts.sort((a, b) => a.start - b.start);
      const pattern = [];
      let ended = 0;
      contacts.forEach(({ start, length }, i) => {
        if (i) pattern.push(start - ended);
        const on = Math.min(length, contacts[i + 1] ? contacts[i + 1].start - start - 2 : length);
        pattern.push(on); ended = start + on;
      });
      navigator.vibrate(pattern);
    } else {
      if (!switchLabel) {
        const input = document.createElement('input');
        if (!('switch' in input)) return;
        input.type = 'checkbox'; input.setAttribute('switch', ''); input.tabIndex = -1;
        switchLabel = document.createElement('label');
        switchLabel.setAttribute('aria-hidden', 'true');
        switchLabel.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;pointer-events:none';
        switchLabel.append(input); document.body.append(switchLabel);
      }
      switchLabel.click();
    }
  } catch {}
}

export function createKeySound(options = {}) {
  gestureHooks();
  function samples(voice, side) {
    const rate = context?.sampleRate || options.rate || 48000;
    const key = [voice, side, rate].join('/');
    if (!cache.has(key)) cache.set(key, synthesize(voice, side, rate));
    return cache.get(key);
  }
  return {
    get enabled() { return enabled; }, get unlocked() { return unlocked(); },
    setEnabled, unlock, score, samples, tap,
    onChange(cb) { listeners.add(cb); return () => listeners.delete(cb); },
    play(voice, side, { gain = 1 } = {}) {
      if (!enabled || !context || context.state === 'closed') return;
      const running = unlocked();
      if (!running) {
        while (waiting.length > 1) { try { waiting.shift().stop(); } catch {} }
        void context.resume().catch(() => {});
      }
      const { rate, data } = samples(voice, side);
      let buffer = buffers.get(data);
      if (!buffer) {
        buffer = context.createBuffer(1, data.length, rate);
        buffer.copyToChannel(data, 0);
        buffers.set(data, buffer);
      }
      const source = context.createBufferSource(), stroke = context.createGain();
      source.buffer = buffer;
      source.playbackRate.value = .985 + Math.random() * .03;
      stroke.gain.value = gain * (.94 + Math.random() * .06);
      source.connect(stroke).connect(master);
      source.onended = () => { waiting = waiting.filter(s => s !== source); source.disconnect(); stroke.disconnect(); };
      source.start();
      if (!running) waiting.push(source);
    },
  };
}
