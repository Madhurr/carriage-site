(() => {
  "use strict";
  const section = document.querySelector(".anatomy");
  const frame = section.querySelector(".assembly-window");
  const poster = frame.querySelector(".assembly-poster");
  const surface = frame.querySelector(".assembly-render");
  const rows = [...section.querySelectorAll(".assembly-step")];
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const descriptions = [
    "Section through a linear switch with its keycap seated.",
    "The lifted cap reveals its underside, the return spring and the contact leaves.",
    "The cap is seated again above the return spring."
  ];
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const smooth = x => x * x * (3 - 2 * x);
  let selected = -1;
  let phase = 0;
  let raf = 0;
  let transition;
  let picked;
  let inView = false;
  let viewer;
  let pendingModel = false;
  let ready = false;
  let lastDraw = -1;

  function updatePoster(stage) {
    const src = "media/study/" + rows[stage].dataset.stage + ".webp";
    if (poster.getAttribute("src") === src) return;
    const next = new Image();
    next.src = src;
    next.decode().then(() => {
      if (stage === selected) {
        poster.src = src;
        poster.alt = descriptions[stage];
      }
    }).catch(() => { /* Keep the last decoded view if the new plate cannot load. */ });
  }

  function draw() {
    const stage = Math.round(phase);
    if (stage !== selected) {
      selected = stage;
      rows.forEach((row, i) => {
        row.toggleAttribute("data-selected", i === stage);
        row.querySelector("button").setAttribute("aria-pressed", String(i === stage));
      });
      updatePoster(stage);
    }
    if (!ready || reduced.matches || phase === lastDraw) return;
    const lift = smooth(1 - Math.abs(phase - 1));
    const angle = phase <= 1 ? 26 - 9 * smooth(phase) : 17 - 29 * smooth(phase - 1);
    viewer.cameraOrbit = angle.toFixed(2) + "deg " + (72 + 6 * lift).toFixed(2) + "deg " + (92 + 16 * lift).toFixed(2) + "%";
    viewer.cameraTarget = "0m " + (1.70 + .73 * lift).toFixed(3) + "m 0m";
    viewer.currentTime = lift * Math.max(0, viewer.duration - .0001);
    viewer.jumpCameraToGoal();
    lastDraw = phase;
  }

  async function loadModel() {
    if (pendingModel || viewer || reduced.matches || navigator.connection?.saveData) return;
    pendingModel = true;
    try {
      await import("./media/study/model-viewer.min.js");
      if (reduced.matches || !inView) return;
      viewer = document.createElement("model-viewer");
      for (const [key,value] of Object.entries({
        src:"media/study/switch.glb", loading:"eager", reveal:"auto",
        "interaction-prompt":"none", "shadow-intensity":".27", exposure:".94", tabindex:"-1"
      })) viewer.setAttribute(key, value);
      viewer.addEventListener("load", async () => {
        viewer.animationName = viewer.availableAnimations[0];
        await viewer.updateComplete;
        viewer.pause();
        ready = true;
        draw();
        surface.classList.toggle("live", !reduced.matches);
      });
      viewer.addEventListener("error", () => {
        ready = false;
        surface.classList.remove("live");
      });
      surface.append(viewer);
    } catch {
      surface.classList.remove("live");
    } finally {
      pendingModel = false;
    }
  }

  // The camera travels as the compact spread crosses the viewport.
  // A click takes precedence until the reader scrolls away from that choice.
  function update(now) {
    raf = 0;
    if (!inView) return;
    if (!reduced.matches && (scrollY > 4 || picked)) loadModel();
    if (transition) {
      const t = clamp((now - transition.start) / transition.duration, 0, 1);
      phase = transition.from + (transition.to - transition.from) * smooth(t);
      if (t < 1) schedule();
      else transition = undefined;
    } else if (reduced.matches) {
      phase = picked?.stage ?? 0;
    } else {
      const height = document.documentElement.clientHeight;
      const enter = height * .80 - Math.min(130, frame.clientHeight * .28);
      const exit = Math.min(height * .14, frame.clientHeight * .30);
      const scrollPhase = 2 * clamp((enter - section.getBoundingClientRect().top) / Math.max(1, enter - exit), 0, 1);
      if (picked) {
        const blend = picked.locked ? 0 : smooth(clamp((Math.abs(scrollY - picked.y) - 10) / 95, 0, 1));
        phase = picked.stage + (scrollPhase - picked.stage) * blend;
        if (blend === 1) picked = undefined;
      } else phase = scrollPhase;
    }
    draw();
  }
  function schedule() { if (!raf && inView) raf = requestAnimationFrame(update); }

  function choose(stage, animate = true) {
    picked = {stage, y:scrollY, locked:true};
    transition = undefined;
    if (animate && ready && !reduced.matches && Math.abs(stage - phase) > .02) {
      transition = {from:phase, to:stage, start:performance.now(), duration:240 + 110 * Math.abs(stage - phase)};
    } else {
      phase = stage;
      draw();
    }
    schedule();
  }

  rows.forEach((row, i) => {
    const link = row.querySelector(".part-choice");
    const button = document.createElement("button");
    button.type = "button";
    button.className = link.className;
    button.append(...link.childNodes);
    button.setAttribute("aria-controls", frame.id);
    button.setAttribute("aria-describedby", row.id + "-copy");
    link.replaceWith(button);
    button.addEventListener("click", () => choose(i));
  });
  draw();

  function readHash() {
    const id = location.hash.slice(1);
    const i = rows.findIndex(row => row.id === id);
    if (i < 0 && id !== section.id) return;
    section.scrollIntoView({block:"start", behavior:"instant"});
    choose(i < 0 ? 0 : i, false);
  }
  // Browser chrome and anchor restoration can both change scrollY on iOS.
  // Hold a selected pose through either change until the reader scrolls.
  function beginScroll() {
    if (picked?.locked) {
      picked.locked = false;
      picked.y = scrollY;
    }
  }
  addEventListener("wheel", event => { if (!event.ctrlKey) beginScroll(); }, {passive:true});
  addEventListener("touchmove", beginScroll, {passive:true});
  addEventListener("keydown", event => {
    if (["ArrowUp","ArrowDown","PageUp","PageDown","Home","End"].includes(event.key)
      || (event.key === " " && !event.target.closest("button,input,select,textarea"))) beginScroll();
  });
  addEventListener("pointerdown", event => {
    if (event.clientX >= document.documentElement.clientWidth) beginScroll();
  });
  addEventListener("hashchange", readHash);
  if (location.hash) readHash();
  addEventListener("pageshow", () => { if (location.hash) requestAnimationFrame(readHash); });
  addEventListener("scroll", schedule, {passive:true});
  addEventListener("resize", schedule);
  reduced.addEventListener("change", () => {
    transition = undefined;
    lastDraw = -1;
    surface.classList.toggle("live", ready && !reduced.matches);
    choose(selected, false);
  });
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      if (inView) schedule();
      else { transition = undefined; if (!picked?.locked) picked = undefined; }
    }).observe(section);
  } else { inView = true; schedule(); }
})();
