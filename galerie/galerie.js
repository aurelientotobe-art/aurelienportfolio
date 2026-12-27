// Galerie 3D : la scène, les caméras et les animations viennent de Blender (blender/galerie.py).
// Le défilement fait avancer la timeline ; la souris ajoute la parallaxe et l'inclinaison.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Reflector } from 'three/addons/objects/Reflector.js';

const BASE = new URL('.', import.meta.url).href;
const sec = document.getElementById('galerie');
const pin = sec.querySelector('.g3-pin'), canvas = document.getElementById('g3-canvas'), root = document.documentElement;
const caps = [...sec.querySelectorAll('.g3-cap')], load = sec.querySelector('.g3-load'), tip = sec.querySelector('.g3-tip');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(hover: none)').matches;

// Repères identiques au script Blender
const D = 14, F = 100, F0 = 100, FPS = 30, GA = 60, GB = F0 + F * 8 + 10, END = GB + 80;   // GA→GB : portion jouée par la galerie
const FLOOR = { w: 24, l: 180, y: -38 };
const ST = [
  { id: 'food', word: 'FOOD', col: 0x3d8dff }, { id: 'koboon', word: 'KOBOON', col: 0xffa31a }, { id: 'foot', word: 'MATCH', col: 0x4d78ff }, { id: 'graph', word: 'STORY', col: 0xff5a00 },
  { id: 'mada', word: 'MADA', col: 0x12b36b }, { id: 'data', word: 'DATA', col: 0xff1430 }, { id: 'ciao', word: 'CIAO', col: 0x8a35ff }, { id: 'logo', word: 'LOGO', col: 0xffb27a },
];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); }
catch (e) { root.classList.remove('g3d'); throw e; }
sec.hidden = false;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
const maxDpr = touch ? 1.75 : 2;
let dpr = Math.min(devicePixelRatio, maxDpr);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);
scene.fog = new THREE.Fog(0x000000, 9, 25);
const camera = new THREE.PerspectiveCamera(36, 1, .05, 60);

// Studio de reflets : grandes boîtes à lumière visibles dans le métal et le verre
{
  const env = new THREE.Scene();
  const strip = (x, y, z, w, h, p, c = 0xffffff) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(p), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m);
  };
  strip(-6, 2, 1, 1.4, 9, 9); strip(6, 2, 2, 1, 9, 6, 0xfff0e2); strip(0, 7, 0, 9, 2, 5); strip(3, 1, -7, 5, 1, 4, 0xff7a33); strip(0, 1, 8, 1.2, 6, 1.5);
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(env, .03).texture; pm.dispose();
  scene.environmentIntensity = .75;
}
const key = new THREE.DirectionalLight(0xfff1e4, 1.6); scene.add(key, key.target);
const rim = new THREE.PointLight(0xffffff, 60, 16, 1.8); scene.add(rim);

// ---------- chargement ----------
const mgr = new THREE.LoadingManager();
mgr.onProgress = (u, n, t) => { load.textContent = `${Math.round(n / t * 100)}`; };
const tl = new THREE.TextureLoader(mgr);
const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
const tex = (n, flip = false) => { const t = tl.load(BASE + n); t.colorSpace = THREE.SRGBColorSpace; t.flipY = flip; t.anisotropy = aniso; return t; };

const items = [], decor = [], neons = [];
let mixer, camD, camM, floor, dust;

// ---------- sol : lumière cuite par Cycles + reflet flouté ----------
const buildFloor = () => {
  const light = tex('sol.webp?v=2', true);
  const g = new THREE.PlaneGeometry(FLOOR.w, FLOOR.l);
  const res = touch ? .4 : .5;
  floor = new Reflector(g, {
    textureWidth: innerWidth * res, textureHeight: innerHeight * res, multisample: 0, clipBias: .002,
    shader: {
      name: 'SolGalerie',
      uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uLight: { value: null }, uEye: { value: new THREE.Vector3() } },
      vertexShader: `uniform mat4 textureMatrix; varying vec4 vP; varying vec2 vUv; varying vec3 vW;
        void main(){ vUv = uv; vP = textureMatrix * vec4(position,1.); vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform sampler2D tDiffuse, uLight; uniform vec3 uEye; varying vec4 vP; varying vec2 vUv; varying vec3 vW;
        void main(){
          vec2 p = vP.xy / vP.w; vec3 r = vec3(0.); float s = 0.;
          for (int i = -3; i <= 3; i++) for (int j = -1; j <= 1; j++) { float w = exp(-float(i*i)*.18 - float(j*j)*.5); r += texture2D(tDiffuse, p + vec2(float(j)*.0022, float(i)*.0045)).rgb * w; s += w; }
          r /= s;
          vec3 v = normalize(uEye - vW); float fr = mix(.16, .62, pow(1. - max(v.y, 0.), 3.));
          vec3 l = texture2D(uLight, vUv).rgb;
          float d = distance(uEye, vW); float fog = 1. - smoothstep(9., 25., d);
          float edge = smoothstep(0., .16, vUv.x) * smoothstep(1., .84, vUv.x);
          gl_FragColor = vec4((l * .30 * edge + r * fr) * fog, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    },
  });
  floor.material.uniforms.uLight.value = light;
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, -(FLOOR.y + FLOOR.l / 2));
  scene.add(floor);
};

// ---------- titres géants derrière les projets (police du site) ----------
const words = [];
const buildWords = () => ST.forEach((s, i) => {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 512;
  const x = c.getContext('2d'); x.font = '800 400px Syne, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  const w = x.measureText(s.word).width; x.setTransform(1980 / w, 0, 0, 1, 1024, 270); x.fillStyle = '#fff'; x.fillText(s.word, 0, 0);
  const t = new THREE.CanvasTexture(c); t.anisotropy = aniso; t.colorSpace = THREE.SRGBColorSpace;
  const g = new THREE.Group(), geo = new THREE.PlaneGeometry(8.2, 2.5), mats = [];
  for (let k = 7; k >= 0; k--) {           // épaisseur : tranches empilées
    const m = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, color: k ? new THREE.Color(s.col).multiplyScalar(.42 - k * .035) : new THREE.Color(0xf6efea).multiplyScalar(.72) });
    const p = new THREE.Mesh(geo, m); p.position.set(0, 0, -k * .045); p.renderOrder = -k; g.add(p); mats.push(m);
  }
  g.position.set(0, 3.0, -(i * D + 3.4)); scene.add(g); words.push({ g, mats });
});

// ---------- faisceaux de lumière ----------
const beams = [];
const buildBeams = () => {
  const geo = new THREE.CylinderGeometry(.05, 1.5, 7, 40, 1, true); geo.translate(0, -3.5, 0);
  const add = (i, x, z, rx, rz, c, p) => {
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { c: { value: new THREE.Color(c) }, p: { value: p }, k: { value: 0 } },
      vertexShader: 'varying vec2 vUv; varying vec3 n, v; void main(){ vUv=uv; vec4 m=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); v=normalize(-m.xyz); gl_Position=projectionMatrix*m; }',
      fragmentShader: 'uniform vec3 c; uniform float p,k; varying vec2 vUv; varying vec3 n, v; void main(){ float e=pow(abs(dot(normalize(n),normalize(v))),2.2); gl_FragColor=vec4(c*e*pow(vUv.y,1.7)*p*k,1.); }',
    });
    const b = new THREE.Mesh(geo, m); b.position.set(x, 5.6, -(i * D + z)); b.rotation.set(rx, 0, rz); b.userData = { i, rz, s: Math.random() * 6 }; scene.add(b); beams.push(b);
  };
  ST.forEach((s, i) => {
    if (i === 2) [-4.4, -2.2, 2.2, 4.4].forEach(x => add(i, x, 2.6, .12, x * -.09, 0xcfe0ff, .5));
    else { add(i, -3.6, 1.6, .1, .42, s.col, .42); add(i, 3.6, 1.6, .1, -.42, 0xffe2c8, .22); }
  });
  add(-1, -3.8, -17, .1, .4, 0xff5a00, .4); add(-1, 3.8, -13, .1, -.4, 0xffd9c0, .22);
  add(8, -4, 5, .1, .4, 0xff5a00, .5); add(8, 4, 5, .1, -.4, 0xff8a4a, .34);
};

const buildDust = () => {
  const n = touch ? 500 : 1100, p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { p[i * 3] = (Math.random() - .5) * 13; p[i * 3 + 1] = Math.random() * 5.5; p[i * 3 + 2] = 32 - Math.random() * 162; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), r = x.createRadialGradient(16, 16, 0, 16, 16, 16);
  r.addColorStop(0, '#fff'); r.addColorStop(1, '#fff0'); x.fillStyle = r; x.fillRect(0, 0, 32, 32);
  dust = new THREE.Points(g, new THREE.PointsMaterial({ size: .035, map: new THREE.CanvasTexture(c), transparent: true, opacity: .5, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffe6d2 }));
  scene.add(dust);
};

// glace : bords lumineux, centre transparent
const ice = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: 'varying vec3 n, v; void main(){ vec4 m=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); v=normalize(-m.xyz); gl_Position=projectionMatrix*m; }',
  fragmentShader: 'varying vec3 n, v; void main(){ vec3 N=normalize(n), V=normalize(v); float f=pow(1.-max(dot(N,V),0.),2.4); float s=pow(max(dot(reflect(-V,N),normalize(vec3(-.5,.8,.4))),0.),26.); gl_FragColor=vec4(mix(vec3(.45,.3,1.),vec3(.8,.95,1.),f)*(f*.95+.05)+s*.9,1.); }',
});
const setup = gltf => {
  const root = gltf.scene; scene.add(root);
  root.traverse(o => {
    if (/^it_[a-z]+_\d+$/.test(o.name)) items.push(o);
    else if (/^de_[a-z]+_\d+$/.test(o.name)) decor.push(o);
    else if (o.name.startsWith('neon_')) neons.push(o);
    if (o.name === 'Cam_Ordi') camD = o; if (o.name === 'Cam_Mobile') camM = o;
    if (!o.isMesh) return;
    if (o.name.startsWith('neon_')) o.material = new THREE.MeshBasicMaterial({ color: o.material.emissive.clone().lerp(new THREE.Color(1, 1, 1), .25) });
    if (o.material.name === 'glace') o.material = ice;
    if (o.name.startsWith('scr_')) {
      const n = o.name.slice(4);
      o.material = new THREE.MeshBasicMaterial({ map: tex(`tex/${n}.webp`), toneMapped: false });
      o.userData.shot = n;
    }
  });
  const ids = ST.map(s => s.id);
  neons.filter(o => /apropos|contact/.test(o.name)).forEach(o => o.material.color.multiplyScalar(.4));   // discrets derrière les textes
  neons.forEach(o => { const n = o.name.slice(5); o.userData.st = n === 'apropos' ? -1 : n === 'contact' ? 8 : ids.indexOf(n); });
  items.forEach(o => {
    o.userData.st = ids.indexOf(o.name.split('_')[1]); o.userData.hx = o.userData.hy = o.userData.hs = 0;
    o.traverse(c => { c.userData.item = o; if (c.userData.shot) o.userData.shot = c.userData.shot; });
  });
  decor.forEach(o => { o.userData.st = ids.indexOf(o.name.split('_')[1]); });
  mixer = new THREE.AnimationMixer(root);
  gltf.animations.forEach(a => { a.duration = END / FPS; mixer.clipAction(a).play(); });
};

// ---------- défilement : tout le site avance sur une seule timeline Blender ----------
const about = document.getElementById('a-propos'), contact = document.getElementById('contact');
const layers = [about, sec, contact];
// le relief ne décale pas la mise en page : chaque bloc s'agrandit autour du centre de la page
document.querySelectorAll('.d3 .stage > :is(.sy, .sy-m, .ccard)').forEach(e => { e.style.transformOrigin = `${960 - e.offsetLeft}px ${540 - e.offsetTop}px`; });
const range = () => sec.offsetHeight - innerHeight;
const topOf = i => sec.offsetTop + (F0 + i * F + 26 - GA) / (GB - GA) * range();     // position « pause » du projet i
const frameAt = y => {
  const g0 = sec.offsetTop, g1 = g0 + range(), a0 = about.offsetTop - innerHeight * .6, end = document.documentElement.scrollHeight - innerHeight;
  if (y <= g0) return GA * clamp((y - a0) / (g0 - a0));
  if (y <= g1) return GA + (y - g0) / (g1 - g0) * (GB - GA);
  return GB + (END - GB) * clamp((y - g1) / Math.max(1, end - g1));
};
let cur = 0, mx = 0, my = 0, sx = 0, sy = 0, hot = null, running = false, ready = false, portrait = false, curCap = -1, last = 0, slow = .016, seen = 0;
const say = d => dispatchEvent(new CustomEvent('g3', { detail: d }));   // écouté par le son (vivant.js)
let vel = 0, fov = 36;                      // élan du défilement
let dive = null, sheet = null;              // plongée en cours, fiche ouverte
let vw = 0, vh = 0;

const resize = force => {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h || (force !== true && w === vw && h === vh)) return;
  vw = w; vh = h;
  renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
  portrait = w / h < .85;
  camera.aspect = w / h;
  // garde la largeur du cadre Blender (16:9) sur les fenêtres plus carrées
  camera.fov = fov = portrait ? 46 : w / h >= 16 / 9 ? 36 : 2 * Math.atan(Math.tan(18 * Math.PI / 180) * (16 / 9) / (w / h)) * 180 / Math.PI;
  // cadre décalé vers le haut : la légende respire en bas
  camera.setViewOffset(w, h, 0, h * (portrait ? .12 : .10), w, h);
  const q = (touch ? .4 : .5) * Math.min(dpr, 1.5); floor.getRenderTarget().setSize(w * q, h * q);
};

const ray = new THREE.Raycaster(), v2 = new THREE.Vector2();
const pick = (x, y) => {
  v2.set(x / vw * 2 - 1, -(y / vh) * 2 + 1);
  ray.setFromCamera(v2, camera);
  const hit = ray.intersectObjects(items.filter(o => o.visible), true)[0];
  return hit && hit.distance < 12 ? hit.object.userData.item : null;
};

const inView = () => scrollY + innerHeight > about.offsetTop;
const wake = () => { if (ready && !running && inView() && !(sheet && !dive)) { running = true; last = performance.now(); requestAnimationFrame(frame); } };
const dp = new THREE.Vector3(), dq = new THREE.Quaternion(), dn = new THREE.Vector3(), tint = ST.map(s => new THREE.Color(s.col));

const frame = now => {
  if (!inView() || (sheet && !dive)) { running = false; return; }
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (now - last) / 1000 || .016); last = now;
  // machine lente : on baisse la définition plutôt que la fluidité
  if (!document.hasFocus()) { seen = 0; slow = .016; } else slow = slow * .95 + dt * .05;
  if (++seen > 90 && slow > .026 && dpr > 1) { dpr = Math.max(1, dpr * .8); seen = 0; slow = .016; resize(true); }
  const tg = frameAt(scrollY);
  const was = cur;
  cur = calm ? tg : cur + (tg - cur) * (1 - Math.exp(-dt * 7));
  if (Math.abs(tg - cur) < .01) cur = tg;
  vel += (clamp((cur - was) / Math.max(dt, .008) / 90, -1, 1) - vel) * (1 - Math.exp(-dt * 5));
  const f = cur, t = now / 1000;
  // le mixer n'écrit que les valeurs qui changent : on retire d'abord nos décalages
  items.forEach(o => { const u = o.userData; if (u.p) { o.position.copy(u.p); o.quaternion.copy(u.q); } });
  mixer.setTime(Math.min(f / FPS, END / FPS - 1e-3));
  items.forEach(o => { const u = o.userData; (u.p ||= new THREE.Vector3()).copy(o.position); (u.q ||= new THREE.Quaternion()).copy(o.quaternion); });

  // caméra Blender + parallaxe souris
  const c = portrait ? camM : camD; c.updateWorldMatrix(true, false);
  c.matrixWorld.decompose(camera.position, camera.quaternion, camera.scale); camera.scale.set(1, 1, 1);
  const k = 1 - Math.exp(-dt * 4); sx += (mx - sx) * k; sy += (my - sy) * k;
  if (!calm) {
    camera.translateX(sx * .38 + Math.sin(t * .45) * .03); camera.translateY(-sy * .2 + Math.sin(t * .6) * .02);
    camera.rotateY(sx * .035); camera.rotateX(-sy * .02);
    camera.rotateZ(vel * -.022); camera.fov = fov + Math.abs(vel) * 2.2;      // la caméra penche et s'ouvre à peine avec l'élan
    if (Math.abs(mx - sx) + Math.abs(my - sy) > .002) layers.forEach(l => { l.style.setProperty('--mx', sx.toFixed(3)); l.style.setProperty('--my', sy.toFixed(3)); });
  }

  const pos = (f - F0) / F;                                   // étape courante, en continu
  items.forEach(o => {
    const s = o.userData, l = f - F0 - s.st * F;
    o.visible = l > -40 && l < 84; if (!o.visible) return;
    const h = 1 - Math.exp(-dt * 8), on = o === hot && !dive;
    s.hs += ((on ? 1 : 0) - s.hs) * h; s.hx += ((on ? sx : 0) - s.hx) * h; s.hy += ((on ? sy : 0) - s.hy) * h;
    if (s.base === undefined) s.base = o.scale.x;
    o.scale.setScalar(s.base * (1 + s.hs * .06) * smooth(-40, -14, l));
    o.translateZ(s.hs * .28);
    o.rotateY(s.hx * .35); o.rotateX(s.hy * .22 + s.hs * -.03);
    if (!calm) { o.position.y += Math.sin(t * .9 + o.id) * .018; o.rotateX(vel * .09); o.rotateZ(vel * .035 * (o.id % 2 ? 1 : -1)); }
  });

  // plongée : la caméra entre dans le visuel cliqué, puis la fiche prend le relais
  if (dive) {
    dive.k = clamp(dive.k + dt / .95 * dive.dir);
    const e = dive.k < .5 ? 4 * dive.k ** 3 : 1 - (-2 * dive.k + 2) ** 3 / 2, o = dive.o;
    o.updateWorldMatrix(true, false); o.getWorldPosition(dp); o.getWorldQuaternion(dq);
    dn.set(0, 0, 1).applyQuaternion(dq);
    camera.position.lerp(dp.addScaledVector(dn, portrait ? 1.5 : 1.15), e); camera.quaternion.slerp(dq, e);
    if (dive.dir > 0 && dive.k > .72 && dive.done) { dive.done(); dive.done = null; }
    if (dive.dir > 0 && dive.k >= 1 && performance.now() > dive.t + 1500) dive = null;
    else if (dive.dir < 0 && dive.k <= 0) dive = null;
  }
  camera.updateProjectionMatrix(); camera.updateMatrixWorld();

  decor.forEach(o => { const l = f - F0 - o.userData.st * F; o.visible = l > -34 && l < 100; });
  neons.forEach(o => { const i = o.userData.st; o.visible = i === -1 ? !portrait && f < 100 : i === 8 ? !portrait && pos > 6.9 : pos > i - 1.1 && pos < i + 1.1; });
  words.forEach((w, i) => {
    const l = f - F0 - i * F, a = smooth(-34, 4, l) * (1 - smooth(66, 84, l));
    w.g.visible = a > .002; w.mats.forEach(m => { m.opacity = a; });
    w.g.position.y = 2.55 + (1 - smooth(-34, 10, l)) * -1.2; w.g.position.x = sx * -.25;
    w.g.scale.setScalar(portrait ? .42 : 1); if (portrait) { w.g.position.x += camera.position.x * .8; w.g.position.y += .35; }
  });
  beams.forEach(b => {
    const u = b.userData, l = f - F0 - u.i * F, a = u.i < 0 ? 1 - smooth(20, 80, f) : smooth(-30, 10, l) * (u.i > 7 ? 1 : 1 - smooth(68, 92, l));
    b.visible = a > .002; b.material.uniforms.k.value = a; if (!calm) b.rotation.z = u.rz + Math.sin(t * .35 + u.s) * .06;
  });
  const n = clamp(Math.round(pos - .15), 0, ST.length - 1);
  rim.color.lerp(tint[n], k); rim.position.set(2.6, 4, -(n * D + 2.2));
  key.position.set(camera.position.x - 3, 5.5, camera.position.z + 1); key.target.position.set(0, 1.2, camera.position.z - 7);
  if (!calm) dust.position.y = Math.sin(t * .12) * .3;
  floor.material.uniforms.uEye.value.copy(camera.position);

  const lc = f - F0 - n * F, cap = !dive && lc > -14 && lc < 66 ? n : -1;
  if (cap !== curCap) { curCap = cap; caps.forEach((e, i) => e.classList.toggle('on', i === cap)); if (cap >= 0) say('passe'); }
  renderer.render(scene, camera);
};

// ---------- fiches projet (version à plat) ----------
const IDS = ST.map(s => s.id), HASH = '#projet-';
const idOf = h => { const i = IDS.indexOf(h.replace(HASH, '')); return h.startsWith(HASH) && i >= 0 ? i : -1; };
const sheetEl = i => document.getElementById(`case-${IDS[i]}`);
const jump = y => scrollTo({ top: y, behavior: 'instant' });
const go = y => scrollTo({ top: y, behavior: calm ? 'auto' : 'smooth' });
const others = () => [...document.body.children].filter(e => !e.matches('.case, .lb, .pm, script'));
const showSheet = i => {
  const el = sheetEl(i), old = sheet;
  if (old === el) return;
  if (!dive) say('plonge');
  sheet = el; el.classList.add('open'); el.scrollTop = 0; void el.offsetWidth; el.classList.add('show');
  document.body.classList.add('in-case'); others().forEach(e => { e.inert = true; });
  if (old) { old.classList.remove('show'); setTimeout(() => old !== sheet && old.classList.remove('open'), 550); }
  el.querySelector('[data-back]').focus({ preventScroll: true });
};
const hideSheet = () => {
  if (!sheet) return;
  say('sort');
  const el = sheet, st = IDS.indexOf(el.dataset.key); sheet = null;
  el.classList.remove('show'); setTimeout(() => el !== sheet && el.classList.remove('open'), 550);
  document.body.classList.remove('in-case'); others().forEach(e => { e.inert = false; });
  // la caméra ressort du visuel, au même endroit du parcours
  const o = heart(st);
  dive = o && !calm ? { o, k: 1, dir: -1 } : null;
  wake();
};
let lastItem = null;
const heart = st => lastItem && lastItem.userData.st === st ? lastItem : items.filter(o => o.userData.st === st).sort((a, b) => Math.abs(a.position.x) - Math.abs(b.position.x))[0];
const openSheet = (i, o) => {
  if (dive && dive.dir > 0) return;
  history.pushState({ g3: 1 }, '', HASH + IDS[i]);
  sec.classList.remove('hot'); hot = null;
  if (!o || calm || !ready) { lastItem = o || null; return showSheet(i); }
  lastItem = o; document.body.classList.add('in-case');
  say('plonge');
  dive = { o, k: 0, dir: 1, t: performance.now(), done: () => showSheet(i) }; wake();
};
const closeSheet = () => { if (history.state?.g3) history.back(); else { history.replaceState(null, '', location.pathname + location.search); hideSheet(); } };
const sync = () => {
  const i = idOf(location.hash);
  if (i < 0) { if (dive && dive.dir > 0 && !sheet) { dive.dir = -1; dive.done = null; document.body.classList.remove('in-case'); } return hideSheet(); }
  jump(topOf(i)); cur = frameAt(scrollY); lastItem = null; showSheet(i);
};
addEventListener('popstate', sync);
history.scrollRestoration = 'manual';

document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#"]'); if (!a || e.metaKey || e.ctrlKey) return;
  const h = a.getAttribute('href');
  if (a.matches('[data-back]')) { e.preventDefault(); return closeSheet(); }
  if (a.matches('[data-next]')) {                      // projet suivant : le parcours suit derrière la fiche
    e.preventDefault(); const i = idOf(h); history.replaceState(history.state, '', h);
    lastItem = null; jump(topOf(i)); cur = frameAt(scrollY); return showSheet(i);
  }
  if (idOf(h) >= 0) { e.preventDefault(); const i = idOf(h); return openSheet(i, heart(i)); }
  if (a.dataset.stop) { e.preventDefault(); return go(topOf(+a.dataset.stop)); }
  const c = h.length > 1 && document.querySelector(h)?.closest('.case');   // anciens liens vers les pages à plat → arrêt 3D du projet
  if (c) { e.preventDefault(); go(topOf(IDS.indexOf(c.dataset.key))); }
});

// ---------- démarrage ----------
const idle = () => new Promise(ok => (window.requestIdleCallback || (f => setTimeout(f, 30)))(ok, { timeout: 400 }));
const introDone = () => new Promise(ok => { const w = () => document.querySelector('.intro') ? setTimeout(w, 120) : ok(); w(); });
const start = async () => {
  await introDone();                         // laisse l'intro du site parfaitement fluide
  if (idOf(location.hash) >= 0) sync();      // lien direct vers une fiche
  await Promise.all([document.fonts.load('800 100px Syne', 'KOBOON'), new Promise((ok, ko) => {
    new GLTFLoader(mgr).load(BASE + 'galerie.glb?v=2', g => { setup(g); ok(); }, undefined, ko);
    buildFloor();
  })]);
  buildWords(); buildBeams(); buildDust(); resize(true);
  // envoie les textures à la carte graphique une par une, puis compile les matériaux
  const maps = []; scene.traverse(o => { if (o.isMesh && o.userData.shot) maps.push(o.material.map); });
  for (const m of maps) { for (let n = 0; !m.image && n < 200; n++) await new Promise(ok => setTimeout(ok, 50)); await idle(); if (m.image) renderer.initTexture(m); }
  await renderer.compileAsync(scene, camera).catch(() => {});
  ready = true; cur = frameAt(scrollY); root.classList.add('g3-on'); sec.classList.add('ready');

  addEventListener('resize', () => { resize(); wake(); });
  addEventListener('scroll', wake, { passive: true });
  addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1;
    if (!running || dive) return;
    hot = e.target === pin ? pick(e.clientX, e.clientY) : null;
    sec.classList.toggle('hot', !!hot);
    if (hot) tip.style.transform = `translate(${e.clientX + 18}px, ${e.clientY + 18}px)`;
  }, { passive: true });
  pin.addEventListener('click', e => { if (e.target !== pin) return; const o = pick(e.clientX, e.clientY); if (o) openSheet(o.userData.st, o); });
  wake();
};

// ---------- navigation : un point par projet + clavier ----------
const nav = document.getElementById('nav'), end = nav.lastElementChild;
const stopDots = ST.map((s, i) => {
  const a = document.createElement('a'); a.href = '#galerie'; a.dataset.stop = i;
  a.title = sheetEl(i).getAttribute('aria-label'); a.setAttribute('aria-label', a.title); nav.insertBefore(a, end); return a;
});
const markDots = () => {
  const m = scrollY + innerHeight / 2, inside = m >= sec.offsetTop && m < sec.offsetTop + sec.offsetHeight;
  if (inside) [...nav.children].forEach(d => d.classList.remove('cur'));
  const n = clamp(Math.round((frameAt(scrollY) - F0) / F - .15), 0, 7);
  stopDots.forEach((d, i) => d.classList.toggle('cur', inside && i === n));
  document.body.classList.toggle('at-contact', scrollY > contact.offsetTop - innerHeight * .45);   // les coordonnées sont déjà à l'écran
};
addEventListener('scroll', markDots, { passive: true });
addEventListener('keydown', e => {
  if (document.querySelector('.lb.open, .pm.open')) return;
  if (sheet) { if (e.key === 'Escape') closeSheet(); return; }
  if (e.target.closest?.('a, button') && e.key === ' ') return;
  const next = ['ArrowDown', 'ArrowRight', 'PageDown', ' '].includes(e.key), prev = ['ArrowUp', 'ArrowLeft', 'PageUp'].includes(e.key);
  if (!next && !prev) return;
  const ys = [about.offsetTop, ...ST.map((_, i) => topOf(i)), contact.offsetTop], y = scrollY;
  let to = null;
  if (next && y >= about.offsetTop - 8) to = ys.find(v => v > y + 8);
  if (prev && y > about.offsetTop + 8) to = [...ys].reverse().find(v => v < y - 8);
  if (to == null) return;
  e.preventDefault(); e.stopImmediatePropagation(); go(to);
}, true);

start().catch(e => { console.error(e); root.classList.remove('g3d', 'g3-on'); hideSheet(); });
