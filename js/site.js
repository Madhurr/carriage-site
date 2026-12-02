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
    hero: { yaw: -0.5, pitch: 0.5, distance: n ? 1.05 : 1, x: n ? 0 : 0.26, y: n ? -0.3 : 0 },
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
    if (finePointer) board.attachKeyboard?.(window);
    if (!reduce) ghostTyping();
    if (!reduce && finePointer) pointerParallax();
    wireStory();
  } catch (error) {
    console.warn('Carriage: the 3D board is unavailable, showing the still.', error);
  }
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
function syncStep() {
  const mid = innerHeight * 0.55;
  for (const [name, el] of stepEls) {
    const r = el.getBoundingClientRect();
    if (r.top <= mid && r.bottom > mid) { enterStep(name); return; }
  }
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
  ScrollTrigger.create({
    trigger: build,
    start: 'top top',
    end: 'bottom bottom',
    scrub: reduce ? false : 0.6,
    onUpdate: (self) => {
      if (reduce) return;
      const p = self.progress;
      const t = p < 0.1 ? 1 - p / 0.1 : Math.min(1, (p - 0.1) / 0.8);
      board?.setAssembly?.(t);
      board?.setView?.({ ...state, yaw: -0.25 + p * 0.55 });
    },
    onLeave: () => board?.setAssembly?.(1),
  });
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

/* ---------- Switches: press the dioramas ---------- */
document.querySelectorAll('[data-switch]').forEach((card) => {
  const type = card.dataset.switch;
  const img = card.querySelector('img');
  const frames = [0, 1, 2, 3, 4].map((n) => `media/switch/${type}-${n}.jpg`);
  frames.forEach((src) => { const i = new Image(); i.src = src; });
  let frame = 0;
  let timer = null;
  const run = (to) => {
    clearInterval(timer);
    if (reduce) { frame = to; img.src = frames[frame]; return; }
    timer = setInterval(() => {
      if (frame === to) { clearInterval(timer); return; }
      frame += frame < to ? 1 : -1;
      img.src = frames[frame];
    }, 55);
  };
  card.addEventListener('pointerenter', () => run(4));
  card.addEventListener('pointerleave', () => run(0));
  card.addEventListener('focus', () => run(4));
  card.addEventListener('blur', () => run(0));
  card.addEventListener('click', () => { run(4); setTimeout(() => run(0), 520); });
});

/* ---------- Haptics: the app's own patterns on an oscilloscope ---------- */
// From Keyboard/Haptics/*.ahap: [type T(ransient)/C(ontinuous), time s, duration s, intensity, sharpness].
const HAPTICS = {
  linear: { name: 'Linear key', press: [['T', 0, 0, 0.86, 0.26]], release: [['T', 0, 0, 0.34, 0.52]] },
  tactile: { name: 'Tactile key', press: [['T', 0, 0, 0.44, 0.22], ['T', 0.010, 0, 0.86, 0.46]], release: [['T', 0, 0, 0.32, 0.40]] },
  click: { name: 'Clicky key', press: [['T', 0, 0, 0.96, 0.82], ['T', 0.013, 0, 0.34, 0.30]], release: [['T', 0, 0, 0.46, 0.88]] },
  space: { name: 'Space', press: [['T', 0, 0, 0.94, 0.16], ['C', 0.006, 0.034, 0.32, 0.05], ['T', 0.024, 0, 0.24, 0.30]], release: [['T', 0, 0, 0.46, 0.24], ['T', 0.016, 0, 0.18, 0.46]] },
  return: { name: 'Return', press: [['T', 0, 0, 0.58, 0.28], ['T', 0.014, 0, 0.94, 0.48]], release: [['T', 0, 0, 0.40, 0.42]] },
  delete: { name: 'Delete', press: [['T', 0, 0, 0.78, 0.56]], release: [['T', 0, 0, 0.30, 0.62]] },
};
const scope = document.querySelector('[data-scope]');
if (scope) {
  const plot = scope.querySelector('[data-plot]');
  const nameEl = scope.querySelector('[data-scope-name]');
  const NS = 'http://www.w3.org/2000/svg';
  const base = 236, span = 0.045;
  const hot = (s) => {           // soft taps glow amber, sharp ones white-hot
    const a = [255, 166, 77], b = [255, 244, 226];
    return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * s)).join(',')})`;
  };
  let letter = 'linear';
  let current = 'linear';
  const groups = { press: null, release: null };

  function draw(kind) {
    const pattern = HAPTICS[kind];
    current = kind;
    nameEl.textContent = pattern.name;
    plot.innerHTML = '';
    ['press', 'release'].forEach((side) => {
      const g = document.createElementNS(NS, 'g');
      const x0 = side === 'press' ? 24 : 344;
      pattern[side].forEach(([type, t, dur, intensity, sharp]) => {
        const x = x0 + (t / span) * 272;
        const h = intensity * 196;
        const col = hot(sharp);
        if (type === 'C') {
          const r = document.createElementNS(NS, 'rect');
          r.setAttribute('x', x); r.setAttribute('y', base - h); r.setAttribute('width', (dur / span) * 272); r.setAttribute('height', h);
          r.setAttribute('rx', 6); r.setAttribute('fill', col); r.setAttribute('opacity', '.28'); r.setAttribute('class', 'spike');
          g.appendChild(r);
          return;
        }
        const w = 3 + (1 - sharp) * 14;
        const spike = document.createElementNS(NS, 'path');
        spike.setAttribute('d', `M${x - w} ${base} Q ${x} ${base - h * 1.9} ${x + w} ${base} Z`);
        spike.setAttribute('fill', col); spike.setAttribute('class', 'spike');
        g.appendChild(spike);
        // The actuator rings down after a tap: a damped wave whose pitch follows sharpness.
        const ring = document.createElementNS(NS, 'path');
        let d = `M${x + w} ${base}`;
        const cycles = 3 + Math.round(sharp * 5), step = 46 / cycles;
        for (let k = 0; k < cycles * 2; k++) {
          const amp = h * 0.34 * Math.exp(-k / (cycles * 0.9)) * (k % 2 ? 1 : -1);
          d += ` Q ${x + w + step * k + step / 2} ${base + amp} ${x + w + step * (k + 1)} ${base}`;
        }
        ring.setAttribute('d', d); ring.setAttribute('fill', 'none'); ring.setAttribute('stroke', col);
        ring.setAttribute('stroke-width', 1.6); ring.setAttribute('stroke-linecap', 'round'); ring.setAttribute('class', 'ring');
        g.appendChild(ring);
      });
      g.style.opacity = '0.22';
      plot.appendChild(g);
      groups[side] = g;
    });
  }

  function play(side) {
    const g = groups[side];
    if (!g) return;
    const other = groups[side === 'press' ? 'release' : 'press'];
    if (reduce) { g.style.opacity = '1'; return; }
    gsap.set(g, { opacity: 1 });
    gsap.fromTo(g.querySelectorAll('.spike'), { scaleY: 0 }, { scaleY: 1, duration: 0.32, ease: 'back.out(2.4)', stagger: 0.04, overwrite: true });
    g.querySelectorAll('.ring').forEach((r) => {
      const len = r.getTotalLength();
      gsap.fromTo(r, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, duration: 0.5, ease: 'power2.out' });
    });
    if (other) gsap.to(other, { opacity: 0.22, duration: 0.4 });
    const strongest = Math.max(...HAPTICS[current][side].map((e) => e[3]));
    if (navigator.vibrate) navigator.vibrate(Math.round(8 + strongest * 14));
  }

  const keys = [...scope.querySelectorAll('[data-haptic]')];
  const choose = (kind) => {
    keys.forEach((k) => k.setAttribute('aria-pressed', k.dataset.haptic === kind ? 'true' : 'false'));
    if (['linear', 'tactile', 'click'].includes(kind)) letter = kind;
    draw(kind);
  };
  const down = (kind) => {
    const key = keys.find((k) => k.dataset.haptic === kind);
    key?.classList.add('is-down');
    if (current !== kind) choose(kind);
    play('press');
  };
  const up = (kind) => {
    keys.find((k) => k.dataset.haptic === kind)?.classList.remove('is-down');
    play('release');
  };
  keys.forEach((key) => {
    key.addEventListener('pointerdown', () => down(key.dataset.haptic));
    key.addEventListener('pointerup', () => up(key.dataset.haptic));
    key.addEventListener('pointerleave', () => key.classList.contains('is-down') && up(key.dataset.haptic));
    key.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); down(key.dataset.haptic); } });
    key.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') up(key.dataset.haptic); });
  });

  // Typing anywhere while the scope is on screen plays the matching key.
  let scopeVisible = false;
  new IntersectionObserver(([entry]) => { scopeVisible = entry.isIntersecting; }, { threshold: 0.4 }).observe(scope);
  const kindFor = (e) => (e.code === 'Space' ? 'space' : e.key === 'Enter' ? 'return' : e.key === 'Backspace' ? 'delete' : /^[a-z]$/i.test(e.key) ? letter : null);
  window.addEventListener('keydown', (e) => {
    if (!scopeVisible || e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('button, a, input, textarea')) return;
    const kind = kindFor(e);
    if (!kind) return;
    if (kind === 'space') e.preventDefault();
    down(kind);
  });
  window.addEventListener('keyup', (e) => {
    if (!scopeVisible) return;
    const kind = kindFor(e);
    if (kind) up(kind);
  });

  choose('linear');
  if (!reduce) {
    ScrollTrigger.create({ trigger: scope, start: 'top 70%', once: true, onEnter: () => { down('linear'); setTimeout(() => up('linear'), 260); } });
  } else {
    groups.press.style.opacity = '1';
    groups.release.style.opacity = '1';
  }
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
    // POSES from duo3d.js: progress where each layout is fully reached (closed, book, tabletop, open).
    const poses = Array.isArray(mod.POSES) ? mod.POSES.map((p) => (typeof p === 'number' ? p : p.at ?? p.progress ?? 0))
      : mod.POSES ? Object.values(mod.POSES).map((p) => (typeof p === 'number' ? p : p.at ?? p.progress ?? 0)) : [0, 0.33, 0.66, 1];
    const beatAt = (p) => {
      let best = 0;
      poses.forEach((at, i) => { if (p >= at - 0.12) best = i; });
      return Math.min(best, beats.length - 1);
    };
    ScrollTrigger.refresh();
    ScrollTrigger.create({
      trigger: duoSection,
      start: 'top top',
      end: 'bottom bottom',
      scrub: 0.5,
      onUpdate: (self) => {
        duo.setProgress?.(self.progress);
        const on = beatAt(self.progress);
        beats.forEach((b, i) => b.classList.toggle('is-on', i === on));
      },
    });
    beats[0]?.classList.add('is-on');
  } catch (error) {
    console.warn('Carriage: the 3D iPhone Duo is unavailable, showing the still.', error);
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
    scrollTrigger: { trigger: el, start: 'top 85%', once: true },
    onUpdate: () => { el.textContent = counter.v.toFixed(decimals); },
  });
});

/* ---------- Videos: play only on screen, with a pause ---------- */
const videos = [...document.querySelectorAll('video[data-autoplay]')];
const paused = new WeakSet();
if (!reduce) {
  const io = new IntersectionObserver((entries) => {
    entries.forEach(({ target, isIntersecting }) => {
      if (isIntersecting && !paused.has(target)) {
        target.preload = 'auto';
        target.play().catch(() => {});
      } else target.pause();
    });
  }, { threshold: 0.35 });
  videos.forEach((v) => io.observe(v));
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

/* ---------- Go ---------- */
if (reduce) {
  root.classList.add('reduced');
}
startBoard();
addEventListener('load', () => ScrollTrigger.refresh());
