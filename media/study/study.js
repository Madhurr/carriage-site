const study = document.querySelector('#study');
const message = document.querySelector('#message');
const poster = document.querySelector('#poster');
const cap = document.querySelector('#cap');
const reset = document.querySelector('#reset');
let lifted = true;
let frame;

if (new URLSearchParams(location.search).get('scene') === 'spline') {
  study.setAttribute('src', 'spline-study.glb');
  study.setAttribute('poster', 'spline-study.webp');
  poster.src = 'spline-study.webp';
  poster.alt = 'Exploded Spline model with a sculpted cap, exposed helical spring and copper contacts.';
}

function showPoster() {
  cancelAnimationFrame(frame);
  study.hidden = true;
  cap.hidden = true;
  reset.hidden = true;
  poster.hidden = false;
  message.textContent = 'Switch cutaway';
}

study.addEventListener('error', showPoster);
study.addEventListener('load', async () => {
  study.animationName = study.availableAnimations[0];
  await study.updateComplete;
  study.pause();
  study.currentTime = Math.max(0, study.duration - 0.0001);
  poster.hidden = true;
  cap.hidden = false;
  reset.hidden = false;
  message.textContent = 'Drag to rotate';
});

try {
  await import('./model-viewer.min.js');
  study.hidden = false;
} catch {
  showPoster();
}

cap.addEventListener('click', () => {
  cancelAnimationFrame(frame);
  lifted = !lifted;
  cap.textContent = lifted ? 'Seat the cap' : 'Lift the cap';
  const start = study.currentTime;
  const end = lifted ? Math.max(0, study.duration - 0.0001) : 0;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    study.currentTime = end;
    return;
  }
  const began = performance.now();
  const duration = Math.max(100, 600 * Math.abs(end - start) / (study.duration || 1));
  function tick(now) {
    const t = Math.min(1, (now - began) / duration);
    study.currentTime = start + (end - start) * t * t * (3 - 2 * t);
    if (t < 1) frame = requestAnimationFrame(tick);
  }
  frame = requestAnimationFrame(tick);
});
reset.addEventListener('click', () => {
  study.cameraOrbit = '26deg 71deg 112%';
  study.cameraTarget = '0m 2.45m 0m';
  study.jumpCameraToGoal();
});
