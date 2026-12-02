import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// Scroll positions at which the device reaches each layout.
export const POSES = Object.freeze({ cover: 0, book: 0.3, tabletop: 0.6, open: 1 });

const { clamp, degToRad, lerp, smoothstep } = THREE.MathUtils;
const asset = name => new URL('../media/3d/' + name, import.meta.url).href;
const layouts = Object.keys(POSES);
function pose(layout, opening, yaw, roll, tilt, elevation) {
  const angles = new THREE.Euler(degToRad(tilt), degToRad(yaw), degToRad(roll), 'YZX');
  return { at: POSES[layout], fold: degToRad(180 - opening),
    orientation: new THREE.Quaternion().setFromEuler(angles), elevation: degToRad(elevation) };
}
const poses = [
  pose('cover', 0, -14, 90, 90, 6),
  pose('book', 110, -35, 90, 90, 8),
  pose('tabletop', 127.8, -13, 0, 0, 28),
  pose('open', 180, 90, 0, 0, 69),
];

// Direct emission preserves the capture's sRGB appearance. The black glass
// underneath picks up a small amount of the same studio light as the titanium.
function displayMaterial() {
  const uniforms = {
    pictureA: { value: null }, pictureB: { value: null },
    landscape: { value: new THREE.Vector2() }, blend: { value: 0 }, screenGain: { value: 1 },
  };
  // A screen lies 0.02 mm above its glass. That is closer than a depth buffer can separate at
  // half a metre, so the glass won in blocks that changed every frame (black, with the studio's
  // reflections in it) wherever a screen was seen at an angle. The offset settles every pixel
  // in the screen's favour; the camera's near plane, fitted in draw(), does the rest.
  const material = new THREE.MeshStandardMaterial({
    color: 0, roughness: 0.18, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
  });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = 'varying vec2 displayUV;\n' + shader.vertexShader.replace(
      '#include <uv_vertex>', '#include <uv_vertex>\n displayUV = uv;');
    shader.fragmentShader = `
      uniform sampler2D pictureA, pictureB;
      uniform vec2 landscape;
      uniform float blend, screenGain;
      varying vec2 displayUV;
    ` + shader.fragmentShader.replace('#include <emissivemap_fragment>', `
      vec2 bookUV = vec2(displayUV.y, 1.0 - displayUV.x);
      // Both pictures are always sampled: no texture read sits inside a branch.
      vec3 lightA = texture2D(pictureA, mix(displayUV, bookUV, landscape.x)).rgb;
      vec3 lightB = texture2D(pictureB, mix(displayUV, bookUV, landscape.y)).rgb;
      totalEmissiveRadiance = mix(lightA, lightB, blend) * screenGain;
    `).replace('#include <opaque_fragment>', `
      outgoingLight = totalEmissiveRadiance + 0.28 * (outgoingLight - totalEmissiveRadiance);
      #include <opaque_fragment>
    `);
  };
  return { material, uniforms };
}

// Evaluate the distance from the floor to each oriented shell. The shadow
// stays tight at the hinge and grows softer under a lifted panel in one draw.
function contactShadow() {
  const uniforms = { lowerInverse: { value: new THREE.Matrix4() }, upperInverse: { value: new THREE.Matrix4() } };
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `varying vec3 floorPoint;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.);
        floorPoint = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `uniform mat4 lowerInverse, upperInverse;
      varying vec3 floorPoint;
      float distanceToShell(mat4 inverseShell, float side) {
        vec3 p = (inverseShell * vec4(floorPoint, 1.)).xyz - vec3(0., .002755, side * .041225);
        vec2 q = abs(p.xz) - vec2(.05885 - .009, .041225 - .009);
        float edge = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .009;
        return length(max(vec2(edge, abs(p.y) - .002755), 0.));
      }
      void main() {
        float d = min(distanceToShell(lowerInverse, 1.), distanceToShell(upperInverse, -1.));
        float alpha = .22 * exp(-d*d/.000018) + .14 * exp(-d*d/.00024);
        gl_FragColor = vec4(.025, .022, .03, alpha);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.36), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = -1;
  return mesh;
}

export async function createDuo(canvas, options = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  const decoder = new DRACOLoader().setDecoderPath(new URL('../vendor/three/examples/jsm/libs/draco/gltf/', import.meta.url).href);
  decoder.setWorkerLimit(1);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(31, 1, 0.001, 5);
  const rig = new THREE.Group();
  const materials = new Set(), geometries = new Set(), cleanup = new Set();
  const cover = displayMaterial(), inner = displayMaterial();
  materials.add(cover.material);
  materials.add(inner.material);
  const textures = new Map();
  let request = 0, disposed = false, environment, frame = 0;

  function dispose() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(frame);
    for (const stop of cleanup) stop();
    for (const material of materials) material.dispose();
    for (const geometry of geometries) geometry.dispose();
    for (const item of textures.values()) item.texture.dispose();
    textures.clear();
    environment?.dispose();
    decoder.dispose();
    renderer.dispose();
  }

  try {
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.94;
    renderer.setClearColor(0, 0);
    const gltf = await new GLTFLoader().setDRACOLoader(decoder).loadAsync(asset('iphone-duo.glb'));
    const nodes = new Map();
    gltf.scene.traverse(node => {
      if (node.userData.name) nodes.set(node.userData.name, node);
      if (node.geometry) geometries.add(node.geometry);
      if (node.material) materials.add(node.material);
    });
    const lower = nodes.get('Duo lower half'), upper = nodes.get('Duo upper half'), hinge = nodes.get('Duo hinge');
    nodes.get('Duo cover screen').material = cover.material;
    for (const name of ['Duo lower screen', 'Duo upper screen']) nodes.get(name).material = inner.material;
    rig.add(gltf.scene);
    scene.add(rig);

    const room = new RoomEnvironment(), pmrem = new THREE.PMREMGenerator(renderer);
    try { environment = pmrem.fromScene(room, 0.025); }
    finally { room.dispose(); pmrem.dispose(); }
    scene.environment = environment.texture;
    scene.environmentIntensity = 0.56;
    const key = new THREE.DirectionalLight(0xffefda, 1.70);
    key.position.set(-0.4, 0.65, 0.35);
    const rim = new THREE.DirectionalLight(0xd2e6ff, 0.90);
    rim.position.set(0.4, 0.24, -0.55);
    const shadow = contactShadow();
    materials.add(shadow.material);
    geometries.add(shadow.geometry);
    scene.add(key, rim, shadow);

    let progress = 0, width = 0, height = 0, pixelRatio = 0, onScreen = true, initialized = false;
    const view = { yaw: 0, pitch: 0, distance: 1, x: 0, y: 0 }, target = { ...view };
    const pointer = new THREE.Vector2();
    const picture = name => textures.get(name)?.texture;
    function show(display, first, second, blend, luminance) {
      const u = display.uniforms;
      if (blend === 1) { first = second; blend = 0; }
      u.pictureA.value = picture(first);
      u.pictureB.value = picture(second);
      u.landscape.value.set(Number(first === 'book' || first === 'open'), Number(second === 'book' || second === 'open'));
      u.blend.value = blend;
      u.screenGain.value = luminance;
    }
    function displayProgress() {
      show(cover, 'cover', 'cover', 0, 1 - smoothstep(progress, 0.16, 0.24));
      if (progress <= POSES.tabletop) {
        show(inner, 'book', 'tabletop', smoothstep(progress, 0.40, 0.54), smoothstep(progress, 0.035, 0.16));
      } else {
        show(inner, 'tabletop', 'open', smoothstep(progress, 0.77, 0.91), 1);
      }
    }

    function invalidate() {
      if (initialized && !disposed && !frame && width && height && onScreen && !document.hidden) {
        frame = requestAnimationFrame(draw);
      }
    }
    function setProgress(value) {
      if (!Number.isFinite(value)) return;
      const next = clamp(value, 0, 1);
      if (progress === next) return;
      progress = next;
      invalidate();
    }
    // Every picture is redrawn to power-of-two sides, so its mipmaps are exact halves on every GPU,
    // and a phone gets pictures at most 1024 on a side: it never shows more than that, and the four
    // together then take about 22 MB of graphics memory there instead of 60. A phone rounds a short
    // side up (720 becomes 1024) so text on the screens stays sharp; a computer rounds to nearest.
    const anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    const phone = matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) <= 820;
    const longest = phone ? 1024 : 2048;
    const powerOfTwo = n => 2 ** (phone ? Math.ceil(Math.log2(Math.max(1, n)) - 0.3) : Math.round(Math.log2(Math.max(1, n))));
    async function loadPicture(url) {
      const image = new Image();
      image.decoding = 'async';
      image.src = url;
      await image.decode();
      const scale = Math.min(1, longest / Math.max(image.naturalWidth, image.naturalHeight));
      const surface = document.createElement('canvas');
      surface.width = Math.min(longest, powerOfTwo(image.naturalWidth * scale));
      surface.height = Math.min(longest, powerOfTwo(image.naturalHeight * scale));
      const context = surface.getContext('2d');
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
      context.drawImage(image, 0, 0, surface.width, surface.height);
      const texture = new THREE.CanvasTexture(surface);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.flipY = false; // glTF UV origin is top left
      texture.anisotropy = anisotropy;
      texture.minFilter = THREE.LinearMipmapLinearFilter;
      texture.magFilter = THREE.LinearFilter;
      texture.generateMipmaps = true;
      return texture;
    }
    let desired = {};
    // Load replacements as a transaction. Rapid swaps can supersede an in-flight decode.
    async function setScreens(urls) {
      if (disposed) return;
      const version = ++request;
      const next = { ...desired, ...urls };
      desired = next;
      const staging = new Map();
      const loads = layouts.map(async name => {
        if (textures.get(name)?.url === next[name]) return;
        const texture = await loadPicture(next[name]);
        staging.set(name, { url: next[name], texture });
      });
      const results = await Promise.allSettled(loads);
      const failure = results.find(result => result.status === 'rejected');
      if (disposed || version !== request || failure) {
        for (const item of staging.values()) item.texture.dispose();
        if (disposed || version !== request) return;
        desired = Object.fromEntries([...textures].map(([key, item]) => [key, item.url]));
        throw failure.reason;
      }
      // Build mipmaps before committing so the first scroll across a hand-over
      // is free of uploads. A failed upload preserves the current pictures.
      try {
        for (const item of staging.values()) renderer.initTexture(item.texture);
      } catch (error) {
        for (const item of staging.values()) item.texture.dispose();
        desired = Object.fromEntries([...textures].map(([key, item]) => [key, item.url]));
        throw error;
      }
      for (const [name, item] of staging) {
        textures.get(name)?.texture.dispose();
        textures.set(name, item);
      }
      if (staging.size) {
        displayProgress();
        invalidate();
      }
    }
    function setView(changes = {}) {
      let changed = false;
      for (const name of Object.keys(view)) {
        const value = changes[name];
        if (!Number.isFinite(value)) continue;
        const next = name === 'distance' ? clamp(value, 0.25, 5) : value;
        if (target[name] !== next) {
          target[name] = next;
          changed = true;
        }
      }
      if (changed) invalidate();
    }
    function attachPointer(element = canvas) {
      function move(event) {
        if (event.pointerType === 'touch' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        pointer.set(0.045 * clamp(2 * (event.clientX - rect.left) / rect.width - 1, -1, 1),
          0.025 * clamp(1 - 2 * (event.clientY - rect.top) / rect.height, -1, 1));
        invalidate();
      }
      function leave() { pointer.set(0, 0); invalidate(); }
      function detach() {
        element.removeEventListener('pointermove', move);
        element.removeEventListener('pointerleave', leave);
        element.removeEventListener('pointercancel', leave);
        cleanup.delete(detach);
        leave();
      }
      if (!disposed) {
        element.addEventListener('pointermove', move, { passive: true });
        element.addEventListener('pointerleave', leave);
        element.addEventListener('pointercancel', leave);
        cleanup.add(detach);
      }
      return detach;
    }
    function resize() {
      if (disposed) return;
      const w = canvas.clientWidth, h = canvas.clientHeight;
      const mobile = matchMedia('(pointer: coarse)').matches || window.innerWidth <= 767;
      const dpr = Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2);
      if (width === w && height === h && pixelRatio === dpr) return;
      width = w; height = h; pixelRatio = dpr;
      if (!width || !height) return;
      renderer.setDrawingBufferSize(w, h, dpr);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      invalidate();
    }

    // Only the two rigid shells are needed for ground contact and framing.
    const corners = [];
    for (const part of [lower, upper]) {
      part.geometry.computeBoundingBox();
      const { min, max } = part.geometry.boundingBox;
      for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) {
        corners.push({ part, local: new THREE.Vector3(x, y, z), world: new THREE.Vector3() });
      }
    }
    const bounds = new THREE.Box3(), center = new THREE.Vector3(), ray = new THREE.Vector3();
    const screenSpace = new THREE.Vector3(), inverseCamera = new THREE.Quaternion();
    const origin = new THREE.Vector3();
    let lastTime = 0;
    function draw(now) {
      frame = 0;
      if (disposed || !width || !height) return;
      const follow = 1 - Math.exp(-Math.min((now - lastTime) / 1000, 0.05) * 14);
      lastTime = now;
      let moving = false;
      for (const name of Object.keys(view)) {
        let goal = target[name];
        if (name === 'yaw') goal += pointer.x;
        if (name === 'pitch') goal += pointer.y;
        if (Math.abs(goal - view[name]) < 0.00008) view[name] = goal;
        else { view[name] = lerp(view[name], goal, follow); moving = true; }
      }
      const i = progress <= POSES.book ? 0 : progress <= POSES.tabletop ? 1 : 2;
      const a = poses[i], b = poses[i + 1], t = smoothstep(progress, a.at, b.at);
      rig.quaternion.slerpQuaternions(a.orientation, b.orientation, t);
      hinge.rotation.x = lerp(a.fold, b.fold, t);
      rig.updateMatrixWorld(true);
      bounds.makeEmpty();
      for (const point of corners) {
        point.world.copy(point.local).applyMatrix4(point.part.matrixWorld);
        bounds.expandByPoint(point.world);
      }
      bounds.getCenter(center);
      shadow.position.set(center.x, bounds.min.y - 0.00010, center.z);
      shadow.material.uniforms.lowerInverse.value.copy(lower.matrixWorld).invert();
      shadow.material.uniforms.upperInverse.value.copy(upper.matrixWorld).invert();
      const pitch = clamp(lerp(a.elevation, b.elevation, t) + view.pitch, -1.48, 1.55);
      ray.set(Math.sin(view.yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(view.yaw) * Math.cos(pitch));
      camera.position.copy(ray);
      camera.lookAt(origin);
      inverseCamera.copy(camera.quaternion).invert();
      const tangent = Math.tan(degToRad(camera.fov / 2));
      let arm = 0;
      for (const point of corners) {
        screenSpace.copy(point.world).sub(center).applyQuaternion(inverseCamera);
        const halfHeight = Math.max(Math.abs(screenSpace.x) / camera.aspect, Math.abs(screenSpace.y));
        arm = Math.max(arm, screenSpace.z + halfHeight / (tangent * 0.82));
      }
      arm *= view.distance;
      // Depth precision is spent near the near plane: fit both planes around the device.
      const near = Math.max(0.01, (arm - 0.22) * 0.6), far = arm + 0.6;
      if (Math.abs(camera.near - near) > 1e-4 || camera.far !== far) {
        camera.near = near; camera.far = far;
        camera.updateProjectionMatrix();
      }
      camera.position.copy(center).addScaledVector(ray, arm);
      camera.translateX(-2 * view.x * arm * tangent * camera.aspect);
      camera.translateY(-2 * view.y * arm * tangent);
      displayProgress();
      renderer.render(scene, camera);
      if (moving) invalidate();
    }

    const supplied = options.screens ?? {};
    let defaults = {};
    if (layouts.some(name => !supplied[name])) {
      const response = await fetch(asset('iphone-duo-screens.json'));
      if (!response.ok) throw new Error('Duo captures HTTP ' + response.status);
      defaults = await response.json();
    }
    await setScreens({ ...defaults, ...supplied });
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    const visibility = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      if (onScreen) invalidate();
    });
    visibility.observe(canvas);
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', invalidate);
    canvas.addEventListener('webglcontextrestored', invalidate);
    cleanup.add(() => {
      observer.disconnect();
      visibility.disconnect();
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', invalidate);
      canvas.removeEventListener('webglcontextrestored', invalidate);
    });
    resize();
    initialized = true;
    draw(performance.now());
    const controller = { setProgress, setScreens, setView, attachPointer, resize, dispose };
    controller.ready = Promise.resolve(controller);
    return controller;
  } catch (error) {
    dispose();
    throw error;
  }
}
