(() => {
  const bench = document.querySelector("#cinema");
  const video = bench.querySelector("video");
  const rim = bench.querySelector(".bench-rim");
  const hardware = bench.querySelector(".bench-hardware");
  const chapter = bench.querySelector("#chapter");
  const seek = bench.querySelector("#bench-seek");
  const play = bench.querySelector("#bench-play");
  const sound = bench.querySelector("#bench-sound");
  const back = bench.querySelector("#bench-return");
  const download = bench.querySelector("#film-file");
  const choices = [...bench.querySelectorAll("[data-show]")];
  const status = bench.querySelector("#bench-status");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const tourChapters = ["Overprint", "Switch atlas", "Assembly films", "Keyboard culture", "Workshop", "Notebook", "Setting up the keyboard"];
  const films = {
    phone: {title: "iPhone 17 Pro walkthrough", screen: "phone-screen", download: "phone-tour", rim: "rim-11.png", length: 59.21, labels: tourChapters, times: [0, 5.75, 8.25, 19.5, 26.875, 32.625, 53.125]},
    duo: {title: "iPhone Duo walkthrough", screen: "duo-screen", download: "duo-tour", rim: "rim-14.png", length: 59.625, labels: tourChapters, times: [0, 3.875, 10.375, 22.25, 29.125, 35.5, 56.875]},
    product: {title: "Carriage product film", screen: "carriage-film", poster: "product-poster", length: 46.54, labels: ["Type by feel", "Switch atlas", "Spring return", "Workshop", "Keyboard culture", "Writing on Duo", "Duo layouts", "Keyboard finishes", "Lifetime access"], times: [0, 3.29, 7.58, 11.58, 16.25, 19.71, 26.33, 38, 43]},
    poses: {title: "Duo pose study", screen: "duo-poses", poster: "poses-poster", length: 11.67, labels: ["Cover display", "Wide atlas", "Book", "Tabletop", "Tent"], times: [0, 2.33, 4.67, 7, 9.33]}
  };
  const launch = bench.classList.contains("launch-bench");
  if (launch) {
    films.phone = {title: "iPhone 17 Pro walkthrough", screen: "launch/iphone-17-pro-screen", download: "launch/iphone-17-pro", rim: "rim-11.png", length: 14.29, labels: ["Workshop and notebook", "Typing a note"], times: [0, 2.8]};
    films.duo = {title: "iPhone Duo walkthrough", screen: "launch/iphone-duo-screen", download: "launch/iphone-duo", rim: "launch/rim-duo.png", length: 13.84, labels: ["Switch atlas", "Guides and cutaway"], times: [0, 6.3]};
  }
  let current = "phone";
  let lastDevice = "phone";
  let bookmark = 0;
  let position = 0;
  let desiredPlayback = !motion.matches;
  let visible = false;
  let dragging = false;
  let ready = false;
  let busy = false;
  let revision = 0;
  let activeURL;
  let controller;
  const clock = seconds => Math.floor(seconds / 60) + ":" + String(Math.floor(seconds % 60)).padStart(2, "0");
  const media = name => "media/" + name;
  const currentChapter = (film, time) => film.times.reduce((found, start, i) => time + 0.025 >= start ? i : found, 0);

  function showPosition(time) {
    const film = films[current];
    const duration = ready && Number.isFinite(video.duration) ? video.duration : film.length;
    position = Math.max(0, Math.min(time, duration));
    seek.max = duration;
    seek.value = position;
    seek.style.setProperty("--playhead", (100 * position / duration) + "%");
    seek.setAttribute("aria-valuetext", clock(position) + " of " + clock(duration));
    bench.querySelector("#bench-time").textContent = clock(position);
    bench.querySelector("#bench-length").textContent = clock(duration);
    chapter.selectedIndex = currentChapter(film, position);
  }
  function showPlay() {
    const playing = !video.paused && !video.ended;
    play.dataset.playing = playing;
    play.setAttribute("aria-label", (playing ? "Pause " : "Play ") + films[current].title);
  }
  function resumeIfVisible() {
    if (!desiredPlayback || !visible || document.hidden || !ready) {
      video.pause();
      return;
    }
    const requested = revision;
    video.play().catch(error => {
      if (requested === revision && error.name !== "AbortError") {
        desiredPlayback = false;
        showPlay();
      }
    });
  }
  // Blob URLs also allow chapter scrubbing on static hosts that return the entire MP4 for a byte range.
  async function load() {
    if (busy || ready) return;
    busy = true;
    const requested = revision;
    const path = media(films[current].screen + ".mp4");
    let source = path;
    controller = new AbortController();
    if (location.protocol !== "file:") {
      try {
        const response = await fetch(path, {signal: controller.signal});
        if (!response.ok) throw Error("Film unavailable");
        const blob = await response.blob();
        if (requested !== revision) return;
        activeURL = URL.createObjectURL(blob);
        source = activeURL;
      } catch {
        if (requested !== revision) return;
      }
    }
    if (requested !== revision) return;
    video.src = source;
    video.load();
  }
  function jump(time) {
    showPosition(time);
    if (ready) video.currentTime = Math.min(position, video.duration);
    else load();
  }
  function select(id, initial = false) {
    if (id === current && !initial) return;
    const before = films[current], next = films[id];
    if (before.rim) {
      lastDevice = current;
      bookmark = position;
    }
    let target = 0;
    if (!initial && next.rim && (!launch || id === lastDevice)) {
      const origin = films[lastDevice];
      const i = currentChapter(origin, bookmark);
      const span = (origin.times[i+1] ?? origin.length) - origin.times[i];
      const progress = Math.max(0, (bookmark - origin.times[i]) / span);
      target = next.times[i] + progress * ((next.times[i+1] ?? next.length) - next.times[i]);
    }
    revision++;
    controller?.abort();
    video.pause();
    ready = busy = dragging = false;
    video.removeAttribute("src");
    video.load();
    if (activeURL) URL.revokeObjectURL(activeURL);
    activeURL = undefined;
    current = id;
    bench.dataset.film = id;
    if (launch && next.rim) {
      bench.querySelector("#bench-description").textContent = id === "duo"
        ? "Explore the switch atlas, the illustrated library and a cutaway on the open Duo."
        : "Open the workshop, start a fresh note and hear the keys as Carriage types “Feel the click”.";
    }
    bench.dataset.mode = next.rim ? "device" : "film";
    video.poster = media((next.poster ?? next.screen) + ".jpg");
    video.setAttribute("aria-label", next.title);
    if (next.rim) rim.src = media(next.rim);
    choices.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.show === id)));
    back.hidden = Boolean(next.rim);
    sound.hidden = id === "poses";
    download.href = media((next.download ?? next.screen) + ".mp4");
    download.querySelector(".download-kind").textContent = next.rim ? "tour" : "film";
    download.setAttribute("aria-label", "Download " + next.title);
    chapter.replaceChildren(...next.labels.map((name, i) => new Option(name, next.times[i])));
    status.textContent = initial ? "" : next.title;
    showPosition(target);
    showPlay();
    if (!initial && next.rim) {
      hardware.classList.remove("arrive");
      void hardware.offsetWidth;
      hardware.classList.add("arrive");
    }
    if (visible || !initial) load();
  }
  video.addEventListener("loadedmetadata", () => {
    if (!video.getAttribute("src")) return;
    ready = true;
    busy = false;
    video.currentTime = position;
    showPosition(position);
    resumeIfVisible();
  });
  video.addEventListener("error", () => {
    if (!video.getAttribute("src")) return;
    busy = ready = desiredPlayback = false;
    status.textContent = "The film could not load. Press play to retry or use the download link.";
    showPlay();
  });
  video.addEventListener("timeupdate", () => {
    if (ready && !dragging && !video.seeking) showPosition(video.currentTime);
  });
  video.addEventListener("ended", () => { desiredPlayback = false; showPlay(); });
  ["play", "pause"].forEach(event => video.addEventListener(event, showPlay));
  play.addEventListener("click", () => {
    desiredPlayback = video.paused;
    if (video.ended) jump(0);
    if (!ready) load();
    else resumeIfVisible();
  });
  sound.addEventListener("click", () => {
    video.muted = !video.muted;
    sound.setAttribute("aria-pressed", String(!video.muted));
    sound.setAttribute("aria-label", video.muted ? "Turn on film sound" : "Mute film sound");
  });
  seek.addEventListener("pointerdown", () => { dragging = true; });
  const finishScrub = () => { dragging = false; };
  window.addEventListener("pointerup", finishScrub);
  window.addEventListener("pointercancel", finishScrub);
  seek.addEventListener("input", () => jump(Number(seek.value)));
  chapter.addEventListener("change", () => jump(Number(chapter.value)));
  choices.forEach(button => button.addEventListener("click", () => select(button.dataset.show)));
  back.addEventListener("click", () => {
    select(lastDevice);
    choices.find(button => button.dataset.show === lastDevice).focus({preventScroll:true});
  });
  const wideTouchDisplay = matchMedia("(min-width: 651px) and (pointer: coarse)").matches;
  select(launch || wideTouchDisplay ? "duo" : "phone", true);
  document.querySelectorAll("a[data-cinema]").forEach(link => link.addEventListener("click", event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    desiredPlayback = true;
    select(link.dataset.cinema);
    resumeIfVisible();
  }));
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) load();
    resumeIfVisible();
  }, {threshold: 0.15}).observe(bench.querySelector(".bench-set"));
  document.addEventListener("visibilitychange", resumeIfVisible);
  motion.addEventListener("change", () => {
    if (motion.matches) { desiredPlayback = false; video.pause(); }
  });
})();
