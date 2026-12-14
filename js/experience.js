/* =========================================================
   LA JOYA — THE NEXT CONSTRUCTION EXPERIENCE
   1. Utilidades   2. Texturas y materiales   3. Escena del inicio (Three.js)
   4. Exhibidor 3D de productos   5. Animaciones con GSAP ScrollTrigger
   Sin compilación: Three.js y GSAP viven en /vendor.
   ========================================================= */
import * as THREE from '../vendor/three.module.min.js';

/* 1. Utilidades */
const D = document, root = D.documentElement;
const $ = (s, c = D) => c.querySelector(s), $$ = (s, c = D) => [...c.querySelectorAll(s)];
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const FINE = matchMedia('(hover: hover) and (pointer: fine)').matches;
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const seg = (p, a, b) => clamp((p - a) / (b - a));
const lerp = (a, b, t) => a + (b - a) * t;
const eout = t => 1 - Math.pow(1 - t, 3);
const eio = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const eback = t => { const c = 1.6; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
const gsap = window.gsap, ST = window.ScrollTrigger;
if (gsap && ST) gsap.registerPlugin(ST);
/* WebGL disponible y si el render es por software (sin tarjeta gráfica: SwiftShader, llvmpipe…) */
let SOFT = false;
function webgl() {
  try {
    const c = D.createElement('canvas');
    const g = c.getContext('webgl2') || c.getContext('webgl');
    if (!g) return false;
    const dbg = g.getExtension('WEBGL_debug_renderer_info');
    const name = dbg ? String(g.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    SOFT = /swiftshader|llvmpipe|softpipe|basic render|software/i.test(name);
    const ext = g.getExtension('WEBGL_lose_context'); ext && ext.loseContext();
    return true;
  } catch (e) { return false; }
}
const HAS_GL = webgl();
root.classList.add(HAS_GL ? 'gl' : 'no-gl');
if (SOFT) root.classList.add('soft-gl');
/* el recorrido con scroll necesita GSAP, una GPU real y que la persona no haya pedido menos movimiento.
   Sin eso se dibuja un solo cuadro de la obra terminada y los capítulos se leen como lista. */
const LIVE = !RM && !SOFT && !!(gsap && ST);

function rng(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* Libera todo lo que una escena tiene en la GPU */
function disposeScene(scene) {
  scene.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    ms.forEach(m => { for (const k in m) { const v = m[k]; if (v && v.isTexture) v.dispose(); } m.dispose(); });
  });
}

/* 2. Texturas procedurales (sin archivos extra) */
function canvasTex(w, h, draw, { repeat = null, srgb = true } = {}) {
  const c = D.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (repeat) t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 4;
  t.userData.redraw = () => { draw(c.getContext('2d'), w, h); t.needsUpdate = true; };
  return t;
}
/* Ruido tipo concreto: manchas a varias escalas que se repiten sin costura */
function speckle(g, w, h, base, k, seed) {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  const R = rng(seed);
  for (const [s, n, a] of [[w / 6, 40, .06], [w / 18, 240, .05], [w / 60, 1500, .05], [1.6, w * h / 40, .09]]) {
    for (let i = 0; i < n; i++) {
      const v = R() < .5 ? 0 : 255;
      g.fillStyle = `rgba(${v},${v},${v},${(a * k * (.3 + R())).toFixed(3)})`;
      const x = R() * w, y = R() * h, r = s * (.4 + R() * .9);
      if (s > 6) {
        for (const [ox, oy] of [[0, 0], [-w, 0], [0, -h], [-w, -h], [w, 0], [0, h]]) { g.beginPath(); g.arc(x + ox, y + oy, r, 0, 6.283); g.fill(); }
      } else g.fillRect(x, y, r, r);
    }
  }
}
/* UV en metros: la textura conserva su escala en piezas de cualquier tamaño */
function uvWorld(g, s = .5) {
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v;
    if (ay >= ax && ay >= az) { u = p.getX(i); v = p.getZ(i); } else if (ax >= az) { u = p.getZ(i); v = p.getY(i); } else { u = p.getX(i); v = p.getY(i); }
    uv.setXY(i, u * s, v * s);
  }
  uv.needsUpdate = true; return g;
}
const box = (w, h, d, s = .5) => uvWorld(new THREE.BoxGeometry(w, h, d), s);
const baseBox = (w, h, d, s = .5) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(0, h / 2, 0); return uvWorld(g, s); };

function makeTextures() {
  const T = {};
  T.concrete = canvasTex(512, 512, (g, w, h) => speckle(g, w, h, '#c9c6c0', 1, 7));
  T.plaster = canvasTex(512, 512, (g, w, h) => speckle(g, w, h, '#f2f0eb', .4, 11));
  T.soil = canvasTex(512, 512, (g, w, h) => {
    speckle(g, w, h, '#4b4037', 1.7, 3);
    const R = rng(5);
    for (let i = 0; i < 1100; i++) { g.fillStyle = `rgba(${190 + R() * 40 | 0},${172 + R() * 40 | 0},${145 + R() * 30 | 0},${(.2 + R() * .4).toFixed(2)})`; g.beginPath(); g.arc(R() * w, R() * h, .8 + R() * 2.2, 0, 6.283); g.fill(); }
  });
  T.ground = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#151515'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,.075)'; g.lineWidth = 3; g.strokeRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,.03)'; g.lineWidth = 1.5;
    for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(i * w / 4, 0); g.lineTo(i * w / 4, h); g.moveTo(0, i * h / 4); g.lineTo(w, i * h / 4); g.stroke(); }
  }, { repeat: [90, 90] });
  T.rib = canvasTex(16, 128, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; for (let y = 0; y < h; y += 16) g.fillRect(0, y, w, 5); }, { repeat: [1, 36], srgb: false });
  T.bag = canvasTex(512, 256, (g, w, h) => {
    speckle(g, w, h, '#ece7dd', .5, 21);
    g.fillStyle = '#E87532'; g.fillRect(0, h * .6, w, h * .17);
    g.fillStyle = '#262422'; g.textAlign = 'center';
    g.font = '600 50px Oswald, "Arial Narrow", Arial, sans-serif'; g.fillText('CEMENTO GRIS', w / 2, h * .44);
    g.fillStyle = '#ffffff'; g.font = '600 27px Inter, Arial, sans-serif'; g.fillText('50 KG', w / 2, h * .73);
    g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 2; g.setLineDash([7, 6]);
    g.beginPath(); g.moveTo(12, 10); g.lineTo(w - 12, 10); g.moveTo(12, h - 10); g.lineTo(w - 12, h - 10); g.stroke(); g.setLineDash([]);
  });
  if (D.fonts && D.fonts.ready) D.fonts.ready.then(() => T.bag.userData.redraw());
  return T;
}

/* Habitación con paneles de luz: da reflejos creíbles a vidrio y acero */
function envScene() {
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), new THREE.MeshBasicMaterial({ color: 0x1c1c1c, side: THREE.BackSide })));
  const L = (w, h, x, y, z, k, col = 0xffffff) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  L(6, 2, 0, 4.9, 0, 3.2); L(2, 4, -4.9, 1, 1, 2.2); L(2, 4, 4.9, 0, -2, 1.8, 0xffd2a8); L(4, 1, 0, 1, -4.9, 1.4); L(3, 1, 0, -1, 4.9, .8);
  return s;
}
function pmrem(renderer) {
  const pm = new THREE.PMREMGenerator(renderer), es = envScene();
  const t = pm.fromScene(es, .04).texture; pm.dispose(); disposeScene(es); return t;
}

/* Geometrías de materiales reales */
function blockGeo(L = .39, W = .14, H = .19) {
  const s = new THREE.Shape();
  s.moveTo(-L / 2, -W / 2); s.lineTo(L / 2, -W / 2); s.lineTo(L / 2, W / 2); s.lineTo(-L / 2, W / 2); s.closePath();
  for (const cx of [-L / 4, L / 4]) {
    const hw = L / 4 - .032, hd = W / 2 - .03, p = new THREE.Path();
    p.moveTo(cx - hw, -hd); p.lineTo(cx - hw, hd); p.lineTo(cx + hw, hd); p.lineTo(cx + hw, -hd); p.closePath(); s.holes.push(p);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: H, bevelEnabled: false });
  g.rotateX(-Math.PI / 2); return g;
}
function pillow(w = .62, h = .17, d = .42) {
  const g = new THREE.BoxGeometry(w, h, d, 10, 2, 8), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const nx = p.getX(i) / (w / 2), nz = p.getZ(i) / (d / 2), ny = p.getY(i) / (h / 2);
    const e = Math.max(Math.abs(nx), Math.abs(nz));
    p.setY(i, p.getY(i) * (1 - .6 * Math.pow(e, 5)));
    p.setX(i, p.getX(i) * (1 - .035 * Math.abs(ny))); p.setZ(i, p.getZ(i) * (1 - .05 * Math.abs(ny)));
  }
  g.computeVertexNormals(); return g;
}
function ibeam(len) {
  const s = new THREE.Shape(), b = .2, h = .32, tf = .032, tw = .022;
  [[-b / 2, -h / 2], [b / 2, -h / 2], [b / 2, -h / 2 + tf], [tw / 2, -h / 2 + tf], [tw / 2, h / 2 - tf], [b / 2, h / 2 - tf], [b / 2, h / 2], [-b / 2, h / 2], [-b / 2, h / 2 - tf], [-tw / 2, h / 2 - tf], [-tw / 2, -h / 2 + tf], [-b / 2, -h / 2 + tf]]
    .forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y));
  const g = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: true, bevelSize: .004, bevelThickness: .004, bevelSegments: 1 });
  g.translate(0, 0, -len / 2); return g;
}
/* Estribo cuadrado: un toro de 4 lados girado */
function stirrupGeo(side = .2, tube = .007) { const g = new THREE.TorusGeometry(side / Math.SQRT2, tube, 4, 4); g.rotateZ(Math.PI / 4); g.rotateX(Math.PI / 2); return g; }
function cage(len, side, M) {
  const g = new THREE.Group(), bar = new THREE.CylinderGeometry(.02, .02, len, 6), st = stirrupGeo(side);
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const m = new THREE.Mesh(bar, M.steel); m.position.set(x * side / 2, 0, z * side / 2); g.add(m); }
  for (let y = -len / 2 + .1; y < len / 2; y += .18) { const m = new THREE.Mesh(st, M.steel); m.position.y = y; g.add(m); }
  g.traverse(o => { o.castShadow = true; }); return g;
}
function bundle(len, n, M) {
  const g = new THREE.Group(), bar = new THREE.CylinderGeometry(.03, .03, len, 8);
  for (let i = 0; i < n; i++) { const a = i / n * 6.283, r = i ? .07 : 0; const m = new THREE.Mesh(bar, M.steel); m.position.set(Math.cos(a) * r, (i % 3) * .05 - .05, Math.sin(a) * r); m.castShadow = true; g.add(m); }
  return g;
}
function pile(r, h, col, seed) {
  const g = new THREE.ConeGeometry(r, h, 28, 5), p = g.attributes.position, R = rng(seed);
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i); if (y > h / 2 - .01 || y < -h / 2 + .01) continue;
    const k = 1 + (R() - .5) * .14; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k);
  }
  g.translate(0, h / 2, 0); g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: col, roughness: 1, flatShading: true }));
}

function makeMaterials(T) {
  const S = (o) => new THREE.MeshStandardMaterial(o);
  return {
    ground: S({ color: 0x2b2b2b, map: T.ground, roughness: .96 }),
    soil: S({ map: T.soil, roughness: 1 }),
    concrete: S({ map: T.concrete, roughness: .88 }),
    block: S({ map: T.concrete, color: 0xbab7b0, roughness: .92 }),
    plaster: S({ map: T.plaster, roughness: .82 }),
    steel: S({ color: 0x6b6058, metalness: .7, roughness: .42, bumpMap: T.rib, bumpScale: .7 }),
    beam: S({ color: 0xE87532, metalness: .3, roughness: .42 }),
    bag: S({ map: T.bag, roughness: .78 }),
    wood: S({ color: 0x8c6b49, roughness: .9 }),
    glass: S({ color: 0x0f1316, metalness: .55, roughness: .06, transparent: true, opacity: 0, emissive: 0xffa152, emissiveIntensity: 0, envMapIntensity: 1.5 }),
    tape: new THREE.MeshBasicMaterial({ color: 0xE87532, transparent: true, opacity: 1 }),
    stake: S({ color: 0xE87532, roughness: .55 }),
    fin: S({ color: 0xE87532, roughness: .38, metalness: .15 }),
    leaf: S({ color: 0x59604e, roughness: .95, flatShading: true }),
    trunk: S({ color: 0x3c342e, roughness: .9 }),
    lamp: new THREE.MeshBasicMaterial({ color: 0xffd2a0 })
  };
}

/* 3. Escena del inicio: un terreno que se vuelve obra */
const COLS = [[-5, -3.5], [0, -3.5], [5, -3.5], [-5, 3.5], [0, 3.5], [5, 3.5], [-5, 0], [5, 0]];
const WALLS = [
  { ax: 'x', c: 3.5, a: -5, b: 5, cols: [-5, 0, 5], open: [[-4.3, -.7, .9, 2.7], [.7, 2.1, .3, 2.5], [2.9, 4.3, .9, 2.7]] },
  { ax: 'x', c: -3.5, a: -5, b: 5, cols: [-5, 0, 5], open: [[-2, 2, 1.8, 2.6]] },
  { ax: 'z', c: -5, a: -3.5, b: 3.5, cols: [-3.5, 0, 3.5], open: [[-1, 1, 1.5, 2.5]] },
  { ax: 'z', c: 5, a: -3.5, b: 3.5, cols: [-3.5, 0, 3.5], open: [[-1.6, 1.6, .9, 2.7]] }
];
const Y0 = .3, Y1 = 3.3;
/* recorrido de cámara: [avance, posición, punto de mira] */
const CAM = [
  [0.00, [1.2, 4.5, 26], [2.9, 3.9, 14.5]],
  [0.06, [4.5, 7.5, 26.5], [2, 2.6, 9]],
  [0.13, [15, 15, 21], [0, 0, 0]],
  [0.22, [5, 21, 13.5], [0, 0, .4]],
  [0.31, [-12, 7.5, 13], [0, .3, 0]],
  [0.40, [-12.5, 4.2, 7.5], [0, .7, 0]],
  [0.50, [-7.4, 3.6, 9.6], [0, 1.6, 0]],
  [0.60, [7, 4.8, 11], [0, 1.8, 0]],
  [0.70, [13, 7.2, 12.5], [.5, 2.4, 0]],
  [0.80, [15, 6.6, 17.5], [1, 2.8, 0]],
  [0.90, [20, 8.2, 25], [1, 2.9, 0]],
  [1.00, [25, 10, 31], [1, 3, 0]]
];
/* luz por capítulo: avance, sol (dirección), color, intensidad, cielo, suelo, hemi, contraluz, horizonte, exposición */
const LIGHT = [
  [0.00, [-6, 10, 9], 0xfff0de, 3.4, 0x34343a, 0x0c0c0c, .5, 3.0, 0x1a1511, 1.0],
  [0.12, [-14, 6, 10], 0xffc690, 3.1, 0x3d3631, 0x0d0c0b, .55, 1.4, 0x2c2219, 1.0],
  [0.30, [-8, 16, 9], 0xfff4e6, 3.5, 0x50535b, 0x131313, .75, .7, 0x24272c, 1.0],
  [0.62, [8, 15, 10], 0xfff0de, 3.5, 0x50535b, 0x131313, .75, .7, 0x24272c, 1.0],
  [0.80, [14, 7, 8], 0xffb877, 2.9, 0x3b3331, 0x0e0c0b, .55, 1.7, 0x2f2117, 1.02],
  [1.00, [16, 5, 6], 0xff9a5a, 2.3, 0x2c2834, 0x0b0a0a, .42, 2.1, 0x321e13, 1.06]
];
/* tramos de cada capítulo dentro del avance */
const CH = [[.07, .25], [.25, .43], [.43, .61], [.61, .79], [.79, 1.01]];

function catmull(a, b, c, d, t) { const t2 = t * t, t3 = t2 * t; return .5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3); }
function camAt(p, outPos, outLook) {
  let k = 0; while (k < CAM.length - 2 && p > CAM[k + 1][0]) k++;
  const t = seg(p, CAM[k][0], CAM[k + 1][0]);
  const P = i => CAM[clamp(i, 0, CAM.length - 1)];
  for (let j = 0; j < 3; j++) {
    outPos.setComponent(j, catmull(P(k - 1)[1][j], P(k)[1][j], P(k + 1)[1][j], P(k + 2)[1][j], t));
    outLook.setComponent(j, catmull(P(k - 1)[2][j], P(k)[2][j], P(k + 1)[2][j], P(k + 2)[2][j], t));
  }
}

function hero() {
  const sec = $('#inicio'), stage = $('#hStage'), canvas = $('#gl');
  if (!sec || !canvas) return;
  const live = LIVE;                      /* sin recorrido: imagen fija de la obra terminada */
  const small = Math.min(innerWidth, innerHeight) < 600;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (e) { root.classList.replace('gl', 'no-gl'); return; }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  let dprMax = Math.min(devicePixelRatio || 1, small ? 1.5 : 1.75);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, .1, 600);
  scene.environment = pmrem(renderer);
  const T = makeTextures(), M = makeMaterials(T);
  T.ground.anisotropy = renderer.capabilities.getMaxAnisotropy();

  /* cielo con degradado y niebla del mismo tono: profundidad sin postproceso */
  const skyU = { top: { value: new THREE.Color(0x0b0b0b) }, hor: { value: new THREE.Color(0x1a1511) }, bot: { value: new THREE.Color(0x0b0b0b) } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
    vertexShader: 'varying vec3 vP;void main(){vP=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform vec3 top;uniform vec3 hor;uniform vec3 bot;varying vec3 vP;void main(){float h=vP.y;vec3 c=h>0.?mix(hor,top,pow(smoothstep(0.,.5,h),.65)):mix(hor,bot,smoothstep(0.,.18,-h));gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}'
  }));
  scene.add(sky);
  scene.fog = new THREE.Fog(0x1a1511, 30, 105);

  const hemi = new THREE.HemisphereLight(0x444444, 0x111111, .6);
  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.castShadow = true; sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 1, far: 90 });
  sun.shadow.bias = -.0004; sun.shadow.normalBias = .03;
  sun.target.position.set(.5, 1, 0);
  const rim = new THREE.DirectionalLight(0xff9a55, 1.5); rim.position.set(-5, 7, -16);
  scene.add(hemi, sun, sun.target, rim);

  const mesh = (geo, mat, x = 0, y = 0, z = 0, cast = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; return m; };
  const world = new THREE.Group(); scene.add(world);

  /* suelo y terreno */
  const ground = mesh(new THREE.PlaneGeometry(600, 600), M.ground, 0, -.4, 0, false); ground.rotation.x = -Math.PI / 2; world.add(ground);
  const plotG = box(20, .4, 14, .25); plotG.translate(0, -.2, 0);
  const plot = mesh(plotG, M.soil, 0, 0, 0, false); world.add(plot);

  /* trazo del proyecto: cinta naranja que se dibuja sobre el terreno */
  const segs = [];
  const S = (x1, z1, x2, z2, w = .045) => segs.push([x1, z1, x2, z2, w]);
  S(-10, -7, 10, -7, .06); S(10, -7, 10, 7, .06); S(10, 7, -10, 7, .06); S(-10, 7, -10, -7, .06);
  for (const x of [-5, 0, 5]) S(x, -5.4, x, 5.4, .03);
  for (const z of [-3.5, 0, 3.5]) S(-6.9, z, 6.9, z, .03);
  S(-5, -3.5, 5, -3.5); S(5, -3.5, 5, 3.5); S(5, 3.5, -5, 3.5); S(-5, 3.5, -5, -3.5);
  S(5, -3.4, 7.2, -3.4, .03); S(7.2, -3.4, 7.2, 3, .03); S(7.2, 3, 5, 3, .03);
  for (const [x, z] of COLS) { const r = .38; S(x - r, z - r, x + r, z - r, .03); S(x + r, z - r, x + r, z + r, .03); S(x + r, z + r, x - r, z + r, .03); S(x - r, z + r, x - r, z - r, .03); }
  const tape = new THREE.InstancedMesh(new THREE.BoxGeometry(1, .012, 1), M.tape, segs.length);
  tape.position.y = .012; world.add(tape);
  const dum = new THREE.Object3D();
  let tapeT = -1;
  function setTape(t) {
    if (Math.abs(t - tapeT) < 1e-4) return; tapeT = t;
    const n = segs.length;
    segs.forEach(([x1, z1, x2, z2, w], i) => {
      const k = clamp(t * (n + 6) - i, 0, 6) / 6;
      const dx = x2 - x1, dz = z2 - z1, L = Math.hypot(dx, dz) * k;
      dum.position.set(x1 + dx * k / 2, 0, z1 + dz * k / 2);
      dum.rotation.set(0, Math.atan2(-dz, dx), 0);
      dum.scale.set(Math.max(L, 1e-4), 1, k > 0 ? w : 1e-4);
      dum.updateMatrix(); tape.setMatrixAt(i, dum.matrix);
    });
    tape.instanceMatrix.needsUpdate = true;
  }

  /* estacas de trazo */
  const stakes = [[-5, -3.5], [5, -3.5], [5, 3.5], [-5, 3.5], [0, 5.4], [6.9, 0]].map(([x, z]) => { const m = mesh(baseBox(.07, .75, .07), M.stake, x - .5, 0, z + .5); world.add(m); return m; });

  /* cimientos: zapatas, contratrabes y firme */
  const footings = COLS.map(([x, z]) => { const m = mesh(baseBox(1.3, .3, 1.3), M.concrete, x, -.4, z); world.add(m); return m; });
  const beamsG = [[0, 3.5, 10.3, .3], [0, -3.5, 10.3, .3], [-5, 0, .3, 7.3], [5, 0, .3, 7.3], [0, 0, .3, 7.3]].map(([x, z, w, d]) => { const m = mesh(baseBox(w, .28, d), M.concrete, x, 0, z); world.add(m); return m; });
  const slabG = baseBox(10.6, .12, 7.6); slabG.translate(0, 0, 3.8);
  const slab = mesh(slabG, M.concrete, 0, .18, -3.8); world.add(slab);
  const sand = pile(1.3, .9, 0xc4ab83, 3); sand.position.set(-8, 0, 4.4); sand.castShadow = sand.receiveShadow = true;
  const gravel = pile(1.05, .72, 0x8f8b84, 9); gravel.position.set(-8.3, 0, 1.4); gravel.castShadow = gravel.receiveShadow = true;
  world.add(sand, gravel);
  const pallet = mesh(baseBox(1.3, .14, 1.05), M.wood, 7.7, 0, 4.6); world.add(pallet);
  const bagGeo = pillow();
  const bags = new THREE.InstancedMesh(bagGeo, M.bag, 12); bags.castShadow = bags.receiveShadow = true; world.add(bags);
  const bagPos = [];
  for (let L = 0; L < 3; L++) for (let j = 0; j < 4; j++) {
    const odd = L % 2, a = j % 2 ? 1 : -1, b = j < 2 ? -1 : 1;
    bagPos.push(odd ? [7.7 + a * .22, .14 + L * .17 + .085, 4.6 + b * .32, Math.PI / 2] : [7.7 + a * .32, .14 + L * .17 + .085, 4.6 + b * .22, 0]);
  }

  /* estructura: varillas de castillos, estribos y block */
  const barGeo = new THREE.CylinderGeometry(.018, .018, 3.7, 6); barGeo.translate(0, 1.85, 0);
  const bars = new THREE.InstancedMesh(barGeo, M.steel, COLS.length * 4); bars.castShadow = true; world.add(bars);
  const stGeo = stirrupGeo(.2, .008);
  const nSt = 17, stirr = new THREE.InstancedMesh(stGeo, M.steel, COLS.length * nSt); stirr.castShadow = true; world.add(stirr);

  const blocks = [], bGeo = blockGeo();
  for (let k = 0; k < 15; k++) {
    const y = Y0 + k * .2;
    WALLS.forEach((w, wi) => {
      for (let s = w.a + .2 + (k % 2 ? .2 : 0); s + .2 <= w.b + .001; s += .4) {
        if (w.cols.some(c => Math.abs(s - c) < .36)) continue;
        if (w.open.some(o => s + .2 > o[0] && s - .2 < o[1] && y + .19 > o[2] && y < o[3])) continue;
        blocks.push(w.ax === 'x' ? [s, y, w.c, 0, wi] : [w.c, y, s, Math.PI / 2, wi]);
      }
    });
  }
  const blk = new THREE.InstancedMesh(bGeo, M.block, blocks.length); blk.castShadow = blk.receiveShadow = true; world.add(blk);
  { const R = rng(17), c = new THREE.Color(); blocks.forEach((_, i) => { const v = .86 + R() * .2; c.setRGB(v, v, v * .985); blk.setColorAt(i, c); }); blk.instanceColor.needsUpdate = true; }

  /* la obra: columnas coladas, losa, enjarre, segundo nivel, vidrio */
  const columns = COLS.map(([x, z]) => { const m = mesh(baseBox(.32, 3, .32), M.concrete, x, Y0, z); world.add(m); return m; });
  const slab2G = baseBox(13, .25, 8); slab2G.translate(6.5, 0, 0);
  const slab2 = mesh(slab2G, M.concrete, -5.6, Y1, -.1); world.add(slab2);
  const skin = [];
  WALLS.forEach(w => {
    const xs = [w.a, w.b]; w.open.forEach(o => xs.push(o[0], o[1])); xs.sort((a, b) => a - b);
    for (let i = 0; i < xs.length - 1; i++) {
      const s0 = xs[i], s1 = xs[i + 1]; if (s1 - s0 < 1e-3) continue;
      const mid = (s0 + s1) / 2, ops = w.open.filter(o => mid > o[0] && mid < o[1]).map(o => [o[2], o[3]]).sort((a, b) => a[0] - b[0]);
      let y = Y0; const rects = [];
      for (const [a, b] of ops) { if (a > y + 1e-3) rects.push([y, a]); y = Math.max(y, b); }
      if (Y1 > y + 1e-3) rects.push([y, Y1]);
      rects.forEach(([ya, yb]) => {
        const len = s1 - s0 + (i === 0 || i === xs.length - 2 ? .16 : 0), c = (s0 + s1) / 2;
        const g = w.ax === 'x' ? baseBox(len, yb - ya, .22) : baseBox(.22, yb - ya, len);
        const m = mesh(g, M.plaster, w.ax === 'x' ? c : w.c, ya, w.ax === 'x' ? w.c : c); world.add(m); skin.push(m);
      });
    }
    w.open.forEach(o => {
      const len = o[1] - o[0], h = o[3] - o[2], c = (o[0] + o[1]) / 2;
      const g = w.ax === 'x' ? new THREE.BoxGeometry(len, h, .04) : new THREE.BoxGeometry(.04, h, len);
      const m = mesh(g, M.glass, w.ax === 'x' ? c : w.c, o[2] + h / 2, w.ax === 'x' ? w.c : c, false); world.add(m);
    });
  });

  const up = new THREE.Group(); up.position.set(0, Y1 + .25, 0); world.add(up);
  const U = { x0: -3.2, x1: 7.2, z0: -3.4, z1: 3.0, h: 2.8 };
  const uw = U.x1 - U.x0, ud = U.z1 - U.z0, ucx = (U.x0 + U.x1) / 2, ucz = (U.z0 + U.z1) / 2;
  [[uw, .24, ud, ucx, U.h - .24, ucz], [uw, U.h - .24, .24, ucx, 0, U.z0 + .12], [.24, U.h - .24, ud, U.x0 + .12, 0, ucz], [.24, U.h - .24, ud, U.x1 - .12, 0, ucz],
   [uw, .32, .24, ucx, 0, U.z1 - .12], [uw, .22, .24, ucx, U.h - .46, U.z1 - .12], [.6, U.h - .24, .24, U.x0 + .3, 0, U.z1 - .12], [.6, U.h - .24, .24, U.x1 - .3, 0, U.z1 - .12],
   [uw + .2, .12, ud + .2, ucx, U.h, ucz]]
    .forEach(([w, h, d, x, y, z]) => up.add(mesh(baseBox(w, h, d), M.plaster, x, y, z)));
  const upGlass = mesh(new THREE.BoxGeometry(uw - 1.2, U.h - .78, .05), M.glass, ucx, .32 + (U.h - .78) / 2, U.z1 - .14, false); up.add(upGlass);
  const fin = mesh(baseBox(.16, 3.1, 1.1), M.fin, U.x0 - .1, Y1 + .1, U.z1 + .05); world.add(fin);

  /* paisaje final */
  const land = [];
  [[1.4, 4.2], [1.4, 4.95], [1.4, 5.7], [1.4, 6.45]].forEach(([x, z]) => { const m = mesh(baseBox(1.3, .06, .5), M.concrete, x, 0, z); land.push(m); });
  [[-5.2, 6.6, 9.6], [5.4, 6.6, 5.2]].forEach(([x, z, w]) => { const m = mesh(baseBox(w, .6, .22), M.plaster, x, 0, z); land.push(m); });
  [[-7.6, -4.6, 1.15], [8.2, -4.2, .95], [-8.2, 5.6, .8]].forEach(([x, z, s]) => {
    const t = new THREE.Group(); t.position.set(x, 0, z);
    t.add(mesh(new THREE.CylinderGeometry(.07, .1, 2, 8).translate(0, 1, 0), M.trunk));
    const c = mesh(new THREE.IcosahedronGeometry(1, 1), M.leaf, 0, 2.5, 0); c.scale.set(s, s * 1.35, s); t.add(c);
    land.push(t);
  });
  [[.5, 4.6], [.5, 6.1], [2.3, 4.6], [2.3, 6.1]].forEach(([x, z]) => {
    const t = new THREE.Group(); t.position.set(x, 0, z);
    t.add(mesh(new THREE.CylinderGeometry(.06, .06, .5, 12).translate(0, .25, 0), M.trunk));
    const l = new THREE.Mesh(new THREE.CylinderGeometry(.062, .062, .08, 12), M.lamp); l.position.y = .46; t.add(l);
    land.push(t);
  });
  land.forEach(o => { world.add(o); o.scale.setScalar(1e-4); });

  /* materiales suspendidos (introducción) */
  const floaters = new THREE.Group(); floaters.position.set(3.2, 4.2, 15.6); scene.add(floaters);
  const blockBig = bGeo;
  const F = [];
  const addF = (obj, pos, rot, spin, sc = 1) => {
    obj.traverse(o => { if (o.isMesh) o.castShadow = true; });
    obj.position.set(...pos); obj.rotation.set(...rot); obj.scale.setScalar(sc);
    floaters.add(obj);
    const dir = new THREE.Vector3(...pos).add(new THREE.Vector3(0, 1.4, -.4)).normalize();
    F.push({ obj, pos: new THREE.Vector3(...pos), rot: new THREE.Euler(...rot), spin, sc, ph: F.length * 1.7, dir });
  };
  addF(new THREE.Mesh(bagGeo, M.bag), [0, .1, 0], [.35, .5, .12], [.05, .09, .03], 1.9);
  addF(new THREE.Mesh(ibeam(2.8), M.beam), [-.5, 1.45, -.7], [.25, .95, .35], [.04, -.06, .05], 1);
  addF(new THREE.Mesh(blockBig, M.block), [1.45, -.55, .45], [.5, .3, .2], [.08, .07, -.05], 1.55);
  addF(new THREE.Mesh(blockBig, M.block), [2.45, -1.25, .1], [-.3, 1.1, .45], [-.06, .05, .07], 1.55);
  addF(new THREE.Mesh(blockBig, M.block), [.55, -1.55, -.75], [.9, -.4, .2], [.05, -.08, .04], 1.4);
  addF(bundle(3, 6, M), [.3, -.2, -1.55], [1.2, .3, .6], [.03, .04, -.03], 1);
  addF(cage(2.2, .18, M), [1.75, 1.15, -.95], [.4, -.6, 1.1], [-.04, .05, .03], 1);

  /* materiales flotando alrededor de la estructura (capítulo 3) */
  const orbit = new THREE.Group(); scene.add(orbit);
  const O = [];
  [[new THREE.Mesh(bagGeo, M.bag), 1.6], [new THREE.Mesh(blockBig, M.block), 1.6], [bundle(2.6, 5, M), 1], [new THREE.Mesh(ibeam(2.2), M.beam), 1], [new THREE.Mesh(blockBig, M.block), 1.6], [new THREE.Mesh(bagGeo, M.bag), 1.6], [cage(1.8, .18, M), 1]]
    .forEach(([o, s], i, all) => {
      o.traverse(m => { if (m.isMesh) m.castShadow = true; });
      const a = i / all.length * 6.283; orbit.add(o);
      O.push({ o, a, r: 7.2 + (i % 3) * .9, y: 4.2 + (i % 2) * 1.3, s, ph: i * 1.3 });
    });

  /* estado según el avance */
  const tmpC = new THREE.Color(), tmpC2 = new THREE.Color();
  const lightAt = (p) => {
    let k = 0; while (k < LIGHT.length - 2 && p > LIGHT[k + 1][0]) k++;
    const a = LIGHT[k], b = LIGHT[k + 1], t = eio(seg(p, a[0], b[0]));
    sun.position.set(lerp(a[1][0], b[1][0], t), lerp(a[1][1], b[1][1], t), lerp(a[1][2], b[1][2], t)).normalize().multiplyScalar(40).add(sun.target.position);
    sun.color.lerpColors(tmpC.setHex(a[2]), tmpC2.setHex(b[2]), t); sun.intensity = lerp(a[3], b[3], t);
    hemi.color.lerpColors(tmpC.setHex(a[4]), tmpC2.setHex(b[4]), t);
    hemi.groundColor.lerpColors(tmpC.setHex(a[5]), tmpC2.setHex(b[5]), t); hemi.intensity = lerp(a[6], b[6], t);
    rim.intensity = lerp(a[7], b[7], t);
    skyU.hor.value.lerpColors(tmpC.setHex(a[8]), tmpC2.setHex(b[8]), t); scene.fog.color.copy(skyU.hor.value);
    renderer.toneMappingExposure = lerp(a[9], b[9], t);
  };

  let lastP = -1;
  function build(p) {
    if (Math.abs(p - lastP) < 1e-5) return; lastP = p;
    /* capítulo 1: terreno, trazo y estacas */
    const tp = eout(seg(p, .055, .15));
    plot.scale.set(lerp(.35, 1, tp), Math.max(tp, 1e-3), lerp(.35, 1, tp)); plot.visible = tp > 0;
    setTape(seg(p, .1, .24));
    M.tape.opacity = lerp(1, .32, seg(p, .36, .44)) * (1 - seg(p, .66, .74));
    tape.visible = M.tape.opacity > .01 && p > .1;
    const gone = 1 - seg(p, .78, .84);
    stakes.forEach((s, i) => { const t = eback(seg(p, .11 + i * .012, .15 + i * .012)) * gone; s.scale.set(1, Math.max(t, 1e-4), 1); s.visible = t > .001; });
    /* capítulo 2: zapatas, contratrabes, firme, agregados y cemento */
    footings.forEach((f, i) => { const t = eout(seg(p, .26 + i * .006, .31 + i * .006)); f.position.y = lerp(-.4, 0, t); f.visible = t > 0; });
    beamsG.forEach((b, i) => { const t = eio(seg(p, .3 + i * .01, .36 + i * .01)); b.scale.set(b.geometry.parameters ? 1 : 1, 1, 1); const L = Math.max(t, 1e-4); if (b.position.x === 0 && Math.abs(b.position.z) === 3.5) b.scale.x = L; else b.scale.z = L; b.visible = t > 0; });
    { const t = eio(seg(p, .35, .42)); slab.scale.z = Math.max(t, 1e-4); slab.visible = t > 0; }
    { const t = eback(seg(p, .27, .33)) * gone; sand.scale.setScalar(Math.max(t, 1e-4)); sand.visible = t > .001; }
    { const t = eback(seg(p, .29, .35)) * gone; gravel.scale.setScalar(Math.max(t, 1e-4)); gravel.visible = t > .001; }
    { const t = eout(seg(p, .28, .32)) * gone; pallet.scale.set(Math.max(t, 1e-4), 1, Math.max(t, 1e-4)); pallet.visible = t > .001; }
    const nb = seg(p, .31, .41) * 12;
    bagPos.forEach(([x, y, z, r], i) => {
      const f = clamp(nb - i) ; const d = 1 - eout(f);
      dum.position.set(x, y + d * 3.2, z); dum.rotation.set(d * .6, r + d * .8, d * .3);
      dum.scale.setScalar(f > 0 && gone > 0 ? Math.max(gone, 1e-4) : 1e-4); dum.updateMatrix(); bags.setMatrixAt(i, dum.matrix);
    });
    bags.instanceMatrix.needsUpdate = true; bags.visible = nb > 0 && gone > 0;
    /* capítulo 3: varilla, estribos y muros de block hilada por hilada */
    const hideBars = seg(p, .7, .72);
    COLS.forEach(([x, z], c) => {
      const t = eout(seg(p, .44 + c * .006, .5 + c * .006));
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b], j) => {
        dum.position.set(x + a * .1, 0, z + b * .1); dum.rotation.set(0, 0, 0); dum.scale.set(1, Math.max(t * (1 - hideBars), 1e-4), 1); dum.updateMatrix(); bars.setMatrixAt(c * 4 + j, dum.matrix);
      });
      for (let k = 0; k < nSt; k++) {
        const y = .35 + k * .2, f = clamp((seg(p, .46 + c * .006, .54 + c * .006) * 3.6 - y) * 3);
        dum.position.set(x, y, z); dum.scale.setScalar(Math.max(eback(f) * (1 - hideBars), 1e-4)); dum.updateMatrix(); stirr.setMatrixAt(c * nSt + k, dum.matrix);
      }
    });
    bars.instanceMatrix.needsUpdate = stirr.instanceMatrix.needsUpdate = true;
    bars.visible = stirr.visible = p > .44 && hideBars < 1;
    const plaster = seg(p, .71, .78), nF = seg(p, .5, .64) * blocks.length;
    blk.count = Math.min(blocks.length, Math.ceil(nF));
    for (let i = 0; i < blk.count; i++) {
      const [x, y, z, r] = blocks[i], f = clamp((nF - i) / 26), d = 1 - eout(f);
      dum.position.set(x, y + d * 1.6, z); dum.rotation.set(0, r + d * .5, d * .25); dum.scale.setScalar(1); dum.updateMatrix(); blk.setMatrixAt(i, dum.matrix);
    }
    blk.instanceMatrix.needsUpdate = true; blk.visible = blk.count > 0 && plaster < 1;
    /* capítulo 4: colado, losa, enjarre, segundo nivel y vidrio */
    columns.forEach((m, i) => { const t = eio(seg(p, .61 + i * .004, .67 + i * .004)); m.scale.y = Math.max(t, 1e-4); m.visible = t > 0; });
    { const t = eio(seg(p, .65, .71)); slab2.scale.x = Math.max(t, 1e-4); slab2.visible = t > 0; }
    skin.forEach((m, i) => { const t = eout(seg(p, .71 + (i % 9) * .003, .76 + (i % 9) * .003)); m.scale.y = Math.max(t, 1e-4); m.visible = t > 0; });
    { const t = eio(seg(p, .72, .79)); up.scale.y = Math.max(t, 1e-4); up.visible = t > 0; }
    { const t = eback(seg(p, .78, .84)); fin.scale.y = Math.max(t, 1e-4); fin.visible = t > 0; }
    M.glass.opacity = .62 * seg(p, .76, .82);
    M.glass.emissiveIntensity = .75 * eio(seg(p, .84, .95));
    /* capítulo 5: paisaje y luz de tarde */
    land.forEach((o, i) => { const t = eback(seg(p, .8 + i * .006, .85 + i * .006)); o.scale.setScalar(Math.max(t, 1e-4)); o.visible = t > 0; });
    M.lamp.color.setRGB(1, .82, .63).multiplyScalar(lerp(.4, 2.2, seg(p, .85, .95)));
    lightAt(p);
  }

  /* cámara: recorrido + cursor + encuadre por formato */
  const pos = new THREE.Vector3(), look = new THREE.Vector3(), off = new THREE.Vector3();
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  let W = 1, H = 1, intro = live ? 1 : 0;
  function frame(p) {
    camAt(p, pos, look);
    const aspect = W / H, port = aspect < 1;
    const fit = port ? 1 + (1 / aspect - 1) * .42 : aspect < 1.4 ? 1.12 : 1;
    off.subVectors(pos, look).multiplyScalar(fit);
    pos.copy(look).add(off);
    pos.x += mouse.x * .9; pos.y += mouse.y * .5;
    pos.z += intro * 9; pos.y += intro * 1.8;
    camera.position.copy(pos); camera.lookAt(look);
    camera.fov = port ? 44 : 34;
    /* el objeto principal se corre a la derecha (texto a la izquierda) o hacia abajo en celular */
    const sx = port ? 0 : -lerp(.15, .07, seg(p, .82, 1)) * W, sy = port ? -lerp(.17, .1, seg(p, .05, .12)) * H : 0;
    camera.setViewOffset(W, H, sx, sy, W, H);
    camera.updateProjectionMatrix();
    sky.position.copy(camera.position);
  }

  function resize() {
    const r = stage.getBoundingClientRect(); W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height));
    renderer.setPixelRatio(dprMax); renderer.setSize(W, H, false); camera.aspect = W / H;
    needs = true; kick();
  }

  /* progreso del scroll (ScrollTrigger) y suavizado */
  let pT = live ? 0 : 1, p = pT, running = false, visible = true, needs = true, time = 0, last = performance.now();
  const span = () => Math.max(1, sec.offsetHeight - innerHeight);
  const readScroll = () => clamp(-sec.getBoundingClientRect().top / span());
  if (live) {
    ST.create({ trigger: sec, start: 'top top', end: 'bottom bottom', onUpdate: s => { pT = s.progress; kick(); }, onRefresh: s => { pT = s.progress; kick(); } });
    pT = readScroll(); p = pT;
  }

  /* rendimiento: si los cuadros tardan, se baja la resolución y luego las sombras */
  let fs = 0, fn = 0, tuned = 0;
  function perf(dt) {
    if (tuned > 1 || dt > .25) return; fs += dt; fn++;
    if (fn < 45) return;
    const avg = fs / fn; fs = 0; fn = 0;
    if (avg > 1 / 38) {
      if (dprMax > 1.01) { dprMax = Math.max(1, dprMax - .35); renderer.setPixelRatio(dprMax); renderer.setSize(W, H, false); }
      else { renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true; tuned = 2; }
    } else tuned++;
  }

  let floating = true;
  function loop(now) {
    const raw = (now - last) / 1000, dt = Math.min(raw, .1); last = now; time += dt;
    /* el avance usa el tiempo real (hasta .5 s) para no quedarse atrás si los cuadros tardan */
    const k = 1 - Math.exp(-Math.min(raw, .5) * (RM ? 100 : 5.5));
    p += (pT - p) * k; if (Math.abs(pT - p) < 1e-5) p = pT;
    mouse.x += (mouse.tx - mouse.x) * (1 - Math.exp(-dt * 3)); mouse.y += (mouse.ty - mouse.y) * (1 - Math.exp(-dt * 3));
    build(p);
    /* materiales suspendidos */
    const disp = eio(seg(p, 0, .11));
    floaters.visible = disp < 1;
    if (floaters.visible) {
      F.forEach(f => {
        const bob = live ? Math.sin(time * .8 + f.ph) * .12 : 0;
        f.obj.position.copy(f.pos).addScaledVector(f.dir, disp * 10); f.obj.position.y += bob;
        f.obj.rotation.set(f.rot.x + time * f.spin[0] + disp * 1.4, f.rot.y + time * f.spin[1], f.rot.z + time * f.spin[2]);
        f.obj.scale.setScalar(f.sc * (1 - disp * .9));
      });
      floaters.rotation.set(mouse.y * .12, mouse.x * .3, 0);
    }
    const ov = eout(seg(p, .43, .5)) * (1 - seg(p, .6, .67));
    orbit.visible = ov > .001;
    if (orbit.visible) O.forEach(o => {
      const a = o.a + time * .12, dy = seg(p, .58, .67) * -3;
      o.o.position.set(Math.cos(a) * o.r, o.y + Math.sin(time * .9 + o.ph) * .25 + dy, Math.sin(a) * o.r);
      o.o.rotation.set(time * .3 + o.ph, time * .2, o.ph);
      o.o.scale.setScalar(o.s * Math.max(ov, 1e-3));
    });
    frame(p);
    renderer.render(scene, camera);
    perf(dt);
    floating = live && (floaters.visible || orbit.visible);
    const moving = Math.abs(pT - p) > 1e-5 || Math.abs(mouse.tx - mouse.x) > 1e-3 || Math.abs(mouse.ty - mouse.y) > 1e-3 || intro > 0;
    if (visible && !D.hidden && (moving || floating || needs)) { needs = false; requestAnimationFrame(loop); } else running = false;
  }
  function kick() { if (!running && visible && !D.hidden) { running = true; last = performance.now(); requestAnimationFrame(loop); } }

  new ResizeObserver(resize).observe(stage);
  new IntersectionObserver(e => { visible = e[0].isIntersecting; if (visible) { needs = true; kick(); } }).observe(stage);
  D.addEventListener('visibilitychange', () => { if (!D.hidden) { needs = true; kick(); } });
  if (FINE && live) addEventListener('pointermove', e => { mouse.tx = (e.clientX / innerWidth - .5) * 2; mouse.ty = -(e.clientY / innerHeight - .5) * 2; kick(); }, { passive: true });

  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); running = false; visible = false; root.classList.replace('gl', 'no-gl'); sec.classList.add('static'); }, false);
  addEventListener('pagehide', e => { if (e.persisted) return; disposeScene(scene); scene.environment && scene.environment.dispose(); renderer.dispose(); });

  resize(); build(p); frame(p); renderer.render(scene, camera);
  canvas.classList.add('on'); stage.classList.add('ready');
  if (live && gsap) gsap.to({ v: 1 }, { v: 0, duration: 2.6, ease: 'power3.out', delay: .15, onUpdate() { intro = this.targets()[0].v; kick(); } });
  else intro = 0;
  kick();
  return { setProgress: v => { pT = v; kick(); } };
}

/* Capítulos del recorrido: textos sincronizados con el avance (línea de tiempo de GSAP) */
function chapters() {
  const sec = $('#inicio');
  if (!sec || !LIVE || sec.classList.contains('static')) return;
  const intro = $('#hIntro'), chaps = $$('.chap', sec), nav = $$('.cnav button', sec), cue = $('.cue', sec);
  const tl = gsap.timeline({ paused: true, defaults: { ease: 'power2.out' } });
  tl.to(intro, { autoAlpha: 0, y: -70, duration: .045, ease: 'power2.in' }, .02);
  tl.to(cue, { autoAlpha: 0, duration: .02 }, .005);
  chaps.forEach((el, i) => {
    const [a, b] = CH[i], lines = $$('.ln > span', el), rest = $$('.cn, p, .btn', el);
    tl.fromTo(el, { autoAlpha: 0 }, { autoAlpha: 1, duration: .02 }, a);
    tl.fromTo(lines, { yPercent: 108 }, { yPercent: 0, duration: .035, stagger: .008 }, a);
    tl.fromTo(rest, { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, duration: .03, stagger: .006 }, a + .012);
    if (i < CH.length - 1) {
      tl.to(lines, { yPercent: -108, duration: .03, stagger: .005, ease: 'power2.in' }, b - .035);
      tl.to(rest, { autoAlpha: 0, y: -16, duration: .025, ease: 'power2.in' }, b - .035);
      tl.to(el, { autoAlpha: 0, duration: .01 }, b - .008);
    }
  });
  tl.set({}, {}, 1);
  const fills = nav.map(b => $('i b', b));
  let sm = 0, tgt = 0, raf = 0, prev = 0;
  /* suavizado por tiempo: en equipos lentos el texto no se queda atrás del scroll */
  const step = now => {
    const dt = prev ? Math.min((now - prev) / 1000, .5) : 1 / 60; prev = now;
    sm += (tgt - sm) * (1 - Math.exp(-dt * 9)); if (Math.abs(tgt - sm) < 1e-4) sm = tgt;
    tl.progress(sm);
    let cur = -1; CH.forEach(([a, b], i) => { fills[i].style.transform = `scaleX(${seg(sm, a, b).toFixed(4)})`; if (sm >= a - .005) cur = i; });
    nav.forEach((b, i) => b.setAttribute('aria-current', i === cur ? 'step' : 'false'));
    raf = sm !== tgt ? requestAnimationFrame(step) : (prev = 0);
  };
  ST.create({ trigger: sec, start: 'top top', end: 'bottom bottom', onUpdate: s => { tgt = s.progress; if (!raf) raf = requestAnimationFrame(step); }, onRefresh: s => { tgt = s.progress; if (!raf) raf = requestAnimationFrame(step); } });
  nav.forEach((b, i) => b.addEventListener('click', () => {
    const top = sec.getBoundingClientRect().top + scrollY + (CH[i][0] + .055) * (sec.offsetHeight - innerHeight);
    scrollTo({ top, behavior: 'smooth' });
  }));
}

/* 4. Exhibidor 3D de productos */
function showcase() {
  const cv = $('#sc3d'), stage = cv && cv.parentElement;
  if (!cv || !window.LJ) return;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); } catch (e) { return; }
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, .1, 100);
  scene.environment = pmrem(renderer);
  const T = { concrete: canvasTex(512, 512, (g, w, h) => speckle(g, w, h, '#e4e1db', .55, 31)) };
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a857c, 1.1));
  const key = new THREE.DirectionalLight(0xfff3e4, 2.6); key.position.set(-4, 8, 6); key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 30 }); key.shadow.normalBias = .02; key.shadow.radius = 6;
  const fill = new THREE.DirectionalLight(0xffd7b0, .8); fill.position.set(6, 3, -4);
  scene.add(key, fill);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: .16 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const ring = new THREE.Group(); scene.add(ring);
  const plinthG = new THREE.CylinderGeometry(.62, .68, .38, 64); plinthG.translate(0, .19, 0); uvWorld(plinthG, .6);
  const plinthM = new THREE.MeshStandardMaterial({ map: T.concrete, roughness: .85 });
  const cardG = new THREE.BoxGeometry(1.5, 1.125, .05);
  const edgeM = new THREE.MeshStandardMaterial({ color: 0xf4f3ef, roughness: .6 }), backM = new THREE.MeshStandardMaterial({ color: 0x1b1b1b, roughness: .5 });
  const barM = new THREE.MeshStandardMaterial({ color: 0xE87532, roughness: .4 });
  const loader = new THREE.TextureLoader();
  let items = [], sel = 0, angle = 0, angleT = 0, R = 3, hover = -1;
  const small = () => cv.clientWidth < 560;

  function iconTex(p) {
    return canvasTex(640, 480, (g, w, h) => {
      g.fillStyle = '#2a2a28'; g.fillRect(0, 0, w, h); g.fillStyle = '#E87532'; g.fillRect(0, h - 10, w, 10);
      g.fillStyle = '#f2f0eb'; g.font = '600 44px Oswald, Arial Narrow, sans-serif'; g.textAlign = 'center'; g.fillText(String(p.name).toUpperCase().slice(0, 26), w / 2, h / 2 + 14);
    });
  }
  function clear() {
    items.forEach(it => { it.front.map && it.front.map.dispose(); it.front.dispose(); ring.remove(it.g); });
    items = [];
  }
  function build(list) {
    clear();
    const n = list.length; if (!n) return;
    R = small() ? 2.5 : 3.1;
    list.forEach((p, i) => {
      const g = new THREE.Group(), a = i / n * Math.PI * 2;
      g.position.set(Math.sin(a) * R, 0, Math.cos(a) * R); g.rotation.y = a;
      const pl = new THREE.Mesh(plinthG, plinthM); pl.castShadow = pl.receiveShadow = true; g.add(pl);
      const front = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .45, metalness: 0 });
      const url = window.LJ.imgOf(p);
      if (url) loader.load(url, t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); front.map = t; front.needsUpdate = true; need(); });
      else { front.map = iconTex(p); }
      const card = new THREE.Mesh(cardG, [edgeM, edgeM, edgeM, edgeM, front, backM]); card.castShadow = true;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(.5, .035, .052), barM); bar.position.set(-.5, -.5625 + .05, .001); card.add(bar);
      card.position.y = .38 + .14 + .5625; card.rotation.x = -.04; g.add(card);
      card.userData.i = i; ring.add(g);
      items.push({ g, card, front, lift: 0, dim: 1, a });
    });
  }
  function toAngle(i) { const n = items.length; if (!n) return; const a = -i / n * Math.PI * 2; let d = a - angleT; d = Math.atan2(Math.sin(d), Math.cos(d)); angleT += d; }

  let W = 1, H = 1;
  function resize() { W = Math.max(1, cv.clientWidth); H = Math.max(1, cv.clientHeight); renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75)); renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix(); need(); }
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  let running = false, visible = false, dirty = true, t0 = performance.now(), time = 0;
  function loop(now) {
    const dt = Math.min((now - t0) / 1000, .1); t0 = now; time += dt;
    const k = 1 - Math.exp(-dt * (RM ? 60 : 5));
    angle += (angleT - angle) * k; if (Math.abs(angleT - angle) < 1e-4) angle = angleT;
    ring.rotation.y = angle;
    mouse.x += (mouse.tx - mouse.x) * k; mouse.y += (mouse.ty - mouse.y) * k;
    const dist = R + (small() ? 6.4 : 5.6);
    camera.position.set(mouse.x * .6, 1.9 + mouse.y * .3, dist); camera.lookAt(0, 1.05, 0);
    items.forEach((it, i) => {
      const on = i === sel, hv = i === hover && !on;
      it.lift += ((on ? .26 : hv ? .1 : 0) - it.lift) * k;
      it.dim += ((on ? 1 : .62) - it.dim) * k;
      it.card.position.y = .38 + .14 + .5625 + it.lift + (RM ? 0 : Math.sin(time * 1.1 + i) * .025);
      /* cada tarjeta gira para mirar a la cámara: en los lados se ve la foto, no el reverso */
      const wa = angle + it.a, px = Math.sin(wa) * R, pz = Math.cos(wa) * R;
      let face = Math.atan2(camera.position.x - px, camera.position.z - pz) - wa; face = Math.atan2(Math.sin(face), Math.cos(face));
      it.card.rotation.set(-.04 + (on ? mouse.y * -.06 : 0), face + (on ? mouse.x * .12 : 0), 0);
      const s = 1 + it.lift * .35; it.card.scale.setScalar(s);
      it.front.color.setScalar(it.dim);
    });
    renderer.render(scene, camera);
    const settled = Math.abs(angleT - angle) < 1e-4 && Math.abs(mouse.tx - mouse.x) < 1e-3 && Math.abs(mouse.ty - mouse.y) < 1e-3;
    if (visible && !D.hidden && (!settled || dirty || !RM)) { dirty = false; requestAnimationFrame(loop); } else running = false;
  }
  function need() { dirty = true; if (!running && visible) { running = true; t0 = performance.now(); requestAnimationFrame(loop); } }

  /* arrastrar para girar, tocar para elegir */
  const ray = new THREE.Raycaster(), v2 = new THREE.Vector2();
  const hit = e => { const r = cv.getBoundingClientRect(); v2.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(v2, camera); const h = ray.intersectObjects(items.map(i => i.card), false)[0]; return h ? h.object.userData.i : -1; };
  let down = null;
  cv.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, a: angleT, drag: false, id: e.pointerId }; });
  cv.addEventListener('pointermove', e => {
    const r = cv.getBoundingClientRect();
    mouse.tx = ((e.clientX - r.left) / r.width - .5) * 2; mouse.ty = -((e.clientY - r.top) / r.height - .5) * 2;
    if (down) {
      const dx = e.clientX - down.x;
      if (!down.drag && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(e.clientY - down.y)) { down.drag = true; cv.setPointerCapture(down.id); cv.classList.add('drag'); }
      if (down.drag) angleT = down.a + dx * .007;
    } else if (FINE) { const h = hit(e); if (h !== hover) { hover = h; cv.style.cursor = h >= 0 ? 'pointer' : ''; } }
    need();
  });
  const end = e => {
    if (!down) return;
    if (down.drag) { const n = items.length, i = ((Math.round(-angleT / (Math.PI * 2) * n) % n) + n) % n; window.LJ.scSelect(i); }
    else { const h = hit(e); if (h >= 0) window.LJ.scSelect(h); }
    cv.classList.remove('drag'); down = null; need();
  };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', () => { down = null; cv.classList.remove('drag'); });
  cv.addEventListener('pointerleave', () => { mouse.tx = mouse.ty = 0; hover = -1; need(); });

  const sync = d => {
    if (!d) return;
    if (d.rebuild || d.items.length !== items.length) build(d.items);
    sel = d.i; toAngle(sel); need();
  };
  D.addEventListener('lj:sc', e => sync(e.detail));
  new ResizeObserver(resize).observe(cv);
  new IntersectionObserver(e => { visible = e[0].isIntersecting; if (visible) need(); }, { rootMargin: '120px 0px' }).observe(stage);
  addEventListener('pagehide', e => { if (e.persisted) return; clear(); disposeScene(scene); renderer.dispose(); });
  resize();
  sync(window.LJ.scState());
  stage.classList.add('gl');
}

/* 5. Animaciones de las secciones */
function sections() {
  if (!gsap || !ST) return;
  const mm = gsap.matchMedia();

  /* Categorías: galería horizontal fijada en computadora */
  const cats = $('#categorias'), track = $('#catsTrack'), bar = $('.cats-bar i');
  mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
    cats.classList.add('pin');
    const dist = () => Math.max(0, track.scrollWidth - innerWidth);
    const setH = () => { cats.style.height = (dist() + innerHeight) + 'px'; };
    setH(); ST.addEventListener('refreshInit', setH);
    const cards = $$('.cc', track);
    const tw = gsap.to(track, {
      x: () => -dist(), ease: 'none',
      scrollTrigger: {
        trigger: cats, start: 'top top', end: 'bottom bottom', scrub: .7, invalidateOnRefresh: true,
        onUpdate: s => { if (bar) bar.style.transform = `scaleX(${s.progress.toFixed(4)})`; }
      },
      onUpdate: () => {
        const vw = innerWidth;
        cards.forEach(c => { const r = c.getBoundingClientRect(); if (r.right < -50 || r.left > vw + 50) return; const k = (r.left + r.width / 2 - vw / 2) / vw; c.style.setProperty('--px-img', (-7 - k * 9).toFixed(2) + '%'); });
      }
    });
    return () => { ST.removeEventListener('refreshInit', setH); cats.classList.remove('pin'); cats.style.height = ''; tw.scrollTrigger && tw.scrollTrigger.kill(); tw.kill(); gsap.set(track, { clearProps: 'x' }); };
  });

  /* Profundidad al pasar el cursor por tarjetas de categoría */
  if (FINE && !RM) $$('.cc').forEach(c => {
    const inner = $('.cc-in', c);
    c.addEventListener('pointermove', e => { const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5; inner.style.transform = `rotateY(${(x * 7).toFixed(2)}deg) rotateX(${(-y * 5).toFixed(2)}deg) translateZ(14px)`; });
    c.addEventListener('pointerleave', () => { inner.style.transform = ''; });
  });

  mm.add('(prefers-reduced-motion: no-preference)', () => {
    /* Transición del exhibidor al catálogo: el catálogo sube como una lámina */
    gsap.fromTo('#catalogo .sheet', { scale: .94, borderRadius: 36, y: 40 }, { scale: 1, borderRadius: 0, y: 0, ease: 'none', scrollTrigger: { trigger: '#catalogo', start: 'top bottom', end: 'top 30%', scrub: .6 } });
    /* Diferenciadores: capas a distinta profundidad */
    $$('#nosotros [data-depth]').forEach(el => {
      const d = +el.dataset.depth;
      gsap.fromTo(el, { y: 90 * d }, { y: -50 * d, ease: 'none', scrollTrigger: { trigger: '#nosotros', start: 'top bottom', end: 'bottom top', scrub: .8 } });
    });
    gsap.fromTo('#nosotros .dif-t', { scale: 1.12, opacity: .2 }, { scale: 1, opacity: 1, ease: 'none', scrollTrigger: { trigger: '#nosotros', start: 'top 85%', end: 'top 20%', scrub: .6 } });
    gsap.fromTo('#nosotros .photo-bg', { scale: 1.18 }, { scale: 1, ease: 'none', scrollTrigger: { trigger: '#nosotros', start: 'top bottom', end: 'bottom top', scrub: true } });
    /* Encabezado del exhibidor: el fondo se aclara al entrar */
    gsap.fromTo('#productos .sc-stage', { y: 60, rotateX: 8, transformPerspective: 1200 }, { y: 0, rotateX: 0, ease: 'none', scrollTrigger: { trigger: '#productos', start: 'top bottom', end: 'top 25%', scrub: .6 } });
  });

  /* Botones principales con atracción al cursor */
  if (FINE && !RM) $$('.btn.o, .btn.k, .qbtn').forEach(b => {
    b.addEventListener('pointermove', e => { const r = b.getBoundingClientRect(); gsap.to(b, { x: (e.clientX - r.left - r.width / 2) * .18, y: (e.clientY - r.top - r.height / 2) * .28, duration: .4, ease: 'power3.out' }); });
    b.addEventListener('pointerleave', () => gsap.to(b, { x: 0, y: 0, duration: .6, ease: 'elastic.out(1,.5)' }));
  });

  /* Las imágenes y la galería cargan tarde: se recalculan medidas cuando terminan */
  addEventListener('load', () => ST.refresh());
}

/* Arranque */
function boot() {
  const sec = $('#inicio');
  if (HAS_GL) {
    try {
      if (LIVE) sec.classList.remove('static');
      hero();
    } catch (e) { console.warn('Escena 3D no disponible:', e); sec.classList.add('static'); root.classList.replace('gl', 'no-gl'); }
  }
  chapters();
  sections();
  if (HAS_GL && !SOFT) { try { showcase(); } catch (e) { console.warn('Exhibidor 3D no disponible:', e); } }
  if (ST) requestAnimationFrame(() => ST.refresh());
}
boot();
