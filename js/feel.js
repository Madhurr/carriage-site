import { createKeySound, VOICES } from './keysound.js';

const names = { linear: 'Linear key', tactile: 'Tactile key', click: 'Clicky key', space: 'Space bar', return: 'Return', delete: 'Delete' };
const letters = ['linear', 'tactile', 'click'];
const counts = ['zero touches', 'one touch', 'two touches', 'three touches'];
const span = .080;
const clamp = x => Math.min(1, Math.max(0, x));

// Aggregate all samples landing in a physical pixel. Connecting both extrema preserves
// narrow impacts even when the cap rings many times between adjacent screen columns.
function waveform({ data, rate }, side, width, height, dpr) {
  const start = 4, length = width - 8, columns = Math.max(1, Math.ceil(length * dpr));
  const mid = height * .32, scale = height * (side === 'press' ? 1.13 : 1.9);
  const lower = new Float32Array(columns), path = new Path2D();
  const step = rate * span / columns;
  for (let x = 0; x < columns; x++) {
    const first = Math.floor(x * step), last = Math.min(data.length, Math.max(first + 1, Math.floor((x + 1) * step)));
    let low = Infinity, high = -Infinity;
    for (let i = first; i < last; i++) { low = Math.min(low, data[i]); high = Math.max(high, data[i]); }
    if (last <= first) low = high = 0;
    const px = start + x / columns * length;
    const top = mid - high * scale;
    if (x) path.lineTo(px, top); else path.moveTo(px, top);
    lower[x] = mid - low * scale;
  }
  for (let x = columns - 1; x >= 0; x--) path.lineTo(start + x / columns * length, lower[x]);
  path.closePath();
  return path;
}

function makePanel(el, sound) {
  const side = el.dataset.side, canvas = el.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  let width = 0, height = 0, dpr = 1, paths = new WeakMap(), gradient;
  let voice = 'linear', previous, previousSince = -Infinity, began = -Infinity, preview = true;
  const xAt = t => 4 + t / span * (width - 8);
  function resize() {
    const box = canvas.getBoundingClientRect(), ratio = Math.min(2.5, window.devicePixelRatio || 1);
    if (width === box.width && height === box.height && dpr === ratio) return;
    width = box.width; height = box.height; dpr = ratio;
    canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
    if (!width || !height) return;
    ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    paths = new WeakMap();
    gradient = ctx.createLinearGradient(0, 0, 0, height * .64);
    gradient.addColorStop(0, '#ffb36b'); gradient.addColorStop(.5, '#fff4e2'); gradient.addColorStop(1, '#ffb36b');
  }
  function line(x, y, endX, endY) {
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(endX, endY); ctx.stroke();
  }
  function capture(key, opacity, age) {
    if (opacity <= 0) return;
    const { data, rate } = sound.samples(key, side);
    if (!paths.has(data)) paths.set(data, waveform({ data, rate }, side, width, height, dpr));
    const path = paths.get(data), events = sound.score(key, side);
    const reveal = 1 - (1 - clamp(age / 160)) ** 3;
    const base = height - 6;
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.strokeStyle = '#dfb99466';
    ctx.lineWidth = .65; ctx.setLineDash([1.5, 3]);
    for (const e of events) if (e.time / span <= reveal) line(xAt(e.time), 3, xAt(e.time), base);
    ctx.setLineDash([]);
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, xAt(reveal * span) + 1, height * .65); ctx.clip();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = '#feaa62'; ctx.shadowColor = '#ff963f';
    ctx.shadowBlur = dpr * (age < 230 ? 6 : 3.5); ctx.globalAlpha = opacity * .45;
    ctx.fill(path);
    ctx.globalCompositeOperation = 'source-over'; ctx.shadowBlur = 0; ctx.globalAlpha = opacity;
    ctx.fillStyle = gradient; ctx.fill(path);
    // At very high zoom a column may contain only one sample.
    ctx.strokeStyle = gradient; ctx.lineWidth = .65 / dpr; ctx.stroke(path);
    ctx.restore();
    for (const e of events) {
      const elapsed = age - (1 - (1 - e.time / span) ** (1 / 3)) * 160;
      if (elapsed <= 0) continue;
      const t = clamp(elapsed / 125);
      const spring = 1 - (1 - t) ** 3 * Math.cos(5 * t);
      const band = e.type === 'continuous', x = xAt(e.time);
      const h = spring * (band ? 3 + e.intensity * 9 : 4 + e.intensity * height * .25);
      const rgb = [242 + 13 * e.sharpness, 100 + 117 * e.sharpness, 58 + 110 * e.sharpness].map(Math.round);
      ctx.fillStyle = 'rgb(' + rgb.join(',') + ')'; ctx.shadowColor = ctx.fillStyle;
      ctx.shadowBlur = 4 * dpr;
      const w = band ? xAt(Math.min(e.time + e.duration, reveal * span)) - x : 1.2 + 2 * (1 - e.sharpness);
      if (w <= 0) continue;
      ctx.globalAlpha = opacity * (band ? .34 : 1);
      if (band) ctx.shadowBlur = 0;
      ctx.beginPath(); ctx.roundRect(band ? x : x - w / 2, base - h, w, h, Math.min(2, w / 2, h / 2)); ctx.fill();
    }
    ctx.restore();
  }
  return {
    resize,
    set(key, time, dim, reduced) {
      if (reduced) previous = null;
      else if (!preview) { previous = voice; previousSince = time; }
      voice = key; preview = dim; began = reduced ? -Infinity : time;
    },
    draw(now) {
      if (!width || !height) return false;
      ctx.clearRect(0, 0, width, height);
      const base = height - 6, mid = height * .32;
      ctx.lineWidth = .65;
      for (let i = 0; i <= 16; i++) {
        const x = xAt(span * i / 16);
        if (i % 4 === 0) { ctx.strokeStyle = '#b2bb9c24'; line(x, 2, x, base + 4); }
        else { ctx.strokeStyle = '#b2bb9c33'; line(x, base + 1, x, base + 3); }
      }
      ctx.strokeStyle = '#a1ab8f26'; line(4, mid, width - 4, mid); line(4, base, width - 4, base);
      const age = Math.max(0, now - began);
      const ghostAge = Math.max(0, now - previousSince);
      if (previous && ghostAge < 1200) capture(previous, .2 * (1 - ghostAge / 1200), Infinity);
      else previous = null;
      capture(voice, preview ? .59 : 1, preview ? Infinity : age);
      return Boolean(previous) || (!preview && age < 240);
    },
  };
}

export function mountFeel(root, { sound = createKeySound(), reduceMotion = false } = {}) {
  const keys = new Map([...root.querySelectorAll('button[data-voice]')].map(el => [el.dataset.voice, el]));
  const panels = Object.fromEntries([...root.querySelectorAll('[data-side]')].map(el => [el.dataset.side, makePanel(el, sound)]));
  const toggle = root.querySelector('.feel__sound'), held = root.querySelector('.feel__held');
  const name = root.querySelector('.feel__name'), live = root.querySelector('.feel__live');
  const active = new Map(), abort = new AbortController();
  const fine = matchMedia('(any-pointer: fine)');
  let letter = 'linear', selected, visible = false, typing = false, frame = 0, destroyed = false;
  let needsSize = true, needsDraw = true;
  root.toggleAttribute('data-reduced-motion', reduceMotion);

  function schedule() {
    if (!frame && visible && !document.hidden && !destroyed) frame = requestAnimationFrame(paint);
  }
  function paint(now) {
    frame = 0;
    if (needsSize) { panels.press.resize(); panels.release.resize(); needsSize = false; needsDraw = true; }
    if (needsDraw) {
      const down = panels.press.draw(now), up = panels.release.draw(now);
      needsDraw = down || up;
    }
    if (selected && selected.end === undefined) {
      held.textContent = 'Held ' + (Math.max(0, now - selected.start) / 1000).toFixed(2) + ' s';
      schedule();
    } else if (needsDraw) schedule();
  }
  function redraw() { needsDraw = true; schedule(); }
  function changed({ enabled }) {
    toggle.setAttribute('aria-pressed', String(enabled));
    toggle.querySelector('span').textContent = enabled ? 'Sound on' : 'Sound off';
    redraw(); // A new context may run at a different rate than the idle preview.
  }
  changed(sound);
  const unsubscribe = sound.onChange(changed);
  // The engine holds a stroke while Safari starts its audio, so the first touch is heard too.
  function hit(stroke, side, gain = 1) {
    void sound.unlock();
    sound.tap(stroke.voice, side, { gain });
    sound.play(stroke.voice, side, { gain });
  }
  function begin(id, voice) {
    if (destroyed || active.has(id) || !VOICES.includes(voice)) return;
    const now = performance.now(), stroke = { voice, start: now };
    active.set(id, stroke);
    selected = stroke;
    if (letters.includes(voice)) letter = voice;
    for (const v of letters) keys.get(v).setAttribute('aria-pressed', String(v === letter));
    keys.get(voice).classList.add('is-down');
    name.textContent = names[voice];
    held.textContent = 'Held 0.00 s';
    hit(stroke, 'press');
    panels.press.set(voice, now, false, reduceMotion);
    panels.release.set(voice, now, true, reduceMotion);
    redraw();
  }
  function end(id) {
    const stroke = active.get(id);
    if (!stroke) return;
    active.delete(id);
    const { voice } = stroke, now = performance.now();
    stroke.end = now;
    const duration = now - stroke.start;
    if (![...active.values()].some(s => s.voice === voice)) keys.get(voice).classList.remove('is-down');
    hit(stroke, 'release', duration < 55 ? .7 : 1);
    if (selected !== stroke) return; // Both panels continue to describe the newest press.
    panels.release.set(voice, now, false, reduceMotion);
    held.textContent = 'Held ' + (duration / 1000).toFixed(2) + ' s';
    live.textContent = names[voice] + ': ' + counts[sound.score(voice, 'press').length] + ' on the way down, ' +
      counts[sound.score(voice, 'release').length] + ' on the way up.';
    redraw();
  }
  function clearHeld() {
    for (const stroke of active.values()) {
      stroke.end = performance.now();
      keys.get(stroke.voice).classList.remove('is-down');
    }
    if (selected?.end !== undefined) held.textContent = 'Held ' + ((selected.end - selected.start) / 1000).toFixed(2) + ' s';
    active.clear();
  }
  function on(el, type, fn) { el.addEventListener(type, fn, { signal: abort.signal }); }
  for (const [voice, key] of keys) {
    on(key, 'pointerdown', e => {
      if (e.button !== 0) return;
      try { key.setPointerCapture(e.pointerId); } catch {} // Synthetic AT or test pointer.
      begin('p' + e.pointerId, voice);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) on(key, type, e => end('p' + e.pointerId));
    on(key, 'click', e => {
      if (e.detail === 0 && !e.pointerType) { begin('assist', voice); end('assist'); }
    });
  }
  on(toggle, 'click', () => {
    sound.setEnabled(!sound.enabled);
    if (sound.enabled) void sound.unlock();
  });
  on(window, 'keydown', e => {
    if (e.defaultPrevented || e.isComposing || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
    const id = 'k' + (e.code || e.key);
    if (active.has(id)) { e.preventDefault(); return; }
    if (e.repeat) return;
    const focus = e.target.closest?.('button[data-voice]');
    let voice;
    if (focus && root.contains(focus) && [' ', 'Enter'].includes(e.key)) voice = focus.dataset.voice;
    else {
      if (!typing || !fine.matches || e.target.isContentEditable) return;
      const interactive = e.target.closest?.('button, a, input, select, textarea, [role="button"], [role="textbox"]');
      if (interactive && !(focus && root.contains(focus))) return;
      voice = /^[a-z]$/i.test(e.key) ? letter : ({ ' ': 'space', Enter: 'return', Backspace: 'delete' })[e.key];
    }
    if (!VOICES.includes(voice)) return;
    e.preventDefault(); begin(id, voice);
  });
  on(window, 'keyup', e => {
    const id = 'k' + (e.code || e.key);
    if (active.has(id)) { e.preventDefault(); end(id); }
  });
  on(window, 'blur', clearHeld);
  function resize() { needsSize = true; schedule(); }
  on(window, 'resize', resize);
  const ro = new ResizeObserver(resize);
  root.querySelectorAll('canvas').forEach(el => ro.observe(el));
  const io = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting && entry.intersectionRatio > 0;
    typing = entry.intersectionRatio >= .4;
    if (visible) schedule(); else { cancelAnimationFrame(frame); frame = 0; }
  }, { threshold: [0, .4] });
  io.observe(root);
  on(document, 'visibilitychange', () => {
    if (document.hidden) { clearHeld(); cancelAnimationFrame(frame); frame = 0; }
    else redraw();
  });
  return {
    press(voice) { begin('api-' + voice, voice); }, release(voice) { end('api-' + voice); },
    destroy() { destroyed = true; abort.abort(); unsubscribe(); ro.disconnect(); io.disconnect(); cancelAnimationFrame(frame); clearHeld(); },
  };
}
