import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// KeyboardTheme.swift. Paint pairs are [plastic, ink], both in sRGB.
function finish(aluminum, plate, character, modifier, enter, space, lamps, gloss) {
  return { aluminum, plate, character, modifier, enter, space: space ?? character, lamps, gloss };
}

export const FINISHES = {
  original: finish(0xc1c6c1, 0x383e3b, [0xe6e4d9, 0x29302f], [0x555c5b, 0xf4f3e9], [0x567d73, 0xffffff], null, [], 0.10),
  carbon: finish(0x353639, 0x191a1c, [0x414246, 0xf2f0e9], [0x313236, 0xe5e3de], [0x55565b, 0xffffff], null, [0xffae58, 0xffd49a], 0.10),
  midnight: finish(0x26313e, 0x111720, [0x35465e, 0xf4f5f2], [0x253042, 0xd9e3ed], [0xad4b42, 0xffffff], null, [0x3f86ff, 0x6fd0ff], 0.10),
  coast: finish(0xa9b7c1, 0x515d6a, [0xe6ebea, 0x303b42], [0xa5b2c4, 0x232d39], [0x80baa7, 0x183e35], [0xefc668, 0x514016], [], 0.22),
  arcade: finish(0xd2be94, 0x513c39, [0xf0e3c6, 0x513335], [0x804346, 0xfff3db], [0x9d353d, 0xfff6df], null, [], 0.45),
  matcha: finish(0xa8b699, 0x4a5846, [0xe9ead4, 0x313e30], [0x9fb79a, 0x203526], [0x405f4d, 0xf3f0da], [0xccd6b7, 0x263c2d], [], 0.10),
  kiln: finish(0xafa99e, 0x585651, [0xe3e0d9, 0x302e2a], [0xa9a59e, 0x24231f], [0xd76b2b, 0x271408], null, [], 0.60),
  pulse: finish(0x3d3556, 0x19182a, [0x3e4169, 0xeae9ff], [0x665187, 0xffeafa], [0x78cfd5, 0x142e39], [0x494168, 0xeceafb], [0x36dcff, 0x7d6bff, 0xff4fc4], 0.45),
  foundry: finish(0x534a43, 0x211e1b, [0x443c36, 0xf0e4d5], [0x302d2a, 0xe6d7c6], [0xbb8968, 0x271d19], null, [0xff7a36, 0xffc060], 0.10),
  overprint: finish(0x614030, 0x391e17, [0xffc478, 0x3c241a], [0xfa6327, 0x321e16], [0x4036c7, 0xfff7e5], [0xffab1c, 0x372116], [], 0.22),
  relay: finish(0x89a1aa, 0x36424a, [0xeeece0, 0x282d30], [0x47765c, 0xf8fcf0], [0x366b58, 0xf7fff3], [0x519ac2, 0x102c42], [], 0.30),
  cassette: finish(0x927856, 0x37302a, [0xe4d1a9, 0x342b21], [0x554338, 0xf7dfbb], [0xbd472c, 0xfff8e6], [0x38332e, 0xf7dfbb], [0xff6a3a, 0xffb93f], 0.30),
  iris: finish(0x9288a4, 0x41374d, [0xece8ef, 0x2e2738], [0x75608b, 0xfff4ff], [0x7950a1, 0xfff3ff], [0xa780c7, 0x281c36], [0xa77bff, 0xff86cf], 0.30),
  boreal: finish(0x6b7993, 0x292d47, [0x494e79, 0xfffaff], [0xd9b4c8, 0x3c2d45], [0xa9d9c3, 0x1c3c37], [0x57547e, 0xf7f2ff], [0x57f0a8, 0x4fd4ff, 0xa884ff], 0.22),
  basalt: finish(0x28292b, 0x18191b, [0x333538, 0xf0f0eb], [0x222426, 0xf2f0e9], [0x404346, 0xf8f6ef], [0x2b2d30, 0xdfe2df], [0xff9d2e, 0xff5a2c], 0),
  porcelain: finish(0xc5c6c0, 0xa7a9a4, [0xf5f4ee, 0x262b2d], [0xe4e5df, 0x333a39], [0xd8e0df, 0x263838], [0xf7f6ef, 0x444b47], [], 0.95),
  rally: finish(0x8976b4, 0x534084, [0xeeeae1, 0x282536], [0x4b4d82, 0xfaf7ff], [0x57a58c, 0x102d26], [0xf1eee2, 0x382e51], [], 0.60),
  paddock: finish(0x637668, 0x233d34, [0xedeae1, 0x2b342e], [0x215948, 0xf5f5e6], [0x1d6050, 0xf2f7e6], [0xf3cd3e, 0x3e3516], [], 0.30),
  duplex: finish(0x888888, 0x414246, [0xe8e6de, 0x2a2b2e], [0x525257, 0xfff9ed], [0xe79f75, 0x302622], [0xbbbab5, 0x303035], [], 0.22),
};

const accents = {
  relay: ['g', [0xc73e2f, 0xfff8ed]], cassette: ['er', [0x38332e, 0xffe9be]],
  iris: ['wasd', [0x403151, 0xfff5ff]], rally: ['wasd', [0xf3c33c, 0x392918]],
  duplex: ['yuiophjklbnm', [0x303136, 0xfffdf5]],
};
const borealColumns = ['qaz', 'wsx', 'edc', 'rfv', 'tgb', 'yhn', 'ujm', 'ik', 'ol', 'p'];
const borealFills = [0x33345c, 0x3d406d, 0x484b79, 0x505780, 0x606a90, 0x98a2bd, 0xa5b3c6, 0xb2c1cf, 0xc2d0d7, 0xcddcd9];
const roleMap = { mod: 'modifier', enter: 'enter', accent: 'enter', space: 'space' };
function paint(name, key) {
  const letter = key.legend.toLowerCase();
  if (letter.length === 1) {
    if (name === 'boreal') {
      const i = borealColumns.findIndex(column => column.includes(letter));
      if (i >= 0) return [borealFills[i], i < 5 ? 0xfffaff : 0x172638];
    }
    if (accents[name]?.[0].includes(letter)) return accents[name][1];
  }
  return FINISHES[name][roleMap[key.role] ?? 'character'];
}

const asset = file => new URL('../media/3d/' + file, import.meta.url).href;
const clamp = THREE.MathUtils.clamp;
const unit = value => clamp(value, 0, 1);
const smooth = t => t * t * (3 - 2 * t);
const mix = THREE.MathUtils.lerp;

// The final fifth of each drop is the bench's slight compression and rebound.
function drop(t, height, compression) {
  t = unit(t);
  if (t < 0.8) return mix(height, -compression, smooth(t / 0.8));
  return -compression * (1 - smooth((t - 0.8) * 5));
}

function keyCodes(keys) {
  const aliases = { Esc: 'Escape', Back: 'Backspace', Caps: 'CapsLock', Return: 'Enter',
    Del: 'Delete', PgUp: 'PageUp', PgDn: 'PageDown', '↑': 'ArrowUp', '←': 'ArrowLeft',
    '↓': 'ArrowDown', '→': 'ArrowRight', '-': 'Minus', '=': 'Equal', '[': 'BracketLeft',
    ']': 'BracketRight', '\\': 'Backslash', ';': 'Semicolon', "'": 'Quote', ',': 'Comma',
    '.': 'Period', '/': 'Slash', '': 'Space', Opt: 'AltLeft' };
  const sides = { Cmd: 'Meta', Shift: 'Shift', Ctrl: 'Control' };
  const codes = new Map();
  for (const { legend, index } of keys) {
    let code = aliases[legend] ?? legend;
    if (/^[A-Z]$/.test(legend)) code = 'Key' + legend;
    if (/^\d$/.test(legend)) code = 'Digit' + legend;
    if (sides[legend]) {
      const left = sides[legend] + 'Left';
      code = codes.has(left) ? sides[legend] + 'Right' : left;
    }
    codes.set(code, index);
  }
  return codes;
}

// Signed distance to the footprint, with a tight contact lobe and broad penumbra.
// Transparent outside the shadow so the page's background shows through.
function contactShadow() {
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `varying vec2 point;
      void main(){point=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 point;
      void main(){
        vec2 p=abs(point-vec2(.0015,-.002))-vec2(.149,.044);
        float d=max(length(max(p,0.))+min(max(p.x,p.y),0.)-.008,0.);
        float a=.23*exp(-d*d/.000025)+.15*exp(-d*d/.00032);
        gl_FragColor=vec4(.030,.024,.021,a);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.24), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = -0.0004;
  mesh.renderOrder = -1;
  return mesh;
}

// One mesh for the film's projected glyphs. One optional additive draw for
// their local bloom, preblurred from those very outlines instead of a screen pass.
function makePrint(keys, count, uniforms) {
  const glyphs = [], halos = [];
  const atlas = document.createElement('canvas');
  const cols = Math.ceil(Math.sqrt(count)), cell = 64, span = 0.016;
  atlas.width = atlas.height = cell * cols;
  const ctx = atlas.getContext('2d');
  ctx.fillStyle = '#fff';

  function tag(g, key) {
    const n = g.attributes.position.count;
    g.setAttribute('keyId', new THREE.BufferAttribute(new Float32Array(n).fill(key.index), 1));
  }
  for (const key of keys) {
    if (!key.legendMesh) continue;
    const legend = key.legendMesh;
    const g = legend.geometry.clone().applyMatrix4(legend.matrix);
    for (const name of Object.keys(g.attributes)) if (name !== 'position') g.deleteAttribute(name);
    tag(g, key);
    glyphs.push(g);
    const attr = g.attributes.position, ids = g.index;
    const col = key.index % cols, row = Math.floor(key.index / cols);
    const cx = (col + 0.5) * cell, cy = (row + 0.5) * cell;
    ctx.beginPath();
    for (let j = 0; j < ids.count; j += 3) {
      for (let k = 0; k < 3; k++) {
        const i = ids.getX(j + k);
        const x = cx + attr.getX(i) * cell / span, y = cy + attr.getZ(i) * cell / span;
        if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
    }
    ctx.fill();
    g.computeBoundingBox();
    const plane = new THREE.PlaneGeometry(span, span).rotateX(-Math.PI / 2);
    plane.translate(0, g.boundingBox.max.y + 0.00012, 0);
    const uv = plane.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (col + uv.getX(i)) / cols, 1 - (row + 1 - uv.getY(i)) / cols);
    plane.deleteAttribute('normal');
    tag(plane, key);
    halos.push(plane);
  }
  const blurred = document.createElement('canvas');
  blurred.width = blurred.height = atlas.width;
  const brush = blurred.getContext('2d');
  // Draw only the blurred shadow into the atlas, including on Safari.
  brush.shadowOffsetX = atlas.width;
  brush.shadowBlur = 6;
  brush.shadowColor = '#fff';
  brush.drawImage(atlas, -atlas.width, 0);
  const texture = new THREE.CanvasTexture(blurred);
  const vertex = `attribute float keyId;
    uniform vec4 pose[${count}];
    uniform vec3 ink[${count}], lightInk[${count}];
    varying vec3 pigment, emission;
    varying vec2 texCoord;
    void main(){
      int i=int(keyId+.5); vec4 p=pose[i];
      float c=cos(p.w), s=sin(p.w);
      vec3 v=vec3(position.x,c*position.y-s*position.z,s*position.y+c*position.z);
      pigment=ink[i]; emission=lightInk[i]; texCoord=uv;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(v+p.xyz,1.);
    }`;
  function batch(list, halo) {
    const geometry = mergeGeometries(list);
    for (const g of list) g.dispose();
    const material = new THREE.ShaderMaterial({
      uniforms: { ...uniforms, atlas: { value: texture } }, vertexShader: vertex,
      fragmentShader: `uniform sampler2D atlas; varying vec2 texCoord; varying vec3 pigment, emission;
        void main(){
          ${halo ? 'gl_FragColor=vec4(emission*.42,texture2D(atlas,texCoord).a);' :
            'gl_FragColor=vec4(pigment*.85+emission,1.);'}
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent: halo, depthWrite: !halo, blending: halo ? THREE.AdditiveBlending : THREE.NormalBlending,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    return mesh;
  }
  return { ink: batch(glyphs, false), bloom: batch(halos, true), texture };
}

// Awaiting createBoard resolves when the decoded board is ready to display.
// yaw/pitch are radians. Distance is a multiplier of the fitted camera arm;
// x/y place the board in fractions of the viewport (right/up). Durations are seconds.
export async function createBoard(canvas, options = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(31, 1, 0.005, 5);
  const decoder = new DRACOLoader().setDecoderPath(new URL('../vendor/three/examples/jsm/libs/draco/gltf/', import.meta.url).href);
  decoder.setWorkerLimit(2);
  const geometries = new Set(), materials = new Set(), cleanup = new Set();
  let frame = 0, disposed = false, environment, atlasTexture;
  function track(object) {
    if (object.geometry) geometries.add(object.geometry);
    if (object.material) materials.add(object.material);
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(frame);
    for (const stop of cleanup) stop();
    for (const mat of materials) mat.dispose();
    for (const geo of geometries) geo.dispose();
    atlasTexture?.dispose();
    environment?.dispose();
    renderer.dispose();
  }

  try {
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.94;
    renderer.setClearColor(0, 0);
    const loader = new GLTFLoader().setDRACOLoader(decoder);
    const [model, manifest] = await Promise.all([
      loader.loadAsync(asset('carriage-board.glb')).finally(() => decoder.dispose()),
      fetch(asset('carriage-board.json')).then(response => {
        if (!response.ok) throw new Error('Carriage manifest: HTTP ' + response.status);
        return response.json();
      }),
    ]);
    const source = model.scene;
    const nodes = new Map();
    source.updateMatrixWorld(true);
    source.traverse(node => {
      track(node);
      if (node.userData.name) nodes.set(node.userData.name, node);
    });
    const count = manifest.keys.length;
    const keys = manifest.keys.map(key => {
      const tag = String(key.index).padStart(2, '0');
      const cap = nodes.get('Cap ' + tag);
      return { ...key, cap, seat: cap.position, switchSeat: nodes.get('Switch ' + tag).position,
        legendMesh: nodes.get('Legend ' + tag), slot: 0, held: false, depth: 0, speed: 0,
        fill: new THREE.Color(), fromFill: new THREE.Color(), toFill: new THREE.Color(),
        ink: new THREE.Color(), fromInk: new THREE.Color(), toInk: new THREE.Color(),
        lamp: new THREE.Color(), fromLamp: new THREE.Color(), toLamp: new THREE.Color(),
        pulse: -Infinity, wave: -Infinity };
    });
    const root = new THREE.Group();
    scene.add(root);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    try { environment = pmrem.fromScene(room, 0.025); }
    finally { room.dispose(); pmrem.dispose(); }
    scene.environment = environment.texture;
    scene.environmentIntensity = 0.56;
    const keyLight = new THREE.DirectionalLight(0xffefda, 1.70);
    keyLight.position.set(-0.4, 0.65, 0.35);
    const rim = new THREE.DirectionalLight(0xd2e6ff, 0.90);
    rim.position.set(0.4, 0.24, -0.55);
    scene.add(keyLight, rim);

    const shell = nodes.get('Case'), plate = nodes.get('Plate'), pcb = nodes.get('PCB'), cable = nodes.get('Cable');
    const plateY = plate.position.y, pcbY = pcb.position.y, cableZ = cable.position.z;
    root.add(shell, plate, pcb, cable);
    const feet = [];
    for (const [name, part] of nodes) if (name.startsWith('Foot')) feet.push(part.geometry.clone().applyMatrix4(part.matrixWorld));
    root.add(new THREE.Mesh(mergeGeometries(feet), nodes.get('Foot').material));
    for (const geometry of feet) geometry.dispose();
    scene.add(contactShadow());

    const dummy = new THREE.Object3D();
    const capMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.64, metalness: 0 });
    // The grazing highlight picks up the fine surface tooth at macro distances.
    // Screen derivatives fade the grain before it would alias on a small canvas.
    function addGrain(material, strength, keycap = false) {
      material.onBeforeCompile = shader => {
        shader.vertexShader = 'varying vec3 grainPosition;\n' + shader.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\ngrainPosition = position;');
        shader.fragmentShader = 'varying vec3 grainPosition;\n' + shader.fragmentShader.replace('#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          vec3 p=grainPosition*3000.; float footprint=length(fwidth(p));
          float noise=fract(sin(dot(floor(p),vec3(12.9898,78.233,37.719)))*43758.5453);
          roughnessFactor+=(noise-.5)*${strength.toFixed(3)}*(1.-smoothstep(.3,1.4,footprint));`);
        if (keycap) {
          shader.fragmentShader = shader.fragmentShader.replace('#include <aomap_fragment>',
            `#include <aomap_fragment>
            float cavity=mix(.63,1.,smoothstep(.0005,.008,grainPosition.y));
            reflectedLight.indirectDiffuse*=cavity;
            reflectedLight.indirectSpecular*=cavity;`);
        }
      };
      material.customProgramCacheKey = () => 'carriage-grain-' + strength;
    }
    addGrain(capMaterial, 0.10, true);
    addGrain(shell.material, 0.13);
    const capBatches = new Map();
    function instances(geometry, material, n) {
      const mesh = new THREE.InstancedMesh(geometry, material, n);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      root.add(mesh);
      cleanup.add(() => mesh.dispose());
      return mesh;
    }
    for (const key of keys) {
      if (!capBatches.has(key.units)) {
        const n = keys.filter(other => other.units === key.units).length;
        capBatches.set(key.units, { mesh: instances(key.cap.geometry, capMaterial, n), next: 0 });
      }
      const batch = capBatches.get(key.units);
      key.batch = batch.mesh;
      key.slot = batch.next++;
    }
    const switches = [];
    const occlusion = new THREE.Color();
    for (const part of nodes.get('Switch 00').children) {
      switches.push({ mesh: instances(part.geometry, part.material, count), stem: part.material.name === 'Switch stem' });
    }

    const pose = new Float32Array(count * 4), ink = new Float32Array(count * 3), lightInk = new Float32Array(count * 3);
    const print = makePrint(keys, count, { pose: { value: pose }, ink: { value: ink }, lightInk: { value: lightInk } });
    atlasTexture = print.texture;
    root.add(print.ink, print.bloom);
    scene.traverse(track);
    const ordered = keys.slice().sort((a, b) => a.row - b.row || a.x - b.x);
    ordered.forEach((key, i) => { key.rank = i / (count - 1); });
    const minX = Math.min(...keys.map(key => key.x)), maxX = Math.max(...keys.map(key => key.x));

    let assembly = unit(options.assembly ?? 1), shapeDirty = true, lightDirty = true;
    const bounds = canvas.getBoundingClientRect();
    let onScreen = bounds.bottom > 0 && bounds.right > 0 && bounds.top < window.innerHeight && bounds.left < window.innerWidth;
    let lastTime = 0, width = 0, height = 0, ratio = 0;
    const reduced = options.reducedMotion ?? matchMedia('(prefers-reduced-motion: reduce)').matches;
    const phone = matchMedia('(pointer: coarse)').matches || /iPhone|Android.*Mobile/i.test(navigator.userAgent);
    const pixelLimit = phone ? 1.5 : 2;
    const goal = { yaw: -0.23, pitch: 0.84, distance: 1, x: 0, y: 0 };
    for (const prop in goal) if (Number.isFinite(options.view?.[prop])) goal[prop] = options.view[prop];
    const view = { ...goal }, centre = new THREE.Vector3();
    let parallaxX = 0, parallaxY = 0;
    const floatEnabled = options.idle !== false && !reduced;
    let floatStart = performance.now();
    let finishName, finishStart = 0, finishDuration = 0, roughFrom = 0, roughTo = 0;
    let level = 0, mode = 'static', override = null;
    const contrast = new THREE.Color();
    const fromCase = new THREE.Color(), toCase = new THREE.Color(), fromPlate = new THREE.Color(), toPlate = new THREE.Color();
    function invalidate() {
      if (!disposed && !frame && onScreen && !document.hidden && width && height) frame = requestAnimationFrame(draw);
    }
    function updateLampTarget(key) {
      const stops = FINISHES[finishName].lamps;
      if (override != null) key.toLamp.set(override);
      else if (stops.length === 0) key.toLamp.setRGB(0, 0, 0);
      else {
        const f = (key.x - minX) / (maxX - minX) * (stops.length - 1);
        const i = Math.floor(f);
        key.toLamp.setHex(stops[i]).lerp(contrast.setHex(stops[Math.min(i + 1, stops.length - 1)]), f - i);
      }
    }
    function sampleFinish(t) {
      shell.material.color.lerpColors(fromCase, toCase, t);
      plate.material.color.lerpColors(fromPlate, toPlate, t);
      capMaterial.roughness = mix(roughFrom, roughTo, t);
      for (const key of keys) {
        key.fill.lerpColors(key.fromFill, key.toFill, t);
        key.ink.lerpColors(key.fromInk, key.toInk, t).toArray(ink, key.index * 3);
        key.lamp.lerpColors(key.fromLamp, key.toLamp, t);
        key.batch.setColorAt(key.slot, key.fill);
      }
      for (const batch of capBatches.values()) batch.mesh.instanceColor.needsUpdate = true;
      lightDirty = true;
    }
    function setFinish(name, { duration = 0.42 } = {}) {
      if (!Object.hasOwn(FINISHES, name)) throw new RangeError('Unknown Carriage finish: ' + name);
      finishName = name;
      const palette = FINISHES[name];
      fromCase.copy(shell.material.color); toCase.setHex(palette.aluminum);
      fromPlate.copy(plate.material.color); toPlate.setHex(palette.plate);
      roughFrom = capMaterial.roughness; roughTo = mix(0.67, 0.26, palette.gloss);
      for (const key of keys) {
        const [fill, inkColour] = paint(name, key);
        key.fromFill.copy(key.fill); key.toFill.setHex(fill);
        key.fromInk.copy(key.ink); key.toInk.setHex(inkColour);
        key.fromLamp.copy(key.lamp); updateLampTarget(key);
      }
      finishStart = performance.now();
      finishDuration = reduced ? 0 : Math.max(0, duration * 1000);
      if (!finishDuration) sampleFinish(1);
      invalidate();
    }
    function setAssembly(t) {
      if (!Number.isFinite(t) || assembly === unit(t)) return;
      assembly = unit(t);
      shapeDirty = true;
      invalidate();
    }
    function setLamps(value, settings = {}) {
      level = unit(value);
      mode = settings.mode ?? mode;
      if ('colour' in settings) override = settings.colour;
      for (const key of keys) {
        updateLampTarget(key);
        if (!finishDuration) key.lamp.copy(key.toLamp);
      }
      lightDirty = true;
      invalidate();
    }

    const byCode = keyCodes(keys), byLegend = new Map();
    for (const key of keys) if (!byLegend.has(key.legend.toLowerCase())) byLegend.set(key.legend.toLowerCase(), key.index);
    byLegend.set('space', byLegend.get(''));
    function resolveKey(id) {
      return typeof id === 'number' ? id : byCode.get(id) ?? byLegend.get(String(id).toLowerCase());
    }
    function press(id) {
      const key = keys[resolveKey(id)];
      if (!key || key.held) return;
      key.held = true;
      key.pulse = performance.now();
      if (level && mode === 'ripple') {
        for (const other of keys) {
          const arrival = key.pulse + Math.hypot(other.x - key.x, other.y - key.y) / 1.905 * 35;
          // A new wave can cross the last one while it is still bright.
          other.previousWave = other.wave;
          other.wave = arrival;
        }
      }
      shapeDirty = lightDirty = true;
      invalidate();
    }
    function release(id) {
      if (id === undefined) {
        for (const key of keys) key.held = false;
      } else {
        const key = keys[resolveKey(id)];
        if (key) key.held = false;
      }
      shapeDirty = lightDirty = true;
      invalidate();
    }
    function attachKeyboard(target = window) {
      const down = event => {
        if (event.repeat || event.isComposing) return;
        const i = byCode.get(event.code);
        if (i !== undefined) press(i);
      };
      const up = event => {
        const i = byCode.get(event.code);
        if (i !== undefined) release(i);
      };
      const blur = () => release();
      target.addEventListener('keydown', down);
      target.addEventListener('keyup', up);
      target.addEventListener('blur', blur);
      function detach() {
        target.removeEventListener('keydown', down);
        target.removeEventListener('keyup', up);
        target.removeEventListener('blur', blur);
        blur(); cleanup.delete(detach);
      }
      cleanup.add(detach);
      return detach;
    }
    function setView(values, { immediate = false } = {}) {
      let changed = false;
      for (const prop in goal) {
        let value = values[prop];
        if (!Number.isFinite(value)) continue;
        if (prop === 'pitch') value = clamp(value, -1.48, 1.56);
        if (prop === 'distance') value = clamp(value, 0.15, 5);
        if (goal[prop] !== value || (immediate && view[prop] !== value)) {
          goal[prop] = value;
          if (immediate) view[prop] = value;
          changed = true;
        }
      }
      if (!changed) return;
      floatStart = performance.now();
      invalidate();
    }
    function attachPointer(target = canvas) {
      function move(event) {
        if (event.pointerType === 'touch' || reduced) return;
        const r = canvas.getBoundingClientRect();
        parallaxX = clamp((event.clientX - r.left) / r.width * 2 - 1, -1, 1) * 0.048;
        parallaxY = clamp(1 - (event.clientY - r.top) / r.height * 2, -1, 1) * 0.024;
        invalidate();
      }
      function leave() { parallaxX = parallaxY = 0; invalidate(); }
      target.addEventListener('pointermove', move, { passive: true });
      target.addEventListener('pointerleave', leave);
      function detach() {
        target.removeEventListener('pointermove', move);
        target.removeEventListener('pointerleave', leave);
        leave(); cleanup.delete(detach);
      }
      cleanup.add(detach);
      return detach;
    }
    function resize() {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, pixelLimit);
      if (w === width && h === height && dpr === ratio) return;
      width = w; height = h; ratio = dpr;
      if (!w || !h) return;
      renderer.setDrawingBufferSize(w, h, dpr);
      camera.aspect = w / h;
      // Preserve a minimum horizontal field in portrait and during split view.
      camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.max(Math.tan(0.245), 0.49 / camera.aspect)));
      camera.updateProjectionMatrix();
      invalidate();
    }

    function positionParts() {
      plate.position.y = plateY + drop(assembly / 0.19, 0.030, 0.0006);
      pcb.position.y = pcbY + drop(assembly / 0.15, 0.015, 0.0003);
      cable.position.z = cableZ - drop((assembly - 0.88) / 0.12, 0.0533, 0.0015);
      for (const key of keys) {
        const s = unit((assembly - 0.12 - key.rank * 0.31) / 0.12);
        const c = unit((assembly - 0.44 - key.rank * 0.36) / 0.15);
        const loose = 1 - smooth(c);
        const stroke = key.depth * 0.0035;
        // Ambient occlusion under a seated cap. Each switch recovers the
        // studio light as soon as its cap clears the housing.
        occlusion.setScalar(mix(0.25, 1, unit(drop(c, 0.116, 0.0026) / 0.018)));
        const seat = key.switchSeat;
        dummy.rotation.set(0, 0, 0);
        dummy.position.set(seat.x * (1 + 0.027 * (1 - smooth(s))), seat.y + drop(s, 0.069, 0.0011), seat.z);
        for (const batch of switches) {
          const y = dummy.position.y;
          if (batch.stem) dummy.position.y -= stroke;
          dummy.updateMatrix();
          batch.mesh.setMatrixAt(key.index, dummy.matrix);
          batch.mesh.setColorAt(key.index, occlusion);
          dummy.position.y = y;
        }
        dummy.position.set(key.seat.x * (1 + 0.061 * loose),
          key.seat.y + drop(c, 0.116 + key.row * 0.001, 0.0026) - stroke, key.seat.z * (1 + 0.09 * loose));
        dummy.rotation.x = (0.075 + (key.index % 5) * 0.012) * loose;
        dummy.updateMatrix();
        key.batch.setMatrixAt(key.slot, dummy.matrix);
        const offset = key.index * 4;
        dummy.position.toArray(pose, offset);
        pose[offset + 3] = dummy.rotation.x;
      }
      for (const batch of switches) {
        batch.mesh.instanceMatrix.needsUpdate = true;
        batch.mesh.instanceColor.needsUpdate = true;
      }
      for (const batch of capBatches.values()) batch.mesh.instanceMatrix.needsUpdate = true;
      shapeDirty = false;
    }
    function waveAt(age) {
      if (age < 0 || age >= 350) return 0;
      return Math.sin(Math.PI * Math.min(1, age / 70) / 2) * (1 - smooth(unit((age - 70) / 280)));
    }
    function lightsAt(now) {
      let active = false, luminous = false;
      for (const key of keys) {
        let gain = 1;
        if (mode === 'reactive') {
          const age = now - key.pulse;
          gain = Math.max(key.held ? 0.7 : 0, 1 - smooth(unit(age / 360)));
          active ||= age < 360;
        } else if (mode === 'ripple') {
          const age = now - key.wave;
          gain = Math.max(waveAt(age), waveAt(now - (key.previousWave ?? -Infinity)));
          active ||= age < 350;
        }
        gain *= level * 2.3;
        const o = key.index * 3;
        lightInk[o] = key.lamp.r * gain;
        lightInk[o + 1] = key.lamp.g * gain;
        lightInk[o + 2] = key.lamp.b * gain;
        luminous ||= gain > 0.001 && key.lamp.r + key.lamp.g + key.lamp.b > 0;
      }
      print.bloom.visible = luminous;
      lightDirty = level > 0 && active;
    }

    function draw(now) {
      frame = 0;
      if (disposed || !onScreen || document.hidden || !width || !height) return;
      const dt = Math.min((now - lastTime) / 1000 || 1 / 60, 0.035);
      lastTime = now;
      if (finishDuration) {
        const t = unit((now - finishStart) / finishDuration);
        sampleFinish(smooth(t));
        if (t === 1) finishDuration = 0;
      }
      let pressing = false;
      for (const key of keys) {
        // Hold a very short stroke through its attack even for a fast keyup.
        const down = key.held || now - key.pulse < 48;
        const target = down ? 1 : 0;
        if (key.depth === target && key.speed === 0) continue;
        // Closed-form damped spring, stable at both 30 and 120 Hz.
        const w = down ? 46 : 33, a = down ? 44 : 22;
        const b = Math.sqrt(w * w - a * a), e = Math.exp(-a * dt);
        const c = Math.cos(b * dt), s = Math.sin(b * dt);
        const delta = key.depth - target, v = key.speed;
        key.depth = target + e * (delta * c + (v + a * delta) / b * s);
        key.speed = e * (v * c - (a * v + w * w * delta) / b * s);
        if (Math.abs(key.depth - target) < 0.0005 && Math.abs(key.speed) < 0.02) {
          key.depth = target; key.speed = 0;
        } else pressing = true;
        shapeDirty = true;
      }
      if (shapeDirty) positionParts();
      if (lightDirty) lightsAt(now);

      let moving = false;
      const factor = reduced ? 1 : 1 - Math.exp(-dt * 13);
      for (const prop in goal) {
        let dest = goal[prop];
        if (prop === 'yaw') dest += parallaxX;
        if (prop === 'pitch') dest += parallaxY;
        const delta = dest - view[prop];
        if (Math.abs(delta) > 0.00003) { view[prop] += delta * factor; moving = true; }
        else view[prop] = dest;
      }
      // A short, damped drift after reframing. Once it settles the RAF stops.
      const phase = unit((now - floatStart) / 3000);
      const drifting = floatEnabled && phase < 1;
      const drift = drifting ? Math.sin(phase * Math.PI * 2) * (1 - smooth(phase)) : 0;
      // Keep the overhead space until the high cap rows actually descend.
      const exploded = 1 - smooth(unit((assembly - 0.62) / 0.36));
      const pitch = view.pitch - 0.14 * exploded + drift * 0.006;
      const roomForBoard = Math.max(0.50, 1 - Math.abs(view.x) * 1.65);
      const distance = 0.40 * view.distance * (1 + 0.32 * exploded) / roomForBoard;
      const yaw = view.yaw + drift * 0.009;
      const arm = distance * Math.cos(pitch);
      centre.set(0, 0.019 + 0.052 * exploded, 0);
      // Off-axis projection keeps the orbit centred on the product while
      // leaving the page designer room for copy on either side.
      camera.projectionMatrix.elements[8] = -2 * view.x;
      camera.projectionMatrix.elements[9] = -2 * view.y;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      camera.position.set(centre.x + Math.sin(yaw) * arm, centre.y + distance * Math.sin(pitch), Math.cos(yaw) * arm);
      camera.lookAt(centre);
      renderer.render(scene, camera);
      if (pressing || moving || drifting || finishDuration || lightDirty) invalidate();
    }

    setFinish(options.finish ?? 'original', { duration: 0 });
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    const visibility = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      if (onScreen) invalidate();
      else { cancelAnimationFrame(frame); frame = 0; }
    });
    visibility.observe(canvas);
    function onVisibility() {
      if (document.hidden) { cancelAnimationFrame(frame); frame = 0; }
      else { resize(); invalidate(); }
    }
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('resize', resize);
    cleanup.add(() => {
      observer.disconnect(); visibility.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('resize', resize);
    });
    resize();
    cancelAnimationFrame(frame);
    draw(performance.now());
    const controller = { setAssembly, setFinish, press, release, setLamps, setView, attachPointer, attachKeyboard, resize, dispose,
      get stats() { return { drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles }; } };
    controller.ready = Promise.resolve(controller);
    return controller;
  } catch (error) {
    dispose();
    throw error;
  }
}
