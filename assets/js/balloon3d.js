/* BALLOON — the live voxel balloon. Faces forward, straight string, swells as it climbs (real balloons do:
   the air pressure outside drops), pulses with engine pumps, sheds burning voxels on burns.
   It blinks, its string swings from the knot, it stretches when you scroll fast and spins when you tap it. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/RoomEnvironment.js';

const stage = document.getElementById('stage');
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const root = document.documentElement;

function fail() { root.classList.add('no3d'); }

async function start() {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (e) { return fail(); }
  if (!renderer.getContext()) return fail();
  let model;
  try { model = await (await fetch('/assets/models/balloon.json')).json(); } catch (e) { return fail(); }

  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, innerWidth < 700 ? 1.5 : 1.75));
  stage.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.4;
  const key = new THREE.DirectionalLight(0xffffff, 2.4); key.position.set(-1.2, 1.7, 2.4);
  const fill = new THREE.DirectionalLight(0xbcd6ff, 0.5); fill.position.set(1.6, -0.4, 1.2);
  const hemi = new THREE.HemisphereLight(0xdbe9ff, 0x223a78, 0.75);
  scene.add(key, fill, hemi);

  // the balloon: rounded voxels, exactly the PFP/banner model. The string hangs from a pivot under the knot.
  const vox = model.voxels;
  const KNOT_END = 26;
  const bodyV = vox.filter((v) => v[1] <= KNOT_END), strV = vox.filter((v) => v[1] > KNOT_END);
  const geo = new RoundedBoxGeometry(0.95, 0.95, 0.95, 2, 0.2);
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0 });
  const m4 = new THREE.Matrix4(), col = new THREE.Color();
  function voxMesh(list, oy) {
    const m = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach(([x, y, z, hex], i) => {
      m4.makeTranslation(x, -(y - 12) - oy, z);
      m.setMatrixAt(i, m4);
      m.setColorAt(i, col.set(hex));
    });
    m.instanceMatrix.needsUpdate = true;
    m.instanceColor.needsUpdate = true;
    return m;
  }
  const mesh = voxMesh(bodyV, 0);
  const PIVOT_Y = -(KNOT_END + 0.5 - 12);
  const pivot = new THREE.Group();
  pivot.position.y = PIVOT_Y;
  if (strV.length) pivot.add(voxMesh(strV, PIVOT_Y));
  const balloon = new THREE.Group();
  balloon.add(mesh, pivot);
  const holder = new THREE.Group();   // holder bobs and spins; balloon scales around its body centre
  holder.add(balloon);
  scene.add(holder);

  // eyelids: the top row of each eye takes the colour of the voxel above it for a blink
  const at = new Map(bodyV.map((v, i) => [v[0] + ',' + v[1] + ',' + v[2], i]));
  const lids = [];
  bodyV.forEach(([x, y, z, hex], i) => {
    if (y !== 10 || String(hex).toLowerCase() !== '#16213a') return;
    const up = at.get(x + ',9,' + z);
    lids.push([i, hex, up != null ? bodyV[up][3] : '#ec3438']);
  });
  function lidsShut(shut) {
    lids.forEach(([i, open, closed]) => mesh.setColorAt(i, col.set(shut ? closed : open)));
    mesh.instanceColor.needsUpdate = true;
  }

  // burning voxels that break off the knot
  const PN = 80;
  const pGeo = new THREE.BoxGeometry(0.7, 0.7, 0.7);
  const pMat = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0, emissive: 0x3a0800, emissiveIntensity: 0.6 });
  const parts = new THREE.InstancedMesh(pGeo, pMat, PN);
  parts.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const P = Array.from({ length: PN }, () => ({ life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0, s: 1 }));
  const EMBER = ['#ff706c', '#ec3438', '#c41e2e', '#ffb347', '#ffd23f'];
  P.forEach((p, i) => { parts.setColorAt(i, col.set(EMBER[i % EMBER.length])); m4.makeScale(0, 0, 0); parts.setMatrixAt(i, m4); });
  parts.instanceColor.needsUpdate = true;
  balloon.add(parts);
  let pi = 0;
  function burst(n = 18) {
    for (let k = 0; k < n; k++) {
      const p = P[pi = (pi + 1) % PN];
      p.life = 1; p.x = (Math.random() - 0.5) * 4; p.y = -13 + Math.random() * 1.5; p.z = (Math.random() - 0.5) * 3;
      p.vx = (Math.random() - 0.5) * 9; p.vy = -4 - Math.random() * 7; p.vz = (Math.random() - 0.5) * 6; p.r = Math.random() * 6; p.s = 0.6 + Math.random() * 0.7;
    }
  }
  function sparkle(n = 24) {   // a ring of voxels thrown off the body when you tap it
    for (let k = 0; k < n; k++) {
      const p = P[pi = (pi + 1) % PN];
      const a = Math.random() * Math.PI * 2, sp = 9 + Math.random() * 9;
      p.life = 1; p.x = Math.cos(a) * 9.5; p.y = Math.sin(a) * 11; p.z = 3 + Math.random() * 4;
      p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp + 7; p.vz = (Math.random() - 0.2) * 8; p.r = Math.random() * 6; p.s = 0.5 + Math.random() * 0.6;
    }
  }

  const camera = new THREE.PerspectiveCamera(30, 1, 1, 1000);
  const target = new THREE.Vector3(0, -9.5, 0);
  function resize() {
    const w = stage.clientWidth || 1, h = stage.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const tan = Math.tan(THREE.MathUtils.degToRad(15));
    const dH = (48 * 1.22 / 2) / tan;            // fit balloon + string, with room to swell
    const dW = (24 * 1.35 / 2) / (tan * camera.aspect);
    camera.position.set(0, target.y, Math.max(dH, dW));
    camera.lookAt(target);
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(stage);
  resize();

  // inputs
  let mx = 0.5, my = 0.5, pmx = 0.5, pulse = 0, visible = true;
  addEventListener('pointermove', (e) => { mx = e.clientX / innerWidth; my = e.clientY / innerHeight; }, { passive: true });
  addEventListener('balloon:tick', () => { pulse = Math.min(0.05, pulse + 0.035); });
  addEventListener('balloon:burn', () => burst(22));
  new IntersectionObserver((es) => { visible = es[0].isIntersecting; }).observe(stage);
  // the burn section shows what a burn looks like while it is on screen
  const burnSec = document.getElementById('burn');
  let burnOn = false;
  if (burnSec) new IntersectionObserver((es) => { burnOn = es[0].isIntersecting; }, { threshold: 0.35 }).observe(burnSec);

  // tap the balloon: hit-test the projected body, never steal a tap from a link or a control
  const v3 = new THREE.Vector3();
  function hit(x, y) {
    if (!visible || RM) return false;
    const r = renderer.domElement.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    v3.set(0, 0, 0).applyMatrix4(balloon.matrixWorld).project(camera);
    const cx = r.left + (v3.x + 1) / 2 * r.width, cy = r.top + (1 - v3.y) / 2 * r.height;
    v3.set(10.5, 12.5, 0).applyMatrix4(balloon.matrixWorld).project(camera);
    const rx = Math.max(8, Math.abs(r.left + (v3.x + 1) / 2 * r.width - cx)), ry = Math.max(8, Math.abs(r.top + (1 - v3.y) / 2 * r.height - cy));
    const dx = (x - cx) / rx, dy = (y - cy) / ry;
    return dx * dx + dy * dy <= 1;
  }
  window.__balloonHit = hit;
  let boopT = -10;
  addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    if (e.target.closest && e.target.closest('a,button,input,select,textarea,label,summary,.nav')) return;
    if (hit(e.clientX, e.clientY)) { boopT = clock.elapsedTime; sparkle(26); }
  }, { passive: true });

  root.classList.add('has3d');
  const clock = new THREE.Clock();
  let lastBurst = 0, lastSY = scrollY, scrollV = 0, sway = 0, swayV = 0, nextBlink = 2.2, blinkEnd = -1, blinks = 0;
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const backOut = (p) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); };

  function frame() {
    const dt = Math.max(1e-3, Math.min(0.05, clock.getDelta()));
    const t = clock.elapsedTime;
    const alt = window.__balloonAlt || 0;
    // swell with altitude, a weather balloon grows as outside pressure drops
    const swell = 1 + 0.22 * smooth(0, 33000, alt);
    const breathe = window.__engineLive ? 0 : 0.012 * Math.sin(t * 1.6);
    pulse *= Math.pow(0.02, dt);
    // scrolling fast stretches it a little, like a quick climb
    const sy = scrollY;
    scrollV += ((sy - lastSY) / dt - scrollV) * Math.min(1, dt * 8);
    lastSY = sy;
    const st = clamp(scrollV / 4200, -0.05, 0.07);
    // a tap spins it once and wobbles it
    const bt = t - boopT;
    let spin = 0, wob = 0;
    if (bt >= 0 && bt < 1.4) {
      spin = backOut(Math.min(1, bt / 0.9)) * Math.PI * 2;
      wob = 0.09 * Math.sin(bt * 18) * Math.exp(-bt * 4);
    }
    const s = swell * (1 + breathe + pulse);
    balloon.scale.set(s * (1 - st * 0.5 + wob), s * (1 + st - wob), s);
    holder.position.y = Math.sin(t * 0.9) * 0.7;
    holder.rotation.y = spin;
    balloon.rotation.x = THREE.MathUtils.lerp(balloon.rotation.x, THREE.MathUtils.degToRad(10 + (my - 0.5) * 4), 0.05);
    balloon.rotation.y = THREE.MathUtils.lerp(balloon.rotation.y, THREE.MathUtils.degToRad((mx - 0.5) * 7), 0.05);
    // the string: a straight line that swings from the knot
    const push = (mx - pmx) / dt;
    pmx = mx;
    const wind = Math.sin(t * 0.7) * 0.35 + Math.sin(t * 1.9) * 0.15 + Math.min(1, Math.abs(scrollV) / 2500) * Math.sin(t * 9) * 1.4;
    swayV += (-26 * sway - 2.6 * swayV - push * 1.4 + wind) * dt;
    sway = clamp(sway + swayV * dt, -0.32, 0.32);
    pivot.rotation.z = sway;
    // blink every few seconds, sometimes twice
    if (lids.length) {
      if (blinkEnd < 0 && t >= nextBlink) { lidsShut(true); blinkEnd = t + 0.12; }
      else if (blinkEnd >= 0 && t >= blinkEnd) {
        lidsShut(false); blinkEnd = -1;
        blinks = blinks ? 0 : (Math.random() < 0.25 ? 1 : 0);
        nextBlink = t + (blinks ? 0.16 : 2.4 + Math.random() * 3.6);
      }
    }
    if (burnOn && !window.__engineLive && t - lastBurst > 2.6) { burst(14); lastBurst = t; }
    for (let i = 0; i < PN; i++) {
      const p = P[i];
      if (p.life <= 0) continue;
      p.life -= dt * 0.7;
      p.vy -= 9 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.r += dt * 4;
      const k = Math.max(0, p.life) * p.s;
      m4.compose(new THREE.Vector3(p.x, p.y, p.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(p.r, p.r * 0.7, 0)), new THREE.Vector3(k, k, k));
      parts.setMatrixAt(i, m4);
    }
    parts.instanceMatrix.needsUpdate = true;
    renderer.render(scene, camera);
  }

  if (RM) { frame(); return; }
  renderer.setAnimationLoop(() => { if (visible && !document.hidden) frame(); });
}

start().catch(fail);
