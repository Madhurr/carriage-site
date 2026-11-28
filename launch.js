(() => {
  "use strict";
  document.documentElement.classList.add("js-on");
  const one = selector => document.querySelector(selector);
  const all = selector => Array.from(document.querySelectorAll(selector));
  const mobileNav = one(".mobile-nav");
  mobileNav.addEventListener("click", event => { if (event.target.closest("a")) mobileNav.open = false; });
  mobileNav.addEventListener("keydown", event => {
    if (event.key === "Escape") { mobileNav.open = false; mobileNav.querySelector("summary").focus(); }
  });
  const tour = one("#player");
  const sounds = new Map();
  let playingSound;
  let audioRequest = 0;
  const status = one("#sound-status");

  function recording(id) {
    if (!sounds.has(id)) {
      const sound = new Audio();
      sound.preload = "auto";
      sound.src = "media/" + id + ".wav";
      sounds.set(id, sound);
    }
    return sounds.get(id);
  }
  function audition(id, label, feedback = status) {
    const sequence = ++audioRequest;
    if (playingSound) playingSound.pause();
    const sound = recording(id);
    playingSound = sound;
    sound.currentTime = 0;
    sound.play().then(() => {
      if (sequence === audioRequest && feedback === status) status.textContent = label + " played.";
    }).catch(error => {
      if (sequence === audioRequest && error.name !== "AbortError") {
        feedback.textContent = label + " audio is unavailable.";
      }
    });
  }

  const sampler = one(".press-room");
  const stage = one(".sampler-stage");
  const rig = one(".sampler-rig");
  const heroButton = one("#hero-press");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const voices = {
    h: {file: "brown", label: "MX Brown", ink: "#ffc08a"},
    j: {file: "red", label: "MX Red", ink: "#ffb082"},
    k: {file: "blue", label: "MX Blue", ink: "#a4d4d8"}
  };
  const voiceButtons = all("[data-voice]");
  let plateReady;
  let warmed = false;
  function warmSampler() {
    if (warmed || navigator.connection?.saveData) return;
    warmed = true;
    Object.values(voices).forEach(voice => recording(voice.file));
  }
  let letters = "";
  let releaseTimer;
  function preparePlate() {
    if (reduced.matches || navigator.connection?.saveData || plateReady) return;
    const layers = ["bed", "spring", "mechanism", "h", "k", "j"].map(part => {
      const layer = document.createElement("div");
      layer.className = "sampler-piece";
      layer.dataset.part = part;
      const img = new Image();
      img.alt = "";
      img.src = "media/press/sampler-" + part + ".webp";
      layer.append(img);
      return layer;
    });
    plateReady = Promise.all(layers.map(layer => layer.firstChild.decode())).then(() => {
      one(".sampler-parts").replaceChildren(...layers);
      rig.classList.add("has-layers");
    }).catch(() => { plateReady = undefined; });
  }

  function depress(key) {
    clearTimeout(releaseTimer);
    preparePlate();
    sampler.dataset.down = key;
  }
  function release() { delete sampler.dataset.down; }
  function playKey(key) {
    const voice = voices[key];
    const feedback = one("#hero-audio-status");
    letters = (letters + key).slice(-8);
    one("#typed").textContent = letters + "  ·  " + voice.label;
    feedback.textContent = "";
    audition(voice.file, voice.label, feedback);
    voiceButtons.forEach(button => button.toggleAttribute("data-current", button.dataset.voice === key));
    sampler.style.setProperty("--sample-ink", voice.ink);
    depress(key);
    releaseTimer = setTimeout(release, 115);
    window.carriageMotion?.pulse(one(".level-meter"));
    const spot = rig.querySelector("[data-hit=" + key + "] .key-echo");
    if (spot && !reduced.matches && spot.animate) {
      spot.getAnimations().forEach(animation => animation.cancel());
      spot.animate([{opacity:.85, transform:"scale(.45)"}, {opacity:0, transform:"scale(1.7)"}],
        {duration:380, easing:"cubic-bezier(.16,.64,.36,1)"});
    }
  }

  const keyFor = node => node.closest("[data-voice]")?.dataset.voice
    || node.closest("[data-hit]")?.dataset.hit || (node.closest("#hero-press") ? "j" : null);
  sampler.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0) return;
    const key = keyFor(event.target);
    if (key) { warmSampler(); depress(key); }
  });
  sampler.addEventListener("click", event => {
    const key = keyFor(event.target);
    if (key) playKey(key);
  });
  window.addEventListener("pointerup", release);
  window.addEventListener("pointercancel", release);
  window.addEventListener("blur", release);
  sampler.addEventListener("focusin", event => {
    if (keyFor(event.target)) { warmSampler(); preparePlate(); }
  });
  sampler.addEventListener("keydown", event => {
    if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey || !keyFor(event.target)) return;
    const key = event.key.toLowerCase();
    if (!Object.hasOwn(voices, key)) return;
    event.preventDefault();
    if (!event.repeat) playKey(key);
  });
  heroButton.addEventListener("pointerenter", preparePlate);
  stage.addEventListener("pointerenter", warmSampler, {once:true});

  // The pointer only moves artwork. Pan, zoom and page scrolling stay native.
  let mouseX = 0, mouseY = 0, queued = 0, inView = true;
  function applyParallax() {
    queued = 0;
    if (reduced.matches || !inView) return;
    const bounds = sampler.getBoundingClientRect();
    const drift = Math.min(1, Math.max(0, -bounds.top / bounds.height));
    stage.style.setProperty("--drift", drift.toFixed(3));
    stage.style.setProperty("--mx", mouseX.toFixed(3));
    stage.style.setProperty("--my", mouseY.toFixed(3));
    if (drift > .02) preparePlate();
  }
  function queueParallax() {
    if (!queued && inView && !reduced.matches) queued = requestAnimationFrame(applyParallax);
  }
  stage.addEventListener("pointermove", event => {
    if (event.pointerType === "touch" || reduced.matches) return;
    preparePlate();
    const bounds = stage.getBoundingClientRect();
    mouseX = Math.max(-1, Math.min(1, 2 * (event.clientX - bounds.left) / bounds.width - 1));
    mouseY = Math.max(-1, Math.min(1, 2 * (event.clientY - bounds.top) / bounds.height - 1));
    queueParallax();
  });
  stage.addEventListener("pointerleave", () => { mouseX = mouseY = 0; queueParallax(); });
  window.addEventListener("scroll", queueParallax, {passive:true});
  window.addEventListener("resize", queueParallax);
  reduced.addEventListener("change", () => { mouseX = mouseY = 0; queueParallax(); });
  if ("IntersectionObserver" in window) new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    queueParallax();
  }).observe(sampler);
  const samples = all("[data-switch]");
  samples.forEach(button => button.addEventListener("click", () => {
    samples.forEach(other => other.setAttribute("aria-pressed", String(other === button)));
    audition(button.dataset.switch, button.querySelector("strong").textContent);
    window.carriageMotion?.pulse(button.querySelector(".sound-lines"));
  }));

  tour.addEventListener("play", () => playingSound?.pause());

  const finishDescriptions = {
    original: "Chalk keys and mineral teal Return", carbon: "Graphite keys on a charcoal case",
    midnight: "Navy keys and a red Return", coast: "White keys with a mint Return",
    arcade: "Ivory keys and burgundy modifiers", matcha: "Cream letters and sage modifiers",
    kiln: "Warm grey keys with a burnt-orange Return", pulse: "Indigo keys with a cyan Return",
    foundry: "Graphite keys with a copper Return", overprint: "Apricot keys and a cobalt Return"
  };
  one("#finish").addEventListener("change", event => {
    const choice = event.currentTarget;
    const value = choice.value, label = choice.selectedOptions[0].text;
    one("#finish-art").src = "media/finishes/" + value + ".jpg";
    one("#finish-art").alt = label + " Carriage keyboard finish on iPhone.";
    one("#finish-caption").textContent = label + " · " + finishDescriptions[value];
    window.carriageMotion?.cut(one("#finish-art"));
  });

  const poses = {
    book: ["Book · Split keyboard", "One bank per thumb.", "Letters sit on either side of the hinge. Each half has a spacebar, so either thumb can finish the word."],
    tabletop: ["Tabletop · Lower keyboard", "A desk in miniature.", "Rest the Duo on a table. The note sits above the fold and the keyboard fills the lower half."],
    cover: ["Closed · Outer display", "Close it and keep typing.", "On the cover display, the keys fit the narrower screen. A number field brings up a compact numeric pad."],
    open: ["Open · Wide typing layout", "Stretch out a sentence.", "Open the inner display flat. The note spans the screen, with two banks of full-height keys underneath for your thumbs."],
    tent: ["Tent · Rendered pose study", "Prop the cover upright.", "This Blender study shows the cover-display number pad with the Duo balanced on its edges."]
  };
  const poseButtons = all("[data-pose]");
  poseButtons.forEach(button => button.addEventListener("click", () => {
    const key = button.dataset.pose;
    const [label, title, description] = poses[key];
    const image = one("#pose-art");
    image.alt = label + ". " + description;
    const plate = key === "open" ? "open-typing" : key;
    image.src = "media/finishes/pose-" + plate + ".jpg";
    one("#pose-note").textContent = label;
    one("#pose-title").textContent = title;
    one("#pose-copy").textContent = description;
    poseButtons.forEach(other => other.setAttribute("aria-pressed", String(button === other)));
    window.carriageMotion?.cut(image);
  }));

  const tapButtons = all("[data-tap]");
  tapButtons.forEach(button => button.addEventListener("click", () => {
    const edge = button.dataset.tap === "edge";
    one("#tap-letter").textContent = edge ? "d" : "s";
    one("#tap-marker").style.left = edge ? "44.5%" : "40%";
    one("#tap-result").textContent = edge
      ? "Just inside S, close to D, Carriage finishes “keyboard”."
      : "A little further inside S, the same prefix gives you “keyboars”.";
    tapButtons.forEach(other => other.setAttribute("aria-pressed", String(button === other)));
  }));

  const dialog = one("#media-dialog");
  if (!dialog || typeof dialog.showModal !== "function") return;
  const body = one("#dialog-body");
  one("#open-club").addEventListener("click", event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    tour.pause();
    playingSound?.pause();
    const video = document.createElement("video");
    video.controls = true;
    video.playsInline = true;
    video.src = event.currentTarget.href;
    video.poster = "media/club/bench.webp";
    video.setAttribute("aria-label", "The Last Key opening film");
    body.replaceChildren(video);
    dialog.showModal();
    one("#dialog-close").focus({preventScroll:true});
    video.play().catch(() => {});
  });
  one("#dialog-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", event => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  });
  dialog.addEventListener("close", () => body.replaceChildren());
})();
