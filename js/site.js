// Carriage — carriagekeyboard.com
// One sticky 3D stage (board3d.js) for the story; GSAP ScrollTrigger and Lenis on one ticker.
// Everything here degrades: no WebGL shows the still, reduced motion rests every scene finished.

const root = document.documentElement;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const narrow = () => matchMedia('(max-width: 900px)').matches;
const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
const { gsap, ScrollTrigger, SplitText } = window;

gsap.registerPlugin(ScrollTrigger, SplitText);

/* ---------- Smooth scroll, one ticker ---------- */
let lenis = null;
if (!reduce && window.Lenis) {
  lenis = new window.Lenis({ lerp: 0.11, smoothWheel: true });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
}
document.querySelectorAll('a[href^="#"]').forEach((a) => {
  a.addEventListener('click', (event) => {
    const id = a.getAttribute('href');
    const target = id.length > 1 && document.querySelector(id);
    if (!target) return;
    event.preventDefault();
    if (lenis) lenis.scrollTo(target, { duration: 1.6 });
    else target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
  });
});

/* ---------- Hero entrance (once, on load) ---------- */
const heroTitle = document.querySelector('[data-split]');
if (!reduce && heroTitle) {
  document.fonts.ready.then(() => {
    const split = SplitText.create(heroTitle, { type: 'lines', mask: 'lines', linesClass: 'split-line' });
    gsap.timeline({ defaults: { ease: 'expo.out' } })
      .from(split.lines, { yPercent: 108, duration: 1.15, stagger: 0.09 })
      .from('.step--hero .lede, .step--hero .actions, .step--hero .hint', { y: 18, autoAlpha: 0, duration: 0.9, stagger: 0.08 }, 0.35)
      .from('.nav', { y: -20, autoAlpha: 0, duration: 0.8 }, 0.2);
  });
}

/* ---------- The board ---------- */
const story = document.querySelector('[data-story]');
const canvas = document.querySelector('[data-board]');
let board = null;
let finishes = [];
let finishIndex = 0;
let lampMode = 'ripple';
const state = { yaw: -0.55, pitch: 0.48, distance: 1, x: 0, y: 0 };

function view(v, now = false) {
  Object.assign(state, v);
  if (board?.setView) board.setView({ ...state }, now ? { immediate: true } : undefined);
}

function stepView(step) {
  const n = narrow();
  const views = {
    hero: { yaw: -0.5, pitch: 0.5, distance: n ? 1.14 : 1, x: n ? 0 : 0.26, y: n ? -0.35 : 0 },
    build: { yaw: -0.25, pitch: 0.62, distance: n ? 1.3 : 0.95, x: n ? 0 : 0.18, y: n ? 0.12 : 0 },
    finishes: { yaw: -0.7, pitch: 0.45, distance: n ? 1.35 : 1.02, x: n ? 0 : 0.2, y: n ? 0.14 : 0 },
    lights: { yaw: -0.05, pitch: 0.95, distance: n ? 1.3 : 0.9, x: n ? 0 : 0.16, y: n ? 0.12 : 0 },
  };
  view(views[step] || views.hero);
}

// board3d.js keeps KeyboardTheme.swift's colours as 0xRRGGBB numbers: aluminum (the case),
// character / modifier / enter as [cap, legend] pairs, and lamps as a list of colours.
const hex = (v) => (typeof v === 'number' ? `#${v.toString(16).padStart(6, '0')}` : v);
function listFinishes(source) {
  if (!source) return [];
  const list = Array.isArray(source) ? source : Object.entries(source).map(([id, v]) => ({ id, ...v }));
  return list.map((f) => ({
    id: f.id,
    name: f.id.replace(/^\w/, (c) => c.toUpperCase()),
    a: hex(f.aluminum ?? f.case ?? 0xc9c4bb),
    b: hex(Array.isArray(f.character) ? f.character[0] : (f.caps ?? 0xece7dc)),
    lamps: Array.isArray(f.lamps) && f.lamps.length > 0,
  }));
}

function buildSwatches() {
  const host = document.querySelector('[data-swatches]');
  if (!host || !finishes.length) return;
  host.innerHTML = '';
  finishes.forEach((f, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'swatch';
    b.style.setProperty('--a', f.a);
    b.style.setProperty('--b', f.b);
    b.setAttribute('aria-label', f.name);
    b.setAttribute('aria-pressed', i === finishIndex ? 'true' : 'false');
    b.addEventListener('click', () => setFinish(i, true));
    host.appendChild(b);
  });
}

function tint(hex, amount) {
  const c = hex.replace('#', '');
  const n = parseInt(c.length === 3 ? c.split('').map((x) => x + x).join('') : c, 16);
  const mix = (v) => Math.round(v + (243 - v) * amount);
  return `rgb(${mix((n >> 16) & 255)}, ${mix((n >> 8) & 255)}, ${mix(n & 255)})`;
}

function setFinish(i, fromClick = false) {
  if (!finishes.length) return;
  finishIndex = Math.max(0, Math.min(finishes.length - 1, i));
  const f = finishes[finishIndex];
  board?.setFinish?.(f.id, { duration: fromClick ? 0.6 : 0.45 });
  document.querySelectorAll('.swatch').forEach((s, k) => s.setAttribute('aria-pressed', k === finishIndex ? 'true' : 'false'));
  const label = document.querySelector('[data-finish-name]');
  if (label) label.textContent = f.name;
  if (activeStep === 'finishes') gsap.to(story, { backgroundColor: tint(f.a, 0.8), duration: 0.6, ease: 'power2.out' });
}

async function startBoard() {
  if (!canvas || !window.WebGLRenderingContext) return;
  try {
    const mod = await import('./board3d.js');
    finishes = listFinishes(mod.FINISHES);
    buildSwatches();
    board = await mod.createBoard(canvas, { reducedMotion: reduce, narrow: narrow() });
    if (board?.ready) await board.ready;
    stepView('hero');
    view(state, true);
    board.setAssembly?.(1);
    board.setLamps?.(0.35, { mode: 'reactive' });
    root.classList.add('board-live');
    if (finePointer) {
      board.attachKeyboard?.(window);
      playAlongWithBoard();
    }
    if (!reduce) ghostTyping();
    if (!reduce && finePointer) pointerParallax();
    wireStory();
  } catch (error) {
    console.warn('Carriage: the 3D board is unavailable, showing the still.', error);
  }
}

/* Typing on a real keyboard while the board is on screen plays each key, down and back up.
   The board's own ghost typing stays silent: nothing sounds that the visitor did not press. */
function playAlongWithBoard() {
  let storyOnScreen = true;
  new IntersectionObserver(([entry]) => { storyOnScreen = entry.isIntersecting; }).observe(story);
  const held = new Map();
  const voiceFor = (e) => (e.code === 'Space' ? 'space' : e.key === 'Enter' ? 'return' : e.key === 'Backspace' ? 'delete'
    : e.key.length === 1 ? 'linear' : null);
  addEventListener('keydown', (e) => {
    if (!storyOnScreen || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target.closest?.('input, textarea, select, [contenteditable], button, a')) return;
    const voice = voiceFor(e);
    if (!voice) return;
    held.set(e.code, voice);
    strike(voice, 'press');
  });
  addEventListener('keyup', (e) => {
    const voice = held.get(e.code);
    if (!voice) return;
    held.delete(e.code);
    strike(voice, 'release');
  });
}

/* The board types the name by itself until a visitor types. */
let typedByVisitor = false;
function ghostTyping() {
  const word = 'carriage ';
  let i = 0;
  window.addEventListener('keydown', () => {
    typedByVisitor = true;
    document.querySelector('[data-type-hint]')?.classList.add('is-done');
  }, { once: true });
  const tick = () => {
    if (!typedByVisitor && activeStep === 'hero' && !document.hidden) {
      const ch = word[i % word.length];
      board.press?.(ch === ' ' ? 'Space' : ch.toUpperCase());
      setTimeout(() => board.release?.(ch === ' ' ? 'Space' : ch.toUpperCase()), 110);
      i += 1;
    }
    setTimeout(tick, i % word.length === 0 ? 1400 : 230 + Math.random() * 120);
  };
  setTimeout(tick, 1600);
}

function pointerParallax() {
  let px = 0, py = 0;
  window.addEventListener('pointermove', (e) => {
    px = e.clientX / innerWidth - 0.5;
    py = e.clientY / innerHeight - 0.5;
  }, { passive: true });
  gsap.ticker.add(() => {
    if (!board?.setView || activeStep === 'build') return;
    board.setView({ ...state, yaw: state.yaw + px * 0.12, pitch: state.pitch + py * 0.06 });
  });
}

/* ---------- Story choreography ---------- */
let activeStep = null;
let litOverride = false;   // lights-out borrows a lamp finish without losing the visitor's own choice
function enterStep(step) {
  if (step === activeStep) return;
  activeStep = step;
  story.dataset.step = step;
  stepView(step);
  const dark = step === 'lights';
  setDark('lights', dark);
  const f = finishes[finishIndex];
  const ground = dark ? '#0d0c10' : step === 'finishes' && f ? tint(f.a, 0.8) : '#f3eee4';
  gsap.to(story, { backgroundColor: ground, duration: 0.7, ease: 'power2.out', overwrite: true });
  if (dark) {
    if (f && !f.lamps) { board?.setFinish?.('pulse', { duration: 0.6 }); litOverride = true; }
    board?.setLamps?.(1, { mode: lampMode });
  } else {
    if (litOverride && f) { board?.setFinish?.(f.id, { duration: 0.6 }); litOverride = false; }
    board?.setLamps?.(step === 'hero' ? 0.35 : 0, { mode: 'reactive' });
  }
}

// The chapter under the middle of the screen is the active one: worked out from where the page
// is, not from crossing events, so a jump (a link, the scrollbar, a reload) lands in the right state.
const stepEls = ['hero', 'build', 'finishes', 'lights']
  .map((name) => [name, document.querySelector(`[data-step="${name}"]`)])
  .filter(([, el]) => el);
// The nav is dark only while Lights out is the chapter under the middle: once the story has
// scrolled past (or not yet arrived), no chapter is there and the nav turns light again.
function syncStep() {
  const mid = innerHeight * 0.55;
  for (const [name, el] of stepEls) {
    const r = el.getBoundingClientRect();
    if (r.top <= mid && r.bottom > mid) {
      enterStep(name);
      setDark('lights', name === 'lights');
      return;
    }
  }
  setDark('lights', false);
}

function wireStory() {
  ScrollTrigger.create({
    trigger: story,
    start: 'top bottom',
    end: 'bottom top',
    onUpdate: syncStep,
    onToggle: syncStep,
    onRefresh: syncStep,
  });
  syncStep();

  // Build: taken apart in the first tenth, then built back up through the beats.
  const build = document.querySelector('#build');
  if (!reduce) {
    const assembly = { p: 0 };
    gsap.to(assembly, {
      p: 1,
      ease: 'none',
      scrollTrigger: { trigger: build, start: 'top top', end: 'bottom bottom', scrub: 0.6, onLeave: () => board?.setAssembly?.(1) },
      onUpdate: () => {
        const p = assembly.p;
        const t = p < 0.1 ? 1 - p / 0.1 : Math.min(1, (p - 0.1) / 0.8);
        board?.setAssembly?.(t);
        if (activeStep === 'build') board?.setView?.({ ...state, yaw: -0.25 + p * 0.55 });
      },
    });
  }
  document.querySelectorAll('[data-beat]').forEach((beat) => {
    ScrollTrigger.create({ trigger: beat, start: 'top 62%', end: 'bottom 38%', toggleClass: 'is-on' });
  });

  // Finishes: the scroll walks the nineteen; a tap picks one.
  ScrollTrigger.create({
    trigger: '#finishes',
    start: 'top 40%',
    end: 'bottom 70%',
    onUpdate: (self) => {
      if (reduce || !finishes.length) return;
      const i = Math.min(finishes.length - 1, Math.floor(self.progress * finishes.length));
      if (i !== finishIndex) setFinish(i);
    },
  });

  document.querySelectorAll('[data-mode]').forEach((b) => {
    b.addEventListener('click', () => {
      lampMode = b.dataset.mode;
      document.querySelectorAll('[data-mode]').forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
      board?.setLamps?.(1, { mode: lampMode });
    });
  });
}

/* Dark zones flip the nav. */
const darkZones = new Set();
function setDark(zone, on) {
  if (on) darkZones.add(zone); else darkZones.delete(zone);
  root.classList.toggle('nav-dark', darkZones.size > 0);
}
ScrollTrigger.create({
  trigger: '#close',
  start: 'top 64px',
  end: 'bottom 64px',
  onToggle: (self) => setDark('close', self.isActive),
});
['#craft', '#engine'].forEach((zone) => {
  ScrollTrigger.create({
    trigger: zone,
    start: 'top 64px',
    end: 'bottom 64px',
    onToggle: (self) => setDark(zone, self.isActive),
  });
});

/* ---------- Sound: one engine (keysound.js) for the board, the switches and the instrument ---------- */
// Nothing is heard until a visitor presses something, and the nav switch silences it all.
let sound = null;
const soundReady = import('./keysound.js')
  .then((mod) => { sound = mod.createKeySound(); return sound; })
  .catch((error) => { console.warn('Carriage: key sounds are unavailable.', error); return null; });
const soundToggle = document.querySelector('[data-sound-toggle]');
function showSound() {
  if (!soundToggle || !sound) return;
  soundToggle.setAttribute('aria-pressed', sound.enabled ? 'true' : 'false');
  const label = soundToggle.querySelector('[data-sound-label]');
  if (label) label.textContent = sound.enabled ? 'Sound on' : 'Sound off';
}
soundReady.then((engine) => {
  if (!engine) { soundToggle?.setAttribute('hidden', ''); return; }
  engine.onChange?.(showSound);
  showSound();
});
soundToggle?.addEventListener('click', () => {
  if (!sound) return;
  const on = !sound.enabled;
  sound.setEnabled(on);
  if (on) sound.unlock();
  showSound();
});
// A key from a physical keyboard, a switch card or the board: unlock inside the gesture, then play.
function strike(voice, side = 'press', { touch = false } = {}) {
  if (!sound) return;
  sound.unlock();
  sound.play(voice, side);
  if (touch) sound.tap?.(voice, side);
}

/* ---------- Switches: press the dioramas ---------- */
const switchVoice = { linear: 'linear', tactile: 'tactile', clicky: 'click' };
document.querySelectorAll('[data-switch]').forEach((card) => {
  const type = card.dataset.switch;
  const voice = switchVoice[type] || 'linear';
  const img = card.querySelector('img');
  const frames = [0, 1, 2, 3, 4].map((n) => `media/switch/${type}-${n}.jpg`);
  frames.forEach((src) => { const i = new Image(); i.src = src; });
  let frame = 0;
  let timer = null;
  const run = (to, pace = 55) => {
    clearInterval(timer);
    if (reduce) { frame = to; img.src = frames[frame]; return; }
    timer = setInterval(() => {
      if (frame === to) { clearInterval(timer); return; }
      frame += frame < to ? 1 : -1;
      img.src = frames[frame];
    }, pace);
  };
  // Hover shows the travel in silence; a press plays the switch, down and back up.
  let down = false;
  const press = (event) => {
    if (down) return;
    down = true;
    run(4, 24);
    strike(voice, 'press', { touch: event?.pointerType === 'touch' });
  };
  const lift = (event) => {
    if (!down) return;
    down = false;
    strike(voice, 'release', { touch: event?.pointerType === 'touch' });
    run(card.matches(':hover') && finePointer ? 4 : 0, 40);
  };
  card.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') run(4); });
  card.addEventListener('pointerleave', (e) => { if (down) lift(e); else if (e.pointerType === 'mouse') run(0); });
  card.addEventListener('pointerdown', press);
  card.addEventListener('pointerup', lift);
  card.addEventListener('pointercancel', lift);
  card.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); press(e); } });
  card.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') lift(e); });
  card.addEventListener('focus', () => { if (!down) run(4); });
  card.addEventListener('blur', () => { if (!down) run(0); });
});

/* ---------- Feel every key: the instrument (feel.js) on the shared sound engine ---------- */
// It draws each key's real waveform beside its haptic score, plays it, and taps the phone where
// the browser allows. Loaded a screen before it arrives.
const feelRoot = document.querySelector('[data-feel]');
if (feelRoot) {
  const near = new IntersectionObserver(async ([entry]) => {
    if (!entry.isIntersecting) return;
    near.disconnect();
    const engine = await soundReady;
    try {
      const { mountFeel } = await import('./feel.js');
      mountFeel(feelRoot, { sound: engine ?? undefined, reduceMotion: reduce });
    } catch (error) {
      console.warn('Carriage: the key instrument is unavailable.', error);
    }
  }, { rootMargin: '100% 0px' });
  near.observe(feelRoot);
}

/* ---------- iPhone Duo: the 3D Duo folds through its layouts as you scroll ---------- */
const duoSection = document.querySelector('[data-duo3]');
const duoCanvas = document.querySelector('[data-duo-canvas]');
async function startDuo() {
  if (reduce || !duoSection || !duoCanvas || !window.WebGLRenderingContext) return;
  try {
    const mod = await import('./duo3d.js');
    const duo = await mod.createDuo(duoCanvas, {
      reducedMotion: reduce,
      narrow: narrow(),
      screens: { cover: 'media/duo/cover.jpg', book: 'media/duo/book.jpg', tabletop: 'media/duo/tabletop.jpg', open: 'media/duo/open.jpg' },
    });
    if (duo?.ready) await duo.ready;
    root.classList.add('duo-live');
    duo.resize?.();
    if (finePointer) duo.attachPointer?.();
    if (narrow()) duo.setView?.({ y: -0.16, distance: 1.05 });
    else duo.setView?.({ x: 0.18 });
    const beats = [...document.querySelectorAll('.duo3__beat')];
    // POSES from duo3d.js: where each layout is fully reached (closed, book, tabletop, open).
    // A caption hands over halfway between two layouts, and only one is ever on screen: the
    // outgoing one is gone before the next arrives.
    const poses = Object.values(mod.POSES ?? { cover: 0, book: 0.3, tabletop: 0.6, open: 1 });
    const edges = poses.slice(1).map((at, i) => (poses[i] + at) / 2);
    const ramp = (v) => { const t = Math.min(1, Math.max(0, v)); return t * t * (3 - 2 * t); };
    const showBeats = (p) => {
      beats.forEach((beat, i) => {
        const arrive = i === 0 ? 1 : ramp((p - edges[i - 1] - 0.006) / 0.034);
        const leave = i === beats.length - 1 ? 0 : ramp((p - edges[i] + 0.040) / 0.034);
        const level = Math.min(arrive, 1 - leave);
        beat.style.opacity = level.toFixed(3);
        beat.style.transform = `translate3d(0, ${((1 - arrive) * 16 - leave * 16).toFixed(1)}px, 0)`;
        beat.style.visibility = level < 0.002 ? 'hidden' : 'visible';
      });
    };
    ScrollTrigger.refresh();
    // A proxy tween carries the scrub, so the fold and the captions move on one eased value
    // whether the page scrolls through Lenis or natively (iPhone).
    const fold = { p: 0 };
    gsap.to(fold, {
      p: 1,
      ease: 'none',
      scrollTrigger: { trigger: duoSection, start: 'top top', end: 'bottom bottom', scrub: 0.6 },
      onUpdate: () => { duo.setProgress?.(fold.p); showBeats(fold.p); },
    });
    duo.setProgress?.(fold.p);
    showBeats(fold.p);
  } catch (error) {
    console.warn('Carriage: the 3D iPhone Duo is unavailable, showing the still.', error);
    root.classList.remove('duo-tall', 'duo-live');
    ScrollTrigger.refresh();
  }
}
if (duoSection) {
  const near = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting) { near.disconnect(); startDuo(); }
  }, { rootMargin: '100% 0px' });
  near.observe(duoSection);
}

/* ---------- Engine: the figures roll up once ---------- */
document.querySelectorAll('[data-count]').forEach((el) => {
  const to = parseFloat(el.dataset.count);
  if (reduce || !to) return;
  const decimals = (el.dataset.count.split('.')[1] || '').length;
  const counter = { v: 0 };
  el.textContent = (0).toFixed(decimals);
  gsap.to(counter, {
    v: to, duration: 1.3, ease: 'power3.out',
    scrollTrigger: { trigger: el.closest('.spec') || el, start: 'top 90%', once: true },
    onUpdate: () => { el.textContent = counter.v.toFixed(decimals); },
  });
});

/* ---------- Videos: play only on screen, with a pause ---------- */
// A film starts loading a screen and a half before it arrives, so it is playing by the time it is
// seen, and it is only paused once it has fully left. Calling play() on a playing film, or pause()
// on a paused one, is skipped: on iPhone each call can flash the poster.
const videos = [...document.querySelectorAll('video[data-autoplay]')];
const paused = new WeakSet();
if (!reduce) {
  const warm = new IntersectionObserver((entries) => {
    entries.forEach(({ target, isIntersecting }) => {
      if (!isIntersecting) return;
      target.preload = 'auto';
      warm.unobserve(target);
    });
  }, { rootMargin: '150% 0px' });
  const io = new IntersectionObserver((entries) => {
    entries.forEach(({ target, isIntersecting }) => {
      if (isIntersecting && !paused.has(target)) {
        if (target.paused) target.play().catch(() => {});
      } else if (!isIntersecting && !target.paused) target.pause();
    });
  }, { threshold: 0 });
  videos.forEach((v) => { warm.observe(v); io.observe(v); });
}
document.querySelectorAll('[data-pause]').forEach((button) => {
  const scope = button.closest('section');
  const mine = [...scope.querySelectorAll('video[data-autoplay]')];
  if (reduce) { button.textContent = 'Play'; button.setAttribute('aria-pressed', 'true'); mine.forEach((v) => paused.add(v)); }
  button.addEventListener('click', () => {
    const stop = button.getAttribute('aria-pressed') !== 'true';
    button.setAttribute('aria-pressed', stop ? 'true' : 'false');
    button.textContent = stop ? 'Play' : 'Pause';
    mine.forEach((v) => {
      if (stop) { paused.add(v); v.pause(); } else { paused.delete(v); v.preload = 'auto'; v.play().catch(() => {}); }
    });
  });
});

/* ---------- Privacy: the statement lights word by word ---------- */
const statement = document.querySelector('[data-highlight]');
if (statement && !reduce) {
  const split = SplitText.create(statement, { type: 'words', wordsClass: 'w' });
  ScrollTrigger.create({
    trigger: statement,
    start: 'top 78%',
    end: 'bottom 42%',
    scrub: true,
    onUpdate: (self) => {
      const lit = Math.round(self.progress * split.words.length);
      split.words.forEach((w, i) => w.classList.toggle('is-lit', i < lit));
    },
  });
}

/* ---------- Close: the name set as keys, typed in once ---------- */
const wordmark = document.querySelector('[data-wordmark]');
if (wordmark) {
  const letters = [...wordmark.textContent];
  wordmark.setAttribute('aria-label', wordmark.textContent);
  wordmark.innerHTML = letters.map((c) => `<span class="k" aria-hidden="true">${c}</span>`).join('');
  if (!reduce) {
    gsap.from(wordmark.querySelectorAll('.k'), {
      yPercent: 18, autoAlpha: 0, duration: 0.5, stagger: 0.07, ease: 'power3.out',
      scrollTrigger: { trigger: wordmark, start: 'top 80%', once: true },
    });
  }
}

/* ---------- Arrivals: each section's heading rises line by line, then what it introduces ---------- */
// Transform and opacity only, once each, so nothing is recomposited on the way back up.
if (!reduce) {
  document.fonts.ready.then(() => {
    document.querySelectorAll('.band h2.display, .footer h2.display').forEach((heading) => {
      SplitText.create(heading, {
        type: 'lines', mask: 'lines', linesClass: 'split-line', autoSplit: true,
        onSplit: (self) => gsap.from(self.lines, {
          yPercent: 105, duration: 1.05, ease: 'expo.out', stagger: 0.08,
          scrollTrigger: { trigger: heading, start: 'top 86%', once: true },
        }),
      });
    });
    const arrivals = gsap.utils.toArray([
      '.band .lede', '.haptics__story', '.haptics__fact', '.switch', '.devices', '.keys-close', '.spec', '.limit',
      '.craft__side', '.craft__film', '.label-card', '.close__devices', '.close .actions', '[data-feel]',
    ].join(', ')).filter((el) => !el.closest('.duo3__sticky'));
    gsap.set(arrivals, { autoAlpha: 0, y: 26 });
    ScrollTrigger.batch(arrivals, {
      start: 'top 90%',
      once: true,
      onEnter: (batch) => gsap.to(batch, { autoAlpha: 1, y: 0, duration: 0.95, ease: 'expo.out', stagger: 0.075, overwrite: true }),
    });
    ScrollTrigger.refresh();
  });
}

/* ---------- Go ---------- */
if (reduce) {
  root.classList.add('reduced');
}
startBoard();
addEventListener('load', () => ScrollTrigger.refresh());
