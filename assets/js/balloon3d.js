/* BALLOON — the live voxel balloon. Faces forward, straight string, swells as it climbs (real balloons do:
   the air pressure outside drops), pulses with engine pumps, sheds burning voxels on burns. */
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

  // the balloon: one instanced mesh of rounded voxels, exactly the PFP/banner model
  const vox = model.voxels;
  const geo = new RoundedBoxGeometry(0.95, 0.95, 0.95, 2, 0.2);
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0 });
  const mesh = new THREE.InstancedMesh(geo, mat, vox.length);
  const m4 = new THREE.Matrix4(), col = new THREE.Color();
  vox.forEach(([x, y, z, hex], i) => {
    m4.makeTranslation(x, -(y - 12), z);
    mesh.setMatrixAt(i, m4);
    mesh.setColorAt(i, col.set(hex));
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.instanceColor.needsUpdate = true;
  const balloon = new THREE.Group();
  balloon.add(mesh);
  const holder = new THREE.Group();   // holder bobs; balloon scales around its body centre
  holder.add(balloon);
  scene.add(holder);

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
  let mx = 0.5, my = 0.5, pulse = 0, visible = true;
  addEventListener('pointermove', (e) => { mx = e.clientX / innerWidth; my = e.clientY / innerHeight; }, { passive: true });
  addEventListener('balloon:tick', () => { pulse = Math.min(0.05, pulse + 0.035); });
  addEventListener('balloon:burn', () => burst(22));
  new IntersectionObserver((es) => { visible = es[0].isIntersecting; }).observe(stage);
  // the burn section shows what a burn looks like while it is on screen
  const burnSec = document.getElementById('burn');
  let burnOn = false;
  if (burnSec) new IntersectionObserver((es) => { burnOn = es[0].isIntersecting; }, { threshold: 0.35 }).observe(burnSec);

  root.classList.add('has3d');
  const clock = new THREE.Clock();
  let lastBurst = 0;
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  function frame() {
    const dt = Math.min(0.05, clock.getDelta());
    const t = clock.elapsedTime;
    const alt = window.__balloonAlt || 0;
    // swell with altitude, a weather balloon grows as outside pressure drops
    const swell = 1 + 0.22 * smooth(0, 33000, alt);
    const breathe = window.__engineLive ? 0 : 0.012 * Math.sin(t * 1.6);
    pulse *= Math.pow(0.02, dt);
    const s = swell * (1 + breathe + pulse);
    balloon.scale.setScalar(s);
    holder.position.y = Math.sin(t * 0.9) * 0.7;
    balloon.rotation.x = THREE.MathUtils.lerp(balloon.rotation.x, THREE.MathUtils.degToRad(10 + (my - 0.5) * 4), 0.05);
    balloon.rotation.y = THREE.MathUtils.lerp(balloon.rotation.y, THREE.MathUtils.degToRad((mx - 0.5) * 7), 0.05);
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
